const express = require('express');
const router = express.Router();
const {
  createCoupon,
  getAllCoupons,
  getActiveCoupons,
  applyCoupon,
  updateCoupon,
  deleteCoupon
} = require('../controllers/couponController');
const { protect, admin } = require('../middleware/auth');

// Admin routes
router.post('/', protect, admin, createCoupon);
router.get('/', protect, admin, getAllCoupons);
router.put('/:id', protect, admin, updateCoupon);
router.delete('/:id', protect, admin, deleteCoupon);

// Public routes
router.get('/active', getActiveCoupons);
router.post('/apply', protect, applyCoupon);

module.exports = router;