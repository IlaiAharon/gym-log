# Meal alerts while the app is closed (push)

Gym Log can send meal alerts even when the app is closed or the phone is locked.
A small server function (`functions/index.js`) runs every minute, finds alerts
that are due and sends them as push notifications. The app keeps the function's
copy of your alerts up to date by itself.

You do this setup once. Until it's done, alerts still work while the app is open
or running in the background, and the Alerts screen offers a calendar file instead.

## What it costs

Scheduled functions need Firebase's **Blaze** (pay-as-you-go) plan, which needs a
card on file. For one person this normally stays inside the free allowance:
about 43,000 short function runs a month (2 million are free), one Firestore read
per run when nothing is due (50,000 a day are free), and one scheduler job (3 are
free). Container storage for the function can add a few cents.

Set a budget alert so you'd hear about any surprise: Google Cloud console ›
Billing › Budgets & alerts › Create budget (for example US$1).

## 1. Switch to the Blaze plan

Firebase console › your project (gym-log-edabc) › ⚙ › Usage and billing ›
Details & settings › Modify plan › Blaze.

## 2. Install Node.js and the Firebase CLI

In PowerShell:

```powershell
winget install OpenJS.NodeJS.LTS
```

Close and reopen PowerShell, then:

```powershell
npm install -g firebase-tools
```

```powershell
firebase login
```

## 3. Make the push keys

From the gym-app folder:

```powershell
cd functions; npm install
```

```powershell
npx web-push generate-vapid-keys
```

It prints a **Public Key** and a **Private Key**. Keep this window open.

## 4. Store the private key as a secret

```powershell
firebase functions:secrets:set VAPID_PRIVATE_KEY
```

Paste the **Private Key** when asked. It's stored in Google Secret Manager.
Never put it in a file or commit it.

## 5. Deploy the function, rules and index

From the gym-app folder (not `functions`):

```powershell
cd ..; firebase deploy --only "functions,firestore"
```

- When asked for `VAPID_PUBLIC_KEY`, paste the **Public Key**.
- When asked for `VAPID_SUBJECT`, press Enter to keep the default.
- If it asks to enable Google Cloud APIs (Cloud Functions, Cloud Build,
  Artifact Registry, Cloud Scheduler, Secret Manager, Eventarc), say yes. The
  first deploy can take a few minutes.

This also publishes `firestore.rules` and the index in `firestore.indexes.json`.
The index takes a few minutes to build; until then the function logs an error
about a missing index.

## 6. Put the public key in the app

In `firebase-config.js`, replace `YOUR_VAPID_PUBLIC_KEY` with the **Public Key**,
then publish the app the way you normally do. (The service worker version was
already bumped for this release.)

## 7. Turn it on on your phone

1. Open Gym Log and tap **Update now** if the bar shows.
2. Food › Alerts › **When Gym Log is closed** › **Turn on for this phone**, and
   allow notifications.
3. Tap **Send a test**, then close the app. The test should arrive within about
   a minute.

Each phone or browser you want alerts on needs its own **Turn on**.

## If alerts don't arrive

- See what the function did:

  ```powershell
  firebase functions:log --only sendMealAlerts
  ```

  "Meal alerts sent" lines show how many were due and sent.
- Android: Settings › Apps › Chrome (or Gym Log) › Notifications must be on,
  and battery saver shouldn't restrict Chrome.
- If you made new keys, put the new public key in `firebase-config.js`, set the
  secret and deploy again, then turn push off and on again on each phone.
