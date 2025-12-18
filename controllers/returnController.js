const Return = require('../models/Return');
const Refund = require('../models/Refund');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');

// Request return
exports.requestReturn = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { reason } = req.body;
    const userId = req.user._id;

    // Validate order
    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Check if order can be returned
    if (!['DELIVERED', 'OUT_FOR_DELIVERY'].includes(order.orderStatus)) {
      return res.status(400).json({ message: 'Order cannot be returned at this stage' });
    }

    // Check if return already exists
    const existingReturn = await Return.findOne({ order: orderId });
    if (existingReturn) {
      return res.status(400).json({ message: 'Return request already exists for this order' });
    }

    // Create return request
    const returnRequest = await Return.create({
      order: orderId,
      user: userId,
      reason
    });

    // Update order status
    order.orderStatus = 'RETURN_REQUESTED';
    await order.save();

    await returnRequest.populate('order', 'orderItems totalPrice orderStatus');
    await returnRequest.populate('user', 'name email');

    res.status(201).json({
      message: 'Return request submitted successfully',
      returnRequest
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get user return requests
exports.getUserReturns = async (req, res) => {
  try {
    const userId = req.user._id;

    const returns = await Return.find({ user: userId })
      .populate('order', 'orderItems totalPrice orderStatus')
      .sort({ createdAt: -1 });

    res.status(200).json(returns);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get return details
exports.getReturnDetails = async (req, res) => {
  try {
    const returnId = req.params.id;
    const userId = req.user._id;

    const returnRequest = await Return.findOne({ _id: returnId, user: userId })
      .populate('order', 'orderItems shippingAddress totalPrice orderStatus')
      .populate('user', 'name email phoneNumber');

    if (!returnRequest) {
      return res.status(404).json({ message: 'Return request not found' });
    }

    res.status(200).json(returnRequest);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Get all returns
exports.getAllReturns = async (req, res) => {
  try {
    const { page = 1, limit = 10, status } = req.query;

    let filter = {};
    if (status) filter.status = status;

    const returns = await Return.find(filter)
      .populate('order', 'orderItems totalPrice orderStatus')
      .populate('user', 'name email phoneNumber')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Return.countDocuments(filter);

    res.status(200).json({
      returns,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Approve return
exports.approveReturn = async (req, res) => {
  try {
    const returnId = req.params.id;
    const { pickupDate, adminNote } = req.body;

    const returnRequest = await Return.findById(returnId);
    if (!returnRequest) {
      return res.status(404).json({ message: 'Return request not found' });
    }

    if (returnRequest.status !== 'REQUESTED') {
      return res.status(400).json({ message: 'Return request is not in requested status' });
    }

    returnRequest.status = 'APPROVED';
    returnRequest.pickupDate = pickupDate ? new Date(pickupDate) : undefined;
    returnRequest.adminNote = adminNote;

    await returnRequest.save();

    // Update order status
    await Order.findByIdAndUpdate(returnRequest.order, { orderStatus: 'RETURN_REQUESTED' });

    res.status(200).json({
      message: 'Return request approved',
      returnRequest
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Reject return
exports.rejectReturn = async (req, res) => {
  try {
    const returnId = req.params.id;
    const { adminNote } = req.body;

    const returnRequest = await Return.findById(returnId);
    if (!returnRequest) {
      return res.status(404).json({ message: 'Return request not found' });
    }

    if (returnRequest.status !== 'REQUESTED') {
      return res.status(400).json({ message: 'Return request is not in requested status' });
    }

    returnRequest.status = 'REJECTED';
    returnRequest.adminNote = adminNote;

    await returnRequest.save();

    // Update order status back to DELIVERED
    await Order.findByIdAndUpdate(returnRequest.order, { orderStatus: 'DELIVERED' });

    res.status(200).json({
      message: 'Return request rejected',
      returnRequest
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Initiate refund
exports.initiateRefund = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { amount, method = 'PHONEPE' } = req.body;
    const userId = req.user._id;

    // Validate order
    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Check if refund is eligible
    if (!['CANCELLED', 'RETURNED'].includes(order.orderStatus)) {
      return res.status(400).json({ message: 'Order is not eligible for refund' });
    }

    // Check if refund already exists
    const existingRefund = await Refund.findOne({ order: orderId });
    if (existingRefund) {
      return res.status(400).json({ message: 'Refund already initiated for this order' });
    }

    // Validate refund amount
    const maxRefund = order.totalPrice;
    if (amount > maxRefund) {
      return res.status(400).json({ message: `Refund amount cannot exceed ₹${maxRefund}` });
    }

    // Create refund record
    const refund = await Refund.create({
      order: orderId,
      user: userId,
      amount,
      method
    });

    // Update order status
    if (order.orderStatus === 'CANCELLED') {
      order.orderStatus = 'REFUNDED';
    } else if (order.orderStatus === 'RETURNED') {
      order.orderStatus = 'REFUNDED';
    }
    await order.save();

    // For PhonePe refunds, you would integrate with PhonePe API here
    // For now, we'll simulate success
    if (method === 'PHONEPE') {
      refund.status = 'SUCCESS';
      refund.phonepeRefundId = `rf_${Date.now()}`;
      await refund.save();
    }

    await refund.populate('order', 'totalPrice orderStatus');
    await refund.populate('user', 'name email');

    res.status(201).json({
      message: 'Refund initiated successfully',
      refund
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get refund status
exports.getRefundStatus = async (req, res) => {
  try {
    const { orderId } = req.params;
    const userId = req.user._id;

    // Validate order belongs to user
    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const refund = await Refund.findOne({ order: orderId })
      .populate('order', 'totalPrice orderStatus')
      .populate('user', 'name email');

    if (!refund) {
      return res.status(404).json({ message: 'Refund not found for this order' });
    }

    res.status(200).json(refund);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};