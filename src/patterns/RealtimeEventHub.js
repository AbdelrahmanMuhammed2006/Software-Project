const { Server } = require('socket.io');
const { verifyToken } = require('../middleware/auth');
const { isAllowedCorsOrigin, parseCorsOrigins } = require('../config/runtime');

const PRIVATE_TOKEN = Symbol('RealtimeEventHubPrivate');

/**
 * Behavioral Pattern (Observer): Abstract observer contract for realtime dispatch.
 */
class IEventObserver {
  // eslint-disable-next-line no-unused-vars
  onEvent(target, event, data) {
    throw new Error('IEventObserver.onEvent() must be implemented by concrete observers.');
  }
}

/**
 * Concrete Observer delivering events through Socket.IO rooms.
 */
class SocketObserver extends IEventObserver {
  #getIo;

  constructor(getIoFn) {
    super();
    this.#getIo = getIoFn;
  }

  onEvent(target, event, data) {
    const io = this.#getIo();
    if (!io || !target) return;

    switch (target.kind) {
      case 'user':
        io.to(`user:${target.id}`).emit(event, data);
        break;
      case 'all_users':
        io.to('role:user').emit(event, data);
        break;
      case 'mechanic':
        io.to(`mechanic:${target.id}`).emit(event, data);
        break;
      case 'mechanics':
        if (Array.isArray(target.ids) && target.ids.length > 0) {
          for (const id of target.ids) {
            io.to(`mechanic:${id}`).emit(event, data);
          }
        }
        break;
      case 'all_mechanics':
        io.to('role:mechanic').emit(event, data);
        break;
      case 'admins':
        io.to('role:admin').emit(event, data);
        break;
      case 'request_room':
        io.to(`request:${target.requestId}`).emit(event, data);
        break;
      default:
        break;
    }
  }
}

/**
 * Concrete Observer delivering events through Server-Sent Events (SSE) streams.
 */
class SseObserver extends IEventObserver {
  #clients;

  constructor(clientsSet) {
    super();
    this.#clients = clientsSet;
  }

  static writeSseFrame(res, event, data) {
    try {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    } catch (_err) {
      // Closed client streams are pruned on socket close or heartbeat failure.
    }
  }

  onEvent(target, event, data) {
    if (!target || target.kind === 'request_room') return;

    let allowedMechanicSet = null;
    if (target.kind === 'mechanics') {
      if (!Array.isArray(target.ids) || target.ids.length === 0) {
        return;
      }
      allowedMechanicSet = new Set(target.ids);
    }

    for (const client of this.#clients) {
      if (target.kind === 'user' && client.role === 'user' && client.id === target.id) {
        SseObserver.writeSseFrame(client.res, event, data);
      } else if (target.kind === 'all_users' && client.role === 'user') {
        SseObserver.writeSseFrame(client.res, event, data);
      } else if (target.kind === 'mechanic' && client.role === 'mechanic' && client.id === target.id) {
        SseObserver.writeSseFrame(client.res, event, data);
      } else if (target.kind === 'mechanics' && client.role === 'mechanic') {
        if (allowedMechanicSet && allowedMechanicSet.has(client.id)) {
          SseObserver.writeSseFrame(client.res, event, data);
        }
      } else if (target.kind === 'all_mechanics' && client.role === 'mechanic') {
        SseObserver.writeSseFrame(client.res, event, data);
      } else if (target.kind === 'admins' && client.role === 'admin') {
        SseObserver.writeSseFrame(client.res, event, data);
      }
    }
  }
}

/**
 * Creational (Singleton) + Behavioral (Observer Subject).
 * Coordinates Socket.IO and SSE observers behind one shared hub instance.
 */
class RealtimeEventHub {
  static #instance = null;
  #observers = new Set();
  #clients = new Set();
  #io = null;

  constructor(token) {
    if (token !== PRIVATE_TOKEN) {
      throw new Error('RealtimeEventHub is a Singleton. Call RealtimeEventHub.getInstance() instead.');
    }
    this.subscribe(new SseObserver(this.#clients));
    this.subscribe(new SocketObserver(() => this.#io));
  }

  static getInstance() {
    if (!RealtimeEventHub.#instance) {
      RealtimeEventHub.#instance = new RealtimeEventHub(PRIVATE_TOKEN);
    }
    return RealtimeEventHub.#instance;
  }

  subscribe(observer) {
    if (!observer || typeof observer.onEvent !== 'function') {
      throw new TypeError('Observer must implement onEvent(target, event, data).');
    }
    this.#observers.add(observer);
    return observer;
  }

  unsubscribe(observer) {
    return this.#observers.delete(observer);
  }

  getObserverCount() {
    return this.#observers.size;
  }

  notify(target, event, payload) {
    for (const observer of this.#observers) {
      observer.onEvent(target, event, payload);
    }
  }

  initSocketServer(httpServer, corsOrigins = null, options = {}) {
    const { verifySocketAccount = null, authorizeRequestJoin = null } = options || {};
    let corsOriginPolicy;
    if (Array.isArray(corsOrigins)) {
      const allowlist = new Set(corsOrigins);
      corsOriginPolicy = (origin, callback) => {
        if (!origin || isAllowedCorsOrigin(origin, allowlist)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy'));
      };
    } else if (typeof corsOrigins === 'function') {
      corsOriginPolicy = corsOrigins;
    } else {
      const allowlist = new Set(parseCorsOrigins(process.env.CORS_ORIGINS));
      corsOriginPolicy = (origin, callback) => {
        if (!origin || isAllowedCorsOrigin(origin, allowlist)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy'));
      };
    }

    this.#io = new Server(httpServer, {
      cors: {
        origin: corsOriginPolicy,
        methods: ['GET', 'POST'],
        credentials: true
      }
    });

    this.#io.use(async (socket, next) => {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      try {
        const decoded = verifyToken(token);
        if (typeof verifySocketAccount === 'function') {
          const accountCheck = await verifySocketAccount(decoded);
          if (!accountCheck || !accountCheck.ok) {
            return next(new Error((accountCheck && accountCheck.message) || 'Account access denied'));
          }
        }
        socket.auth = decoded;
        return next();
      } catch (_err) {
        return next(new Error('Invalid token'));
      }
    });

    this.#io.on('connection', (socket) => {
      const { id, role } = socket.auth;
      socket.join(`role:${role}`);
      socket.join(`${role}:${id}`);

      socket.on('request:join', async (requestId, ack) => {
        const respond = (payload) => {
          if (typeof ack === 'function') {
            ack(payload);
          }
        };

        if (!requestId || typeof requestId !== 'string' || !String(requestId).trim()) {
          const errPayload = { ok: false, status: 400, requestId: requestId || null, message: 'Invalid request ID.' };
          socket.emit('request:join_error', errPayload);
          return respond(errPayload);
        }

        const normalizedId = String(requestId).trim();
        if (typeof authorizeRequestJoin !== 'function') {
          const errPayload = { ok: false, status: 403, requestId: normalizedId, message: 'Request room authorization is unavailable.' };
          socket.emit('request:join_error', errPayload);
          return respond(errPayload);
        }

        try {
          const check = await authorizeRequestJoin(normalizedId, socket.auth);
          if (!check || !check.allowed) {
            const errPayload = {
              ok: false,
              status: (check && check.status) || 403,
              requestId: normalizedId,
              message: (check && check.message) || 'You are not authorized for this request.'
            };
            socket.emit('request:join_error', errPayload);
            return respond(errPayload);
          }

          socket.join(`request:${normalizedId}`);
          const okPayload = { ok: true, status: 200, requestId: normalizedId };
          socket.emit('request:joined', okPayload);
          return respond(okPayload);
        } catch (_err) {
          const errPayload = { ok: false, status: 500, requestId: normalizedId, message: 'Failed to join request room.' };
          socket.emit('request:join_error', errPayload);
          return respond(errPayload);
        }
      });

      socket.on('request:leave', (requestId) => {
        if (requestId) {
          socket.leave(`request:${String(requestId).trim()}`);
        }
      });
    });

    return this.#io;
  }

  disconnectAccount(role, id) {
    const accountId = String(id);
    if (this.#io) {
      this.#io.in(`${role}:${accountId}`).disconnectSockets(true);
    }
    for (const client of [...this.#clients]) {
      if (client.role === role && client.id === accountId) {
        try {
          client.res.end();
        } catch (_err) {}
        this.#clients.delete(client);
      }
    }
  }

  addClient(role, id, req, res) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    if (res.flushHeaders) res.flushHeaders();

    const client = { role, id: String(id), res };
    this.#clients.add(client);

    SseObserver.writeSseFrame(res, 'connected', {
      role,
      id: String(id),
      timestamp: Date.now()
    });

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch (_err) {
        clearInterval(heartbeat);
        this.#clients.delete(client);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      this.#clients.delete(client);
    });
  }

  emitToUser(userId, event, data) {
    this.notify({ kind: 'user', id: String(userId) }, event, data);
  }

  emitToAllUsers(event, data) {
    this.notify({ kind: 'all_users' }, event, data);
  }

  emitToMechanic(mechanicId, event, data) {
    this.notify({ kind: 'mechanic', id: String(mechanicId) }, event, data);
  }

  emitToMechanics(mechanicIds, event, data) {
    if (!Array.isArray(mechanicIds) || mechanicIds.length === 0) {
      return;
    }
    const ids = [...new Set(mechanicIds.map((id) => String(id).trim()).filter(Boolean))];
    if (ids.length === 0) {
      return;
    }
    this.notify({ kind: 'mechanics', ids }, event, data);
  }

  emitToAllMechanics(event, data) {
    this.notify({ kind: 'all_mechanics' }, event, data);
  }

  emitToAdmins(event, data) {
    this.notify({ kind: 'admins' }, event, data);
  }

  emitToRequestRoom(requestId, event, data) {
    this.notify({ kind: 'request_room', requestId: String(requestId) }, event, data);
  }
}

module.exports = {
  IEventObserver,
  SocketObserver,
  SseObserver,
  RealtimeEventHub
};
