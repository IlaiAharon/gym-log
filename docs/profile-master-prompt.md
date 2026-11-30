# Master prompt: Profile tab

Build a **Profile** tab for Gym Log. Read this whole brief before writing code.

## 1. The app as it is today

- Installable PWA written in plain JavaScript ES modules, with no build step and no framework. DOM is built with `h()` from `js/ui.js`.
- **Firebase**: Google sign-in (`js/firebase.js`) and Firestore with offline persistence. `js/store.js` is the only module that talks to Firestore. `js/repo.js` is the data layer the UI uses, and it applies writes locally first.
- Data lives at `users/{uid}` (settings, exercise catalog `exercises: {id: {name}}`, split `days`) and `users/{uid}/months/{YYYY-MM}` (`workouts: {id: workout}`).
- A workout looks like `{ id, date:'YYYY-MM-DD', dayId, dayName, dayColor, status:'active'|'done', startedAt, finishedAt, exercises:[{ exId, name, sets:[{reps, kg, done}] }] }`. **Only sets with `done: true` count** in every stat.
- `firestore.rules` currently lets a user read and write **only their own** documents.
- Each view module exports `title`, `kicker` and `render(el, ctx)`. Views are registered in `VIEWS` in `js/main.js`. Routing uses the hash (`#/split/abc`).
- `js/logic.js` holds pure functions (no DOM, no DB). Tests live in `tests/repo.test.js` and run with `tests/memory-store.js`, by opening `tests/test.html`.
- Design: "Ink and lilac", a dark theme. Tokens are in `css/app.css` (`--accent #5a24d4`, `--accent-text #c4b5fd`, `--s1/--s2/--s3`, Barlow font, 48px touch targets). Colours are mid-tone or darker so Android's darken-websites mode doesn't flip them. Red and green mean worse and better, so don't use them for anything else.
- Weeks start on **Sunday** (see `weekSummary`). Dates are local time.
- `sw.js` precaches every file. **Add each new JS file to `FILES` and bump `VERSION`.**

## 2. Navigation change

- Bottom nav becomes **Home · Split · Profile**. Settings leaves the nav.
- Profile's header has a **gear button** that opens Settings (`#/settings`, `navAs: 'profile'`). Settings keeps all of its current content.

## 3. Profile screen, top to bottom

### 3.1 Header
Avatar (the Google photo, or initials as a fallback), display name, `@username`, **rank title + power level**, and the gear button. If the user has no username yet, show a "Pick a username" card here (see section 4).

### 3.2 Gym-days grid (GitHub-style)
- The last 53 weeks as columns and Sun to Sat as rows (Sunday on top). Month labels go above the grid and Mon/Wed/Fri labels on the left. Scroll it horizontally, starting scrolled to today.
- Each cell is one day. Intensity is the number of done sets that day across all workouts: 0 → empty (`--s2`), 1–9, 10–17, 18–25, 26+ → four steps of the **lilac accent ramp**, not GitHub green. Today's cell gets an outline.
- Tapping a cell shows a small tooltip, for example "Tue 12 Nov · Push · 22 sets", or "Rest day".
- Underneath: "N workouts in the last year" and a Less→More legend.

### 3.3 Streaks
- **Current week streak**: consecutive weeks, up to and including this week, that hit `settings.weeklyGoal`. The current week counts once its goal is reached, and doesn't break the streak while it's still in progress.
- **Best week streak** and **total workouts**.

### 3.4 Body-part radar (inspired by the Xenoverse-style stat hexagon, in our own visual style)
- A **hexagon** with axes **Chest, Back, Shoulders, Arms, Legs, Core**. Chest sits at the top, then go clockwise.
- Draw it as an SVG built with `h()`. Use concentric hexagon guide rings at 25/50/75/100%, a filled lilac polygon (semi-transparent fill, solid `--accent-text` stroke), and labels outside each vertex. The highest axis label gets a subtle glow.
- **Score = recent training volume**: done sets in the **last 30 days**. A primary muscle counts 1 set and a secondary muscle counts 0.5. Each axis fills to 100% at **40 sets / 30 days** (about 10 per week, a common guideline). Cap it at 100%.
- Tapping an axis shows "Legs · 18 sets in 30 days · 45%". A line underneath names the weakest body part, for example "Legs are lagging".
- **Compare mode**: pick a friend to overlay their polygon as a dashed outline in a second colour (a day colour, for example Teal), with a two-item legend.

### 3.5 Strength graph
- An exercise picker, defaulting to the most-trained exercise.
- A line chart of **estimated 1-rep max per workout**, using Epley `kg × (1 + reps/30)` on the best done set (for reps = 1, use the kg as is). Ignore sets at 0 kg.
- Range chips: 3M · 6M · 1Y · All. Draw points and a line, with y-axis kg labels and month ticks. Tapping a point shows the date, top set ("100 kg × 5") and e1RM. PR points are marked.
- Empty state: "Log this exercise twice to see a trend."
- Hand-rolled SVG with no chart library, so it stays offline-friendly with no extra precache.

### 3.6 PR wall
- One row per exercise: best e1RM, and the set that made it plus its date. Sort by most recent PR first. PRs from the last 14 days get a "New" badge.
- Show 5 rows with a "Show all" option.

### 3.7 Power level and rank
- **Power level** = `round( 10 × doneSets30d + 25 × currentWeekStreak + 2 × totalWorkouts )`.
- **Ranks** by power: Rookie 0 · Regular 300 · Iron 700 · Steel 1200 · Elite 2000 · Champion 3200 · Legend 5000.
- Tapping the rank shows a sheet that explains the formula and shows progress to the next rank as a bar.
- Keep the formula and thresholds as constants in `logic.js` so they're easy to tune.

### 3.8 Achievements
A grid of badges. Earned ones are lit and show the date earned. Locked ones are dim and show progress ("34 / 50"). These are computed from data, so nothing extra is stored. Starter set:
- First workout · 10 / 50 / 100 / 250 workouts
- 4 / 12 / 26 / 52-week streak
- First PR · 10 PRs
- Bench / squat / deadlift ≥ 60 / 100 / 140 kg (matched by tagged exercise name)
- "Balanced": every radar axis ≥ 50% at once
- "Early bird": 10 workouts started before 08:00

### 3.9 Friends section
- Friends list: avatar, name, @username, current streak and this week's workouts. Tapping a friend opens their profile (`#/profile/{uid}`), read-only, showing the same sections as the summary in section 5 plus a "Compare radar" button.
- **Weekly leaderboard** among you and your friends, ranked by done sets this week (Sun to Sat), with workouts as the tiebreaker. Show the top 10, with you highlighted.
- Buttons: **Add friend** (username search) and **Share invite link**.
- Pending requests show at the top with Accept / Decline. The Profile nav item gets a dot when requests are waiting.

## 4. Usernames and adding friends
- **Username**: 3–20 characters, `a-z 0-9 _`, stored lowercase and unique. It's claimed in a transaction on `usernames/{name}` → `{ uid, displayName, photoURL }`. Changing it frees the old name. Validate it live while typing ("taken" or "available").
- **Search**: exact username match, read from `usernames/{name}`. The result shows a mini card with a "Send request" button.
- **Invite link**: `https://<app>/#/add/{username}`. Use `navigator.share` when available, otherwise copy to the clipboard with a toast. Opening the link (after sign-in if needed) shows that person's card with "Send request".
- **Requests**: `friendRequests/{fromUid}_{toUid}` → `{ from, to, fromName, fromUsername, fromPhoto, createdAt }`. Accepting creates both friendship docs and deletes the request. Declining just deletes it. If both people request each other, auto-accept.
- **Unfriend** from the friend's profile, with a confirm dialog. It removes both sides.

## 5. Data model for sharing
Friends see a **summary only**, never individual workouts.

- `profiles/{uid}`: the public summary, written **only by its owner**. Recompute and write it, debounced, whenever workouts change (finish, edit, delete) and when the app opens:
  ```
  { uid, username, displayName, photoURL, updatedAt,
    days: { 'YYYY-MM-DD': setCount }   // last 371 days only
    radar: { chest, back, shoulders, arms, legs, core }  // 30-day set counts
    streak: { current, best }, totalWorkouts, power, rank,
    week: { start: 'YYYY-MM-DD', sets, workouts },
    prs: [{ exName, kg, reps, e1rm, date }]  // top 20
    achievements: [ids earned] }
  ```
- `profiles/{uid}/friends/{friendUid}`: `{ since }`.
- Keep `users/{uid}` and the months collection private, exactly as today.

### Firestore rules to add
- `usernames/{name}`: any signed-in user can read it. Create it only when `request.resource.data.uid == auth.uid` and the doc doesn't exist. Delete it only when you own it.
- `profiles/{uid}`: the owner can write it. The owner **or a friend** can read it: `exists(/databases/$(database)/documents/profiles/$(uid)/friends/$(request.auth.uid))`.
- `profiles/{uid}/friends/{f}`: the owner can read it, and so can a friend (for mutual checks). Creating it is allowed if (a) `auth.uid == uid` and a request from `f`→`uid` exists, or (b) `auth.uid == f` and a request from `uid`→`f` exists. Either `uid` or `f` can delete it.
- `friendRequests/{id}`: `from` can create it when `id == from + '_' + to` and `from == auth.uid`. `from` or `to` can read it, and `from` or `to` can delete it. No updates.
- Querying incoming requests (`where('to','==',uid)`) must be allowed by these rules.
- Update the comment at the top of `firestore.rules`, and remind me to deploy the rules (`firebase deploy --only firestore:rules`), because the app breaks without them.

## 6. Body-part tagging
- Catalog entries become `{ name, primary: 'chest'|..., secondary: [...] }`.
- Add `guessBodyParts(name)` in `logic.js`, a keyword map, for example: bench/chest/fly/pec/push-up → chest (+arms, shoulders as secondary for presses); row/pull-up/chin/lat/pulldown/deadlift → back (deadlift adds legs as secondary); press/overhead/OHP/lateral/raise/delt/face pull → shoulders; curl/bicep/tricep/pushdown/extension (arm)/dip/skull → arms; squat/leg/lunge/calf/hamstring/glute/hip thrust/RDL → legs; plank/crunch/ab/core/sit-up/leg raise/russian twist → core. Cover English names and common abbreviations. Untagged → `null` (doesn't count on the radar).
- When you create an exercise, auto-tag it. Existing catalog entries get tagged lazily the first time Profile opens, written once.
- The Split exercise editor gets a body-part chip row (6 chips: tap = primary, long-press = toggle secondary) so the user can fix a guess. Profile shows "3 exercises untagged · Fix" when that applies.
- The radar resolves workout exercises through `exId` → catalog, so retagging an exercise updates its history.

## 7. Code layout
- `js/logic.js`: pure stats functions (`dailySets`, `weekStreaks`, `radarScores`, `e1rm`, `strengthSeries`, `personalRecords`, `powerLevel`, `rankFor`, `achievements`, `guessBodyParts`, `buildPublicProfile`, `validUsername`).
- `js/social.js`: a new data module for usernames, profiles, friends and requests. It's the only social code that touches Firestore. Give it an interface the tests can fake, like store.js.
- `js/charts.js`: a new module for the SVG radar, the line chart and the heatmap grid.
- `js/views/profile.js`: the new view, for both your own profile and a friend's (`#/profile/{uid}`).
- Add each new file to `sw.js` `FILES` and bump `VERSION`.

## 8. Behaviour rules
- **Offline first.** Your own profile sections are computed locally from `repo` and work with no signal. Friend sections show the cached data with an "offline" note. Never block the UI on a write.
- Large tap targets, keyboard and screen-reader friendly: the charts get `role="img"` plus an `aria-label` summary, and the grid has a text summary.
- Empty states for every section on a brand-new account.
- Keep performance smooth with a few thousand workouts: memoise stats per `repo` emit.
- English UI with the `en-GB` date format, like the rest of the app.

## 9. Tests (add to `tests/repo.test.js`)
`dailySets`, streaks (goal hit, current week in progress, broken week), `radarScores` (secondary = 0.5, 30-day window, cap), `e1rm` and the PR picker, power and rank thresholds, `guessBodyParts` on about 30 common names, `validUsername`, and `buildPublicProfile` (contains no workout details). All existing tests must still pass.

## 10. Done when
- The nav shows Home · Split · Profile, and the gear opens Settings.
- Every section in section 3 renders with real data, has empty states, and works offline.
- Two Google accounts can pick usernames, add each other by search and by invite link, accept, see each other's summary, compare radars, and see the leaderboard. A non-friend gets permission denied.
- The rules are updated, tests pass in `tests/test.html`, and the SW version is bumped.
- Check it in the browser preview at phone width (375px), then report what was verified and what wasn't (for example, two-account friend flows need the rules deployed).
