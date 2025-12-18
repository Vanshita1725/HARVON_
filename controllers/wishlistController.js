const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');

// Add to wishlist
exports.addToWishlist = async (req, res) => {
  try {
    const { productId } = req.params;
    const userId = req.user._id;

    // Validate product exists and is active
    const product = await Product.findById(productId);
    if (!product || !product.isActive) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // Find or create wishlist for user
    let wishlist = await Wishlist.findOne({ user: userId });
    if (!wishlist) {
      wishlist = new Wishlist({ user: userId, products: [] });
    }

    // Check if product already in wishlist
    const productExists = wishlist.products.some(id => id.toString() === productId);
    if (productExists) {
      return res.status(400).json({ message: 'Product already in wishlist' });
    }

    // Add product to wishlist
    wishlist.products.push(productId);
    await wishlist.save();

    // Populate product details for response
    await wishlist.populate('products', 'name images price discountPrice slug');

    res.status(200).json({
      message: 'Product added to wishlist',
      wishlist
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get wishlist
exports.getWishlist = async (req, res) => {
  try {
    const userId = req.user._id;

    const wishlist = await Wishlist.findOne({ user: userId })
      .populate('products', 'name images price discountPrice slug category subCategory rating numReviews isActive');

    if (!wishlist) {
      return res.status(200).json({ products: [] });
    }

    // Filter out inactive products
    wishlist.products = wishlist.products.filter(product => product.isActive);

    // Save the filtered wishlist
    await wishlist.save();

    res.status(200).json(wishlist);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Remove from wishlist
exports.removeFromWishlist = async (req, res) => {
  try {
    const { productId } = req.params;
    const userId = req.user._id;

    const wishlist = await Wishlist.findOne({ user: userId });
    if (!wishlist) {
      return res.status(404).json({ message: 'Wishlist not found' });
    }

    // Find product index in wishlist
    const productIndex = wishlist.products.findIndex(id => id.toString() === productId);
    if (productIndex === -1) {
      return res.status(404).json({ message: 'Product not found in wishlist' });
    }

    // Remove product from wishlist
    wishlist.products.splice(productIndex, 1);
    await wishlist.save();

    // Populate remaining products for response
    await wishlist.populate('products', 'name images price discountPrice slug');

    res.status(200).json({
      message: 'Product removed from wishlist',
      wishlist
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};