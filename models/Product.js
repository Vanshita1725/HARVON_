const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true
    },

    description: {
      type: String,
      required: true
    },

    price: {
      type: Number,
      required: true
    },

    discountPrice: {
      type: Number
    },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true
    },

    subCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SubCategory"
    },

    brand: {
      type: String
    },

    images: [
      {
        public_id: String,
        url: String
      }
    ],

    sizes: [
      {
        size: String,          // S, M, L, XL
        stock: Number
      }
    ],

    colors: [String],

    totalStock: {
      type: Number,
      default: 0
    },

    rating: {
      type: Number,
      default: 0
    },

    numReviews: {
      type: Number,
      default: 0
    },

    isFeatured: {
      type: Boolean,
      default: false
    },

    isBestSeller: {
      type: Boolean,
      default: false
    },

    isNewArrival: {
      type: Boolean,
      default: true
    },

    isOnSale: {
      type: Boolean,
      default: false
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

// Index for search
productSchema.index({ name: 'text', description: 'text' });

module.exports = mongoose.model("Product", productSchema);