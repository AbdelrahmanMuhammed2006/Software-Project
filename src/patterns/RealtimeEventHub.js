const { Server } = require('socket.io');
const { verifyToken } = require('../middleware/auth');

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
        if (!target.ids || target.ids.length === 0) {
          io.to('role:mechanic').emit(event, data);
        } else {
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

    const allowedMechanicSet =
      target.kind === 'mechanics' && Array.isArray(target.ids) && target.ids.length > 0
        ? new Set(target.ids)
        : null;

    for (const client of this.#clients) {
      if (target.kind === 'user' && client.role === 'user' && client.id === target.id) {
        SseObserver.writeSseFrame(client.res, event, data);
      } else if (target.kind === 'all_users' && client.role === 'user') {
        SseObserver.writeSseFrame(client.res, event, data);
      } else if (target.kind === 'mechanic' && client.role === 'mechanic' && client.id === target.id) {
        SseObserver.writeSseFrame(client.res, event, data);
      } else if (target.kind === 'mechanics' && client.role === 'mechanic') {
        if (!allowedMechanicSet || allowedMechanicSet.has(client.id)) {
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

  initSocketServer(httpServer, corsOrigins) {
    this.#io = new Server(httpServer, {
      cors: {
        origin: corsOrigins || '*',
        methods: ['GET', 'POST']
      }
    });

    this.#io.use((socket, next) => {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      try {
        const decoded = verifyToken(token);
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

      socket.on('request:join', (requestId) => {
        if (requestId) {
          socket.join(`request:${String(requestId)}`);
        }
      });

      socket.on('request:leave', (requestId) => {
        if (requestId) {
          socket.leave(`request:${String(requestId)}`);
        }
      });
    });

    return this.#io;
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
    const ids =
      Array.isArray(mechanicIds) && mechanicIds.length > 0
        ? mechanicIds.map((id) => String(id))
        : null;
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
