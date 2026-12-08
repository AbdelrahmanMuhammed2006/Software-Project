const {
  IEventObserver,
  SocketObserver,
  SseObserver,
  RealtimeEventHub
} = require('../patterns/RealtimeEventHub');

const hub = RealtimeEventHub.getInstance();

module.exports = {
  IEventObserver,
  SocketObserver,
  SseObserver,
  RealtimeEventHub,
  initSocketServer: (httpServer, corsOrigins) => hub.initSocketServer(httpServer, corsOrigins),
  addClient: (role, id, req, res) => hub.addClient(role, id, req, res),
  emitToUser: (userId, event, data) => hub.emitToUser(userId, event, data),
  emitToAllUsers: (event, data) => hub.emitToAllUsers(event, data),
  emitToMechanic: (mechanicId, event, data) => hub.emitToMechanic(mechanicId, event, data),
  emitToMechanics: (mechanicIds, event, data) => hub.emitToMechanics(mechanicIds, event, data),
  emitToAllMechanics: (event, data) => hub.emitToAllMechanics(event, data),
  emitToAdmins: (event, data) => hub.emitToAdmins(event, data),
  emitToRequestRoom: (requestId, event, data) => hub.emitToRequestRoom(requestId, event, data)
};
