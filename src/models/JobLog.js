const mongoose = require('mongoose');

const jobLogSchema = new mongoose.Schema(
  {
    jobType: {
      type: String,
      enum: ['expire_stale_broadcasts', 'analytics_snapshot', 'notification_dispatch'],
      required: true
    },
    status: { type: String, enum: ['queued', 'completed', 'failed'], default: 'queued' },
    processedCount: { type: Number, default: 0 },
    summary: { type: String, default: '', trim: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    ranAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

jobLogSchema.index({ jobType: 1, createdAt: -1 });

module.exports = mongoose.model('JobLog', jobLogSchema);
