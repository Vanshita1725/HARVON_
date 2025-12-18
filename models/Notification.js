const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    title: {
      type: String,
      required: true
    },

    message: {
      type: String,
      required: true
    },

    type: {
      type: String,
      enum: [
        "ORDER",
        "PAYMENT",
        "DELIVERY",
        "REFUND",
        "COUPON",
        "SYSTEM"
      ],
      default: "SYSTEM"
    },

    isRead: {
      type: Boolean,
      default: false
    },

    metadata: {
      orderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order"
      },
      paymentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Payment"
      }
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Notification", notificationSchema);