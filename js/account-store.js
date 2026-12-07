// Deleting an account and everything in it. The only module that does it.
// Removes, in this order (see firestore.rules for the layout):
//   friend requests to and from me, both sides of every friend link,
//   my @usernames, my public profile,
//   users/{uid}/push, users/{uid}/pushAlerts, users/{uid}/months, users/{uid},
// then the Google sign-in account, then this phone's offline copy.
// tests/fakes.js implements the same interface for tests/app.html.
import {
  db,
  doc,
  collection,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
  signInMethod,
  confirmIdentity,
  deleteSignedInUser,
  clearOfflineCopy,
} from './firebase.js';

const BATCH_LIMIT = 450; // Firestore allows 500 operations per batch.

async function deleteAll(refs) {
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    refs.slice(i, i + BATCH_LIMIT).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

const refsOf = async (ref) => (await getDocs(ref)).docs.map((d) => d.ref);

export function createAccountStore(uid) {
  // Every @username this account holds. Older versions could leave more than one.
  async function myUsernames() {
    const names = new Set();
    try {
      (await getDocs(query(collection(db, 'usernames'), where('uid', '==', uid)))).forEach((d) => names.add(d.id));
    } catch {
      // Rules from before this list was allowed: fall back to the profile's name.
    }
    const profile = await getDoc(doc(db, 'profiles', uid));
    const current = profile.exists() ? profile.data().username : null;
    if (current && !names.has(current)) {
      const owner = await getDoc(doc(db, 'usernames', current));
      if (owner.exists() && owner.data().uid === uid) names.add(current);
    }
    return [...names].map((name) => doc(db, 'usernames', name));
  }

  return {
    // 'google.com', 'apple.com' or 'password': email accounts confirm with their password.
    signInMethod: () => signInMethod(),

    // Signs in again. Google and Apple open a window: call straight from the tap,
    // or the browser blocks it.
    confirmIdentity: (password) => confirmIdentity(password),

    // Deletes everything. Safe to run again if it stops halfway.
    async deleteEverything() {
      const requests = collection(db, 'friendRequests');
      const [incoming, outgoing, friends] = await Promise.all([
        refsOf(query(requests, where('to', '==', uid))),
        refsOf(query(requests, where('from', '==', uid))),
        getDocs(collection(db, 'profiles', uid, 'friends')),
      ]);
      const links = friends.docs.flatMap((d) => [d.ref, doc(db, 'profiles', d.id, 'friends', uid)]);
      await deleteAll([...incoming, ...outgoing, ...links, ...(await myUsernames()), doc(db, 'profiles', uid)]);

      const mine = (name) => refsOf(collection(db, 'users', uid, name));
      const [devices, alerts, months] = await Promise.all([mine('push'), mine('pushAlerts'), mine('months')]);
      await deleteAll([...devices, ...alerts, ...months, doc(db, 'users', uid)]);

      await deleteSignedInUser();
      await clearOfflineCopy();
    },
  };
}
