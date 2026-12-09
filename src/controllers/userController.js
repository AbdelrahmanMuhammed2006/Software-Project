const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const Request = require('../models/Request');
const Attachment = require('../models/Attachment');
const ServiceCategory = require('../models/ServiceCategory');
const Payment = require('../models/Payment');
const Feedback = require('../models/Feedback');
const {
  issueAuthTokens,
  rotateRefreshToken,
  revokeRefreshToken
} = require('../middleware/auth');
const { matchNearbyMechanics, haversineKm, hasValidCoords } = require('../services/geo');
const realtime = require('../services/realtime');
const {
  isValidEmail,
  isValidPhone,
  parseCoordinates,
  parsePagination,
  handleOtpRequest,
  handleOtpReset,
  updateAccountPassword,
  sanitizeUser,
  sanitizeMechanic
} = require('../services/helpers');

async function register(req, res) {
  try {
    const { name, email, phone, password, vehicleInfo } = req.body;
    if (!name || !isValidEmail(email) || !isValidPhone(phone) || !password || password.length < 8) {
      return res.status(400).json({
        message: 'Name, valid email, phone number, and password (8+ chars) are required.'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { phone: normalizedPhone }]
    });
    if (existing) {
      return res.status(409).json({ message: 'Email or phone number is already registered.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      password: hashedPassword,
      vehicleInfo: typeof vehicleInfo === 'string' ? vehicleInfo.trim() : ''
    });

    const tokens = await issueAuthTokens(user._id, 'user', user.name);
    realtime.emitToAdmins('admin:refresh', { type: 'user_registered' });
    return res.status(201).json({
      message: 'Registration successful.',
      token: tokens.token,
      refreshToken: tokens.refreshToken,
      user: sanitizeUser(user)
    });
  } catch (err) {
    return res.status(500).json({ message: 'Registration failed.' });
  }
}

async function login(req, res) {
  try {
    const { ident, password } = req.body;
    if (typeof ident !== 'string' || typeof password !== 'string' || !ident.trim() || !password) {
      return res.status(400).json({ message: 'Email/phone and password are required.' });
    }
    const cleanIdent = String(ident).trim();
    const user = await User.findOne({
      $or: [{ email: cleanIdent.toLowerCase() }, { phone: cleanIdent }]
    });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }
    const tokens = await issueAuthTokens(user._id, 'user', user.name);
    return res.json({
      token: tokens.token,
      refreshToken: tokens.refreshToken,
      user: sanitizeUser(user)
    });
  } catch (err) {
    return res.status(500).json({ message: 'Login failed.' });
  }
}

async function refreshSession(req, res) {
  try {
    const rotated = await rotateRefreshToken(req.body.refreshToken, 'user');
    if (!rotated) {
      return res.status(401).json({ message: 'Invalid or expired refresh token.' });
    }
    return res.json({ token: rotated.token, refreshToken: rotated.refreshToken });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to refresh session.' });
  }
}

async function logout(req, res) {
  try {
    await revokeRefreshToken(req.body && req.body.refreshToken);
    return res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    return res.status(500).json({ message: 'Logout failed.' });
  }
}

async function forgotPassword(req, res) {
  try {
    const result = await handleOtpRequest(User, req.body.email);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to process password reset request.' });
  }
}

async function resetPassword(req, res) {
  try {
    const { email, otp, newPassword } = req.body;
    const result = await handleOtpReset(User, email, otp, newPassword);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to reset password.' });
  }
}

async function getProfile(req, res) {
  try {
    const user = await User.findById(req.auth.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load profile.' });
  }
}

async function updateProfile(req, res) {
  try {
    const { name, phone, vehicleInfo } = req.body;
    if (!name || !isValidPhone(phone)) {
      return res.status(400).json({ message: 'Valid name and phone number are required.' });
    }
    const cleanPhone = phone.trim();
    const duplicate = await User.findOne({ phone: cleanPhone, _id: { $ne: req.auth.id } });
    if (duplicate) {
      return res.status(409).json({ message: 'Phone number already in use by another account.' });
    }
    const updated = await User.findByIdAndUpdate(
      req.auth.id,
      {
        $set: {
          name: name.trim(),
          phone: cleanPhone,
          vehicleInfo: typeof vehicleInfo === 'string' ? vehicleInfo.trim() : ''
        }
      },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'User not found.' });
    return res.json({ message: 'Profile updated successfully.', user: sanitizeUser(updated) });
  } catch (err) {
    return res.status(500).json({ message: 'Could not update profile.' });
  }
}

async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    const result = await updateAccountPassword(User, req.auth.id, currentPassword, newPassword);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(500).json({ message: 'Could not change password.' });
  }
}

async function getAvailableMechanics(req, res) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const categoryId =
      req.query.categoryId && mongoose.Types.ObjectId.isValid(req.query.categoryId)
        ? req.query.categoryId
        : null;
    const rawSort = req.query.sortBy !== undefined ? req.query.sortBy : req.query.sort;
    const sortBy = typeof rawSort === 'string' && rawSort.trim() ? rawSort.trim() : 'rating';
    if (!['rating', 'jobs', 'distance'].includes(sortBy)) {
      return res.status(400).json({ message: 'Invalid sortBy parameter. Use rating, jobs, or distance.' });
    }
    const { page, limit, skip } = parsePagination(req.query, 12, 50);

    const lat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
    const lng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
    const userCoords = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;

    const dbFilter = { status: 'Allowed', isAvailable: true };
    if (categoryId) {
      dbFilter.categories = categoryId;
    }

    const mechanics = await Mechanic.find(dbFilter)
      .populate('categories', 'name slug')
      .sort({ averageRating: -1, completedJobs: -1, createdAt: -1 })
      .lean();

    const filtered = mechanics
      .map((m) => {
        let distanceKm = null;
        if (userCoords && hasValidCoords(m.coordinates)) {
          distanceKm = haversineKm(userCoords.lat, userCoords.lng, m.coordinates.lat, m.coordinates.lng);
        }
        return sanitizeMechanic(m, distanceKm);
      })
      .filter((m) => {
        if (!search) return true;
        return (
          m.name.toLowerCase().includes(search) ||
          m.location.toLowerCase().includes(search) ||
          m.specialty.toLowerCase().includes(search)
        );
      });

    filtered.sort((a, b) => {
      if (sortBy === 'jobs') {
        return b.completedJobs - a.completedJobs || b.averageRating - a.averageRating;
      }
      if (sortBy === 'distance') {
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
      }
      return b.averageRating - a.averageRating || b.completedJobs - a.completedJobs;
    });

    const total = filtered.length;
    const paged = filtered.slice(skip, skip + limit);

    return res.json({
      mechanics: paged,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load mechanics.' });
  }
}

async function resolveOwnedAttachments(rawAttachmentIds, userId) {
  if (rawAttachmentIds === undefined || rawAttachmentIds === null) {
    return { attachmentIds: [] };
  }
  if (!Array.isArray(rawAttachmentIds)) {
    return { errorStatus: 400, errorMessage: 'attachmentIds must be an array.' };
  }
  if (rawAttachmentIds.length === 0) {
    return { attachmentIds: [] };
  }
  const uniqueIds = [...new Set(rawAttachmentIds.map((id) => String(id).trim()).filter(Boolean))];
  if (uniqueIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    return { errorStatus: 400, errorMessage: 'One or more attachment IDs are invalid.' };
  }
  const owned = await Attachment.find({
    _id: { $in: uniqueIds },
    uploadedById: userId,
    uploadedByRole: 'user',
    requestId: null
  })
    .select('_id')
    .lean();
  if (owned.length !== uniqueIds.length) {
    return {
      errorStatus: 403,
      errorMessage: 'Attachments must belong to you and not already be attached to another request.'
    };
  }
  return { attachmentIds: owned.map((a) => a._id) };
}

async function createBroadcastRequest(req, res) {
  try {
    const {
      location,
      issueDescription,
      vehicleInfo,
      urgency,
      coordinates,
      radiusKm,
      categoryId,
      attachmentIds
    } = req.body;

    if (!location || !location.trim() || !issueDescription || !issueDescription.trim()) {
      return res.status(400).json({ message: 'Location and issue description are required.' });
    }

    let validCatId = null;
    if (categoryId) {
      if (!mongoose.Types.ObjectId.isValid(categoryId)) {
        return res.status(400).json({ message: 'Invalid service category ID.' });
      }
      const cat = await ServiceCategory.findOne({ _id: categoryId, isActive: true }).select('_id').lean();
      if (!cat) {
        return res.status(404).json({ message: 'Selected service category was not found.' });
      }
      validCatId = cat._id;
    }

    const attCheck = await resolveOwnedAttachments(attachmentIds, req.auth.id);
    if (attCheck.errorStatus) {
      return res.status(attCheck.errorStatus).json({ message: attCheck.errorMessage });
    }
    const validAttachments = attCheck.attachmentIds;

    const parsedCoords = parseCoordinates(coordinates);
    const radius = Number(radiusKm) > 0 ? Number(radiusKm) : 25;

    const onlineFilter = { status: 'Allowed', isAvailable: true };
    if (validCatId) {
      onlineFilter.categories = validCatId;
    }
    const onlineMechanics = await Mechanic.find(onlineFilter).lean();
    const { scope, matches } = matchNearbyMechanics(onlineMechanics, location.trim(), parsedCoords, radius);
    const targetIds = [...new Set(matches.map((item) => String(item.mechanic._id)))];

    const request = await Request.create({
      requestType: 'broadcast',
      userId: req.auth.id,
      mechanicId: null,
      categoryId: validCatId,
      targetMechanicIds: targetIds,
      declinedBy: [],
      attachments: validAttachments,
      issueDescription: issueDescription.trim(),
      vehicleInfo: typeof vehicleInfo === 'string' ? vehicleInfo.trim() : '',
      urgency: ['Normal', 'High', 'Emergency'].includes(urgency) ? urgency : 'Normal',
      location: location.trim(),
      coordinates: parsedCoords,
      radiusKm: radius,
      status: 'Pending'
    });

    if (validAttachments.length > 0) {
      await Attachment.updateMany(
        { _id: { $in: validAttachments } },
        { $set: { requestId: request._id } }
      );
    }

    const user = await User.findById(req.auth.id).lean();
    const payload = {
      requestId: String(request._id),
      requestType: 'broadcast',
      location: request.location,
      urgency: request.urgency,
      issueDescription: request.issueDescription,
      userName: user ? user.name : 'Vehicle Owner'
    };

    if (targetIds.length > 0) {
      realtime.emitToMechanics(targetIds, 'broadcast:new', payload);
    }
    realtime.emitToAdmins('admin:refresh', { type: 'broadcast_created', requestId: String(request._id) });

    return res.status(201).json({
      message:
        targetIds.length > 0
          ? `Broadcast sent to ${targetIds.length} nearby online mechanic(s). First to accept will handle your request.`
          : 'Broadcast created. No nearby eligible mechanics matched right now.',
      notifiedCount: targetIds.length,
      matchedScope: scope,
      request
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create broadcast request.' });
  }
}

async function createDirectRequest(req, res) {
  try {
    const {
      mechanicId,
      location,
      issueDescription,
      vehicleInfo,
      urgency,
      coordinates,
      categoryId,
      attachmentIds
    } = req.body;

    if (!mechanicId || !mongoose.Types.ObjectId.isValid(mechanicId)) {
      return res.status(400).json({ message: 'Valid mechanic selection is required.' });
    }
    if (!location || !location.trim() || !issueDescription || !issueDescription.trim()) {
      return res.status(400).json({ message: 'Location and issue description are required.' });
    }

    let validCatId = null;
    if (categoryId) {
      if (!mongoose.Types.ObjectId.isValid(categoryId)) {
        return res.status(400).json({ message: 'Invalid service category ID.' });
      }
      const cat = await ServiceCategory.findOne({ _id: categoryId, isActive: true }).select('_id').lean();
      if (!cat) {
        return res.status(404).json({ message: 'Selected service category was not found.' });
      }
      validCatId = cat._id;
    }

    const attCheck = await resolveOwnedAttachments(attachmentIds, req.auth.id);
    if (attCheck.errorStatus) {
      return res.status(attCheck.errorStatus).json({ message: attCheck.errorMessage });
    }
    const validAttachments = attCheck.attachmentIds;

    const mechanic = await Mechanic.findOne({
      _id: mechanicId,
      status: 'Allowed',
      isAvailable: true
    });
    if (!mechanic) {
      return res.status(404).json({ message: 'Selected mechanic is no longer online or available.' });
    }

    const parsedCoords = parseCoordinates(coordinates);

    const request = await Request.create({
      requestType: 'direct',
      userId: req.auth.id,
      mechanicId: mechanic._id,
      categoryId: validCatId,
      targetMechanicIds: [mechanic._id],
      declinedBy: [],
      attachments: validAttachments,
      issueDescription: issueDescription.trim(),
      vehicleInfo: typeof vehicleInfo === 'string' ? vehicleInfo.trim() : '',
      urgency: ['Normal', 'High', 'Emergency'].includes(urgency) ? urgency : 'Normal',
      location: location.trim(),
      coordinates: parsedCoords,
      status: 'Pending'
    });

    if (validAttachments.length > 0) {
      await Attachment.updateMany(
        { _id: { $in: validAttachments } },
        { $set: { requestId: request._id } }
      );
    }

    realtime.emitToMechanic(mechanic._id, 'direct:new', {
      requestId: String(request._id),
      location: request.location,
      urgency: request.urgency
    });
    realtime.emitToAdmins('admin:refresh', { type: 'direct_created', requestId: String(request._id) });

    return res.status(201).json({
      message: `Direct request sent to ${mechanic.name}.`,
      request
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create direct request.' });
  }
}

async function getMyRequests(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const filter = { userId: req.auth.id };
    if (
      req.query.status &&
      ['Pending', 'Accepted', 'In Progress', 'Completed', 'Cancelled', 'Declined'].includes(req.query.status)
    ) {
      filter.status = req.query.status;
    }
    if (req.query.type && ['broadcast', 'direct'].includes(req.query.type)) {
      filter.requestType = req.query.type;
    }

    const [requests, total] = await Promise.all([
      Request.find(filter)
        .populate('mechanicId', 'name phone location specialty averageRating')
        .populate('categoryId', 'name icon')
        .populate('attachments', 'url originalName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Request.countDocuments(filter)
    ]);

    const requestIds = requests.map((r) => r._id);
    const payments = await Payment.find({ requestId: { $in: requestIds } }).lean();
    const paymentByReq = new Map(payments.map((p) => [String(p.requestId), p]));

    const formatted = requests.map((r) => {
      const p = paymentByReq.get(String(r._id));
      return {
        id: String(r._id),
        requestType: r.requestType,
        issueDescription: r.issueDescription,
        vehicleInfo: r.vehicleInfo || '',
        urgency: r.urgency,
        location: r.location,
        status: r.status,
        rating: r.rating || 0,
        review: r.review || '',
        notifiedCount: Array.isArray(r.targetMechanicIds) ? r.targetMechanicIds.length : 0,
        category: r.categoryId ? { id: String(r.categoryId._id), name: r.categoryId.name } : null,
        attachments: Array.isArray(r.attachments)
          ? r.attachments.map((a) => ({ id: String(a._id), url: a.url, originalName: a.originalName }))
          : [],
        payment: p
          ? {
              id: String(p._id),
              amount: p.amount,
              currency: p.currency,
              status: p.status,
              transactionRef: p.transactionRef
            }
          : null,
        mechanic: r.mechanicId
          ? {
              id: String(r.mechanicId._id),
              name: r.mechanicId.name,
              phone: r.mechanicId.phone,
              location: r.mechanicId.location,
              specialty: r.mechanicId.specialty,
              averageRating: r.mechanicId.averageRating || 0
            }
          : null,
        acceptedAt: r.acceptedAt,
        completedAt: r.completedAt,
        createdAt: r.createdAt
      };
    });

    return res.json({
      requests: formatted,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load your requests.' });
  }
}

async function cancelRequest(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }
    const updated = await Request.findOneAndUpdate(
      { _id: id, userId: req.auth.id, status: 'Pending' },
      { $set: { status: 'Cancelled' } },
      { new: true }
    );
    if (!updated) {
      return res.status(409).json({
        message: 'Request cannot be cancelled because it was already accepted or completed.'
      });
    }

    if (updated.requestType === 'broadcast') {
      if (Array.isArray(updated.targetMechanicIds) && updated.targetMechanicIds.length > 0) {
        realtime.emitToMechanics(updated.targetMechanicIds, 'broadcast:removed', {
          requestId: String(updated._id),
          reason: 'cancelled'
        });
      }
    } else if (updated.mechanicId) {
      realtime.emitToMechanic(updated.mechanicId, 'request:updated', {
        requestId: String(updated._id),
        status: 'Cancelled'
      });
    }
    realtime.emitToAdmins('admin:refresh', { type: 'request_cancelled', requestId: String(updated._id) });

    return res.json({ message: 'Request cancelled successfully.', request: updated });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to cancel request.' });
  }
}

async function rateRequest(req, res) {
  try {
    const { id } = req.params;
    const rating = Number(req.body.rating);
    const review = typeof req.body.review === 'string' ? req.body.review.trim() : '';

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be an integer between 1 and 5.' });
    }

    const updated = await Request.findOneAndUpdate(
      { _id: id, userId: req.auth.id, status: 'Completed', rating: 0 },
      { $set: { rating, review } },
      { new: true }
    );
    if (!updated) {
      return res.status(400).json({
        message: 'Only completed, unrated requests can be rated.'
      });
    }

    if (updated.mechanicId) {
      const stats = await Request.aggregate([
        { $match: { mechanicId: updated.mechanicId, status: 'Completed', rating: { $gt: 0 } } },
        {
          $group: {
            _id: '$mechanicId',
            avgRating: { $avg: '$rating' },
            count: { $sum: 1 }
          }
        }
      ]);
      if (stats.length > 0) {
        await Mechanic.findByIdAndUpdate(updated.mechanicId, {
          $set: {
            averageRating: Math.round(stats[0].avgRating * 10) / 10,
            ratingCount: stats[0].count
          }
        });
      }
      realtime.emitToMechanic(updated.mechanicId, 'request:updated', {
        requestId: String(updated._id),
        rating
      });
    }

    return res.json({ message: 'Thank you for rating the mechanic!', request: updated });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to submit rating.' });
  }
}

async function submitFeedback(req, res) {
  try {
    const { message, category } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ message: 'Feedback message is required.' });
    }
    const user = await User.findById(req.auth.id).lean();
    const validCategories = ['General', 'Bug Report', 'Suggestion', 'Service Quality'];
    const feedback = await Feedback.create({
      senderId: req.auth.id,
      senderRole: 'user',
      senderName: user ? user.name : req.auth.name,
      category: validCategories.includes(category) ? category : 'General',
      message: message.trim()
    });
    realtime.emitToAdmins('admin:refresh', { type: 'feedback_added' });
    return res.status(201).json({ message: 'Thank you! Your feedback has been submitted.', feedback });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to submit feedback.' });
  }
}

module.exports = {
  register,
  login,
  refreshSession,
  logout,
  forgotPassword,
  resetPassword,
  getProfile,
  updateProfile,
  changePassword,
  getAvailableMechanics,
  createBroadcastRequest,
  createDirectRequest,
  getMyRequests,
  cancelRequest,
  rateRequest,
  submitFeedback
};
