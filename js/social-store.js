// Firestore backend for friends. The only social module that talks to the database.
// Layout (see firestore.rules):
//   usernames/{name}                  { uid, displayName, photoURL }: unique @usernames
//   profiles/{uid}                    public summary, readable by the owner and friends
//   profiles/{uid}/friends/{friendUid} { since }
//   friendRequests/{fromUid}_{toUid}  { from, to, fromName, fromUsername, fromPhoto, createdAt }
// tests/fakes.js implements the same interface for tests/app.html.
import {
  db,
  doc,
  collection,
  onSnapshot,
  setDoc,
  getDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  runTransaction,
} from './firebase.js';

export function createSocialStore() {
  const usernameRef = (name) => doc(db, 'usernames', name);
  const profileRef = (uid) => doc(db, 'profiles', uid);
  const friendRef = (uid, friendUid) => doc(db, 'profiles', uid, 'friends', friendUid);
  const requestRef = (from, to) => doc(db, 'friendRequests', `${from}_${to}`);
  const requests = collection(db, 'friendRequests');

  const listOf = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    async getUsername(name) {
      const snap = await getDoc(usernameRef(name));
      return snap.exists() ? snap.data() : null;
    },

    // Claims `name` for `uid` and frees `oldName`. Throws { code: 'taken' } if someone else has it.
    claimUsername(uid, name, oldName, card) {
      return runTransaction(db, async (tx) => {
        const snap = await tx.get(usernameRef(name));
        if (snap.exists() && snap.data().uid !== uid) throw Object.assign(new Error('Username taken'), { code: 'taken' });
        tx.set(usernameRef(name), { uid, ...card });
        if (oldName && oldName !== name) tx.delete(usernameRef(oldName));
        tx.set(profileRef(uid), { uid, username: name, ...card }, { merge: true });
      });
    },

    watchProfile(uid, onData, onError) {
      return onSnapshot(profileRef(uid), (snap) => onData(snap.exists() ? snap.data() : null), onError);
    },

    // Replaces the public summary (friend links live in a subcollection and stay).
    writeProfile(uid, data) {
      return setDoc(profileRef(uid), data);
    },

    watchFriends(uid, onData, onError) {
      return onSnapshot(collection(db, 'profiles', uid, 'friends'), (snap) => onData(listOf(snap)), onError);
    },

    watchIncoming(uid, onData, onError) {
      return onSnapshot(query(requests, where('to', '==', uid)), (snap) => onData(listOf(snap)), onError);
    },

    watchOutgoing(uid, onData, onError) {
      return onSnapshot(query(requests, where('from', '==', uid)), (snap) => onData(listOf(snap)), onError);
    },

    sendRequest(request) {
      return setDoc(requestRef(request.from, request.to), request);
    },

    // Both friend links are created while the request still exists (the rules check it), then it's removed.
    acceptRequest(request) {
      const batch = writeBatch(db);
      const since = Date.now();
      batch.set(friendRef(request.to, request.from), { since });
      batch.set(friendRef(request.from, request.to), { since });
      batch.delete(requestRef(request.from, request.to));
      return batch.commit();
    },

    deleteRequest(request) {
      return deleteDoc(requestRef(request.from, request.to));
    },

    unfriend(uid, friendUid) {
      const batch = writeBatch(db);
      batch.delete(friendRef(uid, friendUid));
      batch.delete(friendRef(friendUid, uid));
      return batch.commit();
    },
  };
}
