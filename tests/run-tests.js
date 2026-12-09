const net = require('node:net');
const { spawnSync } = require('node:child_process');

const TEST_FILES = [
  'tests/app.test.js',
  'tests/config.test.js',
  'tests/openapi.test.js',
  'tests/security.test.js',
  'tests/sampleDb.test.js',
  'tests/patterns.test.js',
  'tests/security_hardening.test.js'
];

function isLocalMongoReachable() {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port: 27017 });
    const timeout = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, 1000);
    socket.once('connect', () => {
      clearTimeout(timeout);
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      clearTimeout(timeout);
      resolve(false);
    });
  });
}

async function main() {
  const env = { ...process.env };
  if (!(await isLocalMongoReachable())) {
    env.ORVBA_SKIP_DB_INTEGRATION_TESTS = '1';
    console.warn(
      'MongoDB is unavailable at 127.0.0.1:27017; the 20 database integration scenarios will be skipped.'
    );
  }

  const result = spawnSync(process.execPath, ['--test', ...TEST_FILES], {
    env,
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  process.exitCode = result.status === null ? 1 : result.status;
}

main().catch((error) => {
  console.error('Test runner failed:', error);
  process.exitCode = 1;
});
