const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'Request', required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    mechanicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Mechanic', required: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, enum: ['USD', 'EGP', 'EUR'], default: 'USD' },
    method: { type: String, enum: ['card', 'wallet', 'cash'], default: 'card' },
    status: { type: String, enum: ['Pending', 'Paid', 'Refunded'], default: 'Pending' },
    transactionRef: { type: String, default: null, trim: true },
    notes: { type: String, default: '', trim: true },
    paidAt: { type: Date, default: null }
  },
  { timestamps: true }
);

paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ mechanicId: 1, createdAt: -1 });

module.exports = mongoose.model('Payment', paymentSchema);
