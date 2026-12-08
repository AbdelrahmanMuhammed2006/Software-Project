const mongoose = require('mongoose');

const requestSchema = new mongoose.Schema(
  {
    requestType: { type: String, enum: ['broadcast', 'direct'], default: 'broadcast' },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    mechanicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic', default: null },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceCategory', default: null },
    targetMechanicIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic' }],
    declinedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic' }],
    attachments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' }],
    issueDescription: { type: String, required: true, trim: true },
    vehicleInfo: { type: String, default: '', trim: true },
    urgency: { type: String, enum: ['Normal', 'High', 'Emergency'], default: 'Normal' },
    location: { type: String, required: true, trim: true },
    coordinates: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null }
    },
    radiusKm: { type: Number, default: 25 },
    estimatedCost: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['Pending', 'Accepted', 'In Progress', 'Completed', 'Cancelled', 'Declined'],
      default: 'Pending'
    },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    review: { type: String, default: '', trim: true },
    acceptedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 2 * 60 * 60 * 1000) }
  },
  { timestamps: true }
);

requestSchema.index({ requestType: 1, status: 1, mechanicId: 1 });
requestSchema.index({ userId: 1, createdAt: -1 });
requestSchema.index({ mechanicId: 1, createdAt: -1 });
requestSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.model('Request', requestSchema);
