const express = require('express');
const router = express.Router();
const {
  placeOrder,
  getUserOrders,
  getOrderDetails,
  cancelOrder,
  getAllOrders,
  updateOrderStatus,
  deleteOrder
} = require('../controllers/orderController');
const { protect, admin } = require('../middleware/auth');

// User routes (require authentication)
router.use(protect);
router.post('/', placeOrder);
router.get('/', getUserOrders);
router.get('/:id', getOrderDetails);
router.put('/:id/cancel', cancelOrder);

// Admin routes (require admin authentication)
router.get('/admin/orders', admin, getAllOrders);
router.put('/admin/orders/:id', admin, updateOrderStatus);
router.delete('/admin/orders/:id', admin, deleteOrder);

module.exports = router;