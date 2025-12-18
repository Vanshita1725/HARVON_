const Product = require('../models/Product');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');

exports.createProduct = async (req, res) => {
  try {
    const { name, description, price, discountPrice, category, subCategory, brand, images, sizes, colors, totalStock, rating, numReviews, isFeatured, isBestSeller, isNewArrival, isOnSale } = req.body;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const productExists = await Product.findOne({ slug });
    if (productExists) {
      return res.status(400).json({ message: 'Product with this name already exists' });
    }
    const categoryExists = await Category.findById(category);
    if (!categoryExists) {
      return res.status(400).json({ message: 'Invalid category' });
    }
    if (subCategory) {
      const subCategoryExists = await SubCategory.findById(subCategory);
      if (!subCategoryExists) {
        return res.status(400).json({ message: 'Invalid subCategory' });
      }
    }
    const product = await Product.create({
      name, slug, description, price, discountPrice, category, subCategory, brand, images, sizes, colors, totalStock, rating, numReviews, isFeatured, isBestSeller, isNewArrival, isOnSale
    });
    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getAllProducts = async (req, res) => {
  try {
    const { page = 1, limit = 10, sort = '-createdAt' } = req.query;
    const products = await Product.find({ isActive: true })
      .populate('category', 'name slug')
      .populate('subCategory', 'S_name')
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit);
    const total = await Product.countDocuments({ isActive: true });
    res.json({
      products,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getProductBySlug = async (req, res) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug, isActive: true })
      .populate('category', 'name slug')
      .populate('subCategory', 'S_name');
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateProduct = async (req, res) => {
  try {
    const { name, description, price, discountPrice, category, subCategory, brand, images, sizes, colors, totalStock, rating, numReviews, isFeatured, isActive, isNewArrival, isBestSeller, isOnSale } = req.body;
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    if (name) {
      product.name = name;
      product.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }
    if (description !== undefined) product.description = description;
    if (price !== undefined) product.price = price;
    if (discountPrice !== undefined) product.discountPrice = discountPrice;
    if (images) product.images = images;
    if (category) {
      const categoryExists = await Category.findById(category);
      if (!categoryExists) {
        return res.status(400).json({ message: 'Invalid category' });
      }
      product.category = category;
    }
    if (subCategory !== undefined) {
      if (subCategory) {
        const subCategoryExists = await SubCategory.findById(subCategory);
        if (!subCategoryExists) {
          return res.status(400).json({ message: 'Invalid subCategory' });
        }
      }
      product.subCategory = subCategory;
    }
    if (brand !== undefined) product.brand = brand;
    if (sizes) product.sizes = sizes;
    if (colors) product.colors = colors;
    if (totalStock !== undefined) product.totalStock = totalStock;
    if (rating !== undefined) product.rating = rating;
    if (numReviews !== undefined) product.numReviews = numReviews;
    if (isFeatured !== undefined) product.isFeatured = isFeatured;
    if (isActive !== undefined) product.isActive = isActive;
    if (isNewArrival !== undefined) product.isNewArrival = isNewArrival;
    if (isBestSeller !== undefined) product.isBestSeller = isBestSeller;
    if (isOnSale !== undefined) product.isOnSale = isOnSale;
    await product.save();
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    await Product.findByIdAndDelete(req.params.id);
    res.json({ message: 'Product deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.searchProducts = async (req, res) => {
  try {
    const { q, page = 1, limit = 10 } = req.query;
    const products = await Product.find({
      $text: { $search: q },
      isActive: true
    })
      .populate('category', 'name slug')
      .populate('subCategory', 'S_name')
      .limit(limit * 1)
      .skip((page - 1) * limit);
    const total = await Product.countDocuments({
      $text: { $search: q },
      isActive: true
    });
    res.json({
      products,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getProductsByCategory = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const category = await Category.findOne({ slug: req.params.slug });
    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }
    const products = await Product.find({ category: category._id, isActive: true })
      .populate('category', 'name slug')
      .populate('subCategory', 'S_name')
      .limit(limit * 1)
      .skip((page - 1) * limit);
    const total = await Product.countDocuments({ category: category._id, isActive: true });
    res.json({
      products,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getNewArrivals = async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const products = await Product.find({ isActive: true, isNewArrival: true })
      .populate('category', 'name slug')
      .populate('subCategory', 'S_name')
      .sort('-createdAt')
      .limit(limit * 1);
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getBestSellers = async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const products = await Product.find({ isActive: true, isBestSeller: true })
      .populate('category', 'name slug')
      .populate('subCategory', 'S_name')
      .limit(limit * 1);
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getSaleProducts = async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const products = await Product.find({ isActive: true, isOnSale: true, discountPrice: { $exists: true } })
      .populate('category', 'name slug')
      .populate('subCategory', 'S_name')
      .limit(limit * 1);
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};