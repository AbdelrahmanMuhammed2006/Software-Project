process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/orvba_test_db';
process.env.JWT_SECRET = require('node:crypto').randomBytes(48).toString('hex');
process.env.CORS_ORIGINS = 'http://localhost:3000,http://localhost:3001,http://localhost:5173';
process.env.ADMIN_USERNAME = 'test-admin';
process.env.ADMIN_PASSWORD = 'test-admin-password-1234';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { io: ioClient } = require('socket.io-client');
const { startServer } = require('../server');
const { runMigrations } = require('../src/db/migrate');
const { stopWorker } = require('../src/services/jobQueue');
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

let server;
let baseUrl;
let state = {};

async function reqJson(urlPath, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    data = text;
  }
  return { status: res.status, data };
}

describe('ORVBA Capstone Full-Stack Test Suite (20 Tests)', {
  skip: process.env.ORVBA_SKIP_DB_INTEGRATION_TESTS === '1'
    ? 'MongoDB is unavailable at 127.0.0.1:27017; start MongoDB and rerun npm test.'
    : false
}, () => {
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
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    stopWorker();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('1. serves health checks and OpenAPI/Swagger documentation', async () => {
    const h1 = await reqJson('/api/health');
    const h2 = await reqJson('/api/v1/health');
    assert.equal(h1.status, 200);
    assert.equal(h1.data.status, 'ok');
    assert.equal(h1.data.database, 'connected');
    assert.equal(h2.status, 200);

    const spec = await reqJson('/api/v1/openapi.json');
    assert.equal(spec.status, 200);
    assert.ok(spec.data.paths['/api/v1/user/requests/broadcast']);

    const docs = await fetch(`${baseUrl}/api/v1/docs/`);
    assert.equal(docs.status, 200);
  });

  it('2. serves built React SPA routes across desktop/mobile entry points', async () => {
    for (const route of ['/', '/user', '/mechanic', '/admin', '/workspace']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200);
      const html = await res.text();
      assert.ok(html.includes('ORVBA'));
    }
  });

  it('3. lists default service categories and allows Admin to create new categories', async () => {
    const publicCats = await reqJson('/api/v1/categories');
    assert.equal(publicCats.status, 200);
    assert.ok(publicCats.data.categories.length >= 5);
    state.categoryId = publicCats.data.categories[0].id;

    const adminLogin = await reqJson('/api/v1/admin/auth/login', {
      method: 'POST',
      body: { username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD }
    });
    assert.equal(adminLogin.status, 200);
    state.adminToken = adminLogin.data.token;
    state.adminRefresh = adminLogin.data.refreshToken;

    const createdCat = await reqJson('/api/v1/admin/categories', {
      method: 'POST',
      token: state.adminToken,
      body: { name: 'EV High Voltage Rescue', baseEstimate: 75, description: 'Mobile EV charge & diagnostics' }
    });
    assert.equal(createdCat.status, 201);
  });

  it('4. registers User and issues rotating access + refresh tokens', async () => {
    const reg = await reqJson('/api/v1/user/auth/register', {
      method: 'POST',
      body: {
        name: 'Karim Driver',
        email: 'karim@example.com',
        phone: '01011112222',
        vehicleInfo: 'Toyota Corolla 2022',
        password: 'password123'
      }
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
    assert.ok(reg.data.refreshToken);
    state.userToken = reg.data.token;
    state.userRefresh = reg.data.refreshToken;
  });

  it('5. rotates User refresh token and rejects reuse of revoked refresh tokens', async () => {
    const rotated = await reqJson('/api/v1/user/auth/refresh', {
      method: 'POST',
      body: { refreshToken: state.userRefresh }
    });
    assert.equal(rotated.status, 200);
    assert.ok(rotated.data.token);
    assert.notEqual(rotated.data.refreshToken, state.userRefresh);

    const oldReuse = await reqJson('/api/v1/user/auth/refresh', {
      method: 'POST',
      body: { refreshToken: state.userRefresh }
    });
    assert.equal(oldReuse.status, 401);

    const reLogin = await reqJson('/api/v1/user/auth/login', {
      method: 'POST',
      body: { ident: 'karim@example.com', password: 'password123' }
    });
    assert.equal(reLogin.status, 200);
    state.userToken = reLogin.data.token;
    state.userRefresh = reLogin.data.refreshToken;
  });

  it('6. prevents NoSQL injection operators on authentication and query inputs', async () => {
    const injectRes = await reqJson('/api/v1/user/auth/login', {
      method: 'POST',
      body: { ident: { $ne: null }, password: { $gt: '' } }
    });
    assert.equal(injectRes.status, 400);

    const badJson = await fetch(`${baseUrl}/api/v1/user/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json'
    });
    assert.equal(badJson.status, 400);
  });

  it('7. enforces strict RBAC isolation across User, Mechanic, and Admin endpoints', async () => {
    const crossA = await reqJson('/api/v1/admin/overview', { token: state.userToken });
    assert.equal(crossA.status, 403);
    const crossB = await reqJson('/api/v1/user/requests', { token: state.adminToken });
    assert.equal(crossB.status, 403);
    const noAuth = await reqJson('/api/v1/mechanic/broadcasts');
    assert.equal(noAuth.status, 401);
  });

  it('8. registers Mechanics with categories, blocks Pending login, and allows Admin approval', async () => {
    const m1 = await reqJson('/api/v1/mechanic/auth/register', {
      method: 'POST',
      body: {
        name: 'Turbo Nasr City Garage',
        email: 'turbo@example.com',
        phone: '01033334444',
        location: 'Nasr City, Cairo',
        specialty: 'Engine & Battery',
        categoryIds: [state.categoryId],
        coordinates: { lat: 30.0561, lng: 31.3301 },
        password: 'password123'
      }
    });
    assert.equal(m1.status, 201);
    state.mech1Id = m1.data.mechanic.id;

    const m2 = await reqJson('/api/v1/mechanic/auth/register', {
      method: 'POST',
      body: {
        name: 'Express Cairo Rescue',
        email: 'express@example.com',
        phone: '01055556666',
        location: 'Nasr City, Cairo',
        specialty: 'Tires & Towing',
        categoryIds: [state.categoryId],
        coordinates: { lat: 30.0602, lng: 31.3405 },
        password: 'password123'
      }
    });
    assert.equal(m2.status, 201);
    state.mech2Id = m2.data.mechanic.id;

    const pendingLogin = await reqJson('/api/v1/mechanic/auth/login', {
      method: 'POST',
      body: { ident: 'turbo@example.com', password: 'password123' }
    });
    assert.equal(pendingLogin.status, 403);

    await reqJson(`/api/v1/admin/mechanics/${state.mech1Id}/status`, {
      method: 'PATCH',
      token: state.adminToken,
      body: { status: 'Allowed' }
    });
    await reqJson(`/api/v1/admin/mechanics/${state.mech2Id}/status`, {
      method: 'PATCH',
      token: state.adminToken,
      body: { status: 'Allowed' }
    });

    const login1 = await reqJson('/api/v1/mechanic/auth/login', {
      method: 'POST',
      body: { ident: 'turbo@example.com', password: 'password123' }
    });
    const login2 = await reqJson('/api/v1/mechanic/auth/login', {
      method: 'POST',
      body: { ident: '01055556666', password: 'password123' }
    });
    assert.equal(login1.status, 200);
    assert.equal(login2.status, 200);
    state.mech1Token = login1.data.token;
    state.mech2Token = login2.data.token;
  });

  it('9. uploads breakdown image attachment and rejects non-image uploads', async () => {
    const validPng = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const formGood = new FormData();
    formGood.append('file', new Blob([validPng], { type: 'image/png' }), 'tire.png');

    const upRes = await fetch(`${baseUrl}/api/v1/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.userToken}` },
      body: formGood
    });
    assert.equal(upRes.status, 201);
    const upData = await upRes.json();
    assert.ok(upData.attachment.url.startsWith('/api/v1/attachments/'));
    state.attachmentId = upData.attachment.id;

    const unauthServe = await fetch(`${baseUrl}${upData.attachment.url}`);
    assert.equal(unauthServe.status, 401);

    const serveRes = await fetch(`${baseUrl}${upData.attachment.url}`, {
      headers: { Authorization: `Bearer ${state.userToken}` }
    });
    assert.equal(serveRes.status, 200);

    const attDoc = await Attachment.findById(state.attachmentId).lean();
    if (attDoc) {
      const diskPath = path.join(__dirname, '..', 'uploads', attDoc.filename);
      if (fs.existsSync(diskPath)) {
        fs.unlinkSync(diskPath);
      }
    }

    const formBad = new FormData();
    formBad.append('file', new Blob(['hello'], { type: 'text/plain' }), 'bad.txt');
    const badRes = await fetch(`${baseUrl}/api/v1/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.userToken}` },
      body: formBad
    });
    assert.equal(badRes.status, 400);
  });

  it('10. delivers real-time WebSocket broadcast notifications via Socket.IO', async () => {
    const socket = ioClient(baseUrl, {
      auth: { token: state.mech1Token },
      transports: ['websocket']
    });

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket connect timeout')), 4000);
      socket.on('connect', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.on('connect_error', reject);
    });

    const receivedPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Broadcast socket event timeout')), 4000);
      socket.on('broadcast:new', (payload) => {
        clearTimeout(timer);
        resolve(payload);
      });
    });

    const bcRes = await reqJson('/api/v1/user/requests/broadcast', {
      method: 'POST',
      token: state.userToken,
      body: {
        location: 'Nasr City, Abbas El Akkad',
        coordinates: { lat: 30.058, lng: 31.335 },
        radiusKm: 15,
        urgency: 'Emergency',
        categoryId: state.categoryId,
        attachmentIds: [state.attachmentId],
        vehicleInfo: 'Toyota Corolla 2022',
        issueDescription: 'Alternator failure on highway'
      }
    });
    assert.equal(bcRes.status, 201);
    assert.equal(bcRes.data.notifiedCount, 2);
    state.broadcastId = bcRes.data.request._id;

    const socketPayload = await receivedPromise;
    assert.equal(socketPayload.requestId, state.broadcastId);
    socket.disconnect();
  });

  it('11. enforces atomic broadcast first-accept-wins and removes job from other mechanics', async () => {
    const feed1Before = await reqJson('/api/v1/mechanic/broadcasts', { token: state.mech1Token });
    const feed2Before = await reqJson('/api/v1/mechanic/broadcasts', { token: state.mech2Token });
    assert.equal(feed1Before.data.broadcasts.length, 1);
    assert.equal(feed2Before.data.broadcasts.length, 1);

    const [acceptA, acceptB] = await Promise.all([
      reqJson(`/api/v1/mechanic/broadcasts/${state.broadcastId}/accept`, {
        method: 'POST',
        token: state.mech1Token
      }),
      reqJson(`/api/v1/mechanic/broadcasts/${state.broadcastId}/accept`, {
        method: 'POST',
        token: state.mech2Token
      })
    ]);

    assert.deepEqual([acceptA.status, acceptB.status].sort(), [200, 409]);
    state.winnerToken = acceptA.status === 200 ? state.mech1Token : state.mech2Token;
    state.loserToken = acceptA.status === 200 ? state.mech2Token : state.mech1Token;

    const feed1After = await reqJson('/api/v1/mechanic/broadcasts', { token: state.winnerToken });
    const feed2After = await reqJson('/api/v1/mechanic/broadcasts', { token: state.loserToken });
    assert.equal(feed1After.data.broadcasts.length, 0);
    assert.equal(feed2After.data.broadcasts.length, 0);
  });

  it('12. supports live in-request chat between User and assigned Mechanic while blocking outsiders', async () => {
    const userMsg = await reqJson(`/api/v1/user/requests/${state.broadcastId}/messages`, {
      method: 'POST',
      token: state.userToken,
      body: { body: 'Near gate 3 beside fuel station.' }
    });
    assert.equal(userMsg.status, 201);

    const mechMsg = await reqJson(`/api/v1/mechanic/requests/${state.broadcastId}/messages`, {
      method: 'POST',
      token: state.winnerToken,
      body: { body: 'On my way, ETA 8 minutes.' }
    });
    assert.equal(mechMsg.status, 201);

    const history = await reqJson(`/api/v1/user/requests/${state.broadcastId}/messages`, {
      token: state.userToken
    });
    assert.equal(history.status, 200);
    assert.equal(history.data.messages.length, 2);

    const outsider = await reqJson(`/api/v1/mechanic/requests/${state.broadcastId}/messages`, {
      token: state.loserToken
    });
    assert.equal(outsider.status, 403);
  });

  it('13. processes Mechanic invoicing and User payment checkout with duplicate-pay guard', async () => {
    const inv = await reqJson(`/api/v1/mechanic/requests/${state.broadcastId}/invoice`, {
      method: 'POST',
      token: state.winnerToken,
      body: { amount: 85, currency: 'USD', notes: 'Alternator belt + roadside labor' }
    });
    assert.equal(inv.status, 201);
    const paymentId = inv.data.payment._id;

    const listPay = await reqJson('/api/v1/user/payments', { token: state.userToken });
    assert.equal(listPay.status, 200);
    assert.equal(listPay.data.payments.length, 1);

    const payRes = await reqJson(`/api/v1/user/payments/${paymentId}/pay`, {
      method: 'POST',
      token: state.userToken,
      body: { method: 'card' }
    });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.data.payment.status, 'Paid');
    assert.ok(payRes.data.payment.transactionRef.startsWith('TXN-'));

    const doublePay = await reqJson(`/api/v1/user/payments/${paymentId}/pay`, {
      method: 'POST',
      token: state.userToken,
      body: { method: 'card' }
    });
    assert.equal(doublePay.status, 409);
  });

  it('14. completes job lifecycle and aggregates Mechanic star rating & written review', async () => {
    const p1 = await reqJson(`/api/v1/mechanic/requests/${state.broadcastId}/status`, {
      method: 'PATCH',
      token: state.winnerToken,
      body: { status: 'In Progress' }
    });
    assert.equal(p1.status, 200);

    const p2 = await reqJson(`/api/v1/mechanic/requests/${state.broadcastId}/status`, {
      method: 'PATCH',
      token: state.winnerToken,
      body: { status: 'Completed' }
    });
    assert.equal(p2.status, 200);

    const rate = await reqJson(`/api/v1/user/requests/${state.broadcastId}/rate`, {
      method: 'POST',
      token: state.userToken,
      body: { rating: 5, review: 'Super fast arrival!' }
    });
    assert.equal(rate.status, 200);

    const prof = await reqJson('/api/v1/mechanic/profile', { token: state.winnerToken });
    assert.equal(prof.data.mechanic.averageRating, 5);
    assert.equal(prof.data.mechanic.completedJobs, 1);
  });

  it('15. supports per-mechanic broadcast dismiss and user cancellation', async () => {
    const bc2 = await reqJson('/api/v1/user/requests/broadcast', {
      method: 'POST',
      token: state.userToken,
      body: { location: 'Nasr City', issueDescription: 'Flat rear tire' }
    });
    assert.equal(bc2.status, 201);
    const bc2Id = bc2.data.request._id;

    const dismiss = await reqJson(`/api/v1/mechanic/broadcasts/${bc2Id}/dismiss`, {
      method: 'POST',
      token: state.mech1Token
    });
    assert.equal(dismiss.status, 200);

    const m1Feed = await reqJson('/api/v1/mechanic/broadcasts', { token: state.mech1Token });
    const m2Feed = await reqJson('/api/v1/mechanic/broadcasts', { token: state.mech2Token });
    assert.equal(m1Feed.data.broadcasts.length, 0);
    assert.equal(m2Feed.data.broadcasts.length, 1);

    const cancel = await reqJson(`/api/v1/user/requests/${bc2Id}`, {
      method: 'DELETE',
      token: state.userToken
    });
    assert.equal(cancel.status, 200);

    const m2AfterCancel = await reqJson('/api/v1/mechanic/broadcasts', { token: state.mech2Token });
    assert.equal(m2AfterCancel.data.broadcasts.length, 0);
  });

  it('16. retains optional mechanic search, category filtering, pagination, and direct request', async () => {
    const search = await reqJson(
      `/api/v1/user/mechanics?search=Express&categoryId=${state.categoryId}&page=1&limit=5`,
      { token: state.userToken }
    );
    assert.equal(search.status, 200);
    assert.equal(search.data.mechanics.length, 1);
    assert.equal(search.data.mechanics[0].id, state.mech2Id);
    assert.equal(search.data.pagination.total, 1);

    const direct = await reqJson('/api/v1/user/requests/direct', {
      method: 'POST',
      token: state.userToken,
      body: { mechanicId: state.mech2Id, location: 'Heliopolis', issueDescription: 'Battery jumpstart' }
    });
    assert.equal(direct.status, 201);
  });

  it('17. executes background job queue for analytics snapshots and stale broadcast expiry', async () => {
    const overdue = await Request.create({
      requestType: 'broadcast',
      userId: (await User.findOne({ email: 'karim@example.com' }))._id,
      issueDescription: 'Old unclaimed breakdown',
      location: 'Giza',
      status: 'Pending',
      expiresAt: new Date(Date.now() - 60000)
    });

    const expireRun = await reqJson('/api/v1/admin/jobs/run', {
      method: 'POST',
      token: state.adminToken,
      body: { jobType: 'expire_stale_broadcasts' }
    });
    assert.equal(expireRun.status, 201);
    assert.equal(expireRun.data.job.processedCount, 1);

    const updatedOverdue = await Request.findById(overdue._id);
    assert.equal(updatedOverdue.status, 'Cancelled');

    const snapRun = await reqJson('/api/v1/admin/jobs/run', {
      method: 'POST',
      token: state.adminToken,
      body: { jobType: 'analytics_snapshot' }
    });
    assert.equal(snapRun.status, 201);

    const jobList = await reqJson('/api/v1/admin/jobs', { token: state.adminToken });
    assert.equal(jobList.status, 200);
    assert.ok(jobList.data.jobs.length >= 2);
  });

  it('18. provides Admin chart aggregations, server-side pagination, and multi-criteria filtering', async () => {
    const overview = await reqJson('/api/v1/admin/overview', { token: state.adminToken });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.stats.totalRevenue, 85);
    assert.equal(overview.data.charts.requestsByStatus.Completed, 1);
    assert.ok(overview.data.charts.requestsByUrgency.Emergency >= 1);

    const pagedReqs = await reqJson(
      '/api/v1/admin/requests?page=1&limit=1&type=broadcast&status=Completed',
      { token: state.adminToken }
    );
    assert.equal(pagedReqs.status, 200);
    assert.equal(pagedReqs.data.requests.length, 1);
    assert.equal(pagedReqs.data.requests[0].review, 'Super fast arrival!');
    assert.equal(pagedReqs.data.pagination.page, 1);
    assert.equal(pagedReqs.data.pagination.total, 1);
  });

  it('19. handles OTP password reset, feedback submission, and feedback moderation', async () => {
    const forgot = await reqJson('/api/v1/user/auth/forgot-password', {
      method: 'POST',
      body: { email: 'karim@example.com' }
    });
    assert.equal(forgot.status, 200);
    assert.ok(forgot.data.demoOtp);

    const reset = await reqJson('/api/v1/user/auth/reset-password', {
      method: 'POST',
      body: { email: 'karim@example.com', otp: forgot.data.demoOtp, newPassword: 'newpassword456' }
    });
    assert.equal(reset.status, 200);

    const fb = await reqJson('/api/v1/user/feedback', {
      method: 'POST',
      token: state.userToken,
      body: { category: 'Service Quality', message: 'Great broadcast speed!' }
    });
    assert.equal(fb.status, 201);

    const fbList = await reqJson('/api/v1/admin/feedback?role=user&page=1&limit=5', {
      token: state.adminToken
    });
    assert.equal(fbList.status, 200);
    assert.equal(fbList.data.feedbacks.length, 1);

    const delFb = await reqJson(`/api/v1/admin/feedback/${fbList.data.feedbacks[0].id}`, {
      method: 'DELETE',
      token: state.adminToken
    });
    assert.equal(delFb.status, 200);
  });

  it('20. updates Admin password and enforces Mechanic blocking', async () => {
    const passRes = await reqJson('/api/v1/admin/password', {
      method: 'PUT',
      token: state.adminToken,
      body: { currentPassword: process.env.ADMIN_PASSWORD, newPassword: 'admin456' }
    });
    assert.equal(passRes.status, 200);

    const adminNewLogin = await reqJson('/api/v1/admin/auth/login', {
      method: 'POST',
      body: { username: process.env.ADMIN_USERNAME || 'admin', password: 'admin456' }
    });
    assert.equal(adminNewLogin.status, 200);

    const block = await reqJson(`/api/v1/admin/mechanics/${state.mech2Id}/status`, {
      method: 'PATCH',
      token: state.adminToken,
      body: { status: 'Blocked' }
    });
    assert.equal(block.status, 200);

    const blockedLogin = await reqJson('/api/v1/mechanic/auth/login', {
      method: 'POST',
      body: { ident: 'express@example.com', password: 'password123' }
    });
    assert.equal(blockedLogin.status, 403);
  });
});
