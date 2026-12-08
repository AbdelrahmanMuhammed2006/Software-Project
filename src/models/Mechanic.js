const mongoose = require('mongoose');

const mechanicSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    location: { type: String, required: true, trim: true },
    coordinates: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null }
    },
    specialty: { type: String, default: 'General Repair & Roadside', trim: true },
    categories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ServiceCategory' }],
    status: { type: String, enum: ['Pending', 'Allowed', 'Blocked'], default: 'Pending' },
    isAvailable: { type: Boolean, default: true },
    averageRating: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    completedJobs: { type: Number, default: 0 },
    resetToken: { type: String, default: null },
    tokenExpiry: { type: Date, default: null },
    otpAttempts: { type: Number, default: 0 }
  },
  { timestamps: true }
);

mechanicSchema.index({ status: 1, isAvailable: 1 });
mechanicSchema.index({ categories: 1 });

module.exports = mongoose.model('Mechanic', mechanicSchema);
