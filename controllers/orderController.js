const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');

// Place order
exports.placeOrder = async (req, res) => {
  try {
    const { shippingAddress, paymentMethod } = req.body;
    const userId = req.user._id;

    // Validate required fields
    if (!shippingAddress || !paymentMethod) {
      return res.status(400).json({ message: 'Shipping address and payment method are required' });
    }

    // Validate payment method
    if (!['COD', 'PHONEPE'].includes(paymentMethod)) {
      return res.status(400).json({ message: 'Invalid payment method' });
    }

    // Get user's cart
    const cart = await Cart.findOne({ user: userId }).populate('items.product', 'name images price discountPrice');
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }

    // Validate stock for all items
    for (const item of cart.items) {
      const product = await Product.findById(item.product._id);
      if (!product || !product.isActive) {
        return res.status(400).json({ message: `Product ${item.name} is no longer available` });
      }

      let availableStock = product.totalStock;
      if (item.size) {
        const sizeInfo = product.sizes.find(s => s.size === item.size);
        if (sizeInfo) availableStock = sizeInfo.stock;
      }

      if (item.quantity > availableStock) {
        return res.status(400).json({ message: `Insufficient stock for ${item.name}` });
      }
    }

    // Calculate prices
    const itemsPrice = cart.subtotal;
    const taxPrice = Math.round(itemsPrice * 0.18); // 18% GST
    const shippingPrice = itemsPrice > 500 ? 0 : 50; // Free shipping above ₹500
    const discount = cart.discount + (cart.coupon?.amount || 0);
    const totalPrice = itemsPrice + taxPrice + shippingPrice - discount;

    // Create order items
    const orderItems = cart.items.map(item => ({
      product: item.product._id,
      name: item.name,
      image: item.image,
      price: item.price,
      size: item.size,
      color: item.color,
      quantity: item.quantity
    }));

    // Create order
    const order = await Order.create({
      user: userId,
      orderItems,
      shippingAddress,
      paymentMethod,
      itemsPrice,
      taxPrice,
      shippingPrice,
      discount,
      totalPrice,
      coupon: cart.coupon ? {
        code: cart.coupon.code,
        discount: cart.coupon.amount
      } : undefined
    });

    // Update product stock
    for (const item of cart.items) {
      const product = await Product.findById(item.product._id);
      if (item.size) {
        const sizeInfo = product.sizes.find(s => s.size === item.size);
        if (sizeInfo) {
          sizeInfo.stock -= item.quantity;
        }
      }
      product.totalStock -= item.quantity;
      await product.save();
    }

    // Update coupon usage if applied
    if (cart.coupon) {
      await Coupon.findOneAndUpdate(
        { code: cart.coupon.code },
        { $inc: { usedCount: 1 } }
      );
    }

    // Clear cart
    await Cart.findOneAndDelete({ user: userId });

    // Populate order for response
    await order.populate('orderItems.product', 'name images');

    res.status(201).json({
      message: 'Order placed successfully',
      order
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get user orders
exports.getUserOrders = async (req, res) => {
  try {
    const userId = req.user._id;
    const orders = await Order.find({ user: userId })
      .populate('orderItems.product', 'name images')
      .sort({ createdAt: -1 });

    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get order details
exports.getOrderDetails = async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user._id;

    const order = await Order.findOne({ _id: orderId, user: userId })
      .populate('orderItems.product', 'name images price discountPrice')
      .populate('user', 'name email phoneNumber');

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    res.status(200).json(order);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Cancel order
exports.cancelOrder = async (req, res) => {
  try {
    const orderId = req.params.id;
    const userId = req.user._id;

    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Check if order can be cancelled
    if (!['PLACED', 'CONFIRMED'].includes(order.orderStatus)) {
      return res.status(400).json({ message: 'Order cannot be cancelled at this stage' });
    }

    // Update order status
    order.orderStatus = 'CANCELLED';
    await order.save();

    // Restore product stock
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

    // Refund coupon usage if applied
    if (order.coupon) {
      await Coupon.findOneAndUpdate(
        { code: order.coupon.code },
        { $inc: { usedCount: -1 } }
      );
    }

    res.status(200).json({
      message: 'Order cancelled successfully',
      order
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Get all orders
exports.getAllOrders = async (req, res) => {
  try {
    const { page = 1, limit = 10, status, paymentMethod } = req.query;

    let filter = {};
    if (status) filter.orderStatus = status;
    if (paymentMethod) filter.paymentMethod = paymentMethod;

    const orders = await Order.find(filter)
      .populate('user', 'name email phoneNumber')
      .populate('orderItems.product', 'name images')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Order.countDocuments(filter);

    res.status(200).json({
      orders,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Update order status
exports.updateOrderStatus = async (req, res) => {
  try {
    const { orderStatus } = req.body;
    const orderId = req.params.id;

    const validStatuses = [
      "PLACED", "CONFIRMED", "SHIPPED", "OUT_FOR_DELIVERY",
      "DELIVERED", "CANCELLED", "RETURN_REQUESTED", "RETURNED", "REFUNDED"
    ];

    if (!validStatuses.includes(orderStatus)) {
      return res.status(400).json({ message: 'Invalid order status' });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    order.orderStatus = orderStatus;

    // Set delivered date if status is DELIVERED
    if (orderStatus === 'DELIVERED') {
      order.deliveredAt = new Date();
    }

    await order.save();
    await order.populate('user', 'name email phoneNumber');
    await order.populate('orderItems.product', 'name images');

    res.status(200).json({
      message: 'Order status updated successfully',
      order
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Admin: Delete order
exports.deleteOrder = async (req, res) => {
  try {
    const orderId = req.params.id;

    const order = await Order.findByIdAndDelete(orderId);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    res.status(200).json({ message: 'Order deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};