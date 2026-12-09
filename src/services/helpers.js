const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { sendOtpEmail } = require('./mailer');

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isValidPhone(phone) {
  return typeof phone === 'string' && phone.trim().length >= 7 && phone.trim().length <= 20;
}

function parseCoordinates(raw) {
  if (!raw || typeof raw !== 'object') {
    return { lat: null, lng: null };
  }
  const lat = raw.lat !== undefined && raw.lat !== null && raw.lat !== '' ? Number(raw.lat) : null;
  const lng = raw.lng !== undefined && raw.lng !== null && raw.lng !== '' ? Number(raw.lng) : null;
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
    return { lat, lng };
  }
  return { lat: null, lng: null };
}

function parsePagination(query, defaultLimit = 10, maxLimit = 50) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

async function handleOtpRequest(Model, email) {
  if (!isValidEmail(email)) {
    return { status: 400, body: { message: 'Please provide a valid email address.' } };
  }
  const account = await Model.findOne({ email: email.trim().toLowerCase() });
  if (!account) {
    return { status: 404, body: { message: 'Email address not found for this account type.' } };
  }
  const otp = generateOtp();
  account.resetToken = crypto.createHash('sha256').update(otp).digest('hex');
  account.tokenExpiry = new Date(Date.now() + 15 * 60 * 1000);
  account.otpAttempts = 0;
  await account.save();

  const mailResult = await sendOtpEmail(account.email, account.name, otp);
  if (!mailResult.sent && process.env.NODE_ENV === 'production') {
    account.resetToken = null;
    account.tokenExpiry = null;
    account.otpAttempts = 0;
    await account.save();
    return {
      status: 503,
      body: { message: 'Password reset is temporarily unavailable.' }
    };
  }

  return {
    status: 200,
    body: {
      message: mailResult.sent
        ? 'A 6-digit OTP code has been sent to your email.'
        : 'A 6-digit OTP code has been generated.',
      emailSent: mailResult.sent,
      ...(mailResult.sent || process.env.NODE_ENV === 'production' ? {} : { demoOtp: otp })
    }
  };
}

const MAX_OTP_ATTEMPTS = 5;

async function handleOtpReset(Model, email, otp, newPassword) {
  if (!isValidEmail(email) || !otp || !newPassword || newPassword.length < 8) {
    return {
      status: 400,
      body: { message: 'Valid email, 6-digit OTP, and a password of at least 8 characters are required.' }
    };
  }
  const account = await Model.findOne({
    email: email.trim().toLowerCase()
  });
  if (!account || !account.resetToken || !account.tokenExpiry || account.tokenExpiry <= new Date()) {
    return { status: 400, body: { message: 'Invalid or expired OTP code.' } };
  }
  if ((account.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
    return {
      status: 429,
      body: { message: 'Too many invalid OTP attempts. Please request a new OTP code.' }
    };
  }

  const submittedHash = crypto.createHash('sha256').update(String(otp).trim()).digest('hex');
  const storedBuf = Buffer.from(String(account.resetToken), 'utf8');
  const submittedBuf = Buffer.from(submittedHash, 'utf8');
  const isMatch = storedBuf.length === submittedBuf.length && crypto.timingSafeEqual(storedBuf, submittedBuf);

  if (!isMatch) {
    account.otpAttempts = (account.otpAttempts || 0) + 1;
    if (account.otpAttempts >= MAX_OTP_ATTEMPTS) {
      account.resetToken = null;
      account.tokenExpiry = null;
      await account.save();
      return {
        status: 429,
        body: { message: 'Too many invalid OTP attempts. Please request a new OTP code.' }
      };
    }
    await account.save();
    return { status: 400, body: { message: 'Invalid or expired OTP code.' } };
  }

  account.password = await bcrypt.hash(newPassword, 10);
  account.resetToken = null;
  account.tokenExpiry = null;
  account.otpAttempts = 0;
  await account.save();
  return { status: 200, body: { message: 'Password updated successfully! You can now login.' } };
}

async function updateAccountPassword(Model, id, currentPassword, newPassword) {
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    return { status: 400, body: { message: 'New password must be at least 8 characters.' } };
  }
  const account = await Model.findById(id);
  if (!account) {
    return { status: 404, body: { message: 'Account not found.' } };
  }
  const matched = await bcrypt.compare(currentPassword, account.password);
  if (!matched) {
    return { status: 400, body: { message: 'Current password is not correct.' } };
  }
  account.password = await bcrypt.hash(newPassword, 10);
  await account.save();
  return { status: 200, body: { message: 'Password updated successfully.' } };
}

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone,
    vehicleInfo: user.vehicleInfo || '',
    role: 'user',
    createdAt: user.createdAt
  };
}

function sanitizeMechanic(mech, distanceKm = null) {
  return {
    id: String(mech._id),
    name: mech.name,
    email: mech.email,
    phone: mech.phone,
    location: mech.location,
    coordinates: mech.coordinates || { lat: null, lng: null },
    specialty: mech.specialty || 'General Repair & Roadside',
    categories: Array.isArray(mech.categories)
      ? mech.categories.map((c) =>
          c && typeof c === 'object' && c.name
            ? { id: String(c._id), name: c.name, slug: c.slug }
            : String(c)
        )
      : [],
    status: mech.status,
    isAvailable: Boolean(mech.isAvailable),
    averageRating: Number(mech.averageRating || 0),
    ratingCount: Number(mech.ratingCount || 0),
    completedJobs: Number(mech.completedJobs || 0),
    distanceKm,
    role: 'mechanic',
    createdAt: mech.createdAt
  };
}

module.exports = {
  isValidEmail,
  isValidPhone,
  parseCoordinates,
  parsePagination,
  escapeRegex,
  handleOtpRequest,
  handleOtpReset,
  updateAccountPassword,
  sanitizeUser,
  sanitizeMechanic
};
