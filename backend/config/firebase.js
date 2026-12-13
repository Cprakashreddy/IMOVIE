import admin from 'firebase-admin';

let isFirebaseConfigured = false;

export const initFirebaseAdmin = () => {
  if (admin.apps.length > 0) {
    isFirebaseConfigured = true;
    return admin;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });
    isFirebaseConfigured = true;
    console.log('Firebase Admin SDK initialized.');
  } else {
    isFirebaseConfigured = false;
    console.log('Firebase Admin credentials not set. Using hashed OTP dev fallback mode.');
  }

  return admin;
};

export const getFirebaseAdmin = () => ({
  admin,
  isFirebaseConfigured,
});
