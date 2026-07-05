/**
 * Auth middleware — Firebase ID token verification.
 *
 * The frontend now uses Firebase Auth and sends the Firebase ID token
 * as a Bearer token. This middleware verifies it with the Firebase
 * Admin SDK, then looks up the corresponding user in PostgreSQL
 * (by firebase_uid) and attaches { id, email, role, firebaseUid }
 * to req.user.
 */
const { verifyFirebaseToken } = require('../utils/firebase');
const pool = require('../db/pool');
const { fail } = require('../utils/respond');

async function resolveFirebaseUser(idToken) {
  // 1. Verify the token with Firebase
  const decoded = await verifyFirebaseToken(idToken);

  // 2. Look up the user in our PostgreSQL database by firebase_uid
  const result = await pool.query(
    'SELECT id, email, role, is_active FROM users WHERE firebase_uid = $1',
    [decoded.uid]
  );

  if (result.rows.length === 0) {
    throw new Error('User not found in database. Register first.');
  }

  const user = result.rows[0];
  if (!user.is_active) {
    throw new Error('This account has been deactivated.');
  }

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    firebaseUid: decoded.uid,
  };
}

/**
 * Verifies the Firebase Bearer ID token and attaches req.user.
 * Rejects the request if the token is missing or invalid.
 */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return fail(res, 'Authentication required. Provide a Bearer token.', 401);
  }

  try {
    req.user = await resolveFirebaseUser(token);
    return next();
  } catch (err) {
    return fail(res, err.message || 'Invalid or expired token.', 401);
  }
}

/**
 * Attaches req.user if a valid Firebase token is present, but does not
 * reject unauthenticated requests. Used for public endpoints that
 * optionally show user-specific data (e.g. wishlist state on listings).
 */
async function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme === 'Bearer' && token) {
    try {
      req.user = await resolveFirebaseUser(token);
    } catch {
      // ignore — treat as unauthenticated
    }
  }
  return next();
}

/**
 * Restricts access to one or more roles. Must be used after requireAuth.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return fail(res, 'Authentication required.', 401);
    }
    if (!allowedRoles.includes(req.user.role)) {
      return fail(res, 'You do not have permission to perform this action.', 403);
    }
    return next();
  };
}

module.exports = { requireAuth, optionalAuth, requireRole };
