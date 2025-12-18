const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    orderItems: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product"
        },

        name: String,
        image: String,

        price: Number,
        size: String,
        color: String,
        quantity: Number
      }
    ],

    shippingAddress: {
      name: String,
      phone: String,
      addressLine1: String,
      addressLine2: String,
      city: String,
      state: String,
      pincode: String,
      country: String
    },

    paymentMethod: {
      type: String,
      enum: ["COD", "PHONEPE"],
      required: true
    },

    paymentInfo: {
      merchantTransactionId: String,
      transactionId: String,
      status: {
        type: String,
        enum: ["pending", "paid", "failed"],
        default: "pending"
      }
    },

    itemsPrice: Number,
    taxPrice: Number,
    shippingPrice: Number,
    discount: Number,
    totalPrice: Number,

    coupon: {
      code: String,
      discount: Number
    },

    orderStatus: {
      type: String,
      enum: [
        "PLACED",
        "CONFIRMED",
        "SHIPPED",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED",
        "RETURN_REQUESTED",
        "RETURNED",
        "REFUNDED"
      ],
      default: "PLACED"
    },

    deliveredAt: Date
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);