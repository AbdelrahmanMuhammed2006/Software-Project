const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { AppError } = require('./errorHandler');

const uploadDir = path.resolve(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_MIME_EXTS = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'image/gif': ['.gif']
};

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (_err) {
    // Best-effort cleanup for rejected uploads.
  }
}

function resolveSafeUploadPath(filename) {
  if (!filename || typeof filename !== 'string') return null;
  const cleanName = path.basename(filename);
  if (cleanName !== filename || cleanName.includes('..') || cleanName.startsWith('.')) {
    return null;
  }
  const fullPath = path.resolve(uploadDir, cleanName);
  const relative = path.relative(uploadDir, fullPath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }
  return fullPath;
}

/**
 * Verifies actual file signature (magic bytes) matches declared image MIME type.
 */
function validateImageMagicBytes(filePath, mimeType) {
  if (!filePath || !fs.existsSync(filePath)) return false;
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    if (bytesRead < 4) return false;

    if (mimeType === 'image/png') {
      return bytesRead >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }
    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/gif') {
      const hdr = buf.subarray(0, 4).toString('ascii');
      return hdr === 'GIF8';
    }
    if (mimeType === 'image/webp') {
      return bytesRead >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const allowedExts = ALLOWED_MIME_EXTS[file.mimetype] || ['.png'];
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const safeExt = allowedExts.includes(rawExt) ? rawExt : allowedExts[0];
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  }
});

const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const allowedExts = ALLOWED_MIME_EXTS[file.mimetype];
    if (!allowedExts) {
      return cb(new AppError(400, 'Only JPEG, PNG, WEBP, and GIF image files are allowed.'));
    }
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    if (rawExt && !allowedExts.includes(rawExt)) {
      return cb(new AppError(400, 'File extension does not match declared image MIME type.'));
    }
    cb(null, true);
  }
});

module.exports = {
  uploadMiddleware,
  uploadDir,
  safeUnlink,
  resolveSafeUploadPath,
  validateImageMagicBytes
};
