const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const Request = require('../models/Request');
const Feedback = require('../models/Feedback');
const ServiceCategory = require('../models/ServiceCategory');
const Payment = require('../models/Payment');
const JobLog = require('../models/JobLog');
const {
  issueAuthTokens,
  rotateRefreshToken,
  revokeRefreshToken
} = require('../middleware/auth');
const realtime = require('../services/realtime');
const jobQueue = require('../services/jobQueue');
const {
  sanitizeUser,
  sanitizeMechanic,
  updateAccountPassword,
  parsePagination,
  escapeRegex
} = require('../services/helpers');

async function login(req, res) {
  try {
    const { username, password } = req.body;
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return res.status(400).json({ message: 'Username and password are required.' });
    }
    const admin = await Admin.findOne({ username: String(username).trim() });
    if (!admin) {
      return res.status(401).json({ message: 'Invalid admin credentials.' });
    }
    const valid = await bcrypt.compare(password, admin.password);
    if (!valid) {
      return res.status(401).json({ message: 'Invalid admin credentials.' });
    }
    const tokens = await issueAuthTokens(admin._id, 'admin', admin.name);
    return res.json({
      token: tokens.token,
      refreshToken: tokens.refreshToken,
      admin: { id: String(admin._id), username: admin.username, name: admin.name, role: 'admin' }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Admin login failed.' });
  }
}

async function refreshSession(req, res) {
  try {
    const rotated = await rotateRefreshToken(req.body.refreshToken, 'admin');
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

async function getOverview(req, res) {
  try {
    const [
      totalUsers,
      totalMechanics,
      allowedMechanics,
      pendingMechanics,
      blockedMechanics,
      onlineMechanics,
      totalRequests,
      pendingBroadcasts,
      activeRequests,
      completedRequests,
      totalFeedbacks,
      statusBuckets,
      urgencyBuckets,
      revenueStats
    ] = await Promise.all([
      User.countDocuments(),
      Mechanic.countDocuments(),
      Mechanic.countDocuments({ status: 'Allowed' }),
      Mechanic.countDocuments({ status: 'Pending' }),
      Mechanic.countDocuments({ status: 'Blocked' }),
      Mechanic.countDocuments({ status: 'Allowed', isAvailable: true }),
      Request.countDocuments(),
      Request.countDocuments({ requestType: 'broadcast', status: 'Pending' }),
      Request.countDocuments({ status: { $in: ['Accepted', 'In Progress'] } }),
      Request.countDocuments({ status: 'Completed' }),
      Feedback.countDocuments(),
      Request.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Request.aggregate([{ $group: { _id: '$urgency', count: { $sum: 1 } } }]),
      Payment.aggregate([
        { $match: { status: 'Paid' } },
        { $group: { _id: null, totalRevenue: { $sum: '$amount' }, paidInvoices: { $sum: 1 } } }
      ])
    ]);

    const statusMap = {};
    for (const b of statusBuckets) statusMap[b._id] = b.count;
    const urgencyMap = {};
    for (const b of urgencyBuckets) urgencyMap[b._id] = b.count;

    const totalRevenue = revenueStats.length > 0 ? revenueStats[0].totalRevenue : 0;
    const paidInvoices = revenueStats.length > 0 ? revenueStats[0].paidInvoices : 0;

    return res.json({
      stats: {
        totalUsers,
        totalMechanics,
        allowedMechanics,
        pendingMechanics,
        blockedMechanics,
        onlineMechanics,
        totalRequests,
        pendingBroadcasts,
        activeRequests,
        completedRequests,
        totalFeedbacks,
        totalRevenue,
        paidInvoices
      },
      charts: {
        requestsByStatus: {
          Pending: statusMap.Pending || 0,
          Accepted: statusMap.Accepted || 0,
          'In Progress': statusMap['In Progress'] || 0,
          Completed: statusMap.Completed || 0,
          Cancelled: statusMap.Cancelled || 0,
          Declined: statusMap.Declined || 0
        },
        requestsByUrgency: {
          Normal: urgencyMap.Normal || 0,
          High: urgencyMap.High || 0,
          Emergency: urgencyMap.Emergency || 0
        },
        mechanicsByStatus: {
          Allowed: allowedMechanics,
          Pending: pendingMechanics,
          Blocked: blockedMechanics
        }
      }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load system overview.' });
  }
}

async function getMechanics(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const filter = {};
    if (req.query.status && ['Pending', 'Allowed', 'Blocked'].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      const safeSearch = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { location: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    const [mechanics, total] = await Promise.all([
      Mechanic.find(filter)
        .populate('categories', 'name slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Mechanic.countDocuments(filter)
    ]);

    return res.json({
      mechanics: mechanics.map((m) => sanitizeMechanic(m)),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load mechanics.' });
  }
}

async function updateMechanicStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid mechanic ID.' });
    }
    if (!['Allowed', 'Blocked', 'Pending'].includes(status)) {
      return res.status(400).json({ message: 'Status must be Allowed, Blocked, or Pending.' });
    }

    const updated = await Mechanic.findByIdAndUpdate(id, { $set: { status } }, { new: true }).populate(
      'categories',
      'name slug'
    );
    if (!updated) {
      return res.status(404).json({ message: 'Mechanic not found.' });
    }

    realtime.emitToMechanic(updated._id, 'mechanic:status_changed', { status });
    if (status !== 'Allowed') {
      realtime.disconnectAccount('mechanic', updated._id);
    }
    realtime.emitToAllUsers('user:mechanics_updated', { mechanicId: String(updated._id), status });
    realtime.emitToAdmins('admin:refresh', { type: 'mechanic_status_updated' });

    return res.json({
      message: `Mechanic ${updated.name} marked as ${status}.`,
      mechanic: sanitizeMechanic(updated)
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update mechanic status.' });
  }
}

async function getUsers(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const safeSearch = search ? escapeRegex(search) : '';
    const filter = safeSearch
      ? {
          $or: [
            { name: { $regex: safeSearch, $options: 'i' } },
            { email: { $regex: safeSearch, $options: 'i' } },
            { phone: { $regex: safeSearch, $options: 'i' } },
            { vehicleInfo: { $regex: safeSearch, $options: 'i' } }
          ]
        }
      : {};

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter)
    ]);

    return res.json({
      users: users.map(sanitizeUser),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load users.' });
  }
}

async function getRequests(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const filter = {};
    if (
      req.query.status &&
      ['Pending', 'Accepted', 'In Progress', 'Completed', 'Cancelled', 'Declined'].includes(req.query.status)
    ) {
      filter.status = req.query.status;
    }
    if (req.query.type && ['broadcast', 'direct'].includes(req.query.type)) {
      filter.requestType = req.query.type;
    }
    if (req.query.urgency && ['Normal', 'High', 'Emergency'].includes(req.query.urgency)) {
      filter.urgency = req.query.urgency;
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const allMatched = await Request.find(filter)
      .populate('userId', 'name email phone')
      .populate('mechanicId', 'name email phone location')
      .populate('categoryId', 'name')
      .sort({ createdAt: -1 })
      .lean();

    const formatted = allMatched
      .map((r) => ({
        id: String(r._id),
        requestType: r.requestType,
        issueDescription: r.issueDescription,
        vehicleInfo: r.vehicleInfo || '',
        urgency: r.urgency,
        location: r.location,
        status: r.status,
        rating: r.rating || 0,
        review: r.review || '',
        category: r.categoryId ? r.categoryId.name : null,
        user: r.userId ? { name: r.userId.name, phone: r.userId.phone } : null,
        mechanic: r.mechanicId ? { name: r.mechanicId.name, location: r.mechanicId.location } : null,
        createdAt: r.createdAt
      }))
      .filter((r) => {
        if (!search) return true;
        return (
          r.issueDescription.toLowerCase().includes(search) ||
          r.location.toLowerCase().includes(search) ||
          (r.user && r.user.name.toLowerCase().includes(search)) ||
          (r.mechanic && r.mechanic.name.toLowerCase().includes(search))
        );
      });

    const total = formatted.length;
    const paged = formatted.slice(skip, skip + limit);

    return res.json({
      requests: paged,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load requests.' });
  }
}

async function getFeedbacks(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const filter = {};
    if (req.query.role && ['user', 'mechanic'].includes(req.query.role)) {
      filter.senderRole = req.query.role;
    }

    const [feedbacks, total] = await Promise.all([
      Feedback.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Feedback.countDocuments(filter)
    ]);

    return res.json({
      feedbacks: feedbacks.map((f) => ({
        id: String(f._id),
        senderName: f.senderName,
        senderRole: f.senderRole,
        category: f.category,
        message: f.message,
        createdAt: f.createdAt
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load feedbacks.' });
  }
}

async function deleteFeedback(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid feedback ID.' });
    }
    const deleted = await Feedback.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Feedback not found.' });
    }
    realtime.emitToAdmins('admin:refresh', { type: 'feedback_deleted' });
    return res.json({ message: 'Feedback removed successfully.' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete feedback.' });
  }
}

async function getCategories(req, res) {
  try {
    const categories = await ServiceCategory.find().sort({ name: 1 }).lean();
    return res.json({
      categories: categories.map((c) => ({
        id: String(c._id),
        name: c.name,
        slug: c.slug,
        description: c.description,
        baseEstimate: c.baseEstimate,
        icon: c.icon,
        isActive: c.isActive
      }))
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load service categories.' });
  }
}

async function createCategory(req, res) {
  try {
    const { name, description, baseEstimate, icon } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Category name is required.' });
    }
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const existing = await ServiceCategory.findOne({ $or: [{ slug }, { name: name.trim() }] });
    if (existing) {
      return res.status(409).json({ message: 'Service category already exists.' });
    }
    const category = await ServiceCategory.create({
      name: name.trim(),
      slug,
      description: typeof description === 'string' ? description.trim() : '',
      baseEstimate: Number(baseEstimate) >= 0 ? Number(baseEstimate) : 25,
      icon: typeof icon === 'string' && icon.trim() ? icon.trim() : 'fa-wrench'
    });
    return res.status(201).json({ category });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create category.' });
  }
}

async function getPayments(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 50);
    const [payments, total] = await Promise.all([
      Payment.find()
        .populate('userId', 'name phone')
        .populate('mechanicId', 'name')
        .populate('requestId', 'issueDescription location')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Payment.countDocuments()
    ]);

    return res.json({
      payments: payments.map((p) => ({
        id: String(p._id),
        amount: p.amount,
        currency: p.currency,
        method: p.method,
        status: p.status,
        transactionRef: p.transactionRef,
        user: p.userId ? p.userId.name : 'Unknown',
        mechanic: p.mechanicId ? p.mechanicId.name : 'Unknown',
        issue: p.requestId ? p.requestId.issueDescription : '-',
        createdAt: p.createdAt,
        paidAt: p.paidAt
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load payments.' });
  }
}

async function getJobs(req, res) {
  try {
    const logs = await JobLog.find().sort({ createdAt: -1 }).limit(20).lean();
    return res.json({
      jobs: logs.map((l) => ({
        id: String(l._id),
        jobType: l.jobType,
        status: l.status,
        processedCount: l.processedCount,
        summary: l.summary,
        ranAt: l.ranAt
      }))
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load background jobs.' });
  }
}

async function runBackgroundJob(req, res) {
  try {
    const jobType = ['expire_stale_broadcasts', 'analytics_snapshot'].includes(req.body.jobType)
      ? req.body.jobType
      : 'analytics_snapshot';
    const log = await jobQueue.enqueueJob(jobType);
    return res.status(201).json({
      message: log.summary,
      job: {
        id: String(log._id),
        jobType: log.jobType,
        status: log.status,
        processedCount: log.processedCount,
        summary: log.summary,
        ranAt: log.ranAt
      }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to run background job.' });
  }
}

async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    const result = await updateAccountPassword(Admin, req.auth.id, currentPassword, newPassword);
    return res.status(result.status).json(result.body);
  } catch (err) {
    return res.status(500).json({ message: 'Could not update admin password.' });
  }
}

module.exports = {
  login,
  refreshSession,
  logout,
  changePassword,
  getOverview,
  getMechanics,
  updateMechanicStatus,
  getUsers,
  getRequests,
  getFeedbacks,
  deleteFeedback,
  getCategories,
  createCategory,
  getPayments,
  getJobs,
  runBackgroundJob
};
