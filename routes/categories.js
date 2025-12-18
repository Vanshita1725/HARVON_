const express = require('express');
const router = express.Router();
const { createCategory, getAllCategories, getCategoryBySlug, updateCategory, deleteCategory } = require('../controllers/categoriesController');
const { protect, admin } = require('../middleware/auth');

router.post('/', protect, admin, createCategory);
router.get('/', getAllCategories);
router.get('/:slug', getCategoryBySlug);
router.put('/:id', protect, admin, updateCategory);
router.delete('/:id', protect, admin, deleteCategory);

module.exports = router;