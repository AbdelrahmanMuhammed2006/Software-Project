const crypto = require('crypto');
const fs = require('fs');
const mongoose = require('mongoose');
const Request = require('../models/Request');
const Message = require('../models/Message');
const Attachment = require('../models/Attachment');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const realtime = require('../services/realtime');
const { parsePagination } = require('../services/helpers');
const {
  safeUnlink,
  resolveSafeUploadPath,
  validateImageMagicBytes
} = require('../middleware/upload');

async function verifyRequestParticipant(requestId, auth) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    return { errorStatus: 400, errorMessage: 'Invalid request ID.' };
  }
  const request = await Request.findById(requestId);
  if (!request) {
    return { errorStatus: 404, errorMessage: 'Request not found.' };
  }
  const isOwner = auth.role === 'user' && String(request.userId) === String(auth.id);
  const isAssignedMechanic =
    auth.role === 'mechanic' && request.mechanicId && String(request.mechanicId) === String(auth.id);

  if (!isOwner && !isAssignedMechanic) {
    return { errorStatus: 403, errorMessage: 'You are not authorized for this request.' };
  }
  return { request };
}

async function getMessages(req, res) {
  try {
    const check = await verifyRequestParticipant(req.params.id, req.auth);
    if (check.errorStatus) {
      return res.status(check.errorStatus).json({ message: check.errorMessage });
    }
    const messages = await Message.find({ requestId: check.request._id }).sort({ createdAt: 1 }).lean();
    return res.json({
      messages: messages.map((m) => ({
        id: String(m._id),
        requestId: String(m.requestId),
        senderRole: m.senderRole,
        senderName: m.senderName,
        body: m.body,
        createdAt: m.createdAt
      }))
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load chat messages.' });
  }
}

async function sendMessage(req, res) {
  try {
    const check = await verifyRequestParticipant(req.params.id, req.auth);
    if (check.errorStatus) {
      return res.status(check.errorStatus).json({ message: check.errorMessage });
    }
    if (['Cancelled', 'Declined'].includes(check.request.status)) {
      return res.status(400).json({ message: 'Cannot send messages on a closed or cancelled request.' });
    }
    const { body } = req.body;
    if (!body || !String(body).trim()) {
      return res.status(400).json({ message: 'Message text is required.' });
    }

    let senderName = req.auth.name || req.auth.role;
    if (req.auth.role === 'user') {
      const u = await User.findById(req.auth.id).select('name').lean();
      if (u) senderName = u.name;
    } else {
      const m = await Mechanic.findById(req.auth.id).select('name').lean();
      if (m) senderName = m.name;
    }

    const msg = await Message.create({
      requestId: check.request._id,
      senderId: req.auth.id,
      senderRole: req.auth.role,
      senderName,
      body: String(body).trim().slice(0, 1000)
    });

    const formatted = {
      id: String(msg._id),
      requestId: String(msg.requestId),
      senderRole: msg.senderRole,
      senderName: msg.senderName,
      body: msg.body,
      createdAt: msg.createdAt
    };

    realtime.emitToRequestRoom(check.request._id, 'chat:message', formatted);
    if (req.auth.role === 'user' && check.request.mechanicId) {
      realtime.emitToMechanic(check.request.mechanicId, 'chat:message', formatted);
    } else if (req.auth.role === 'mechanic') {
      realtime.emitToUser(check.request.userId, 'chat:message', formatted);
    }

    return res.status(201).json({ message: formatted });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to send message.' });
  }
}

async function uploadAttachment(req, res) {
  const uploadedDiskPath = req.file ? req.file.path : null;
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Image file is required.' });
    }
    if (!validateImageMagicBytes(uploadedDiskPath, req.file.mimetype)) {
      safeUnlink(uploadedDiskPath);
      return res.status(400).json({ message: 'Uploaded file content does not match a valid image format.' });
    }

    const rawRequestId = req.body && req.body.requestId !== undefined ? String(req.body.requestId).trim() : '';
    let requestId = null;

    if (rawRequestId) {
      if (!mongoose.Types.ObjectId.isValid(rawRequestId)) {
        safeUnlink(uploadedDiskPath);
        return res.status(400).json({ message: 'Invalid request ID.' });
      }
      const existingReq = await Request.findById(rawRequestId).select('userId mechanicId status').lean();
      if (!existingReq) {
        safeUnlink(uploadedDiskPath);
        return res.status(404).json({ message: 'Target request not found.' });
      }
      if (['Cancelled', 'Declined'].includes(existingReq.status)) {
        safeUnlink(uploadedDiskPath);
        return res.status(400).json({ message: 'Cannot attach files to a closed or cancelled request.' });
      }
      const isOwner = req.auth.role === 'user' && String(existingReq.userId) === String(req.auth.id);
      const isAssignedMechanic =
        req.auth.role === 'mechanic' &&
        existingReq.mechanicId &&
        String(existingReq.mechanicId) === String(req.auth.id);
      if (!isOwner && !isAssignedMechanic) {
        safeUnlink(uploadedDiskPath);
        return res.status(403).json({ message: 'You are not authorized to attach files to this request.' });
      }
      requestId = existingReq._id;
    } else if (req.auth.role !== 'user') {
      safeUnlink(uploadedDiskPath);
      return res.status(403).json({ message: 'Only vehicle owners may stage pre-request diagnostic photos.' });
    }

    const attachmentId = new mongoose.Types.ObjectId();
    const attachment = await Attachment.create({
      _id: attachmentId,
      requestId,
      uploadedById: req.auth.id,
      uploadedByRole: req.auth.role,
      originalName: String(req.file.originalname || 'image').slice(0, 200),
      filename: req.file.filename,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      url: `/api/v1/attachments/${attachmentId}/file`
    });

    if (requestId) {
      await Request.findByIdAndUpdate(requestId, { $addToSet: { attachments: attachment._id } });
    }

    return res.status(201).json({
      attachment: {
        id: String(attachment._id),
        requestId: requestId ? String(requestId) : null,
        originalName: attachment.originalName,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
        url: attachment.url,
        createdAt: attachment.createdAt
      }
    });
  } catch (err) {
    safeUnlink(uploadedDiskPath);
    return res.status(500).json({ message: 'Failed to upload file.' });
  }
}

async function getAttachmentFile(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid attachment ID.' });
    }
    const attachment = await Attachment.findById(id).lean();
    if (!attachment) {
      return res.status(404).json({ message: 'Attachment not found.' });
    }

    let authorized = req.auth.role === 'admin';
    if (!authorized && attachment.requestId) {
      const request = await Request.findById(attachment.requestId)
        .select('userId mechanicId requestType status targetMechanicIds')
        .lean();
      if (!request) {
        return res.status(404).json({ message: 'Associated request not found.' });
      }
      const isOwner = req.auth.role === 'user' && String(request.userId) === String(req.auth.id);
      const isAssignedMech =
        req.auth.role === 'mechanic' &&
        request.mechanicId &&
        String(request.mechanicId) === String(req.auth.id);
      const isTargetedBroadcastMech =
        req.auth.role === 'mechanic' &&
        request.requestType === 'broadcast' &&
        request.status === 'Pending' &&
        !request.mechanicId &&
        Array.isArray(request.targetMechanicIds) &&
        request.targetMechanicIds.some((tid) => String(tid) === String(req.auth.id));
      authorized = Boolean(isOwner || isAssignedMech || isTargetedBroadcastMech);
    } else if (!authorized) {
      authorized =
        String(attachment.uploadedById) === String(req.auth.id) &&
        attachment.uploadedByRole === req.auth.role;
    }

    if (!authorized) {
      return res.status(403).json({ message: 'You are not authorized to view this attachment.' });
    }

    const safePath = resolveSafeUploadPath(attachment.filename);
    if (!safePath || !fs.existsSync(safePath)) {
      return res.status(404).json({ message: 'Attachment file is missing from storage.' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.type(attachment.mimeType || 'application/octet-stream');
    return res.sendFile(safePath);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to retrieve attachment.' });
  }
}

async function createOrUpdateInvoice(req, res) {
  try {
    const { id } = req.params;
    const amount = Number(req.body.amount);
    const currency = ['USD', 'EGP', 'EUR'].includes(req.body.currency) ? req.body.currency : 'USD';
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid request ID.' });
    }
    if (!Number.isFinite(amount) || amount < 1 || amount > 100000) {
      return res.status(400).json({ message: 'Valid invoice amount (1 - 100000) is required.' });
    }

    const request = await Request.findOne({ _id: id, mechanicId: req.auth.id });
    if (!request) {
      return res.status(404).json({ message: 'Assigned request not found.' });
    }
    if (!['Accepted', 'In Progress', 'Completed'].includes(request.status)) {
      return res.status(400).json({ message: 'Invoices can only be issued for accepted or completed jobs.' });
    }

    const existingPaid = await Payment.findOne({ requestId: request._id, status: 'Paid' });
    if (existingPaid) {
      return res.status(409).json({ message: 'This invoice has already been paid.' });
    }

    const payment = await Payment.findOneAndUpdate(
      { requestId: request._id },
      {
        $set: {
          userId: request.userId,
          mechanicId: request.mechanicId,
          amount,
          currency,
          notes,
          status: 'Pending'
        }
      },
      { upsert: true, new: true }
    );

    request.estimatedCost = amount;
    await request.save();

    realtime.emitToUser(request.userId, 'payment:updated', {
      requestId: String(request._id),
      paymentId: String(payment._id),
      amount,
      status: payment.status
    });
    realtime.emitToAdmins('admin:refresh', { type: 'invoice_issued' });

    return res.status(201).json({
      message: `Invoice for ${amount} ${currency} issued to customer.`,
      payment
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create invoice.' });
  }
}

async function getUserPayments(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10);
    const filter = { userId: req.auth.id };
    const [payments, total] = await Promise.all([
      Payment.find(filter)
        .populate('mechanicId', 'name location')
        .populate('requestId', 'issueDescription location status')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Payment.countDocuments(filter)
    ]);

    return res.json({
      payments: payments.map((p) => ({
        id: String(p._id),
        amount: p.amount,
        currency: p.currency,
        method: p.method,
        status: p.status,
        transactionRef: p.transactionRef,
        notes: p.notes || '',
        paidAt: p.paidAt,
        createdAt: p.createdAt,
        mechanic: p.mechanicId ? { name: p.mechanicId.name, location: p.mechanicId.location } : null,
        request: p.requestId
          ? {
              id: String(p.requestId._id),
              issueDescription: p.requestId.issueDescription,
              location: p.requestId.location,
              status: p.requestId.status
            }
          : null
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load payments.' });
  }
}

async function payInvoice(req, res) {
  try {
    const { id } = req.params;
    const method = ['card', 'wallet', 'cash'].includes(req.body.method) ? req.body.method : 'card';
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid payment ID.' });
    }

    const txnRef = `TXN-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(1000, 10000)}`;
    const updated = await Payment.findOneAndUpdate(
      { _id: id, userId: req.auth.id, status: 'Pending' },
      { $set: { status: 'Paid', method, transactionRef: txnRef, paidAt: new Date() } },
      { new: true }
    );

    if (!updated) {
      return res.status(409).json({ message: 'Pending invoice not found or already paid.' });
    }

    realtime.emitToMechanic(updated.mechanicId, 'payment:updated', {
      requestId: String(updated.requestId),
      paymentId: String(updated._id),
      status: 'Paid',
      transactionRef: txnRef
    });
    realtime.emitToAdmins('admin:refresh', { type: 'payment_completed' });

    return res.json({
      message: `Payment of ${updated.amount} ${updated.currency} completed (${txnRef}).`,
      payment: updated
    });
  } catch (err) {
    return res.status(500).json({ message: 'Payment processing failed.' });
  }
}

module.exports = {
  getMessages,
  sendMessage,
  uploadAttachment,
  getAttachmentFile,
  createOrUpdateInvoice,
  getUserPayments,
  payInvoice
};
