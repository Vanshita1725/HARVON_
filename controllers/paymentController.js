const Payment = require('../models/Payment');
const Order = require('../models/Order');
const crypto = require('crypto');
const axios = require('axios');

// PhonePe configuration
const PHONEPE_CONFIG = {
  MERCHANT_ID: process.env.PHONEPE_MERCHANT_ID || 'PGTESTPAYUAT',
  SALT_KEY: process.env.PHONEPE_SALT_KEY || '099eb0cd-02cf-4e2a-8aca-3e6c6aff0399',
  SALT_INDEX: process.env.PHONEPE_SALT_INDEX || '1',
  BASE_URL: process.env.NODE_ENV === 'production'
    ? 'https://api.phonepe.com/apis/hermes'
    : 'https://api-preprod.phonepe.com/apis/pg-sandbox'
};

// Create PhonePe payment request
exports.createPhonePeOrder = async (req, res) => {
  try {
    const { orderId } = req.body;
    const userId = req.user._id;

    // Validate order
    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Check if order is eligible for payment
    if (order.orderStatus !== 'PLACED') {
      return res.status(400).json({ message: 'Order is not in payable status' });
    }

    // Check if payment already exists
    const existingPayment = await Payment.findOne({ order: orderId });
    if (existingPayment) {
      return res.status(400).json({ message: 'Payment already initiated for this order' });
    }

    // Generate unique transaction ID
    const merchantTransactionId = `MT${Date.now()}${Math.random().toString(36).substr(2, 9)}`;

    // PhonePe payment payload
    const payload = {
      merchantId: PHONEPE_CONFIG.MERCHANT_ID,
      merchantTransactionId: merchantTransactionId,
      merchantUserId: userId.toString(),
      amount: Math.round(order.totalPrice * 100), // Amount in paisa
      redirectUrl: `${process.env.FRONTEND_URL}/payment/callback`,
      redirectMode: "REDIRECT",
      callbackUrl: `${process.env.BACKEND_URL}/api/payment/phonepe/callback`,
      paymentInstrument: {
        type: "PAY_PAGE"
      }
    };

    // Create base64 encoded payload
    const payloadString = JSON.stringify(payload);
    const base64Payload = Buffer.from(payloadString).toString('base64');

    // Create checksum
    const checksumString = base64Payload + "/pg/v1/pay" + PHONEPE_CONFIG.SALT_KEY;
    const checksum = crypto.createHash('sha256').update(checksumString).digest('hex') + "###" + PHONEPE_CONFIG.SALT_INDEX;

    // PhonePe API request
    const response = await axios.post(
      `${PHONEPE_CONFIG.BASE_URL}/pg/v1/pay`,
      {
        request: base64Payload
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'X-VERIFY': checksum
        }
      }
    );

    if (response.data.success) {
      // Create payment record
      const payment = await Payment.create({
        order: orderId,
        user: userId,
        amount: order.totalPrice,
        method: 'PHONEPE',
        merchantId: PHONEPE_CONFIG.MERCHANT_ID,
        merchantTransactionId: merchantTransactionId,
        paymentState: 'INITIATED'
      });

      // Update order payment info
      order.paymentInfo = {
        merchantTransactionId: merchantTransactionId,
        status: 'pending'
      };
      await order.save();

      res.status(200).json({
        message: 'PhonePe payment initiated successfully',
        paymentUrl: response.data.data.instrumentResponse.redirectInfo.url,
        payment
      });
    } else {
      res.status(400).json({
        message: 'Failed to initiate PhonePe payment',
        error: response.data
      });
    }
  } catch (error) {
    console.error('PhonePe payment creation error:', error);
    res.status(500).json({ message: error.message });
  }
};

// PhonePe payment callback handler
exports.phonePeCallback = async (req, res) => {
  try {
    const { response } = req.body;

    // Decode the response
    const decodedResponse = JSON.parse(Buffer.from(response, 'base64').toString());

    const { merchantId, merchantTransactionId, transactionId, amount, state, responseCode } = decodedResponse;

    // Find payment by merchant transaction ID
    const payment = await Payment.findOne({ merchantTransactionId });

    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    // Update payment status
    payment.transactionId = transactionId;
    payment.paymentState = state;
    payment.responseCode = responseCode;

    if (state === 'COMPLETED' && responseCode === 'SUCCESS') {
      payment.status = 'SUCCESS';

      // Update order status
      await Order.findByIdAndUpdate(payment.order, {
        'paymentInfo.status': 'paid',
        'paymentInfo.transactionId': transactionId,
        'paymentInfo.merchantTransactionId': merchantTransactionId,
        orderStatus: 'CONFIRMED'
      });
    } else {
      payment.status = 'FAILED';

      // Update order status
      await Order.findByIdAndUpdate(payment.order, {
        'paymentInfo.status': 'failed',
        orderStatus: 'CANCELLED'
      });
    }

    await payment.save();

    res.status(200).json({ message: 'Payment status updated successfully' });
  } catch (error) {
    console.error('PhonePe callback error:', error);
    res.status(500).json({ message: error.message });
  }
};

// Check payment status
exports.checkPaymentStatus = async (req, res) => {
  try {
    const { merchantTransactionId } = req.params;

    // Find payment
    const payment = await Payment.findOne({ merchantTransactionId });
    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    // Create checksum for status check
    const statusUrl = `/pg/v1/status/${PHONEPE_CONFIG.MERCHANT_ID}/${merchantTransactionId}`;
    const checksumString = statusUrl + PHONEPE_CONFIG.SALT_KEY;
    const checksum = crypto.createHash('sha256').update(checksumString).digest('hex') + "###" + PHONEPE_CONFIG.SALT_INDEX;

    // Check payment status from PhonePe
    const response = await axios.get(
      `${PHONEPE_CONFIG.BASE_URL}${statusUrl}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'X-VERIFY': checksum,
          'X-MERCHANT-ID': PHONEPE_CONFIG.MERCHANT_ID
        }
      }
    );

    if (response.data.success) {
      const { transactionId, amount, state, responseCode } = response.data.data;

      // Update payment if status changed
      if (payment.paymentState !== state) {
        payment.transactionId = transactionId;
        payment.paymentState = state;
        payment.responseCode = responseCode;

        if (state === 'COMPLETED' && responseCode === 'SUCCESS') {
          payment.status = 'SUCCESS';

          // Update order status
          await Order.findByIdAndUpdate(payment.order, {
            'paymentInfo.status': 'paid',
            'paymentInfo.transactionId': transactionId,
            orderStatus: 'CONFIRMED'
          });
        } else if (state === 'FAILED') {
          payment.status = 'FAILED';

          // Update order status
          await Order.findByIdAndUpdate(payment.order, {
            'paymentInfo.status': 'failed',
            orderStatus: 'CANCELLED'
          });
        }

        await payment.save();
      }

      res.status(200).json({
        message: 'Payment status retrieved successfully',
        payment
      });
    } else {
      res.status(400).json({
        message: 'Failed to retrieve payment status',
        error: response.data
      });
    }
  } catch (error) {
    console.error('Payment status check error:', error);
    res.status(500).json({ message: error.message });
  }
};

// Get payment status
exports.getPaymentStatus = async (req, res) => {
  try {
    const { orderId } = req.params;
    const userId = req.user._id;

    // Validate order belongs to user
    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const payment = await Payment.findOne({ order: orderId })
      .populate('order', 'totalPrice orderStatus paymentInfo');

    if (!payment) {
      return res.status(404).json({ message: 'Payment not found for this order' });
    }

    res.status(200).json(payment);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Get all payments
exports.getAllPayments = async (req, res) => {
  try {
    const { page = 1, limit = 10, status, method } = req.query;

    let filter = {};
    if (status) filter.status = status;
    if (method) filter.method = method;

    const payments = await Payment.find(filter)
      .populate('order', 'totalPrice orderStatus')
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Payment.countDocuments(filter);

    res.status(200).json({
      payments,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Get payment details
exports.getPaymentDetails = async (req, res) => {
  try {
    const paymentId = req.params.id;

    const payment = await Payment.findById(paymentId)
      .populate('order', 'orderItems shippingAddress totalPrice orderStatus paymentInfo')
      .populate('user', 'name email phoneNumber');

    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    res.status(200).json(payment);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};