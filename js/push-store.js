// Firestore backend for meal alerts while the app is closed. The only push
// module that talks to the database. Layout (see firestore.rules):
//   users/{uid}/push/{deviceId}       { endpoint, keys, device, updatedAt }
//   users/{uid}/pushAlerts/{alertId}  { time, days, timeZone, title, body, hash, nextAt }
// tests/fakes.js implements the same interface for tests/app.html.
import { db, doc, collection, onSnapshot, setDoc, deleteDoc } from './firebase.js';

export function createPushStore(uid) {
  const devices = collection(db, 'users', uid, 'push');
  const alerts = collection(db, 'users', uid, 'pushAlerts');
  const watch = (ref, onData, onError) =>
    onSnapshot(
      ref,
      (snap) => {
        const out = {};
        snap.forEach((d) => {
          out[d.id] = d.data();
        });
        onData(out);
      },
      onError,
    );

  return {
    watchDevices: (onData, onError) => watch(devices, onData, onError),
    watchAlerts: (onData, onError) => watch(alerts, onData, onError),
    saveDevice: (id, data) => setDoc(doc(devices, id), data),
    deleteDevice: (id) => deleteDoc(doc(devices, id)),
    saveAlert: (id, data) => setDoc(doc(alerts, id), data),
    deleteAlert: (id) => deleteDoc(doc(alerts, id)),
  };
}
