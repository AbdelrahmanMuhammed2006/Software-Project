const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  isNonPublicAddress,
  isNonPublicMongoHostname,
  isAllowedCorsOrigin,
  parseCorsOrigins,
  validateRuntimeConfig
} = require('../src/config/runtime');
const { signToken } = require('../src/middleware/auth');
const { runSeed } = require('../src/db/seed');

const productionConfig = {
  NODE_ENV: 'production',
  MONGO_URI: 'mongodb+srv://cluster0.abcd.mongodb.net/orvba',
  JWT_SECRET: 'a'.repeat(40),
  ADMIN_PASSWORD: 'a-secure-production-password',
  ADMIN_USERNAME: 'orvba-admin',
  CORS_ORIGINS: 'https://orvba.example.com'
};

function withEnvironment(values, callback) {
  const previous = {};
  for (const key of Object.keys(values)) {
    previous[key] = process.env[key];
    if (values[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = values[key];
    }
  }
  try {
    callback();
  } finally {
    for (const key of Object.keys(values)) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
  }
}

async function withEnvironmentAsync(values, callback) {
  const previous = {};
  for (const key of Object.keys(values)) {
    previous[key] = process.env[key];
    if (values[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = values[key];
    }
  }
  try {
    await callback();
  } finally {
    for (const key of Object.keys(values)) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
  }
}

test('startup configuration accepts valid credentials and exact HTTPS origins', async () => {
  await withEnvironmentAsync(productionConfig, async () => {
    await assert.doesNotReject(() => validateRuntimeConfig(process.env, { resolveMongoDns: false }));
  });
});

test('startup configuration requires a strong JWT secret and administrator credentials in every mode', async () => {
  await withEnvironmentAsync({ ...productionConfig, NODE_ENV: 'test', JWT_SECRET: undefined }, async () => {
    await assert.rejects(validateRuntimeConfig(process.env), /JWT_SECRET/);
  });
  await withEnvironmentAsync({ ...productionConfig, JWT_SECRET: 'short' }, async () => {
    await assert.rejects(validateRuntimeConfig(process.env), /JWT_SECRET/);
  });
  await withEnvironmentAsync({ ...productionConfig, ADMIN_USERNAME: undefined }, async () => {
    await assert.rejects(validateRuntimeConfig(process.env), /ADMIN_USERNAME/);
  });
  await withEnvironmentAsync({ ...productionConfig, ADMIN_PASSWORD: 'admin123' }, async () => {
    await assert.rejects(validateRuntimeConfig(process.env), /ADMIN_PASSWORD/);
  });
});

test('CORS allowlists require HTTPS and match origins exactly', () => {
  assert.deepEqual(parseCorsOrigins('https://orvba.example.com', 'production', {}), ['https://orvba.example.com']);
  for (const origin of ['*', 'https://orvba.example.com/path', 'http://orvba.example.com']) {
    assert.throws(() => parseCorsOrigins(origin, 'production'));
  }
  assert.deepEqual(
    parseCorsOrigins('https://orvba.example.com', 'production', { CODESPACES: 'true' }),
    ['https://orvba.example.com', 'http://localhost:3000']
  );
  const nonCodespacesOrigins = parseCorsOrigins('https://orvba.example.com', 'production', {});
  assert.deepEqual(nonCodespacesOrigins, ['https://orvba.example.com']);
  assert.equal(isAllowedCorsOrigin('http://localhost:3000', new Set(nonCodespacesOrigins)), false);
  assert.equal(
    isAllowedCorsOrigin(
      'http://localhost:3000',
      new Set(parseCorsOrigins('https://orvba.example.com', 'production', { CODESPACES: 'true' }))
    ),
    true
  );
  assert.deepEqual(
    parseCorsOrigins('https://orvba.example.com,http://localhost:3000', 'production', { CODESPACES: 'true' }),
    ['https://orvba.example.com', 'http://localhost:3000']
  );
  for (const [origin, environment] of [
    ['http://localhost:3001', { CODESPACES: 'true' }],
    ['http://localhost', { CODESPACES: 'true' }],
    ['http://example.com', { CODESPACES: 'true' }]
  ]) {
    assert.throws(() => parseCorsOrigins(origin, 'production', environment));
  }
  assert.throws(() => parseCorsOrigins('http://localhost:3000', 'production', {}));
  assert.throws(() => parseCorsOrigins('http://localhost:3000', 'production', { CODESPACES: 'false' }));
  assert.deepEqual(parseCorsOrigins('http://localhost:3000', 'development'), ['http://localhost:3000']);
  assert.equal(isAllowedCorsOrigin('https://orvba.example.com', new Set(['https://orvba.example.com'])), true);
  assert.equal(isAllowedCorsOrigin('https://orvba.example.com.evil.test', new Set(['https://orvba.example.com'])), false);
});

test('runtime config allows the forwarded loopback origin only in Codespaces', async () => {
  const codespacesConfig = {
    ...productionConfig,
    CORS_ORIGINS: 'https://orvba.example.com',
    CODESPACES: 'true'
  };
  await assert.doesNotReject(() => validateRuntimeConfig(codespacesConfig, { resolveMongoDns: false }));
  await assert.rejects(
    validateRuntimeConfig({
      ...codespacesConfig,
      CORS_ORIGINS: 'https://orvba.example.com,http://localhost:3000',
      CODESPACES: undefined
    }, { resolveMongoDns: false }),
    /CORS_ORIGINS entries must use HTTPS/
  );
});

test('production MongoDB validation rejects local, reserved, and private addresses', async () => {
  for (const hostname of ['localhost', 'db.local', 'db.internal', 'db.example', 'db.svc', 'db.private', '10.0.0.4', '172.20.1.1', '192.168.1.2', '::1', 'fc00::1']) {
    assert.equal(isNonPublicMongoHostname(hostname), true, hostname);
  }
  for (const address of [
    '127.0.0.1',
    '169.254.1.1',
    '10.1.2.3',
    '192.168.0.1',
    '::1',
    'fe80::1',
    '2001::1',
    '2002::1',
    '3fff::1',
    '64:ff9b:1::1'
  ]) {
    assert.equal(isNonPublicAddress(address), true, address);
  }
  assert.equal(isNonPublicMongoHostname('cluster0.abcd.mongodb.net'), false);
  assert.equal(isNonPublicAddress('8.8.8.8'), false);
  assert.equal(isNonPublicAddress('2606:4700:4700::1111'), false);

  await withEnvironmentAsync({ ...productionConfig, MONGO_URI: 'mongodb://192.168.1.2:27017/orvba' }, async () => {
    await assert.rejects(validateRuntimeConfig(process.env), /public MongoDB hostname/);
  });
});

test('JWT signing does not use a development fallback in any environment', () => {
  withEnvironment({ NODE_ENV: 'development', JWT_SECRET: undefined }, () => {
    assert.throws(() => signToken({ id: 'test' }), /JWT_SECRET/);
  });
});

test('demo seeding rejects production and requires configured local passwords', async () => {
  await withEnvironmentAsync({ NODE_ENV: 'production' }, async () => {
    await assert.rejects(runSeed(), /disabled in production/);
  });

  await withEnvironmentAsync({
    NODE_ENV: 'development',
    DEMO_USER_PASSWORD: undefined,
    DEMO_MECHANIC_PASSWORD: undefined
  }, async () => {
    await assert.rejects(runSeed(), /DEMO_USER_PASSWORD and DEMO_MECHANIC_PASSWORD/);
  });
});
