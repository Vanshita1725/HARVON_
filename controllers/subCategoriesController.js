const SubCategory = require('../models/SubCategory');

// Create a new subCategory
exports.createSubCategory = async (req, res) => {
  try {
    const { S_name, S_image } = req.body;

    const subCategory = new SubCategory({
      S_name,
      S_image
    });

    await subCategory.save();
    res.status(201).json(subCategory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get all subCategories
exports.getAllSubCategories = async (req, res) => {
  try {
    const subCategories = await SubCategory.find({ isActive: true });
    res.status(200).json(subCategories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get a single subCategory by ID
exports.getSubCategoryById = async (req, res) => {
  try {
    const subCategory = await SubCategory.findById(req.params.id);
    if (!subCategory) {
      return res.status(404).json({ message: 'SubCategory not found' });
    }
    res.status(200).json(subCategory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Update a subCategory
exports.updateSubCategory = async (req, res) => {
  try {
    const { S_name, S_image } = req.body;

    const subCategory = await SubCategory.findByIdAndUpdate(
      req.params.id,
      { S_name, S_image },
      { new: true }
    );

    if (!subCategory) {
      return res.status(404).json({ message: 'SubCategory not found' });
    }

    res.status(200).json(subCategory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Delete a subCategory (soft delete)
exports.deleteSubCategory = async (req, res) => {
  try {
    const subCategory = await SubCategory.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );

    if (!subCategory) {
      return res.status(404).json({ message: 'SubCategory not found' });
    }

    res.status(200).json({ message: 'SubCategory deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};