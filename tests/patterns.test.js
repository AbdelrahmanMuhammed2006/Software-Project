const assert = require('node:assert/strict');
const test = require('node:test');

const { DatabaseManager } = require('../src/patterns/DatabaseManager');
const {
  IEventObserver,
  RealtimeEventHub
} = require('../src/patterns/RealtimeEventHub');
const {
  IMatchingStrategy,
  GeoHaversineStrategy,
  TextOverlapStrategy,
  DispatchMatcher
} = require('../src/patterns/DispatchMatcher');
const {
  IOtpSender,
  DemoOtpSender,
  OtpDeliveryService
} = require('../src/patterns/OtpDeliveryService');
const { handleOtpRequest, handleOtpReset, updateAccountPassword } = require('../src/services/helpers');

test('DatabaseManager enforces Singleton identity and private constructor guard', () => {
  assert.throws(() => new DatabaseManager(), /Singleton/);
  const first = DatabaseManager.getInstance();
  const second = DatabaseManager.getInstance();
  assert.equal(first, second);
});

test('RealtimeEventHub Singleton notifies subscribed custom Observer and honors unsubscribe', () => {
  assert.throws(() => new RealtimeEventHub(), /Singleton/);
  const hub = RealtimeEventHub.getInstance();
  assert.equal(hub, RealtimeEventHub.getInstance());

  const received = [];
  class RecordingObserver extends IEventObserver {
    onEvent(target, event, data) {
      received.push({ target, event, data });
    }
  }

  const observer = new RecordingObserver();
  hub.subscribe(observer);
  hub.emitToUser('user_42', 'request:updated', { status: 'Accepted' });
  assert.equal(received.length, 1);
  assert.deepEqual(received[0], {
    target: { kind: 'user', id: 'user_42' },
    event: 'request:updated',
    data: { status: 'Accepted' }
  });

  hub.unsubscribe(observer);
  hub.emitToUser('user_42', 'request:updated', { status: 'Completed' });
  assert.equal(received.length, 1);
});

test('DispatchMatcher supports Strategy switching between GeoHaversineStrategy and TextOverlapStrategy', () => {
  const mechanics = [
    { _id: '1', name: 'Far Mechanic', location: 'Maadi, Cairo', coordinates: { lat: 29.9602, lng: 31.2569 }, averageRating: 4.9 },
    { _id: '2', name: 'Nasr Tech', location: 'Nasr City, Cairo', coordinates: { lat: 30.0561, lng: 31.3301 }, averageRating: 4.5 }
  ];

  const matcher = new DispatchMatcher(new GeoHaversineStrategy());
  const geoResult = matcher.match(mechanics, 'Zamalek, Cairo', { lat: 30.058, lng: 31.332 }, 5);
  assert.equal(geoResult.scope, 'nearby');
  assert.equal(geoResult.matches[0].mechanic.name, 'Nasr Tech');

  matcher.setStrategy(new TextOverlapStrategy());
  const textResult = matcher.match(mechanics, 'Maadi Workshop', null, 5);
  assert.equal(textResult.scope, 'nearby');
  assert.equal(textResult.matches[0].mechanic.name, 'Far Mechanic');

  assert.throws(() => matcher.setStrategy({}), /IMatchingStrategy|match/);
  assert.throws(() => new IMatchingStrategy().match([], {}), /must be implemented/);
});

test('OtpDeliveryService delegates OTP delivery to pluggable IOtpSender', async () => {
  const service = new OtpDeliveryService(new DemoOtpSender());
  const demo = await service.dispatchOtp('u@example.com', 'User', '123456');
  assert.equal(demo.sent, false);

  const sentCalls = [];
  class MockOtpSender extends IOtpSender {
    async send(email, name, otp) {
      sentCalls.push({ email, name, otp });
      return { sent: true };
    }
  }

  service.setSender(new MockOtpSender());
  const custom = await service.dispatchOtp('u@example.com', 'Ahmed', '654321');
  assert.equal(custom.sent, true);
  assert.equal(sentCalls.length, 1);
  assert.equal(sentCalls[0].otp, '654321');
});

test('Password reset and change enforce minimum 8-character passwords and 5-attempt OTP lockout', async () => {
  const original = {
    nodeEnv: process.env.NODE_ENV,
    smtpUser: process.env.SMTP_USER,
    smtpPass: process.env.SMTP_PASS
  };
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  process.env.NODE_ENV = 'development';

  const account = {
    email: 'driver@orvba.com',
    name: 'Driver',
    resetToken: null,
    tokenExpiry: null,
    otpAttempts: 0,
    password: 'old',
    async save() {}
  };
  const Model = {
    async findOne({ email }) {
      return email === account.email ? account : null;
    }
  };

  try {
    const req = await handleOtpRequest(Model, account.email);
    assert.equal(req.status, 200);
    assert.ok(req.body.demoOtp);

    const shortReset = await handleOtpReset(Model, account.email, req.body.demoOtp, 'short7');
    assert.equal(shortReset.status, 400);
    assert.match(shortReset.body.message, /8 characters/);

    const shortChange = await updateAccountPassword(Model, '1', 'old', 'short7');
    assert.equal(shortChange.status, 400);
    assert.match(shortChange.body.message, /8 characters/);

    for (let i = 1; i <= 4; i += 1) {
      const wrong = await handleOtpReset(Model, account.email, '000000', 'ValidPass123');
      assert.equal(wrong.status, 400);
      assert.equal(account.otpAttempts, i);
    }

    const locked = await handleOtpReset(Model, account.email, '000000', 'ValidPass123');
    assert.equal(locked.status, 429);
    assert.equal(account.resetToken, null);
    assert.equal(account.tokenExpiry, null);
  } finally {
    if (original.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original.nodeEnv;
    if (original.smtpUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = original.smtpUser;
    if (original.smtpPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = original.smtpPass;
  }
});
