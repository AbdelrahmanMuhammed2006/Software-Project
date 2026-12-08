const assert = require('node:assert/strict');
const test = require('node:test');
const { handleOtpRequest, handleOtpReset } = require('../src/services/helpers');

test('production reset does not return or retain an OTP when email is unavailable', async () => {
  const original = {
    nodeEnv: process.env.NODE_ENV,
    smtpUser: process.env.SMTP_USER,
    smtpPass: process.env.SMTP_PASS
  };
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  process.env.NODE_ENV = 'production';
  let saveCount = 0;
  const account = {
    email: 'person@example.com',
    name: 'Test',
    resetToken: null,
    tokenExpiry: null,
    async save() { saveCount += 1; }
  };
  const Model = { async findOne() { return account; } };

  try {
    const result = await handleOtpRequest(Model, account.email);
    assert.equal(result.status, 503);
    assert.equal('demoOtp' in result.body, false);
    assert.equal(account.resetToken, null);
    assert.equal(account.tokenExpiry, null);
    assert.equal(saveCount, 2);
  } finally {
    if (original.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original.nodeEnv;
    if (original.smtpUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = original.smtpUser;
    if (original.smtpPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = original.smtpPass;
  }
});

test('reset token persistence uses a hash while the user submits the emailed OTP', async () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalSmtpUser = process.env.SMTP_USER;
  const originalSmtpPass = process.env.SMTP_PASS;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  process.env.NODE_ENV = 'development';
  let savedToken;
  const account = {
    email: 'person@example.com',
    name: 'Test',
    resetToken: null,
    tokenExpiry: null,
    password: 'old-hash',
    async save() { savedToken = this.resetToken; }
  };
  const Model = {
    async findOne(query) {
      if (!query.resetToken) return account;
      if (query.resetToken && query.resetToken === savedToken) return account;
      return null;
    }
  };

  try {
    const requested = await handleOtpRequest(Model, account.email);
    assert.equal(requested.status, 200);
    assert.ok(requested.body.demoOtp);
    assert.notEqual(savedToken, requested.body.demoOtp);
    assert.match(savedToken, /^[a-f0-9]{64}$/);

    const reset = await handleOtpReset(Model, account.email, requested.body.demoOtp, 'newpassword123');
    assert.equal(reset.status, 200);
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalSmtpUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = originalSmtpUser;
    if (originalSmtpPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = originalSmtpPass;
  }
});
