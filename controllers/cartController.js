const Cart = require('../models/Cart');
const Product = require('../models/Product');

// Add item to cart
exports.addToCart = async (req, res) => {
  try {
    const { productId, quantity = 1, size, color } = req.body;
    const userId = req.user._id;

    // Validate required fields
    if (!size) {
      return res.status(400).json({ message: 'Size is required' });
    }

    // Validate product
    const product = await Product.findById(productId);
    if (!product || !product.isActive) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // Check stock
    let availableStock = product.totalStock;
    if (size) {
      const sizeInfo = product.sizes.find(s => s.size === size);
      if (sizeInfo) availableStock = sizeInfo.stock;
    }

    if (quantity > availableStock) {
      return res.status(400).json({ message: 'Insufficient stock' });
    }

    // Find or create cart
    let cart = await Cart.findOne({ user: userId });
    if (!cart) {
      cart = new Cart({ user: userId, items: [] });
    }

    // Check if item already exists (same product, size, color)
    const existingItem = cart.items.find(item =>
      item.product.toString() === productId &&
      item.size === size &&
      item.color === color
    );

    const itemPrice = product.discountPrice || product.price;
    const itemImage = product.images && product.images.length > 0 ? product.images[0].url : '';

    if (existingItem) {
      existingItem.quantity += quantity;
    } else {
      cart.items.push({
        product: productId,
        name: product.name,
        price: itemPrice,
        image: itemImage,
        size,
        color,
        quantity,
        stock: availableStock
      });
    }

    // Calculate totals
    cart.subtotal = cart.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    cart.total = cart.subtotal - cart.discount - (cart.coupon?.amount || 0);

    await cart.save();
    await cart.populate('items.product', 'name images price discountPrice slug');

    res.status(200).json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get user cart
exports.getCart = async (req, res) => {
  try {
    const userId = req.user._id;
    const cart = await Cart.findOne({ user: userId }).populate('items.product', 'name images price discountPrice slug');

    if (!cart) {
      return res.status(200).json({ items: [], total: 0 });
    }

    res.status(200).json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Update item quantity
exports.updateCartItem = async (req, res) => {
  try {
    const { quantity } = req.body;
    const userId = req.user._id;
    const itemId = req.params.itemId;

    if (quantity < 1) {
      return res.status(400).json({ message: 'Quantity must be at least 1' });
    }

    const cart = await Cart.findOne({ user: userId });
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }

    const item = cart.items.id(itemId);
    if (!item) {
      return res.status(404).json({ message: 'Item not found in cart' });
    }

    // Check stock
    const product = await Product.findById(item.product);
    let availableStock = product.totalStock;
    if (item.size) {
      const sizeInfo = product.sizes.find(s => s.size === item.size);
      if (sizeInfo) availableStock = sizeInfo.stock;
    }

    if (quantity > availableStock) {
      return res.status(400).json({ message: 'Insufficient stock' });
    }

    item.quantity = quantity;
    item.stock = availableStock; // Update stock info

    // Recalculate totals
    cart.subtotal = cart.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    cart.total = cart.subtotal - cart.discount - (cart.coupon?.amount || 0);

    await cart.save();
    await cart.populate('items.product', 'name images price discountPrice slug');

    res.status(200).json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Remove item from cart
exports.removeFromCart = async (req, res) => {
  try {
    const userId = req.user._id;
    const itemId = req.params.itemId;

    const cart = await Cart.findOne({ user: userId });
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }

    const itemIndex = cart.items.findIndex(item => item._id.toString() === itemId);
    if (itemIndex === -1) {
      return res.status(404).json({ message: 'Item not found in cart' });
    }

    cart.items.splice(itemIndex, 1);

    // Recalculate totals
    cart.subtotal = cart.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    cart.total = cart.subtotal - cart.discount - (cart.coupon?.amount || 0);

    await cart.save();
    await cart.populate('items.product', 'name images price discountPrice slug');

    res.status(200).json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Clear cart
exports.clearCart = async (req, res) => {
  try {
    const userId = req.user._id;

    const cart = await Cart.findOneAndDelete({ user: userId });

    res.status(200).json({ message: 'Cart cleared successfully' });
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

    // Import Coupon model
    const Coupon = require('../models/Coupon');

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

    const cart = await Cart.findOne({ user: userId }).populate('items.product', 'category subCategory');
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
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

    cart.coupon = { code: coupon.code, amount: discountAmount };
    cart.total = cart.subtotal - cart.discount - discountAmount;

    await cart.save();

    res.status(200).json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Remove coupon
exports.removeCoupon = async (req, res) => {
  try {
    const userId = req.user._id;

    const cart = await Cart.findOne({ user: userId });
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }

    cart.coupon = undefined;
    cart.total = cart.subtotal - cart.discount;

    await cart.save();

    res.status(200).json(cart);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};