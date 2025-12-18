const express = require('express');
const router = express.Router();
const {
  createProduct, getAllProducts, getProductBySlug, updateProduct, deleteProduct,
  searchProducts, getProductsByCategory, getNewArrivals, getBestSellers, getSaleProducts
} = require('../controllers/productsController');
const { protect, admin } = require('../middleware/auth');

router.post('/', protect, admin, createProduct);
router.get('/', getAllProducts);
router.get('/search', searchProducts);
router.get('/category/:slug', getProductsByCategory);
router.get('/new-arrivals', getNewArrivals);
router.get('/best-sellers', getBestSellers);
router.get('/sale', getSaleProducts);
router.get('/:slug', getProductBySlug);
router.put('/:id', protect, admin, updateProduct);
router.delete('/:id', protect, admin, deleteProduct);

module.exports = router;