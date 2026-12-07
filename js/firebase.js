// Firebase setup. The SDK version is pinned here and in sw.js; change both together.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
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

export function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provider);
}

export function onUserChanged(callback) {
  return onAuthStateChanged(auth, callback);
}

export function signOutUser() {
  return signOut(auth);
}

// Google sign-in again, to prove it's really you. Firebase only deletes an
// account that signed in moments ago.
export function confirmWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return reauthenticateWithPopup(auth.currentUser, provider);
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
