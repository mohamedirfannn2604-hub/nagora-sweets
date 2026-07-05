/**
 * Firebase Admin SDK initializer.
 *
 * Supports two initialization modes:
 *
 * 1. Service account JSON file (recommended for production):
 *    Set FIREBASE_SERVICE_ACCOUNT_PATH in .env to the path of the
 *    downloaded service account JSON file.
 *
 * 2. Individual environment variables (useful for hosting platforms
 *    like Railway/Render that don't support file uploads):
 *    Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 *    in .env (copy from the service account JSON).
 *
 * To get the service account JSON:
 *   Firebase Console → Project Settings → Service accounts →
 *   Generate new private key → download the JSON file.
 */
const admin = require('firebase-admin');

let app;

function getFirebaseAdmin() {
  if (app) return app;

  if (admin.apps.length > 0) {
    app = admin.apps[0];
    return app;
  }

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

  if (serviceAccountPath) {
    // Mode 1: JSON file
    const serviceAccount = require(serviceAccountPath);
    app = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
  } else if (
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  ) {
    // Mode 2: individual env vars
    // Note: private key newlines are often escaped as \n in env files —
    // replace them with actual newlines before passing to the SDK.
    app = admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });
  } else {
    throw new Error(
      'Firebase Admin SDK not configured. Set FIREBASE_SERVICE_ACCOUNT_PATH ' +
      'or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY in .env'
    );
  }

  return app;
}

async function verifyFirebaseToken(idToken) {
  const adminApp = getFirebaseAdmin();
  return adminApp.auth().verifyIdToken(idToken);
}

module.exports = { getFirebaseAdmin, verifyFirebaseToken };
