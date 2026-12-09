const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Mechanic = require('../models/Mechanic');
const Request = require('../models/Request');
const Payment = require('../models/Payment');
const Feedback = require('../models/Feedback');
const {
  issueAuthTokens,
  rotateRefreshToken,
  revokeRefreshToken
} = require('../middleware/auth');
const { haversineKm, hasValidCoords, locationsOverlap } = require('../services/geo');
const realtime = require('../services/realtime');
const {
  isValidEmail,
  isValidPhone,
  parseCoordinates,
  parsePagination,
  handleOtpRequest,
  handleOtpReset,
  updateAccountPassword,
  sanitizeMechanic
} = require('../services/helpers');

async function register(req, res) {
  try {
    const { name, email, phone, password, location, specialty, coordinates, categoryIds } = req.body;
    if (
      !name ||
      !isValidEmail(email) ||
      !isValidPhone(phone) ||
      !password ||
      password.length < 8 ||
      !location ||
      !location.trim()
    ) {
      return res.status(400).json({
        message: 'Name, valid email, phone, workshop location, and password (8+ chars) are required.'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    const existing = await Mechanic.findOne({
      $or: [{ email: normalizedEmail }, { phone: normalizedPhone }]
    });
    if (existing) {
      return res.status(409).json({ message: 'Email or phone number is already registered.' });
    }

    const validCategories = Array.isArray(categoryIds)
      ? categoryIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];

    const hashedPassword = await bcrypt.hash(password, 10);
    const mechanic = await Mechanic.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      password: hashedPassword,
      location: location.trim(),
      specialty: typeof specialty === 'string' && specialty.trim() ? specialty.trim() : 'General Repair & Roadside',
      categories: validCategories,
      coordinates: parseCoordinates(coordinates),
      status: 'Pending',
      isAvailable: true
    });

    realtime.emitToAdmins('admin:refresh', { type: 'mechanic_registered' });
    return res.status(201).json({
      message: 'Mechanic registration submitted! Your account awaits administrator approval.',
      mechanic: sanitizeMechanic(mechanic)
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
    const mechanic = await Mechanic.findOne({
      $or: [{ email: cleanIdent.toLowerCase() }, { phone: cleanIdent }]
    }).populate('categories', 'name slug');
    if (!mechanic) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }
    const valid = await bcrypt.compare(password, mechanic.password);
    if (!valid) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }
    if (mechanic.status === 'Pending') {
      return res.status(403).json({ message: 'Your mechanic account is pending admin approval.' });
    }
    if (mechanic.status === 'Blocked') {
      return res.status(403).json({ message: 'Your mechanic account has been blocked by the administrator.' });
    }
    const tokens = await issueAuthTokens(mechanic._id, 'mechanic', mechanic.name);
    return res.json({
      token: tokens.token,
      refreshToken: tokens.refreshToken,
      mechanic: sanitizeMechanic(mechanic)
    });
  } catch (err) {
    return res.status(500).json({ message: 'Login failed.' });
  }
}

async function refreshSession(req, res) {
  try {
    const rotated = await rotateRefreshToken(req.body.refreshToken, 'mechanic');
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
    const result = await handleOtpRequest(Mechanic, req.body.email);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to process password reset request.' });
  }
}

async function resetPassword(req, res) {
  try {
    const { email, otp, newPassword } = req.body;
    const result = await handleOtpReset(Mechanic, email, otp, newPassword);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to reset password.' });
  }
}

async function getProfile(req, res) {
  try {
    const mechanic = await Mechanic.findById(req.auth.id).populate('categories', 'name slug');
    if (!mechanic) return res.status(404).json({ message: 'Mechanic not found.' });
    return res.json({ mechanic: sanitizeMechanic(mechanic) });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load profile.' });
  }
}

async function updateProfile(req, res) {
  try {
    const { name, phone, location, specialty, coordinates, categoryIds } = req.body;
    if (!name || !isValidPhone(phone) || !location || !location.trim()) {
      return res.status(400).json({ message: 'Name, valid phone, and workshop location are required.' });
    }
    const cleanPhone = phone.trim();
    const duplicate = await Mechanic.findOne({ phone: cleanPhone, _id: { $ne: req.auth.id } });
    if (duplicate) {
      return res.status(409).json({ message: 'Phone number already in use by another mechanic.' });
    }
    const updateData = {
      name: name.trim(),
      phone: cleanPhone,
      location: location.trim(),
      specialty: typeof specialty === 'string' && specialty.trim() ? specialty.trim() : 'General Repair & Roadside'
    };
    if (coordinates !== undefined) {
      updateData.coordinates = parseCoordinates(coordinates);
    }
    if (Array.isArray(categoryIds)) {
      updateData.categories = categoryIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    }
    const updated = await Mechanic.findByIdAndUpdate(req.auth.id, { $set: updateData }, { new: true }).populate(
      'categories',
      'name slug'
    );
    if (!updated) return res.status(404).json({ message: 'Mechanic not found.' });
    realtime.emitToAllUsers('user:mechanics_updated', { mechanicId: String(updated._id) });
    return res.json({ message: 'Profile updated successfully.', mechanic: sanitizeMechanic(updated) });
  } catch (err) {
    return res.status(500).json({ message: 'Could not update profile.' });
  }
}

async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    const result = await updateAccountPassword(Mechanic, req.auth.id, currentPassword, newPassword);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(500).json({ message: 'Could not change password.' });
  }
}

async function toggleAvailability(req, res) {
  try {
    const mechanic = await Mechanic.findById(req.auth.id).populate('categories', 'name slug');
    if (!mechanic) return res.status(404).json({ message: 'Mechanic not found.' });
    if (mechanic.status !== 'Allowed') {
      return res.status(403).json({ message: 'Only approved mechanics can toggle availability.' });
    }

    const nextValue =
      typeof req.body.isAvailable === 'boolean' ? req.body.isAvailable : !mechanic.isAvailable;
    mechanic.isAvailable = nextValue;
    await mechanic.save();

    realtime.emitToAllUsers('user:mechanics_updated', {
      mechanicId: String(mechanic._id),
      isAvailable: nextValue
    });
    realtime.emitToAdmins('admin:refresh', { type: 'mechanic_availability' });

    return res.json({
      message: nextValue ? 'You are now Online and visible to nearby drivers.' : 'You are now Offline.',
      isAvailable: nextValue,
      mechanic: sanitizeMechanic(mechanic)
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update availability.' });
  }
}

async function getBroadcastFeed(req, res) {
  try {
    const mechanic = await Mechanic.findById(req.auth.id).lean();
    if (!mechanic) return res.status(404).json({ message: 'Mechanic not found.' });
    if (mechanic.status !== 'Allowed') {
      return res.status(403).json({ message: 'Account not approved.' });
    }
    if (!mechanic.isAvailable) {
      return res.json({ broadcasts: [], isAvailable: false });
    }

    const now = new Date();
    const openRequests = await Request.find({
      requestType: 'broadcast',
      status: 'Pending',
      mechanicId: null,
      expiresAt: { $gt: now },
      declinedBy: { $ne: mechanic._id }
    })
      .populate('userId', 'name vehicleInfo')
      .populate('categoryId', 'name')
      .populate('attachments', 'url originalName')
      .sort({ createdAt: -1 })
      .lean();

    const mechIdStr = String(mechanic._id);
    const mechHasCoords = hasValidCoords(mechanic.coordinates);
    const mechCategorySet = new Set(
      Array.isArray(mechanic.categories) ? mechanic.categories.map(String) : []
    );

    const visible = [];
    for (const r of openRequests) {
      const targetIds = Array.isArray(r.targetMechanicIds) ? r.targetMechanicIds.map(String) : [];
      const reqHasCoords = hasValidCoords(r.coordinates);
      let distanceKm = null;
      if (mechHasCoords && reqHasCoords) {
        distanceKm = haversineKm(
          mechanic.coordinates.lat,
          mechanic.coordinates.lng,
          r.coordinates.lat,
          r.coordinates.lng
        );
      }

      const explicitlyTargeted = targetIds.includes(mechIdStr);
      const reqCatId = r.categoryId ? String(r.categoryId._id || r.categoryId) : null;
      const categoryCompatible = !reqCatId || mechCategorySet.has(reqCatId);
      const withinRadius = distanceKm !== null && distanceKm <= (r.radiusKm || 25);
      const textMatched = locationsOverlap(r.location, mechanic.location);
      const geoMatched =
        mechHasCoords && reqHasCoords ? withinRadius : textMatched;

      if (explicitlyTargeted || (categoryCompatible && geoMatched)) {
        visible.push({
          id: String(r._id),
          requestType: r.requestType,
          issueDescription: r.issueDescription,
          vehicleInfo: r.vehicleInfo || (r.userId && r.userId.vehicleInfo) || '',
          urgency: r.urgency,
          location: r.location,
          distanceKm,
          category: r.categoryId ? r.categoryId.name : null,
          attachments: Array.isArray(r.attachments)
            ? r.attachments.map((a) => ({ id: String(a._id), url: a.url, originalName: a.originalName }))
            : [],
          customerName: r.userId ? r.userId.name : 'Vehicle Owner',
          createdAt: r.createdAt
        });
      }
    }

    return res.json({ broadcasts: visible, isAvailable: true });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load broadcast requests.' });
  }
}

async function acceptBroadcastRequest(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }

    const mechanic = await Mechanic.findById(req.auth.id).lean();
    if (!mechanic || mechanic.status !== 'Allowed') {
      return res.status(403).json({ message: 'Only approved mechanics can accept requests.' });
    }
    if (!mechanic.isAvailable) {
      return res.status(403).json({ message: 'Switch to Online before accepting broadcast requests.' });
    }

    const now = new Date();
    const claimed = await Request.findOneAndUpdate(
      {
        _id: id,
        requestType: 'broadcast',
        status: 'Pending',
        mechanicId: null,
        expiresAt: { $gt: now },
        declinedBy: { $ne: mechanic._id }
      },
      {
        $set: {
          mechanicId: mechanic._id,
          status: 'Accepted',
          acceptedAt: now
        }
      },
      { new: true }
    ).populate('userId', 'name phone vehicleInfo');

    if (!claimed) {
      return res.status(409).json({
        message: 'This request is no longer available — another mechanic accepted it first or the user cancelled.'
      });
    }

    const peerTargets = Array.isArray(claimed.targetMechanicIds)
      ? claimed.targetMechanicIds.filter((tid) => String(tid) !== String(mechanic._id))
      : [];
    if (peerTargets.length > 0) {
      realtime.emitToMechanics(peerTargets, 'broadcast:removed', {
        requestId: String(claimed._id),
        reason: 'accepted'
      });
    }
    realtime.emitToUser(claimed.userId._id || claimed.userId, 'request:updated', {
      requestId: String(claimed._id),
      status: 'Accepted',
      mechanicName: mechanic.name
    });
    realtime.emitToAdmins('admin:refresh', {
      type: 'broadcast_accepted',
      requestId: String(claimed._id)
    });

    return res.json({
      message: 'Request accepted! It has been assigned to you and removed from other mechanics.',
      request: claimed
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to accept broadcast request.' });
  }
}

async function dismissBroadcastRequest(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }
    await Request.findOneAndUpdate(
      { _id: id, requestType: 'broadcast', status: 'Pending' },
      { $addToSet: { declinedBy: req.auth.id } }
    );
    return res.json({ message: 'Broadcast dismissed from your queue.' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to dismiss request.' });
  }
}

async function getMyRequests(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const filter = { mechanicId: req.auth.id };
    if (
      req.query.status &&
      ['Pending', 'Accepted', 'In Progress', 'Completed', 'Cancelled', 'Declined'].includes(req.query.status)
    ) {
      filter.status = req.query.status;
    }

    const [requests, total] = await Promise.all([
      Request.find(filter)
        .populate('userId', 'name phone vehicleInfo')
        .populate('categoryId', 'name')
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
        vehicleInfo: r.vehicleInfo || (r.userId && r.userId.vehicleInfo) || '',
        urgency: r.urgency,
        location: r.location,
        status: r.status,
        rating: r.rating || 0,
        review: r.review || '',
        category: r.categoryId ? r.categoryId.name : null,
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
        customer: r.userId
          ? {
              id: String(r.userId._id),
              name: r.userId.name,
              phone: r.userId.phone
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
    return res.status(500).json({ message: 'Failed to load assigned requests.' });
  }
}

async function updateRequestStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }

    const allowedTargets = ['Accepted', 'In Progress', 'Completed', 'Declined'];
    if (!allowedTargets.includes(status)) {
      return res.status(400).json({ message: 'Invalid status value.' });
    }

    const existing = await Request.findOne({ _id: id, mechanicId: req.auth.id });
    if (!existing) {
      return res.status(404).json({ message: 'Assigned request not found.' });
    }

    const transitions = {
      Pending: ['Accepted', 'Declined'],
      Accepted: ['In Progress', 'Completed'],
      'In Progress': ['Completed']
    };
    const allowedNext = transitions[existing.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        message: `Cannot change status from ${existing.status} to ${status}.`
      });
    }

    const wasCompleted = existing.status === 'Completed';
    existing.status = status;
    if (status === 'Accepted' && !existing.acceptedAt) {
      existing.acceptedAt = new Date();
    }
    if (status === 'Completed' && !wasCompleted) {
      existing.completedAt = new Date();
      await Mechanic.findByIdAndUpdate(req.auth.id, { $inc: { completedJobs: 1 } });
    }
    await existing.save();

    realtime.emitToUser(existing.userId, 'request:updated', {
      requestId: String(existing._id),
      status: existing.status
    });
    realtime.emitToAdmins('admin:refresh', {
      type: 'request_status_updated',
      requestId: String(existing._id),
      status: existing.status
    });

    return res.json({ message: `Request updated to ${status}.`, request: existing });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update request status.' });
  }
}

async function submitFeedback(req, res) {
  try {
    const { message, category } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ message: 'Feedback message is required.' });
    }
    const mechanic = await Mechanic.findById(req.auth.id).lean();
    const validCategories = ['General', 'Bug Report', 'Suggestion', 'Service Quality'];
    const feedback = await Feedback.create({
      senderId: req.auth.id,
      senderRole: 'mechanic',
      senderName: mechanic ? mechanic.name : req.auth.name,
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
  toggleAvailability,
  getBroadcastFeed,
  acceptBroadcastRequest,
  dismissBroadcastRequest,
  getMyRequests,
  updateRequestStatus,
  submitFeedback
};
