const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'Request', default: null },
    uploadedById: { type: mongoose.Schema.Types.ObjectId, required: true },
    uploadedByRole: { type: String, enum: ['user', 'mechanic'], required: true },
    originalName: { type: String, required: true, trim: true },
    filename: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 0 },
    url: { type: String, required: true, trim: true }
  },
  { timestamps: true }
);

attachmentSchema.index({ requestId: 1, createdAt: -1 });

module.exports = mongoose.model('Attachment', attachmentSchema);
