const mongoose = require('mongoose');

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    },

    items: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true
        },

        name: String,        // snapshot
        price: Number,
        image: String,

        size: {
          type: String,
          required: true
        },

        color: String,

        quantity: {
          type: Number,
          required: true,
          min: 1
        },

        stock: Number
      }
    ],

    subtotal: {
      type: Number,
      default: 0
    },

    discount: {
      type: Number,
      default: 0
    },

    coupon: {
      code: String,
      amount: Number
    },

    total: {
      type: Number,
      default: 0
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Cart", cartSchema);