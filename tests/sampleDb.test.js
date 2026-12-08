const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { validateSampleImportTarget } = require('../src/db/importSample');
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
const MODELS = {
  admins: Admin,
  users: User,
  mechanics: Mechanic,
  servicecategories: ServiceCategory,
  requests: Request,
  messages: Message,
  attachments: Attachment,
  payments: Payment,
  feedbacks: Feedback,
  refreshtokens: RefreshToken,
  joblogs: JobLog
};
const DATA_FILE = path.join(__dirname, '..', 'database', 'orvba_web_database.json');

const LOCAL_ENV = {
  NODE_ENV: 'development',
  MONGO_URI: 'mongodb://127.0.0.1:27017/orvba_web_local',
  JWT_SECRET: 'local-test-secret-that-is-at-least-32-characters',
  ADMIN_USERNAME: 'local-admin',
  ADMIN_PASSWORD: 'local-admin-password-123',
  CORS_ORIGINS: 'http://localhost:3000'
};

test('sample import accepts only the dedicated local database', async () => {
  assert.equal(await validateSampleImportTarget(LOCAL_ENV), LOCAL_ENV.MONGO_URI);
  await assert.rejects(
    validateSampleImportTarget({ ...LOCAL_ENV, NODE_ENV: 'production' }),
    /disabled in production/
  );
  await assert.rejects(
    validateSampleImportTarget({
      ...LOCAL_ENV,
      MONGO_URI: 'mongodb+srv://cluster.example.net/orvba_web_local'
    }),
    /only accepts/
  );
  await assert.rejects(
    validateSampleImportTarget({
      ...LOCAL_ENV,
      MONGO_URI: 'mongodb://localhost:27017/orvba_db'
    }),
    /only accepts/
  );
  await assert.rejects(
    validateSampleImportTarget({ ...LOCAL_ENV, JWT_SECRET: '' }),
    /Missing required environment variable/
  );
});

test('synthetic sample dataset contains all 11 collections and no usable passwords', () => {
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const required = [
    'admins', 'users', 'mechanics', 'servicecategories', 'requests',
    'messages', 'attachments', 'payments', 'feedbacks', 'refreshtokens', 'joblogs'
  ];

  assert.equal(raw.type, 'synthetic-sample-dataset');
  assert.equal(raw.containsProductionData, false);
  assert.equal(raw.containsUsableCredentials, false);
  assert.deepEqual(Object.keys(raw.collections).sort(), required.sort());
  for (const roleCollection of ['admins', 'users', 'mechanics']) {
    assert.match(raw.collections[roleCollection][0].password, /^\$2[aby]\$\d{2}\$/);
  }
});

test('all synthetic sample documents satisfy their Mongoose schema validators', () => {
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  for (const [collection, Model] of Object.entries(MODELS)) {
    for (const record of raw.collections[collection]) {
      const error = new Model(record).validateSync();
      assert.equal(error, undefined, `${collection} sample should validate`);
    }
  }
});

test('synthetic sample references resolve to records in the included collections', () => {
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const c = raw.collections;
  const ids = (name) => new Set(c[name].map((record) => String(record._id)));
  const users = ids('users');
  const mechanics = ids('mechanics');
  const categories = ids('servicecategories');
  const requests = ids('requests');
  const attachments = ids('attachments');

  for (const mechanic of c.mechanics) {
    assert.ok(mechanic.categories.every((id) => categories.has(String(id))));
  }
  for (const request of c.requests) {
    assert.ok(users.has(String(request.userId)));
    assert.ok(mechanics.has(String(request.mechanicId)));
    assert.ok(categories.has(String(request.categoryId)));
    assert.ok(request.attachments.every((id) => attachments.has(String(id))));
  }
  assert.ok(c.messages.every((message) => requests.has(String(message.requestId))));
  assert.ok(c.attachments.every((attachment) => requests.has(String(attachment.requestId))));
  assert.ok(c.payments.every((payment) => requests.has(String(payment.requestId))));
  assert.ok(c.refreshtokens.every((token) => users.has(String(token.subjectId))));
});
