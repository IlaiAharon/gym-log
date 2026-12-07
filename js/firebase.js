// Firebase setup. The SDK version is pinned here and in sw.js; change both together.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  OAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  reauthenticateWithCredential,
  onAuthStateChanged,
  signOut,
  reauthenticateWithPopup,
  deleteUser,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  collection,
  onSnapshot,
  setDoc,
  writeBatch,
  deleteField,
  waitForPendingWrites,
  getDoc,
  deleteDoc,
  query,
  where,
  runTransaction,
  getDocs,
  terminate,
  clearIndexedDbPersistence,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig } from '../firebase-config.js';

export const app = initializeApp(firebaseConfig);

// Stay signed in across app restarts (IndexedDB, with localStorage as fallback).
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});

// Offline persistence: reads come from the local cache and writes queue until online.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

// Sign in with Apple needs setting up first: docs/apple-sign-in.md.
function appleProvider() {
  const provider = new OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  return provider;
}

export function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider());
}

export function signInWithApple() {
  return signInWithPopup(auth, appleProvider());
}

export function signInWithEmail(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

// New email account. The name is what friends see.
export async function createEmailAccount(name, email, password) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  if (name) await updateProfile(user, { displayName: name });
  return user;
}

// Firebase sends the reset link. It says nothing about whether the email has an account.
export function sendPasswordReset(email) {
  return sendPasswordResetEmail(auth, email);
}

export function onUserChanged(callback) {
  return onAuthStateChanged(auth, callback);
}

export function signOutUser() {
  return signOut(auth);
}

// How the signed-in person signs in: 'google.com', 'apple.com' or 'password'.
export function signInMethod() {
  return auth.currentUser?.providerData[0]?.providerId ?? null;
}

// Signing in again, to prove it's really you: Firebase only deletes an account
// that signed in moments ago. Email accounts pass their password.
export function confirmIdentity(password) {
  const user = auth.currentUser;
  const method = signInMethod();
  if (method === 'password') return reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  return reauthenticateWithPopup(user, method === 'apple.com' ? appleProvider() : googleProvider());
}

// Removes the sign-in account itself (and signs out). The data goes first: see account-store.js.
export function deleteSignedInUser() {
  return deleteUser(auth.currentUser);
}

// Wipes this phone's offline copy of the database. The page must reload afterwards.
export async function clearOfflineCopy() {
  await terminate(db);
  await clearIndexedDbPersistence(db);
}

export {
  doc,
  collection,
  onSnapshot,
  setDoc,
  writeBatch,
  deleteField,
  waitForPendingWrites,
  getDoc,
  deleteDoc,
  query,
  where,
  runTransaction,
  getDocs,
};
