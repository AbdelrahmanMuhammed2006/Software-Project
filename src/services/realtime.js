const mongoose = require('mongoose');
const Request = require('../models/Request');
const { verifyAccountStatus } = require('../middleware/auth');
const {
  IEventObserver,
  SocketObserver,
  SseObserver,
  RealtimeEventHub
} = require('../patterns/RealtimeEventHub');

const hub = RealtimeEventHub.getInstance();

/**
 * Verifies that a Socket.IO client is authorized to join a private request room.
 * Only the owning user or currently assigned mechanic of an accessible request may join.
 */
async function authorizeRequestJoin(requestId, auth) {
  if (!auth || !auth.id || !auth.role) {
    return { allowed: false, status: 401, message: 'Authentication required.' };
  }
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    return { allowed: false, status: 400, message: 'Invalid request ID.' };
  }

  const accountCheck = await verifyAccountStatus(auth);
  if (!accountCheck.ok) {
    return { allowed: false, status: accountCheck.status, message: accountCheck.message };
  }

  const request = await Request.findById(requestId).select('userId mechanicId status requestType').lean();
  if (!request) {
    return { allowed: false, status: 404, message: 'Request not found.' };
  }
  if (['Cancelled', 'Declined'].includes(request.status)) {
    return { allowed: false, status: 403, message: 'Request room is closed.' };
  }

  const isOwner = auth.role === 'user' && String(request.userId) === String(auth.id);
  const isAssignedMechanic =
    auth.role === 'mechanic' &&
    request.mechanicId &&
    String(request.mechanicId) === String(auth.id);

  if (!isOwner && !isAssignedMechanic) {
    return { allowed: false, status: 403, message: 'You are not authorized for this request.' };
  }
  return { allowed: true, status: 200 };
}

module.exports = {
  IEventObserver,
  SocketObserver,
  SseObserver,
  RealtimeEventHub,
  authorizeRequestJoin,
  initSocketServer: (httpServer, corsOrigins = null) =>
    hub.initSocketServer(httpServer, corsOrigins, {
      verifySocketAccount: verifyAccountStatus,
      authorizeRequestJoin
    }),
  disconnectAccount: (role, id) => hub.disconnectAccount(role, id),
  addClient: (role, id, req, res) => hub.addClient(role, id, req, res),
  emitToUser: (userId, event, data) => hub.emitToUser(userId, event, data),
  emitToAllUsers: (event, data) => hub.emitToAllUsers(event, data),
  emitToMechanic: (mechanicId, event, data) => hub.emitToMechanic(mechanicId, event, data),
  emitToMechanics: (mechanicIds, event, data) => hub.emitToMechanics(mechanicIds, event, data),
  emitToAllMechanics: (event, data) => hub.emitToAllMechanics(event, data),
  emitToAdmins: (event, data) => hub.emitToAdmins(event, data),
  emitToRequestRoom: (requestId, event, data) => hub.emitToRequestRoom(requestId, event, data)
};
