const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const RefreshToken = require('../models/RefreshToken');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const Admin = require('../models/Admin');

const ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || '1h';
const REFRESH_TOKEN_TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7;

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters in every environment.');
  }
  return secret;
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function signToken(payload) {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: ACCESS_TOKEN_TTL });
}

function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

async function issueAuthTokens(subjectId, role, name) {
  const token = signToken({ id: String(subjectId), role, name });
  const rawRefresh = crypto.randomBytes(40).toString('hex');
  const tokenId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    tokenId,
    subjectId,
    role,
    tokenHash: hashToken(rawRefresh),
    expiresAt
  });

  return { token, refreshToken: rawRefresh, tokenId };
}

async function resolveSubjectName(subjectId, role) {
  if (role === 'user') {
    const u = await User.findById(subjectId).select('name').lean();
    return u ? u.name : null;
  }
  if (role === 'mechanic') {
    const m = await Mechanic.findById(subjectId).select('name status').lean();
    if (!m || m.status !== 'Allowed') return null;
    return m.name;
  }
  if (role === 'admin') {
    const a = await Admin.findById(subjectId).select('name').lean();
    return a ? a.name : null;
  }
  return null;
}

/**
 * Verifies against MongoDB that the authenticated account still exists and is active.
 * Rejects mechanics whose status changed to Pending or Blocked even before token expiry.
 */
async function verifyAccountStatus(decoded) {
  if (!decoded || !decoded.id || !decoded.role) {
    return { ok: false, status: 401, message: 'Invalid session credentials.' };
  }
  if (decoded.role === 'user') {
    const user = await User.findById(decoded.id).select('_id').lean();
    if (!user) return { ok: false, status: 401, message: 'Account no longer exists.' };
    return { ok: true };
  }
  if (decoded.role === 'mechanic') {
    const mech = await Mechanic.findById(decoded.id).select('status').lean();
    if (!mech) return { ok: false, status: 401, message: 'Mechanic account not found.' };
    if (mech.status !== 'Allowed') {
      return { ok: false, status: 403, message: 'Mechanic account is not approved for active access.' };
    }
    return { ok: true };
  }
  if (decoded.role === 'admin') {
    const admin = await Admin.findById(decoded.id).select('_id').lean();
    if (!admin) return { ok: false, status: 401, message: 'Administrator account not found.' };
    return { ok: true };
  }
  return { ok: false, status: 403, message: 'Unsupported role.' };
}

async function rotateRefreshToken(rawRefresh, expectedRole) {
  if (!rawRefresh || typeof rawRefresh !== 'string') {
    return null;
  }
  const tokenHash = hashToken(rawRefresh.trim());
  const existing = await RefreshToken.findOne({ tokenHash });
  if (!existing) {
    return null;
  }
  if (expectedRole && existing.role !== expectedRole) {
    return null;
  }
  if (existing.revokedAt) {
    await RefreshToken.updateMany(
      { subjectId: existing.subjectId, role: existing.role, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    return null;
  }
  if (existing.expiresAt <= new Date()) {
    return null;
  }

  const name = await resolveSubjectName(existing.subjectId, existing.role);
  if (!name) {
    return null;
  }

  const issued = await issueAuthTokens(existing.subjectId, existing.role, name);
  existing.revokedAt = new Date();
  existing.replacedByTokenId = issued.tokenId;
  await existing.save();

  return {
    token: issued.token,
    refreshToken: issued.refreshToken,
    role: existing.role,
    subjectId: String(existing.subjectId)
  };
}

async function revokeRefreshToken(rawRefresh) {
  if (!rawRefresh || typeof rawRefresh !== 'string') return;
  await RefreshToken.updateOne(
    { tokenHash: hashToken(rawRefresh.trim()), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  if (req.query && typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

function createRoleAuth(allowedRoles) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return async (req, res, next) => {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      return res.status(401).json({ message: 'Invalid or expired session token' });
    }
    if (!decoded || !roles.includes(decoded.role)) {
      return res.status(403).json({ message: 'Access denied for this role' });
    }
    try {
      const accountCheck = await verifyAccountStatus(decoded);
      if (!accountCheck.ok) {
        return res.status(accountCheck.status).json({ message: accountCheck.message });
      }
      req.auth = decoded;
      return next();
    } catch (err) {
      return res.status(500).json({ message: 'Session verification failed.' });
    }
  };
}

module.exports = {
  signToken,
  verifyToken,
  verifyAccountStatus,
  issueAuthTokens,
  rotateRefreshToken,
  revokeRefreshToken,
  requireUser: createRoleAuth('user'),
  requireMechanic: createRoleAuth('mechanic'),
  requireAdmin: createRoleAuth('admin'),
  requireUserOrMechanic: createRoleAuth(['user', 'mechanic']),
  requireAnyRole: createRoleAuth(['user', 'mechanic', 'admin'])
};
