const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema(
  {
    senderId: { type: mongoose.Schema.Types.ObjectId, required: true },
    senderRole: { type: String, enum: ['user', 'mechanic'], required: true },
    senderName: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['General', 'Bug Report', 'Suggestion', 'Service Quality'],
      default: 'General'
    },
    message: { type: String, required: true, trim: true }
  },
  { timestamps: true }
);

feedbackSchema.index({ createdAt: -1 });
feedbackSchema.index({ senderRole: 1, createdAt: -1 });

module.exports = mongoose.model('Feedback', feedbackSchema);
