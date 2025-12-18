const mongoose = require('mongoose');

const subCategorySchema = new mongoose.Schema(
  {
    S_name: {
      type: String,
      required: true,
      trim: true
    },

    S_image: {
      public_id: String,
      url: String
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("SubCategory", subCategorySchema);