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

module.exports = mongoose.model('Feedback', feedbackSchema);
