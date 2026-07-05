/**
 * Auth routes — Firebase Auth integration.
 *
 * Authentication (password hashing, token issuance) is now handled
 * entirely by Firebase on the client side. These routes handle:
 *
 *   POST /api/auth/sync   — called once after Firebase sign-up to
 *                           create the user record in PostgreSQL and
 *                           link it to the Firebase UID.
 *
 *   GET  /api/auth/me     — returns the authenticated user's profile
 *                           from PostgreSQL (role, name, etc.).
 */
const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../db/pool');
const { verifyFirebaseToken } = require('../utils/firebase');
const { ok, fail } = require('../utils/respond');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const ALLOWED_ROLES = ['buyer', 'tenant', 'agent', 'builder'];

function sanitizeUser(row) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    firebaseUid: row.firebase_uid,
    createdAt: row.created_at,
  };
}

// ---------------------------------------------------------------
// POST /api/auth/sync
//
// Called by the frontend immediately after a successful Firebase
// sign-up (createUserWithEmailAndPassword). Verifies the Firebase
// ID token, then creates a matching record in PostgreSQL.
//
// If the user already exists (e.g. sign-in on a different device),
// it just returns the existing record.
// ---------------------------------------------------------------
router.post(
  '/sync',
  [
    body('firstName').trim().notEmpty().withMessage('First name is required'),
    body('lastName').trim().notEmpty().withMessage('Last name is required'),
    body('phone').optional().trim(),
    body('role')
      .optional()
      .isIn(ALLOWED_ROLES)
      .withMessage(`Role must be one of: ${ALLOWED_ROLES.join(', ')}`),
  ],
  async (req, res) => {
    // Extract and verify the Firebase ID token from the Authorization header
    const header = req.headers.authorization || '';
    const [scheme, idToken] = header.split(' ');

    if (scheme !== 'Bearer' || !idToken) {
      return fail(res, 'Firebase ID token required as Bearer token.', 401);
    }

    let decoded;
    try {
      decoded = await verifyFirebaseToken(idToken);
    } catch (err) {
      return fail(res, 'Invalid Firebase token: ' + err.message, 401);
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return fail(res, 'Validation failed', 422, errors.array());
    }

    const { firstName, lastName, phone } = req.body;
    const role = req.body.role || 'buyer';
    const { uid, email } = decoded;

    try {
      // Check if this Firebase UID is already in our DB (returning user)
      const existing = await pool.query(
        'SELECT * FROM users WHERE firebase_uid = $1',
        [uid]
      );

      if (existing.rows.length > 0) {
        return ok(res, { user: sanitizeUser(existing.rows[0]) });
      }

      // New user — create the PostgreSQL record
      const result = await pool.query(
        `INSERT INTO users
           (first_name, last_name, email, phone, role, firebase_uid, password_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          firstName,
          lastName,
          email,
          phone || null,
          role,
          uid,
          'firebase', // placeholder — password is managed by Firebase
        ]
      );

      const user = result.rows[0];

      // Create agent profile placeholder if registering as agent
      if (role === 'agent') {
        await pool.query(
          'INSERT INTO agent_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
          [user.id]
        );
      }

      return ok(res, { user: sanitizeUser(user) }, 201);
    } catch (err) {
      console.error('Sync error:', err);
      return fail(res, 'Something went wrong while syncing your account.', 500);
    }
  }
);

// ---------------------------------------------------------------
// GET /api/auth/me
// ---------------------------------------------------------------
router.get('/me', requireAuth, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    if (result.rows.length === 0) {
      return fail(res, 'User not found.', 404);
    }
    return ok(res, { user: sanitizeUser(result.rows[0]) });
  } catch (err) {
    console.error('Me error:', err);
    return fail(res, 'Something went wrong.', 500);
  }
});

module.exports = router;
