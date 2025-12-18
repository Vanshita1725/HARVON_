const Coupon = require('../models/Coupon');
const Cart = require('../models/Cart');

// Create coupon (Admin only)
exports.createCoupon = async (req, res) => {
  try {
    const { code, description, discountType, discountValue, maxDiscount, minOrderValue, expiryDate, usageLimit, applicableCategories, applicableProducts } = req.body;

    // Validate required fields
    if (!code || !discountType || !discountValue || !expiryDate) {
      return res.status(400).json({ message: 'Code, discountType, discountValue, and expiryDate are required' });
    }

    // Validate discountType
    if (!['percentage', 'flat'].includes(discountType)) {
      return res.status(400).json({ message: 'discountType must be either "percentage" or "flat"' });
    }

    // Validate percentage value
    if (discountType === 'percentage' && (discountValue < 0 || discountValue > 100)) {
      return res.status(400).json({ message: 'Percentage discountValue must be between 0 and 100' });
    }

    // Check if coupon code already exists
    const existingCoupon = await Coupon.findOne({ code: code.toUpperCase() });
    if (existingCoupon) {
      return res.status(400).json({ message: 'Coupon code already exists' });
    }

    const coupon = await Coupon.create({
      code: code.toUpperCase(),
      description,
      discountType,
      discountValue,
      maxDiscount,
      minOrderValue: minOrderValue || 0,
      expiryDate: new Date(expiryDate),
      usageLimit,
      applicableCategories,
      applicableProducts
    });

    res.status(201).json(coupon);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get all coupons (Admin only)
exports.getAllCoupons = async (req, res) => {
  try {
    const coupons = await Coupon.find({}).sort({ createdAt: -1 });
    res.status(200).json(coupons);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get active coupons (Public)
exports.getActiveCoupons = async (req, res) => {
  try {
    const now = new Date();
    const coupons = await Coupon.find({
      isActive: true,
      expiryDate: { $gt: now }
    }).select('code type value minOrderValue description expiryDate');

    res.status(200).json(coupons);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Apply coupon
exports.applyCoupon = async (req, res) => {
  try {
    const { code } = req.body;
    const userId = req.user._id;

    if (!code) {
      return res.status(400).json({ message: 'Coupon code is required' });
    }

    // Find coupon with populated references
    const coupon = await Coupon.findOne({
      code: code.toUpperCase(),
      isActive: true
    }).populate('applicableCategories', 'name').populate('applicableProducts', 'name');

    if (!coupon) {
      return res.status(404).json({ message: 'Invalid coupon code' });
    }

    // Check expiry
    if (coupon.expiryDate < new Date()) {
      return res.status(400).json({ message: 'Coupon has expired' });
    }

    // Check usage limit
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      return res.status(400).json({ message: 'Coupon usage limit exceeded' });
    }

    // Get user's cart with populated products
    const cart = await Cart.findOne({ user: userId }).populate('items.product', 'category subCategory');
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }

    // Check minimum order value
    if (cart.subtotal < coupon.minOrderValue) {
      return res.status(400).json({
        message: `Minimum order value of ₹${coupon.minOrderValue} required`
      });
    }

    // Check if coupon applies to cart items
    let applicableItems = [];
    let applicableSubtotal = 0;

    if (coupon.applicableCategories.length > 0 || coupon.applicableProducts.length > 0) {
      // Coupon has restrictions - check each item
      for (const item of cart.items) {
        const product = item.product;
        let isApplicable = false;

        // Check if product is in applicable products
        if (coupon.applicableProducts.some(ap => ap._id.toString() === product._id.toString())) {
          isApplicable = true;
        }
        // Check if product's category is in applicable categories
        else if (coupon.applicableCategories.some(cat => cat._id.toString() === product.category?.toString())) {
          isApplicable = true;
        }

        if (isApplicable) {
          applicableItems.push(item);
          applicableSubtotal += item.price * item.quantity;
        }
      }

      if (applicableItems.length === 0) {
        return res.status(400).json({ message: 'Coupon does not apply to any items in your cart' });
      }
    } else {
      // No restrictions - applies to all items
      applicableSubtotal = cart.subtotal;
    }

    // Calculate discount based on applicable subtotal
    let discountAmount = 0;
    if (coupon.discountType === 'percentage') {
      discountAmount = (applicableSubtotal * coupon.discountValue) / 100;
      if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
        discountAmount = coupon.maxDiscount;
      }
    } else {
      discountAmount = coupon.discountValue;
    }

    // Apply coupon to cart
    cart.coupon = {
      code: coupon.code,
      amount: discountAmount
    };
    cart.total = cart.subtotal - cart.discount - discountAmount;

    await cart.save();

    res.status(200).json({
      message: 'Coupon applied successfully',
      coupon: {
        code: coupon.code,
        discount: discountAmount,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        applicableItems: applicableItems.length
      },
      cart
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Update coupon (Admin only)
exports.updateCoupon = async (req, res) => {
  try {
    const { description, discountType, discountValue, maxDiscount, minOrderValue, expiryDate, usageLimit, applicableCategories, applicableProducts, isActive } = req.body;
    const couponId = req.params.id;

    const coupon = await Coupon.findById(couponId);
    if (!coupon) {
      return res.status(404).json({ message: 'Coupon not found' });
    }

    // Validate discountType if provided
    if (discountType && !['percentage', 'flat'].includes(discountType)) {
      return res.status(400).json({ message: 'discountType must be either "percentage" or "flat"' });
    }

    // Validate percentage value
    if (discountType === 'percentage' && discountValue !== undefined && (discountValue < 0 || discountValue > 100)) {
      return res.status(400).json({ message: 'Percentage discountValue must be between 0 and 100' });
    }

    // Update fields
    if (description !== undefined) coupon.description = description;
    if (discountType) coupon.discountType = discountType;
    if (discountValue !== undefined) coupon.discountValue = discountValue;
    if (maxDiscount !== undefined) coupon.maxDiscount = maxDiscount;
    if (minOrderValue !== undefined) coupon.minOrderValue = minOrderValue;
    if (expiryDate) coupon.expiryDate = new Date(expiryDate);
    if (usageLimit !== undefined) coupon.usageLimit = usageLimit;
    if (applicableCategories !== undefined) coupon.applicableCategories = applicableCategories;
    if (applicableProducts !== undefined) coupon.applicableProducts = applicableProducts;
    if (isActive !== undefined) coupon.isActive = isActive;

    await coupon.save();

    res.status(200).json(coupon);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Delete coupon (Admin only)
exports.deleteCoupon = async (req, res) => {
  try {
    const couponId = req.params.id;

    const coupon = await Coupon.findByIdAndDelete(couponId);
    if (!coupon) {
      return res.status(404).json({ message: 'Coupon not found' });
    }

    res.status(200).json({ message: 'Coupon deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};