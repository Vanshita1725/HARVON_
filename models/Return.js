const mongoose = require('mongoose');

const returnSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    reason: {
      type: String,
      required: true
    },

    status: {
      type: String,
      enum: [
        "REQUESTED",
        "APPROVED",
        "REJECTED",
        "PICKED_UP",
        "RECEIVED",
        "REFUND_INITIATED",
        "COMPLETED"
      ],
      default: "REQUESTED"
    },

    pickupDate: Date,

    adminNote: String
  },
  { timestamps: true }
);

module.exports = mongoose.model("Return", returnSchema);