const express = require('express');
const router = express.Router();
const {
  createPhonePeOrder,
  phonePeCallback,
  checkPaymentStatus,
  getPaymentStatus,
  getAllPayments,
  getPaymentDetails
} = require('../controllers/paymentController');
const { protect, admin } = require('../middleware/auth');

// User routes (protected)
router.post('/create-order', protect, createPhonePeOrder);
router.post('/phonepe/callback', phonePeCallback); // Public callback endpoint
router.get('/status/:merchantTransactionId', protect, checkPaymentStatus);
router.get('/:orderId/status', protect, getPaymentStatus);

// Admin routes (admin protected)
router.get('/admin/payments', protect, admin, getAllPayments);
router.get('/admin/payments/:id', protect, admin, getPaymentDetails);

module.exports = router;