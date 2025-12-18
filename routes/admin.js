const express = require('express');
const router = express.Router();
const {
  getStats,
  getSalesReport,
  getProductsCount,
  getOrdersCount,
  getUsersCount
} = require('../controllers/adminController');
const { protect, admin } = require('../middleware/auth');

// All admin routes require admin authentication
router.use(protect);
router.use(admin);

router.get('/stats', getStats);
router.get('/sales', getSalesReport);
router.get('/products-count', getProductsCount);
router.get('/orders-count', getOrdersCount);
router.get('/users-count', getUsersCount);

module.exports = router;