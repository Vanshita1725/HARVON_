const Delivery = require('../models/Delivery');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');

// Create delivery (Admin only)
exports.createDelivery = async (req, res) => {
  try {
    const { orderId, trackingId, courierPartner, estimatedDelivery } = req.body;

    // Validate order exists and is in correct status
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (order.orderStatus !== 'CONFIRMED') {
      return res.status(400).json({ message: 'Order must be confirmed before creating delivery' });
    }

    // Check if delivery already exists
    const existingDelivery = await Delivery.findOne({ order: orderId });
    if (existingDelivery) {
      return res.status(400).json({ message: 'Delivery already exists for this order' });
    }

    // Create delivery
    const delivery = await Delivery.create({
      order: orderId,
      trackingId,
      courierPartner,
      estimatedDelivery: estimatedDelivery ? new Date(estimatedDelivery) : undefined,
      updates: [{
        status: 'PENDING',
        message: 'Delivery created and pending shipment'
      }]
    });

    // Update order status to SHIPPED
    order.orderStatus = 'SHIPPED';
    await order.save();

    await delivery.populate('order', 'orderItems shippingAddress totalPrice');

    res.status(201).json({
      message: 'Delivery created successfully',
      delivery
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Mark shipped
exports.markShipped = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { trackingId, courierPartner } = req.body;

    const delivery = await Delivery.findOne({ order: orderId });
    if (!delivery) {
      return res.status(404).json({ message: 'Delivery not found' });
    }

    if (delivery.status !== 'PENDING') {
      return res.status(400).json({ message: 'Delivery is not in pending status' });
    }

    // Update delivery
    delivery.status = 'SHIPPED';
    delivery.shippedAt = new Date();
    if (trackingId) delivery.trackingId = trackingId;
    if (courierPartner) delivery.courierPartner = courierPartner;

    delivery.updates.push({
      status: 'SHIPPED',
      message: `Order shipped via ${courierPartner || 'courier'}${trackingId ? ` (Tracking: ${trackingId})` : ''}`
    });

    await delivery.save();

    // Update order status
    await Order.findByIdAndUpdate(orderId, { orderStatus: 'SHIPPED' });

    res.status(200).json({
      message: 'Order marked as shipped',
      delivery
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Mark out for delivery
exports.markOutForDelivery = async (req, res) => {
  try {
    const { orderId } = req.params;

    const delivery = await Delivery.findOne({ order: orderId });
    if (!delivery) {
      return res.status(404).json({ message: 'Delivery not found' });
    }

    if (delivery.status !== 'SHIPPED') {
      return res.status(400).json({ message: 'Order must be shipped first' });
    }

    delivery.status = 'OUT_FOR_DELIVERY';
    delivery.updates.push({
      status: 'OUT_FOR_DELIVERY',
      message: 'Order is out for delivery'
    });

    await delivery.save();

    // Update order status
    await Order.findByIdAndUpdate(orderId, { orderStatus: 'OUT_FOR_DELIVERY' });

    res.status(200).json({
      message: 'Order marked as out for delivery',
      delivery
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Mark delivered
exports.markDelivered = async (req, res) => {
  try {
    const { orderId } = req.params;

    const delivery = await Delivery.findOne({ order: orderId });
    if (!delivery) {
      return res.status(404).json({ message: 'Delivery not found' });
    }

    if (delivery.status !== 'OUT_FOR_DELIVERY') {
      return res.status(400).json({ message: 'Order must be out for delivery first' });
    }

    delivery.status = 'DELIVERED';
    delivery.deliveredAt = new Date();
    delivery.updates.push({
      status: 'DELIVERED',
      message: 'Order delivered successfully'
    });

    await delivery.save();

    // Update order status and delivered date
    await Order.findByIdAndUpdate(orderId, {
      orderStatus: 'DELIVERED',
      deliveredAt: new Date()
    });

    res.status(200).json({
      message: 'Order marked as delivered',
      delivery
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Return order
exports.returnOrder = async (req, res) => {
  try {
    const { orderId } = req.params;

    const delivery = await Delivery.findOne({ order: orderId });
    if (!delivery) {
      return res.status(404).json({ message: 'Delivery not found' });
    }

    if (!['SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(delivery.status)) {
      return res.status(400).json({ message: 'Order cannot be returned at this stage' });
    }

    delivery.status = 'RETURNED';
    delivery.updates.push({
      status: 'RETURNED',
      message: 'Order returned'
    });

    await delivery.save();

    // Update order status
    await Order.findByIdAndUpdate(orderId, { orderStatus: 'RETURNED' });

    // Restore product stock
    const order = await Order.findById(orderId);
    for (const item of order.orderItems) {
      const product = await Product.findById(item.product);
      if (product) {
        if (item.size) {
          const sizeInfo = product.sizes.find(s => s.size === item.size);
          if (sizeInfo) {
            sizeInfo.stock += item.quantity;
          }
        }
        product.totalStock += item.quantity;
        await product.save();
      }
    }

    // Refund coupon usage
    if (order.coupon) {
      await Coupon.findOneAndUpdate(
        { code: order.coupon.code },
        { $inc: { usedCount: -1 } }
      );
    }

    res.status(200).json({
      message: 'Order marked as returned',
      delivery
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Track delivery (User)
exports.trackDelivery = async (req, res) => {
  try {
    const { orderId } = req.params;
    const userId = req.user._id;

    // Verify order belongs to user
    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const delivery = await Delivery.findOne({ order: orderId })
      .populate('order', 'orderItems shippingAddress totalPrice orderStatus');

    if (!delivery) {
      return res.status(404).json({ message: 'Delivery information not available yet' });
    }

    res.status(200).json(delivery);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Cancel delivery before shipped
exports.cancelDelivery = async (req, res) => {
  try {
    const { orderId } = req.params;

    const delivery = await Delivery.findOne({ order: orderId });
    if (!delivery) {
      return res.status(404).json({ message: 'Delivery not found' });
    }

    if (delivery.status !== 'PENDING') {
      return res.status(400).json({ message: 'Delivery can only be cancelled before shipping' });
    }

    delivery.status = 'CANCELLED';
    delivery.updates.push({
      status: 'CANCELLED',
      message: 'Delivery cancelled before shipment'
    });

    await delivery.save();

    // Update order status
    await Order.findByIdAndUpdate(orderId, { orderStatus: 'CANCELLED' });

    // Restore product stock
    const order = await Order.findById(orderId);
    for (const item of order.orderItems) {
      const product = await Product.findById(item.product);
      if (product) {
        if (item.size) {
          const sizeInfo = product.sizes.find(s => s.size === item.size);
          if (sizeInfo) {
            sizeInfo.stock += item.quantity;
          }
        }
        product.totalStock += item.quantity;
        await product.save();
      }
    }

    // Refund coupon usage
    if (order.coupon) {
      await Coupon.findOneAndUpdate(
        { code: order.coupon.code },
        { $inc: { usedCount: -1 } }
      );
    }

    res.status(200).json({
      message: 'Delivery cancelled successfully',
      delivery
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};