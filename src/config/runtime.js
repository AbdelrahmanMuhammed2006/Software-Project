const dns = require('node:dns').promises;
const net = require('node:net');

const nonPublicRanges = new net.BlockList();
const publicIpv6Ranges = new net.BlockList();
publicIpv6Ranges.addSubnet('2000::', 3, 'ipv6');
[
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4]
].forEach(([address, prefix]) => nonPublicRanges.addSubnet(address, prefix, 'ipv4'));
[
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001:db8::', 32],
  ['2001::', 23],
  ['2002::', 16],
  ['3fff::', 20],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8]
].forEach(([address, prefix]) => nonPublicRanges.addSubnet(address, prefix, 'ipv6'));

const nonPublicDomainSuffixes = [
  '.localhost',
  '.local',
  '.localdomain',
  '.internal',
  '.lan',
  '.home',
  '.svc',
  '.corp',
  '.private',
  '.arpa',
  '.test',
  '.example',
  '.invalid',
  '.onion'
];

function isNonPublicAddress(address) {
  const family = net.isIP(address);
  if (!family) return true;
  if (family === 4) return nonPublicRanges.check(address, 'ipv4');
  if (address.toLowerCase().startsWith('::ffff:')) return true;
  return !publicIpv6Ranges.check(address, 'ipv6') || nonPublicRanges.check(address, 'ipv6');
}

function normalizeHostname(hostname) {
  return hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
}

function isNonPublicMongoHostname(hostname) {
  const normalized = normalizeHostname(hostname);
  const family = net.isIP(normalized);
  if (family) return isNonPublicAddress(normalized);
  if (!normalized.includes('.') || normalized.length > 253) return true;
  return nonPublicDomainSuffixes.some((suffix) => normalized === suffix.slice(1) || normalized.endsWith(suffix));
}

function getMongoHostname(uri) {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch (error) {
    throw new Error('MONGO_URI must be a valid MongoDB connection string.');
  }
  if (!['mongodb:', 'mongodb+srv:'].includes(parsed.protocol) || !parsed.hostname) {
    throw new Error('MONGO_URI must use the mongodb or mongodb+srv protocol and include a hostname.');
  }
  return normalizeHostname(parsed.hostname);
}

function parseCorsOrigins(rawOrigins, nodeEnv = process.env.NODE_ENV, environment = process.env) {
  if (typeof rawOrigins !== 'string' || !rawOrigins.trim()) {
    throw new Error('CORS_ORIGINS must contain an explicit comma-separated origin allowlist.');
  }
  const origins = rawOrigins.split(',').map((origin) => origin.trim()).filter(Boolean);
  if (!origins.length || origins.includes('*')) {
    throw new Error('CORS_ORIGINS must list explicit trusted origins; wildcards are not allowed.');
  }

  for (const origin of origins) {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch (error) {
      throw new Error('Each CORS_ORIGINS entry must be an exact valid origin.');
    }
    if (parsed.origin !== origin || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error('Each CORS_ORIGINS entry must be an exact origin without credentials, path, query, or fragment.');
    }
    if (parsed.protocol === 'https:') continue;
    if (environment.CODESPACES === 'true' && origin === 'http://localhost:3000') continue;
    if (
      nodeEnv !== 'production' &&
      parsed.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
    ) {
      continue;
    }
    throw new Error('CORS_ORIGINS entries must use HTTPS; HTTP is allowed only for local development origins.');
  }
  if (environment.CODESPACES === 'true' && !origins.includes('http://localhost:3000')) {
    origins.push('http://localhost:3000');
  }
  return origins;
}

function isAllowedCorsOrigin(origin, allowlist) {
  return allowlist.has(origin);
}

async function assertPublicDnsAddresses(hostname) {
  let addresses;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch (error) {
    throw new Error('Production MONGO_URI hostname must resolve to a public network address.');
  }
  if (!addresses.length || addresses.some(({ address }) => isNonPublicAddress(address))) {
    throw new Error('Production MONGO_URI hostname resolves to a non-public network address.');
  }
}

async function validateRuntimeConfig(env = process.env, { resolveMongoDns = true } = {}) {
  const required = ['MONGO_URI', 'JWT_SECRET', 'ADMIN_USERNAME', 'ADMIN_PASSWORD', 'CORS_ORIGINS'];
  const missing = required.filter((key) => typeof env[key] !== 'string' || !env[key].trim());
  if (missing.length) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }
  if (env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in every environment.');
  }
  if (env.ADMIN_USERNAME.trim().length === 0 || env.ADMIN_PASSWORD.length < 12) {
    throw new Error('ADMIN_USERNAME must be non-empty and ADMIN_PASSWORD must be at least 12 characters.');
  }

  const mongoHostname = getMongoHostname(env.MONGO_URI);
  if (env.NODE_ENV === 'production' && isNonPublicMongoHostname(mongoHostname)) {
    throw new Error('Production MONGO_URI must point to a public MongoDB hostname or address.');
  }
  if (env.NODE_ENV === 'production' && resolveMongoDns && !net.isIP(mongoHostname)) {
    if (env.MONGO_URI.toLowerCase().startsWith('mongodb+srv:')) {
      let records;
      try {
        records = await dns.resolveSrv(`_mongodb._tcp.${mongoHostname}`);
      } catch (error) {
        throw new Error('Production MONGO_URI must have resolvable public MongoDB SRV records.');
      }
      if (!records.length) {
        throw new Error('Production MONGO_URI must have resolvable public MongoDB SRV records.');
      }
      for (const { name } of records) {
        const target = normalizeHostname(name);
        if (isNonPublicMongoHostname(target)) {
          throw new Error('Production MongoDB SRV records must not target local or reserved hostnames.');
        }
        await assertPublicDnsAddresses(target);
      }
    } else {
      await assertPublicDnsAddresses(mongoHostname);
    }
  }

  parseCorsOrigins(env.CORS_ORIGINS, env.NODE_ENV, env);
}

module.exports = {
  getMongoHostname,
  isNonPublicAddress,
  isNonPublicMongoHostname,
  isAllowedCorsOrigin,
  parseCorsOrigins,
  validateRuntimeConfig
};
