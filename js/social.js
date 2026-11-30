// Friends, usernames and the public profile summary. Works with any backend
// that implements the interface in social-store.js (tests/fakes.js in tests).
import { validUsername } from './stats.js';

// Published summary without the timestamp, to skip writes when nothing changed.
const fingerprint = (data) => JSON.stringify({ ...data, updatedAt: 0 });

export function createSocial(store, user) {
  const state = {
    me: null, // my public profile doc
    loadedMe: false,
    friendLinks: [], // [{ id: friendUid, since }]
    friendProfiles: {}, // uid -> public profile, or null when not readable
    incoming: [],
    outgoing: [],
    error: null,
  };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn(state));
  const friendWatchers = new Map();
  let lastPublished = null;

  const onError = (err) => {
    console.error('Gym Log friends error', err);
    state.error = err;
    emit();
  };

  function syncFriendWatchers() {
    const wanted = new Set(state.friendLinks.map((f) => f.id));
    for (const [uid, stop] of friendWatchers) {
      if (wanted.has(uid)) continue;
      stop();
      friendWatchers.delete(uid);
      delete state.friendProfiles[uid];
    }
    for (const uid of wanted) {
      if (friendWatchers.has(uid)) continue;
      friendWatchers.set(
        uid,
        store.watchProfile(
          uid,
          (profile) => {
            state.friendProfiles = { ...state.friendProfiles, [uid]: profile };
            emit();
          },
          () => {
            // Not readable yet (the other side's link may still be syncing).
            state.friendProfiles = { ...state.friendProfiles, [uid]: null };
            emit();
          },
        ),
      );
    }
  }

  const unsubscribers = [
    store.watchProfile(
      user.uid,
      (profile) => {
        state.me = profile;
        state.loadedMe = true;
        if (profile && !lastPublished) lastPublished = fingerprint(profile);
        emit();
      },
      (err) => {
        state.loadedMe = true;
        onError(err);
      },
    ),
    store.watchFriends(
      user.uid,
      (links) => {
        state.friendLinks = links;
        syncFriendWatchers();
        emit();
      },
      onError,
    ),
    store.watchIncoming(
      user.uid,
      (list) => {
        state.incoming = list.sort((a, b) => b.createdAt - a.createdAt);
        emit();
      },
      onError,
    ),
    store.watchOutgoing(
      user.uid,
      (list) => {
        state.outgoing = list;
        emit();
      },
      onError,
    ),
  ];

  const myCard = () => ({ displayName: user.displayName || '', photoURL: user.photoURL || null });

  return {
    state,

    subscribe(fn) {
      listeners.add(fn);
      fn(state);
      return () => listeners.delete(fn);
    },

    username() {
      return state.me?.username ?? null;
    },

    inviteLink() {
      const name = this.username();
      if (!name) return null;
      return `${location.origin}${location.pathname}#/add/${name}`;
    },

    // { status: 'invalid' | 'yours' | 'taken' | 'available' | 'offline', name }
    async checkUsername(text) {
      const name = validUsername(text);
      if (!name) return { status: 'invalid', name: null };
      if (name === this.username()) return { status: 'yours', name };
      if (!navigator.onLine) return { status: 'offline', name };
      try {
        const owner = await store.getUsername(name);
        return { status: owner && owner.uid !== user.uid ? 'taken' : 'available', name };
      } catch {
        return { status: 'offline', name };
      }
    },

    // Throws { code: 'taken' | 'invalid' | 'offline' }.
    async setUsername(text) {
      const name = validUsername(text);
      if (!name) throw Object.assign(new Error('Invalid username'), { code: 'invalid' });
      if (!navigator.onLine) throw Object.assign(new Error('Offline'), { code: 'offline' });
      await store.claimUsername(user.uid, name, this.username(), myCard());
      return name;
    },

    // Exact @username lookup: { uid, username, displayName, photoURL } or null.
    async findUser(text) {
      const name = validUsername(text);
      if (!name) return null;
      const found = await store.getUsername(name);
      return found ? { ...found, username: name } : null;
    },

    // 'me' | 'friend' | 'outgoing' | 'incoming' | 'none'
    relationTo(uid) {
      if (uid === user.uid) return 'me';
      if (state.friendLinks.some((f) => f.id === uid)) return 'friend';
      if (state.outgoing.some((r) => r.to === uid)) return 'outgoing';
      if (state.incoming.some((r) => r.from === uid)) return 'incoming';
      return 'none';
    },

    // Sends a request, or accepts theirs if they already asked.
    async sendRequest(target) {
      const theirs = state.incoming.find((r) => r.from === target.uid);
      if (theirs) {
        await store.acceptRequest(theirs);
        return 'accepted';
      }
      await store.sendRequest({
        from: user.uid,
        to: target.uid,
        fromName: user.displayName || this.username(),
        fromUsername: this.username(),
        fromPhoto: user.photoURL || null,
        toUsername: target.username,
        toName: target.displayName || target.username,
        createdAt: Date.now(),
      });
      return 'sent';
    },

    accept: (request) => store.acceptRequest(request),
    decline: (request) => store.deleteRequest(request),
    cancel: (request) => store.deleteRequest(request),
    unfriend: (uid) => store.unfriend(user.uid, uid),

    friends() {
      return state.friendLinks
        .map((f) => ({ uid: f.id, since: f.since, profile: state.friendProfiles[f.id] }))
        .sort((a, b) => (a.profile?.displayName ?? '').localeCompare(b.profile?.displayName ?? ''));
    },

    friendProfile(uid) {
      return state.friendProfiles[uid] ?? null;
    },

    // Writes my public summary when it changed. Needs a username first.
    publish(data) {
      if (!this.username()) return false;
      const print = fingerprint(data);
      if (print === lastPublished) return false;
      lastPublished = print;
      store.writeProfile(user.uid, data).catch(onError);
      return true;
    },

    stop() {
      unsubscribers.forEach((fn) => fn());
      friendWatchers.forEach((fn) => fn());
      friendWatchers.clear();
      listeners.clear();
    },
  };
}
