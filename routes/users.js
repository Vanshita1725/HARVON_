const express = require('express');
const router = express.Router();
const { createUser, getAllUsers, getUserById, updateUserRole, deleteUser } = require('../controllers/usersController');
const { protect, admin } = require('../middleware/auth'); // Assume admin middleware

router.post('/', protect, admin, createUser);
router.get('/', protect, admin, getAllUsers);
router.get('/:id', protect, admin, getUserById);
router.put('/:id', protect, admin, updateUserRole);
router.delete('/:id', protect, admin, deleteUser);

module.exports = router;