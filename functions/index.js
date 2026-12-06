// Sends meal alerts as Web Push notifications, so they arrive while Gym Log is closed.
//
// The app keeps, for each signed-in user:
//   users/{uid}/push/{id}            one phone or browser: { endpoint, keys, device, updatedAt }
//   users/{uid}/pushAlerts/{alertId} each alert that's on: { time, days, timeZone, title, body, hash, nextAt }
// Every minute this sends the alerts whose nextAt has passed and moves each one to
// its next time. Setup and deploy steps: docs/push-setup.md.
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret, defineString } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import webpush from 'web-push';
import { nextOccurrence, alertPayload } from './schedule.js';

initializeApp();
const db = getFirestore();

// Made with `npx web-push generate-vapid-keys`. The private key lives in Secret
// Manager (firebase functions:secrets:set VAPID_PRIVATE_KEY), never in a file.
const VAPID_PRIVATE_KEY = defineSecret('VAPID_PRIVATE_KEY');
const VAPID_PUBLIC_KEY = defineString('VAPID_PUBLIC_KEY', {
  description: 'Public key from `npx web-push generate-vapid-keys`. The same value goes in firebase-config.js.',
});
const VAPID_SUBJECT = defineString('VAPID_SUBJECT', {
  default: 'https://gym-log-edabc.firebaseapp.com',
  description: 'A contact URL (https://...) or mailto: address that push services can use to reach you.',
});

const LATE_LIMIT = 60 * 60 * 1000; // an alert more than an hour late is skipped, not sent
const MAX_PER_RUN = 400;
const GONE = new Set([404, 410]); // the phone unsubscribed or the address expired
const MAX_DEVICES = 10; // per person; anything past this is ignored, not sent to

// Browsers' own push services only (same list as pushServices() in firestore.rules),
// so a made-up "phone" can't make this server send requests to other sites.
const PUSH_SERVICES =
  /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\/.+$/;

export const sendMealAlerts = onSchedule(
  {
    schedule: 'every 1 minutes',
    timeZone: 'Etc/UTC',
    secrets: [VAPID_PRIVATE_KEY],
    retryCount: 0,
    maxInstances: 1,
    timeoutSeconds: 120,
    memory: '256MiB',
  },
  async () => {
    const now = new Date();
    const due = await db
      .collectionGroup('pushAlerts')
      .where('nextAt', '<=', Timestamp.fromDate(now))
      .orderBy('nextAt')
      .limit(MAX_PER_RUN)
      .get();
    if (due.empty) return;

    const vapidDetails = {
      subject: VAPID_SUBJECT.value(),
      publicKey: VAPID_PUBLIC_KEY.value(),
      privateKey: VAPID_PRIVATE_KEY.value(),
    };
    const devicesByUser = new Map();
    let sent = 0;
    let skipped = 0;

    await Promise.all(
      due.docs.map(async (snap) => {
        const alert = snap.data();
        const userRef = snap.ref.parent.parent;
        const next = nextOccurrence(alert, now);

        // Move the alert on first, so a run that overlaps this one can't send it twice.
        try {
          if (next) await snap.ref.update({ nextAt: Timestamp.fromDate(next) }, { lastUpdateTime: snap.updateTime });
          else await snap.ref.delete({ lastUpdateTime: snap.updateTime });
        } catch {
          skipped += 1; // the app changed the alert just now; the next run picks it up
          return;
        }

        const dueAt = alert.nextAt?.toDate?.() ?? now;
        if (now - dueAt > LATE_LIMIT) {
          skipped += 1;
          return;
        }

        if (!devicesByUser.has(userRef.id)) devicesByUser.set(userRef.id, userRef.collection('push').limit(MAX_DEVICES).get());
        const devices = await devicesByUser.get(userRef.id);
        const message = alertPayload(snap.id, alert);
        const payload = JSON.stringify(message);
        const topic = message.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);

        await Promise.all(
          devices.docs.map(async (device) => {
            const { endpoint, keys } = device.data();
            if (typeof endpoint !== 'string' || !PUSH_SERVICES.test(endpoint)) return;
            try {
              await webpush.sendNotification({ endpoint, keys }, payload, { vapidDetails, TTL: 3600, urgency: 'high', topic });
              sent += 1;
            } catch (err) {
              if (GONE.has(err.statusCode)) await device.ref.delete();
              else logger.error('Push failed', { user: userRef.id, statusCode: err.statusCode, body: err.body });
            }
          }),
        );
      }),
    );
    logger.info('Meal alerts sent', { due: due.size, sent, skipped });
  },
);
