// Firebase web config. These values are public identifiers, not secrets:
// your data is protected by the Firestore security rules in firestore.rules.
// Values come from the Firebase console (Project settings > General > Your apps > Web app).
// If you change them, also change VERSION in sw.js so installed phones pick up the new file.
// Never put service account keys or other secrets in this file.
export const firebaseConfig = {
  apiKey: 'AIzaSyB_8HenH-LzxiAlPd-GPSBcFCKoPnPMU08',
  authDomain: 'gym-log-edabc.firebaseapp.com',
  projectId: 'gym-log-edabc',
  storageBucket: 'gym-log-edabc.firebasestorage.app',
  messagingSenderId: '882036415069',
  appId: '1:882036415069:web:63fcb00c2cc856ba5f4bb4',
};

// Public key for meal alerts while the app is closed (Web Push). Public, not a
// secret: the matching private key stays on the server. Until this is filled in,
// the Alerts screen doesn't offer them. Setup: docs/push-setup.md.
export const vapidPublicKey = 'YOUR_VAPID_PUBLIC_KEY';

// Shows "Sign in with Apple". Turn on only after the Apple and Firebase setup in
// docs/apple-sign-in.md, or the button just shows an error.
export const appleSignIn = false;
