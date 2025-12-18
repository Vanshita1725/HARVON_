const express = require('express');
const router = express.Router();
const {
  requestReturn,
  getUserReturns,
  getReturnDetails,
  getAllReturns,
  approveReturn,
  rejectReturn,
  initiateRefund,
  getRefundStatus
} = require('../controllers/returnController');
const { protect, admin } = require('../middleware/auth');

// User routes (protected)
router.post('/:orderId', protect, requestReturn);
router.get('/', protect, getUserReturns);
router.get('/:id', protect, getReturnDetails);

// Refund routes (protected)
router.post('/refunds/:orderId', protect, initiateRefund);
router.get('/refunds/:orderId', protect, getRefundStatus);

// Admin routes (admin protected)
router.get('/admin/returns', protect, admin, getAllReturns);
router.put('/admin/returns/:id/approve', protect, admin, approveReturn);
router.put('/admin/returns/:id/reject', protect, admin, rejectReturn);

module.exports = router;