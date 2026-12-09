process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/orvba_security_test_db';
process.env.JWT_SECRET =
  process.env.JWT_SECRET || require('node:crypto').randomBytes(48).toString('hex');
process.env.CORS_ORIGINS =
  process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001,http://localhost:5173';
process.env.ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'sec-admin';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'sec-admin-password-1234';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { io: ioClient } = require('socket.io-client');
const { startServer } = require('../server');
const { runMigrations } = require('../src/db/migrate');
const { stopWorker } = require('../src/services/jobQueue');
const {
  RealtimeEventHub,
  IEventObserver
} = require('../src/patterns/RealtimeEventHub');
const {
  GeoHaversineStrategy,
  DispatchMatcher
} = require('../src/patterns/DispatchMatcher');
const Admin = require('../src/models/Admin');
const User = require('../src/models/User');
const Mechanic = require('../src/models/Mechanic');
const ServiceCategory = require('../src/models/ServiceCategory');
const Request = require('../src/models/Request');
const Message = require('../src/models/Message');
const Attachment = require('../src/models/Attachment');
const Payment = require('../src/models/Payment');
const Feedback = require('../src/models/Feedback');
const RefreshToken = require('../src/models/RefreshToken');
const JobLog = require('../src/models/JobLog');

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

let server;
let baseUrl;
const createdFiles = [];
const openSockets = [];

function trackSocket(sock) {
  openSockets.push(sock);
  return sock;
}

async function apiJson(urlPath, { method = 'GET', token = null, body = undefined } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (_e) {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const sock = trackSocket(ioClient(baseUrl, {
      auth: { token },
      transports: ['websocket']
    }));
    const timer = setTimeout(() => reject(new Error('Socket connect timeout')), 4000);
    sock.on('connect', () => {
      clearTimeout(timer);
      resolve(sock);
    });
    sock.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function joinRoom(sock, requestId) {
  return new Promise((resolve) => {
    sock.emit('request:join', requestId, (ack) => resolve(ack));
  });
}

describe('Security Hardening & Regression Suite (TC-46..TC-55)', {
  skip: process.env.ORVBA_SKIP_DB_INTEGRATION_TESTS === '1'
    ? 'MongoDB is unavailable at 127.0.0.1:27017.'
    : false
}, () => {
  const ctx = {};

  before(async () => {
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([
      Admin.deleteMany({}),
      User.deleteMany({}),
      Mechanic.deleteMany({}),
      ServiceCategory.deleteMany({}),
      Request.deleteMany({}),
      Message.deleteMany({}),
      Attachment.deleteMany({}),
      Payment.deleteMany({}),
      Feedback.deleteMany({}),
      RefreshToken.deleteMany({}),
      JobLog.deleteMany({})
    ]);
    await mongoose.disconnect();
    await runMigrations();
    server = await startServer(0);
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Login Admin
    const adm = await apiJson('/api/v1/admin/auth/login', {
      method: 'POST',
      body: { username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD }
    });
    ctx.adminToken = adm.data.token;

    // Categories
    const cats = await apiJson('/api/v1/categories');
    ctx.catBattery = cats.data.categories[0].id;
    ctx.catOther = cats.data.categories[1].id;

    // Register Users (Owner + Unrelated)
    const u1 = await apiJson('/api/v1/user/auth/register', {
      method: 'POST',
      body: { name: 'Owner One', email: 'owner1@sec.com', phone: '01000001111', password: 'password123' }
    });
    ctx.u1Token = u1.data.token;

    const u2 = await apiJson('/api/v1/user/auth/register', {
      method: 'POST',
      body: { name: 'Outsider Two', email: 'user2@sec.com', phone: '01000002222', password: 'password123' }
    });
    ctx.u2Token = u2.data.token;

    // Mechanics: Nearby Eligible, Far Away, Offline, Blocked, Wrong Category
    const regMech = async (name, email, phone, location, coords, categoryIds) => {
      const r = await apiJson('/api/v1/mechanic/auth/register', {
        method: 'POST',
        body: { name, email, phone, location, coordinates: coords, categoryIds, password: 'password123' }
      });
      return r.data.mechanic.id;
    };
    ctx.mNearId = await regMech('Near Garage', 'm1@sec.com', '01100001111', 'Nasr City, Cairo', { lat: 30.0561, lng: 31.3301 }, [ctx.catBattery]);
    ctx.mFarId = await regMech('Alex Garage', 'm2@sec.com', '01100002222', 'Alexandria, Cairo Road', { lat: 31.2001, lng: 29.9187 }, [ctx.catBattery]);
    ctx.mOfflineId = await regMech('Offline Garage', 'm3@sec.com', '01100003333', 'Nasr City, Cairo', { lat: 30.057, lng: 31.331 }, [ctx.catBattery]);
    ctx.mBlockedId = await regMech('Blocked Garage', 'm4@sec.com', '01100004444', 'Nasr City, Cairo', { lat: 30.057, lng: 31.331 }, [ctx.catBattery]);
    ctx.mWrongCatId = await regMech('Tires Garage', 'm5@sec.com', '01100005555', 'Nasr City, Cairo', { lat: 30.0565, lng: 31.3305 }, [ctx.catOther]);

    for (const mid of [ctx.mNearId, ctx.mFarId, ctx.mOfflineId, ctx.mWrongCatId]) {
      await apiJson(`/api/v1/admin/mechanics/${mid}/status`, {
        method: 'PATCH',
        token: ctx.adminToken,
        body: { status: 'Allowed' }
      });
    }
    await apiJson(`/api/v1/admin/mechanics/${ctx.mBlockedId}/status`, {
      method: 'PATCH',
      token: ctx.adminToken,
      body: { status: 'Blocked' }
    });

    ctx.mNearToken = (await apiJson('/api/v1/mechanic/auth/login', { method: 'POST', body: { ident: 'm1@sec.com', password: 'password123' } })).data.token;
    ctx.mFarToken = (await apiJson('/api/v1/mechanic/auth/login', { method: 'POST', body: { ident: 'm2@sec.com', password: 'password123' } })).data.token;
    ctx.mOfflineToken = (await apiJson('/api/v1/mechanic/auth/login', { method: 'POST', body: { ident: 'm3@sec.com', password: 'password123' } })).data.token;
    ctx.mWrongCatToken = (await apiJson('/api/v1/mechanic/auth/login', { method: 'POST', body: { ident: 'm5@sec.com', password: 'password123' } })).data.token;

    await apiJson('/api/v1/mechanic/availability', {
      method: 'PATCH',
      token: ctx.mOfflineToken,
      body: { isAvailable: false }
    });
  });

  after(async () => {
    stopWorker();
    for (const sock of openSockets) {
      try {
        sock.disconnect();
      } catch (_e) {}
    }
    for (const fn of createdFiles) {
      const p = path.join(__dirname, '..', 'uploads', fn);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
    if (server) {
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('TC-46 (Issue 2): empty and undefined emitToMechanics targets never broadcast globally', () => {
    const hub = RealtimeEventHub.getInstance();
    const calls = [];
    class SpyObserver extends IEventObserver {
      onEvent(target, event, data) {
        calls.push({ target, event, data });
      }
    }
    const spy = new SpyObserver();
    hub.subscribe(spy);
    try {
      hub.emitToMechanics([], 'broadcast:new', { requestId: 'x' });
      hub.emitToMechanics(undefined, 'broadcast:new', { requestId: 'x' });
      hub.emitToMechanics(null, 'broadcast:new', { requestId: 'x' });
      assert.equal(calls.length, 0);

      hub.emitToMechanics(['m1', 'm1', 'm2'], 'broadcast:new', { requestId: 'x' });
      assert.equal(calls.length, 1);
      assert.deepEqual(calls[0].target.ids, ['m1', 'm2']);
    } finally {
      hub.unsubscribe(spy);
    }

    // Also confirm DispatchMatcher returns scope:'none' and empty matches outside radius
    const matcher = new DispatchMatcher(new GeoHaversineStrategy());
    const farOnly = [{ _id: 'f1', location: 'Cairo', coordinates: { lat: 31.2, lng: 29.9 }, averageRating: 5 }];
    const emptyMatch = matcher.match(farOnly, 'Cairo', { lat: 30.058, lng: 31.335 }, 5);
    assert.equal(emptyMatch.scope, 'none');
    assert.equal(emptyMatch.matches.length, 0);
  });

  it('TC-47 (Issue 2): targeted broadcast reaches only eligible nearby mechanic (excludes offline, blocked, wrong category, far)', async () => {
    const nearSock = await connectSocket(ctx.mNearToken);
    const farSock = await connectSocket(ctx.mFarToken);
    const offlineSock = await connectSocket(ctx.mOfflineToken);
    const wrongCatSock = await connectSocket(ctx.mWrongCatToken);

    const events = { near: [], far: [], offline: [], wrongCat: [] };
    nearSock.on('broadcast:new', (p) => events.near.push(p));
    farSock.on('broadcast:new', (p) => events.far.push(p));
    offlineSock.on('broadcast:new', (p) => events.offline.push(p));
    wrongCatSock.on('broadcast:new', (p) => events.wrongCat.push(p));

    const res = await apiJson('/api/v1/user/requests/broadcast', {
      method: 'POST',
      token: ctx.u1Token,
      body: {
        location: 'Nasr City, Cairo',
        coordinates: { lat: 30.058, lng: 31.335 },
        radiusKm: 5,
        categoryId: ctx.catBattery,
        issueDescription: 'Dead battery near Abbassia'
      }
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.notifiedCount, 1);
    ctx.targetedReqId = res.data.request._id;

    await new Promise((r) => setTimeout(r, 250));
    assert.equal(events.near.length, 1);
    assert.equal(events.far.length, 0);
    assert.equal(events.offline.length, 0);
    assert.equal(events.wrongCat.length, 0);

    // Confirm broadcast feeds enforce same strict eligibility
    assert.equal((await apiJson('/api/v1/mechanic/broadcasts', { token: ctx.mNearToken })).data.broadcasts.length, 1);
    assert.equal((await apiJson('/api/v1/mechanic/broadcasts', { token: ctx.mFarToken })).data.broadcasts.length, 0);
    assert.equal((await apiJson('/api/v1/mechanic/broadcasts', { token: ctx.mOfflineToken })).data.broadcasts.length, 0);
    assert.equal((await apiJson('/api/v1/mechanic/broadcasts', { token: ctx.mWrongCatToken })).data.broadcasts.length, 0);

    nearSock.disconnect();
    farSock.disconnect();
    offlineSock.disconnect();
    wrongCatSock.disconnect();
  });

  it('TC-48 (Issue 1): Socket.IO request:join rejects pending broadcast targets, unrelated users, malformed/missing/cancelled IDs, and allows only owner & assigned mechanic', async () => {
    const ownerSock = await connectSocket(ctx.u1Token);
    const outsiderSock = await connectSocket(ctx.u2Token);
    const targetedNotClaimedSock = await connectSocket(ctx.mNearToken);
    const unrelatedMechSock = await connectSocket(ctx.mFarToken);

    // Owner joins active request room -> allowed
    const ackOwner = await joinRoom(ownerSock, ctx.targetedReqId);
    assert.equal(ackOwner.ok, true);

    // Targeted broadcast mechanic CANNOT access private chat room before accepting job
    const ackBeforeClaim = await joinRoom(targetedNotClaimedSock, ctx.targetedReqId);
    assert.equal(ackBeforeClaim.ok, false);
    assert.equal(ackBeforeClaim.status, 403);

    // Unrelated user rejected
    const ackOutsider = await joinRoom(outsiderSock, ctx.targetedReqId);
    assert.equal(ackOutsider.ok, false);
    assert.equal(ackOutsider.status, 403);

    // Malformed & nonexistent ObjectIds rejected
    assert.equal((await joinRoom(ownerSock, 'bad-id')).status, 400);
    assert.equal((await joinRoom(ownerSock, new mongoose.Types.ObjectId().toString())).status, 404);

    // Mechanic accepts job -> now allowed into private room, unrelated mechanic still denied
    const claim = await apiJson(`/api/v1/mechanic/broadcasts/${ctx.targetedReqId}/accept`, {
      method: 'POST',
      token: ctx.mNearToken
    });
    assert.equal(claim.status, 200);

    const ackAssigned = await joinRoom(targetedNotClaimedSock, ctx.targetedReqId);
    assert.equal(ackAssigned.ok, true);
    assert.equal((await joinRoom(unrelatedMechSock, ctx.targetedReqId)).status, 403);

    // Verify unauthorized sockets do NOT receive private room chat messages
    const leakedToOutsider = [];
    const leakedToUnrelatedMech = [];
    const receivedByAssigned = [];
    outsiderSock.on('chat:message', (m) => leakedToOutsider.push(m));
    unrelatedMechSock.on('chat:message', (m) => leakedToUnrelatedMech.push(m));
    targetedNotClaimedSock.on('chat:message', (m) => receivedByAssigned.push(m));

    await apiJson(`/api/v1/user/requests/${ctx.targetedReqId}/messages`, {
      method: 'POST',
      token: ctx.u1Token,
      body: { body: 'Secret gate code 9944' }
    });
    const hub = RealtimeEventHub.getInstance();
    hub.emitToRequestRoom(ctx.targetedReqId, 'chat:message', {
      id: 'room-only-probe',
      requestId: ctx.targetedReqId,
      body: 'Room scoped probe'
    });
    await new Promise((r) => setTimeout(r, 200));

    assert.ok(receivedByAssigned.some((m) => m.id === 'room-only-probe'));
    assert.ok(receivedByAssigned.some((m) => m.body === 'Secret gate code 9944'));
    assert.equal(leakedToOutsider.length, 0);
    assert.equal(leakedToUnrelatedMech.length, 0);

    // Cancelled request room cannot be joined
    const bcCancel = await apiJson('/api/v1/user/requests/broadcast', {
      method: 'POST',
      token: ctx.u1Token,
      body: { location: 'Nasr City', issueDescription: 'Temporary test' }
    });
    const cancelId = bcCancel.data.request._id;
    await apiJson(`/api/v1/user/requests/${cancelId}`, { method: 'DELETE', token: ctx.u1Token });
    const ackCancelled = await joinRoom(ownerSock, cancelId);
    assert.equal(ackCancelled.ok, false);
    assert.equal(ackCancelled.status, 403);

    ownerSock.disconnect();
    outsiderSock.disconnect();
    targetedNotClaimedSock.disconnect();
    unrelatedMechSock.disconnect();
  });

  it('TC-49 (Issue 3 & 4): Attachment uploads enforce participant auth, magic bytes, anti-hijack & private file download control', async () => {
    const uploadFile = async (token, reqId, blob, filename) => {
      const form = new FormData();
      form.append('file', blob, filename);
      if (reqId !== undefined) form.append('requestId', reqId);
      const res = await fetch(`${baseUrl}/api/v1/uploads`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form
      });
      return { status: res.status, data: await res.json() };
    };

    const uploadCountBefore = fs.readdirSync(path.join(__dirname, '..', 'uploads')).length;

    // 1. Unrelated user & unassigned mechanic cannot attach to another request
    const unauthUp = await uploadFile(ctx.u2Token, ctx.targetedReqId, new Blob([VALID_PNG], { type: 'image/png' }), 'photo.png');
    assert.equal(unauthUp.status, 403);
    const unauthMechUp = await uploadFile(ctx.mFarToken, ctx.targetedReqId, new Blob([VALID_PNG], { type: 'image/png' }), 'photo.png');
    assert.equal(unauthMechUp.status, 403);

    // 2. Malformed & nonexistent requestId rejected
    assert.equal((await uploadFile(ctx.u1Token, 'invalid-id', new Blob([VALID_PNG], { type: 'image/png' }), 'photo.png')).status, 400);
    assert.equal((await uploadFile(ctx.u1Token, new mongoose.Types.ObjectId().toString(), new Blob([VALID_PNG], { type: 'image/png' }), 'photo.png')).status, 404);

    // 3. Magic bytes mismatch / fake MIME / wrong extension rejected cleanly
    assert.equal((await uploadFile(ctx.u1Token, ctx.targetedReqId, new Blob(['not-a-png'], { type: 'image/png' }), 'spoof.png')).status, 400);
    assert.equal((await uploadFile(ctx.u1Token, ctx.targetedReqId, new Blob([VALID_PNG], { type: 'image/png' }), 'xss.html')).status, 400);

    // Confirm zero orphaned files left on disk from all rejected uploads
    assert.equal(fs.readdirSync(path.join(__dirname, '..', 'uploads')).length, uploadCountBefore);

    // 4. Legitimate owner upload & assigned mechanic upload succeed
    const ownerUp = await uploadFile(ctx.u1Token, ctx.targetedReqId, new Blob([VALID_PNG], { type: 'image/png' }), 'battery.png');
    assert.equal(ownerUp.status, 201);
    const mechUp = await uploadFile(ctx.mNearToken, ctx.targetedReqId, new Blob([VALID_PNG], { type: 'image/png' }), 'proof.png');
    assert.equal(mechUp.status, 201);

    const a1 = await Attachment.findById(ownerUp.data.attachment.id).lean();
    const a2 = await Attachment.findById(mechUp.data.attachment.id).lean();
    createdFiles.push(a1.filename, a2.filename);

    // 5. Public static /uploads/ must NOT expose private diagnostic files
    const directStatic = await fetch(`${baseUrl}/uploads/${a1.filename}`);
    assert.notEqual(directStatic.headers.get('content-type') || '', 'image/png');

    // 6. Private /api/v1/attachments/:id/file enforces authorization
    assert.equal((await fetch(`${baseUrl}${ownerUp.data.attachment.url}`)).status, 401);
    assert.equal((await fetch(`${baseUrl}${ownerUp.data.attachment.url}`, { headers: { Authorization: `Bearer ${ctx.u2Token}` } })).status, 403);
    assert.equal((await fetch(`${baseUrl}${ownerUp.data.attachment.url}`, { headers: { Authorization: `Bearer ${ctx.mFarToken}` } })).status, 403);
    assert.equal((await fetch(`${baseUrl}${ownerUp.data.attachment.url}`, { headers: { Authorization: `Bearer ${ctx.u1Token}` } })).status, 200);
    assert.equal((await fetch(`${baseUrl}${ownerUp.data.attachment.url}`, { headers: { Authorization: `Bearer ${ctx.mNearToken}` } })).status, 200);
    assert.equal((await fetch(`${baseUrl}${ownerUp.data.attachment.url}`, { headers: { Authorization: `Bearer ${ctx.adminToken}` } })).status, 200);

    // 7. Pre-request staged attachment cannot be hijacked by another user
    const staged = await uploadFile(ctx.u1Token, undefined, new Blob([VALID_PNG], { type: 'image/png' }), 'staged.png');
    assert.equal(staged.status, 201);
    const stagedDoc = await Attachment.findById(staged.data.attachment.id).lean();
    createdFiles.push(stagedDoc.filename);

    const hijack = await apiJson('/api/v1/user/requests/broadcast', {
      method: 'POST',
      token: ctx.u2Token,
      body: { location: 'Nasr City', issueDescription: 'Hijack attempt', attachmentIds: [staged.data.attachment.id] }
    });
    assert.equal(hijack.status, 403);
  });

  it('TC-50 (Part 4): canonical sortBy parameter sorts mechanics cleanly and rejects invalid sortBy values', async () => {
    const byDist = await apiJson('/api/v1/user/mechanics?sortBy=distance&lat=30.056&lng=31.33', { token: ctx.u1Token });
    assert.equal(byDist.status, 200);
    assert.equal(byDist.data.mechanics[0].id, ctx.mNearId);

    const badSort = await apiJson('/api/v1/user/mechanics?sortBy=invalid_field', { token: ctx.u1Token });
    assert.equal(badSort.status, 400);
  });

  it('TC-51 (Issue 1 & Auth): blocking a mechanic revokes live HTTP/SSE/Socket access immediately', async () => {
    const mWrongSock = await connectSocket(ctx.mWrongCatToken);
    const disconnectPromise = new Promise((resolve) => {
      mWrongSock.once('disconnect', resolve);
      setTimeout(resolve, 1000);
    });
    const block = await apiJson(`/api/v1/admin/mechanics/${ctx.mWrongCatId}/status`, {
      method: 'PATCH',
      token: ctx.adminToken,
      body: { status: 'Blocked' }
    });
    assert.equal(block.status, 200);
    await disconnectPromise;

    const blockedApi = await apiJson('/api/v1/mechanic/profile', { token: ctx.mWrongCatToken });
    assert.equal(blockedApi.status, 403);
    assert.equal(mWrongSock.connected, false);
  });

  it('TC-52 (Issue 3 & SSE): rejects oversized (>5MB) uploads without leaving disk files and enforces SSE role auth', async () => {
    const uploadCountBefore = fs.readdirSync(path.join(__dirname, '..', 'uploads')).length;
    const oversized = Buffer.concat([VALID_PNG, Buffer.alloc(5 * 1024 * 1024 + 64, 0)]);
    const form = new FormData();
    form.append('file', new Blob([oversized], { type: 'image/png' }), 'huge.png');
    const upRes = await fetch(`${baseUrl}/api/v1/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ctx.u1Token}` },
      body: form
    });
    assert.equal(upRes.status, 400);
    assert.equal(fs.readdirSync(path.join(__dirname, '..', 'uploads')).length, uploadCountBefore);

    assert.equal((await fetch(`${baseUrl}/api/v1/events/mechanic`)).status, 401);
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/events/mechanic`, { headers: { Authorization: `Bearer ${ctx.u1Token}` } })).status,
      403
    );
  });
});
