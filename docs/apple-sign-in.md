# Turning on "Sign in with Apple"

The app already has the code. The button stays hidden until the setup below is done,
because Apple only allows it for members of the Apple Developer Program
(USD 99 a year, https://developer.apple.com/programs/).

Firebase project: `gym-log-edabc`. Wherever a step asks for a web address, use these:

- Domain: `gym-log-edabc.firebaseapp.com`
- Return URL: `https://gym-log-edabc.firebaseapp.com/__/auth/handler`

## 1. Apple Developer website

In https://developer.apple.com/account › Certificates, Identifiers & Profiles:

1. **Identifiers › +  › App IDs › App.** Description `Gym Log`, Bundle ID e.g.
   `com.yourname.gymlog`. Tick **Sign in with Apple**. Register.
2. **Identifiers › + › Services IDs.** Description `Gym Log web`, identifier e.g.
   `com.yourname.gymlog.web` (this is the *Services ID*). Register, open it again, tick
   **Sign in with Apple**, press **Configure**: Primary App ID = the App ID from step 1,
   Domains = the domain above, Return URLs = the return URL above. Save.
3. **Keys › +.** Name `Gym Log sign-in`, tick **Sign in with Apple**, Configure › pick the
   App ID from step 1. Register, then **Download** the `.p8` file (Apple lets you download
   it only once) and note the **Key ID**.
4. Note your **Team ID** (top right of the page, or Membership details).

The `.p8` file is a secret. Don't put it in this repo or send it to anyone.

## 2. Firebase console

https://console.firebase.google.com/project/gym-log-edabc/authentication/providers

**Add new provider › Apple › Enable.** Fill in:

- Services ID: the one from step 2
- OAuth code flow configuration: Team ID, Key ID, and the contents of the `.p8` file

Save.

## 3. The app

1. In `firebase-config.js`, set `export const appleSignIn = true;`
2. In `sw.js`, raise `VERSION` by one.
3. Commit, then run `python tools/versions.py` and commit `versions.json`, as for any version.

## Notes

- People who pick "Hide My Email" get an `@privaterelay.appleid.com` address. Gym Log
  sends them no emails, so nothing else is needed.
- If someone already uses Gym Log with Google and the same email, Apple sign-in says that
  email already has an account. They keep using the button they started with.
