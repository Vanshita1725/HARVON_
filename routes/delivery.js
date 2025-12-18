const express = require('express');
const router = express.Router();
const {
  createDelivery,
  markShipped,
  markOutForDelivery,
  markDelivered,
  returnOrder,
  trackDelivery,
  cancelDelivery
} = require('../controllers/deliveryController');
const { protect, admin } = require('../middleware/auth');

// User route (protected)
router.get('/:orderId', protect, trackDelivery);

// Admin routes (admin protected)
router.post('/', protect, admin, createDelivery);
router.put('/:orderId/ship', protect, admin, markShipped);
router.put('/:orderId/out', protect, admin, markOutForDelivery);
router.put('/:orderId/deliver', protect, admin, markDelivered);
router.put('/:orderId/return', protect, admin, returnOrder);
router.put('/:orderId/cancel', protect, admin, cancelDelivery);

module.exports = router;