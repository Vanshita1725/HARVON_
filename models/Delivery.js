const mongoose = require('mongoose');

const deliverySchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true
    },

    trackingId: {
      type: String
    },

    courierPartner: {
      type: String
    },

    status: {
      type: String,
      enum: [
        "PENDING",
        "SHIPPED",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED",
        "RETURNED"
      ],
      default: "PENDING"
    },

    estimatedDelivery: Date,

    shippedAt: Date,
    deliveredAt: Date,

    updates: [
      {
        status: String,
        message: String,
        updatedAt: {
          type: Date,
          default: Date.now
        }
      }
    ]
  },
  { timestamps: true }
);

module.exports = mongoose.model("Delivery", deliverySchema);