const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    amount: {
      type: Number,
      required: true
    },

    method: {
      type: String,
      enum: ["PHONEPE", "COD"],
      required: true
    },

    status: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED"],
      default: "PENDING"
    },

    merchantId: String,
    merchantTransactionId: String,
    transactionId: String,
    paymentState: String,
    responseCode: String
  },
  { timestamps: true }
);

module.exports = mongoose.model("Payment", paymentSchema);