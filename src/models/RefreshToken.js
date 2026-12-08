const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema(
  {
    tokenId: { type: String, required: true, unique: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
    role: { type: String, enum: ['user', 'mechanic', 'admin'], required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedByTokenId: { type: String, default: null }
  },
  { timestamps: true }
);

refreshTokenSchema.index({ subjectId: 1, role: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);
