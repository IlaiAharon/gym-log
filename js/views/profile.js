// Profile: #/profile is yours, #/profile/{uid} a friend's summary, #/add/{username}
// opens an invite link. Your own sections are computed on the phone and work offline.
import { h, clear, ICONS, toast, confirmDialog, actionSheet, openSheet, statTile } from '../ui.js';
import { dateKey, addDays, formatShortDate, formatDayMonth, formatKg } from '../logic.js';
import {
  BODY_PARTS,
  RADAR_FULL,
  RADAR_DAYS,
  POWER,
  RANKS,
  ACHIEVEMENTS,
  USERNAME_RULE,
  heatmapWeeks,
  radarPercent,
  rankFor,
  strengthSeries,
  mostTrainedExercise,
  untaggedExercises,
  weekStart,
} from '../stats.js';
import { heatmap, radar, lineChart } from '../charts.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const number = (n) => Math.round(n).toLocaleString('en-GB');
const RANGES = [
  { id: '3m', label: '3M', days: 91 },
  { id: '6m', label: '6M', days: 182 },
  { id: '1y', label: '1Y', days: 365 },
  { id: 'all', label: 'All', days: null },
];
const NEW_PR_DAYS = 14;
const PREVIEW_PRS = 5;
const PREVIEW_BADGES = 8;
const LEADERBOARD = 10;

const ICON_SHARE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';

// ---------- Title ----------

export function title({ params, social }) {
  if (params[0]) return social?.friendProfile(params[0])?.displayName || 'Friend';
  return 'Profile';
}

export function kicker({ params, social, user }) {
  const username = params[0] ? social?.friendProfile(params[0])?.username : social?.username();
  if (username) return `@${username}`;
  return params[0] ? 'Friend' : user.displayName || 'Your training';
}

// ---------- Shared pieces ----------

// Google account photos only. Anyone can write any address in their own request
// or profile, and a photo from their own server would tell them who looked at it.
function safePhoto(photoURL) {
  try {
    const url = new URL(photoURL);
    return url.protocol === 'https:' && url.hostname.endsWith('.googleusercontent.com') ? url.href : null;
  } catch {
    return null;
  }
}

function avatar(name, photoURL, size = 'big') {
  photoURL = photoURL ? safePhoto(photoURL) : null;
  const initials = String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return h(
    'span',
    { class: `avatar avatar-${size}`, 'aria-hidden': 'true' },
    photoURL ? h('img', { src: photoURL, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' }) : initials,
  );
}

function sectionTitle(text, extra) {
  return h('h2', { class: 'section-title' }, h('span', {}, text), extra);
}

function statTiles(items) {
  return h(
    'div',
    { class: 'tiles profile-tiles' },
    items.map(([icon, value, unit, label]) => statTile({ icon, value, unit, label })),
  );
}

function rankChip(power, onClick) {
  const rank = rankFor(power);
  return h(
    onClick ? 'button' : 'span',
    { class: `rank-chip rank-${rank.index}`, type: onClick ? 'button' : undefined, onclick: onClick, 'aria-label': `${rank.name} rank, power level ${number(power)}` },
    h('span', { class: 'rank-icon', html: ICONS.trophy }),
    h('span', { class: 'rank-name' }, rank.name),
    h('span', { class: 'rank-power' }, number(power)),
  );
}

function rankSheet(power) {
  const rank = rankFor(power);
  return openSheet('rank-title', (close) => [
    h('h2', { id: 'rank-title', class: 'sheet-title' }, `${rank.name} · ${number(power)}`),
    h(
      'p',
      { class: 'sheet-body' },
      `Your power level is ${POWER.perSet30} for each set in the last ${RADAR_DAYS} days, plus ${POWER.perStreakWeek} for each week in your current streak, plus ${POWER.perWorkout} for every workout you’ve finished.`,
    ),
    rank.next
      ? h(
          'div',
          { class: 'rank-progress' },
          h('div', { class: 'rank-progress-text' }, h('span', {}, rank.name), h('span', {}, `${number(rank.next.min - power)} to ${rank.next.name}`)),
          h('div', { class: 'progress' }, h('div', { class: 'progress-fill', style: `width:${Math.round(rank.progress * 100)}%` })),
        )
      : h('p', { class: 'sheet-body' }, 'Top rank. Keep it up.'),
    h(
      'ol',
      { class: 'rank-ladder' },
      RANKS.map((r, i) => h('li', { class: i === rank.index ? 'is-current' : i < rank.index ? 'is-done' : '' }, h('span', {}, r.name), h('span', {}, number(r.min)))),
    ),
    h('button', { class: 'btn btn-quiet sheet-cancel', type: 'button', onclick: () => close() }, 'Close'),
  ]);
}

const setText = (s) => (Number(s.kg) ? `${formatKg(s.kg)} kg × ${s.reps}` : `${s.reps} reps`);

// What was lifted in one finished workout: each exercise with its ticked sets.
// actions: { edit(w), remove(w) } adds buttons to fix or delete it (your own workouts).
function workoutBreakdown(w, actions = null) {
  const minutes = w.startedAt && w.finishedAt ? Math.round((w.finishedAt - w.startedAt) / 60000) : 0;
  const rows = (w.exercises ?? [])
    .map((ex) => ({ name: ex.name, sets: (ex.sets ?? []).filter((s) => s.done) }))
    .filter((ex) => ex.sets.length);
  return h(
    'div',
    { class: 'day-workout' },
    h(
      'p',
      { class: 'day-workout-head' },
      h('span', { class: 'day-workout-name' }, w.dayName || 'Workout'),
      h('span', { class: 'meta' }, [minutes ? `${minutes} min` : null, plural(rows.reduce((n, ex) => n + ex.sets.length, 0), 'set')].filter(Boolean).join(' · ')),
    ),
    rows.length
      ? h(
          'ul',
          { class: 'day-ex-list' },
          rows.map((ex) =>
            h('li', { class: 'day-ex' }, h('span', { class: 'day-ex-name' }, ex.name), h('span', { class: 'day-sets' }, ex.sets.map((s) => h('span', { class: 'day-set' }, setText(s))))),
          ),
        )
      : h('p', { class: 'meta' }, 'No sets ticked.'),
    actions
      ? h(
          'div',
          { class: 'day-workout-actions' },
          h('button', { class: 'btn btn-small btn-quiet', type: 'button', onclick: () => actions.edit(w) }, 'Edit'),
          h('button', { class: 'btn btn-small btn-danger-quiet', type: 'button', onclick: () => actions.remove(w) }, 'Delete'),
        )
      : null,
  );
}

// Gym-days grid from a { date: sets } lookup. workoutsOn(date), when given,
// lists that day's finished workouts so a tap shows every exercise and set.
// actions (your own profile): { edit, remove, logOn(date) } to fix, delete or add a workout.
function gymDays(view, { setsOn, namesOn, workoutsOn, todayKey, yearWorkouts, actions = null }) {
  const weeks = heatmapWeeks(todayKey);
  const key = view.selectedDay;
  let caption = workoutsOn ? 'Tap a day to see the workout.' : 'Tap a day to see it.';
  let details = null;
  if (key) {
    const sets = setsOn(key);
    if (sets === undefined) {
      caption = `${formatShortDate(key)} · Rest day`;
      // Forgot to log one? Add it to this day.
      if (actions && key <= todayKey) {
        details = h('div', { class: 'day-workout-actions' }, h('button', { class: 'btn btn-small btn-quiet', type: 'button', onclick: () => actions.logOn(key) }, 'Log a workout on this day'));
      }
    } else if (workoutsOn) {
      caption = formatShortDate(key);
      details = workoutsOn(key).map((w) => workoutBreakdown(w, actions));
    } else caption = [formatShortDate(key), namesOn?.(key)?.join(' + '), plural(sets, 'set')].filter(Boolean).join(' · ');
  }
  const scroller = h(
    'div',
    { class: 'heat-scroll' },
    heatmap({
      weeks,
      todayKey,
      selected: key,
      isOn: (k) => setsOn(k) !== undefined,
      label: `Gym days: ${plural(yearWorkouts, 'workout')} in the last year`,
      onSelect: (k) => {
        view.selectedDay = view.selectedDay === k ? null : k;
        view.redraw();
      },
    }),
  );
  view.afterDraw.push(() => {
    scroller.scrollLeft = view.heatScroll ?? scroller.scrollWidth;
    scroller.addEventListener('scroll', () => (view.heatScroll = scroller.scrollLeft), { passive: true });
  });
  return h(
    'section',
    { class: 'card heat-card' },
    scroller,
    h('div', { 'aria-live': 'polite' }, h('p', { class: 'heat-caption' }, caption), details),
    h(
      'div',
      { class: 'heat-foot' },
      h('span', { class: 'meta' }, `${plural(yearWorkouts, 'workout')} in 12 months`),
      h('span', { class: 'heat-legend', 'aria-hidden': 'true' }, h('i', { class: 'is-on' }), 'Gym day'),
    ),
  );
}

// Radar card. scores: { chest: sets, ... }. compare: { label, scores } or null.
function bodyRadar(view, { scores, compare, compareChoices, note }) {
  const axes = BODY_PARTS.map((p) => {
    const sets = scores?.[p.id] ?? 0;
    return { label: p.name, value: radarPercent(sets) / 100, detail: `${formatKg(sets)} sets, ${radarPercent(sets)}%` };
  });
  const sel = view.radarSel;
  let detail;
  if (sel !== null && sel !== undefined) {
    const p = BODY_PARTS[sel];
    const sets = scores?.[p.id] ?? 0;
    detail = `${p.name} · ${formatKg(sets)} sets in ${RADAR_DAYS} days · ${radarPercent(sets)}%`;
    if (compare) detail += ` · ${compare.label} ${radarPercent(compare.scores?.[p.id] ?? 0)}%`;
  } else {
    const total = BODY_PARTS.reduce((sum, p) => sum + (scores?.[p.id] ?? 0), 0);
    if (!total) detail = 'Finish a workout to fill your radar.';
    else {
      const weakest = BODY_PARTS.reduce((a, b) => ((scores[b.id] ?? 0) < (scores[a.id] ?? 0) ? b : a));
      detail = `${weakest.name} ${weakest.id === 'legs' || weakest.id === 'arms' || weakest.id === 'shoulders' ? 'are' : 'is'} lagging. Tap a body part for details.`;
    }
  }
  return h(
    'section',
    { class: 'card radar-card' },
    compareChoices?.length
      ? h(
          'div',
          { class: 'chip-row compare-row', role: 'radiogroup', 'aria-label': 'Compare with' },
          [{ uid: null, label: 'Just me' }, ...compareChoices].map((c) =>
            h(
              'button',
              {
                class: 'chip',
                type: 'button',
                role: 'radio',
                'aria-checked': String((view.compareUid ?? null) === c.uid),
                onclick: () => {
                  view.compareUid = c.uid;
                  view.redraw();
                },
              },
              c.label,
            ),
          ),
        )
      : null,
    radar({
      axes,
      compare: compare ? BODY_PARTS.map((p) => radarPercent(compare.scores?.[p.id] ?? 0) / 100) : null,
      selected: sel,
      label: `Body-part radar, sets in the last ${RADAR_DAYS} days: ${axes.map((a) => `${a.label} ${Math.round(a.value * 100)}%`).join(', ')}`,
      onSelect: (i) => {
        view.radarSel = view.radarSel === i ? null : i;
        view.redraw();
      },
    }),
    compare
      ? h('p', { class: 'radar-legend' }, h('span', { class: 'key key-me' }), view.meLabel ?? 'You', h('span', { class: 'key key-them' }), compare.label)
      : null,
    h('p', { class: 'radar-detail', 'aria-live': 'polite' }, detail),
    h('p', { class: 'meta radar-scale' }, `Full axis = ${RADAR_FULL} sets in ${RADAR_DAYS} days. Secondary muscles count half.`),
    note,
  );
}

function prList(view, records, todayKey) {
  if (!records.length) {
    return h('section', { class: 'empty' }, h('p', { class: 'empty-body' }, 'Your best set for each exercise shows up here once you log weights.'));
  }
  const shown = view.showAllPrs ? records : records.slice(0, PREVIEW_PRS);
  const fresh = addDays(todayKey, -(NEW_PR_DAYS - 1));
  return h(
    'section',
    { class: 'card list-card' },
    h(
      'ol',
      { class: 'pr-list' },
      shown.map((r) =>
        h(
          'li',
          { class: 'pr-row' },
          h(
            'div',
            { class: 'pr-text' },
            h('span', { class: 'pr-name' }, r.exName, r.date >= fresh ? h('span', { class: 'badge-new' }, 'New') : null),
            h('span', { class: 'pr-meta' }, `${formatDayMonth(r.date)} · e1RM ${formatKg(r.e1rm)} kg`),
          ),
          h('span', { class: 'pr-set' }, `${formatKg(r.kg)} kg × ${r.reps}`),
        ),
      ),
    ),
    records.length > PREVIEW_PRS
      ? h(
          'button',
          {
            class: 'btn btn-quiet btn-small list-more',
            type: 'button',
            onclick: () => {
              view.showAllPrs = !view.showAllPrs;
              view.redraw();
            },
          },
          view.showAllPrs ? 'Show fewer' : `Show all ${records.length}`,
        )
      : null,
  );
}

// list: [{ id, name, desc, earned, date, progress, goal }]
function badgeGrid(view, list) {
  const sorted = [...list].sort((a, b) => Number(b.earned) - Number(a.earned) || b.progress / b.goal - a.progress / a.goal);
  const shown = view.showAllBadges ? sorted : sorted.slice(0, PREVIEW_BADGES);
  const describe = (a) =>
    a.earned ? `${a.name}: earned${a.date ? ` ${formatDayMonth(a.date)}` : ''}. ${a.desc}.` : `${a.name}: ${a.desc}. ${formatKg(a.progress)} of ${a.goal}.`;
  return h(
    'section',
    { class: 'card' },
    h(
      'ul',
      { class: 'badges' },
      shown.map((a) =>
        h(
          'li',
          {},
          h(
            'button',
            { class: a.earned ? 'badge is-earned' : 'badge', type: 'button', onclick: () => toast(describe(a)), 'aria-label': describe(a) },
            h('span', { class: 'badge-mark', 'aria-hidden': 'true' }, badgeGlyph(a)),
            h('span', { class: 'badge-name' }, a.name),
            a.earned
              ? h('span', { class: 'badge-sub' }, a.date ? formatDayMonth(a.date) : 'Earned')
              : h('span', { class: 'badge-bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round((a.progress / a.goal) * 100)}%` })),
          ),
        ),
      ),
    ),
    list.length > PREVIEW_BADGES
      ? h(
          'button',
          {
            class: 'btn btn-quiet btn-small list-more',
            type: 'button',
            onclick: () => {
              view.showAllBadges = !view.showAllBadges;
              view.redraw();
            },
          },
          view.showAllBadges ? 'Show fewer' : `Show all ${list.length}`,
        )
      : null,
  );
}

function badgeGlyph(a) {
  if (a.kind === 'workouts') return String(a.goal);
  if (a.kind === 'streak') return `${a.goal}w`;
  if (a.kind === 'prs') return 'PR';
  if (a.kind === 'lift') return String(a.goal);
  if (a.kind === 'balanced') return '⬡';
  if (a.kind === 'early') return '☀';
  return '★';
}

// ---------- Username and adding friends ----------

function usernameSheet(social) {
  return openSheet('username-title', (close) => {
    const input = h('input', {
      class: 'field',
      type: 'text',
      value: social.username() ?? '',
      placeholder: 'yourname',
      maxlength: '21',
      autocomplete: 'off',
      autocapitalize: 'none',
      spellcheck: 'false',
      enterkeyhint: 'done',
      'aria-label': 'Username',
    });
    const status = h('p', { class: 'field-status', 'aria-live': 'polite' }, USERNAME_RULE);
    const save = h('button', { class: 'btn', type: 'button', disabled: true }, 'Save');
    let latest = 0;
    let timer;
    const check = () => {
      clearTimeout(timer);
      save.disabled = true;
      status.dataset.tone = '';
      status.textContent = 'Checking…';
      const ticket = ++latest;
      timer = setTimeout(async () => {
        const result = await social.checkUsername(input.value);
        if (ticket !== latest) return;
        const messages = {
          invalid: USERNAME_RULE,
          yours: 'That’s your username.',
          taken: `@${result.name} is taken.`,
          available: `@${result.name} is available.`,
          offline: 'Connect to the internet to pick a username.',
        };
        status.textContent = messages[result.status];
        status.dataset.tone = result.status === 'available' ? 'ok' : result.status === 'yours' ? '' : 'bad';
        save.disabled = result.status !== 'available';
      }, 350);
    };
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        const name = await social.setUsername(input.value);
        toast(`You’re @${name}`);
        close(name);
      } catch (err) {
        status.dataset.tone = 'bad';
        status.textContent =
          err.code === 'taken' ? 'Someone just took that one. Try another.' : err.code === 'offline' ? 'Connect to the internet to pick a username.' : 'Couldn’t save it. Try again.';
      }
    });
    input.addEventListener('input', check);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !save.disabled) save.click();
    });
    requestAnimationFrame(() => input.focus());
    if (input.value) check();
    return [
      h('h2', { id: 'username-title', class: 'sheet-title' }, social.username() ? 'Change username' : 'Pick a username'),
      h('p', { class: 'sheet-body' }, 'Friends find you by it, and it’s in your invite link.'),
      h('label', { class: 'field-label at-field' }, h('span', { class: 'at-sign', 'aria-hidden': 'true' }, '@'), input),
      status,
      h('div', { class: 'sheet-actions' }, h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(null) }, 'Cancel'), save),
    ];
  });
}

async function ensureUsername(social) {
  if (social.username()) return true;
  return Boolean(await usernameSheet(social));
}

// Card for someone found by username, with the right action for how you're connected.
function personCard(social, person, { navigate, onDone } = {}) {
  const relation = social.relationTo(person.uid);
  const act = async () => {
    if (!(await ensureUsername(social))) return;
    try {
      const result = await social.sendRequest(person);
      toast(result === 'accepted' ? `You and ${person.displayName || person.username} are friends` : 'Request sent');
      onDone?.();
    } catch (err) {
      console.error(err);
      toast(navigator.onLine ? 'Couldn’t send the request. Try again.' : 'Connect to the internet to add friends.');
    }
  };
  const actions = {
    me: h('p', { class: 'meta' }, 'This is you.'),
    friend: h('button', { class: 'btn btn-small btn-quiet', type: 'button', onclick: () => navigate?.(`#/profile/${person.uid}`) }, 'Open profile'),
    outgoing: h('p', { class: 'meta' }, 'Request sent'),
    incoming: h('button', { class: 'btn btn-small', type: 'button', onclick: act }, 'Accept request'),
    none: h('button', { class: 'btn btn-small', type: 'button', onclick: act }, 'Add friend'),
  };
  return h(
    'div',
    { class: 'person-card' },
    avatar(person.displayName || person.username, person.photoURL, 'small'),
    h('div', { class: 'person-text' }, h('span', { class: 'person-name' }, person.displayName || person.username), h('span', { class: 'meta' }, `@${person.username}`)),
    actions[relation],
  );
}

function addFriendSheet(social, navigate) {
  return openSheet('add-title', (close) => {
    const input = h('input', {
      class: 'field',
      type: 'text',
      placeholder: 'username',
      maxlength: '21',
      autocomplete: 'off',
      autocapitalize: 'none',
      spellcheck: 'false',
      enterkeyhint: 'search',
      'aria-label': 'Friend’s username',
    });
    const result = h('div', { class: 'search-result', 'aria-live': 'polite' });
    const search = async () => {
      const text = input.value.trim();
      if (!text) return input.focus();
      clear(result).append(h('p', { class: 'meta' }, 'Searching…'));
      try {
        const person = await social.findUser(text);
        clear(result).append(
          person
            ? personCard(social, person, {
                navigate: (hash) => {
                  close();
                  navigate(hash);
                },
                onDone: () => close(),
              })
            : h('p', { class: 'meta' }, `No one is called @${text.replace(/^@/, '').toLowerCase()}. Usernames must match exactly.`),
        );
      } catch {
        clear(result).append(h('p', { class: 'meta' }, 'Connect to the internet to search.'));
      }
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') search();
    });
    requestAnimationFrame(() => input.focus());
    return [
      h('h2', { id: 'add-title', class: 'sheet-title' }, 'Add a friend'),
      h('p', { class: 'sheet-body' }, 'Type their exact username. They’ll see your request on their profile.'),
      h('div', { class: 'search-row' }, h('label', { class: 'field-label at-field' }, h('span', { class: 'at-sign', 'aria-hidden': 'true' }, '@'), input), h('button', { class: 'btn', type: 'button', onclick: search }, 'Search')),
      result,
      h('button', { class: 'btn btn-quiet sheet-cancel', type: 'button', onclick: () => close() }, 'Close'),
    ];
  });
}

async function shareInvite(social) {
  if (!(await ensureUsername(social))) return;
  const url = social.inviteLink();
  const text = `Add me on Gym Log: @${social.username()}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Gym Log', text, url });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Invite link copied');
  } catch {
    toast(url);
  }
}

// ---------- Friends section (own profile) ----------

function friendsSection(view, { social, stats, user, navigate }) {
  const thisWeek = weekStart(stats.todayKey);
  const friends = social.friends();
  const incoming = social.state.incoming;
  const outgoing = social.state.outgoing;

  const requestCards = incoming.map((r) =>
    h(
      'div',
      { class: 'card request-card' },
      avatar(r.fromName || r.fromUsername, r.fromPhoto, 'small'),
      h('div', { class: 'person-text' }, h('span', { class: 'person-name' }, r.fromName || r.fromUsername), h('span', { class: 'meta' }, `@${r.fromUsername} wants to be friends`)),
      h(
        'div',
        { class: 'request-actions' },
        h('button', { class: 'btn btn-small btn-quiet', type: 'button', onclick: () => social.decline(r).catch(() => toast('Connect to the internet and try again.')) }, 'Decline'),
        h(
          'button',
          {
            class: 'btn btn-small',
            type: 'button',
            onclick: () =>
              social
                .accept(r)
                .then(() => toast(`You and ${r.fromName || r.fromUsername} are friends`))
                .catch(() => toast('Connect to the internet and try again.')),
          },
          'Accept',
        ),
      ),
    ),
  );

  const weekOf = (p) => (p?.week?.start === thisWeek ? p.week : { sets: 0, workouts: 0 });
  const board = [
    { uid: user.uid, name: 'You', photoURL: user.photoURL, ...stats.week, me: true },
    ...friends.filter((f) => f.profile).map((f) => ({ uid: f.uid, name: f.profile.displayName || f.profile.username, photoURL: f.profile.photoURL, ...weekOf(f.profile) })),
  ].sort((a, b) => b.sets - a.sets || b.workouts - a.workouts || Number(b.me ?? 0) - Number(a.me ?? 0));
  const myPlace = board.findIndex((e) => e.me);
  const shownBoard = board.slice(0, LEADERBOARD);
  if (myPlace >= LEADERBOARD) shownBoard.push(board[myPlace]);

  return [
    sectionTitle('Friends', h('span', { class: 'meta' }, friends.length ? plural(friends.length, 'friend') : '')),
    ...requestCards,
    friends.length
      ? h(
          'section',
          { class: 'card board-card' },
          h('h3', { class: 'card-title' }, 'This week', h('span', { class: 'meta' }, 'sets, Sun–Sat')),
          h(
            'ol',
            { class: 'board' },
            shownBoard.map((e) =>
              h(
                'li',
                { class: e.me ? 'board-row is-me' : 'board-row' },
                h('span', { class: 'board-place' }, String(board.indexOf(e) + 1)),
                avatar(e.name, e.photoURL, 'tiny'),
                h('span', { class: 'board-name' }, e.name),
                h('span', { class: 'board-score' }, h('b', {}, String(e.sets)), ` · ${plural(e.workouts, 'workout')}`),
              ),
            ),
          ),
        )
      : h(
          'section',
          { class: 'empty' },
          h('h3', { class: 'empty-title' }, 'Train with friends'),
          h('p', { class: 'empty-body' }, 'Add friends to compare radars and race on a weekly leaderboard. They only see your summary, never your workouts.'),
        ),
    friends.length
      ? h(
          'ul',
          { class: 'card friend-list' },
          friends.map((f) => {
            const p = f.profile;
            return h(
              'li',
              {},
              h(
                'a',
                { class: 'friend-row', href: `#/profile/${f.uid}` },
                avatar(p?.displayName || p?.username || '?', p?.photoURL, 'small'),
                h(
                  'span',
                  { class: 'person-text' },
                  h('span', { class: 'person-name' }, p?.displayName || p?.username || 'Loading…'),
                  h('span', { class: 'meta' }, p ? `${p.streak?.current ?? 0}-week streak · ${plural(weekOf(p).workouts, 'workout')} this week` : 'Waiting for their profile'),
                ),
                h('span', { class: 'chev', html: ICONS.chevron }),
              ),
            );
          }),
        )
      : null,
    outgoing.length ? h('p', { class: 'meta pending-line' }, `Waiting for ${outgoing.map((r) => `@${r.toUsername}`).join(', ')} to accept.`) : null,
    h(
      'div',
      { class: 'friend-actions' },
      h('button', { class: 'btn btn-tonal', type: 'button', onclick: () => addFriendSheet(social, navigate) }, h('span', { html: ICONS.plus }), 'Add friend'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => shareInvite(social) }, h('span', { html: ICON_SHARE }), 'Invite link'),
    ),
  ];
}

// ---------- Strength ----------

function strengthSection(view, { repo, stats }) {
  const workouts = repo.getWorkouts();
  const choices = stats.records.map((r) => ({ id: r.exId, name: r.exName })).sort((a, b) => a.name.localeCompare(b.name));
  if (!choices.length) {
    return h('section', { class: 'empty' }, h('p', { class: 'empty-body' }, 'Log an exercise with weight twice to see your strength trend.'));
  }
  if (!choices.some((c) => c.id === view.exId)) view.exId = mostTrainedExercise(workouts) ?? choices[0].id;
  if (!choices.some((c) => c.id === view.exId)) view.exId = choices[0].id;
  const range = RANGES.find((r) => r.id === view.range) ?? RANGES[0];
  const from = range.days ? addDays(stats.todayKey, -(range.days - 1)) : '';
  const all = strengthSeries(workouts, view.exId);
  const points = all.filter((p) => p.date >= from);
  const name = choices.find((c) => c.id === view.exId).name;

  const select = h(
    'select',
    {
      class: 'field select',
      'aria-label': 'Exercise',
      onchange: (e) => {
        view.exId = e.target.value;
        view.chartSel = null;
        view.redraw();
      },
    },
    choices.map((c) => h('option', { value: c.id, selected: c.id === view.exId }, c.name)),
  );
  const chips = h(
    'div',
    { class: 'chip-row range-row', role: 'radiogroup', 'aria-label': 'Time range' },
    RANGES.map((r) =>
      h(
        'button',
        {
          class: 'chip',
          type: 'button',
          role: 'radio',
          'aria-checked': String(r.id === range.id),
          onclick: () => {
            view.range = r.id;
            view.chartSel = null;
            view.redraw();
          },
        },
        r.label,
      ),
    ),
  );

  let body;
  if (points.length < 2) {
    body = h('p', { class: 'chart-empty' }, all.length < 2 ? `Log ${name} twice to see a trend.` : 'Not enough workouts in this range. Try a longer one.');
  } else {
    const sel = view.chartSel !== null && view.chartSel < points.length ? view.chartSel : null;
    const p = points[sel ?? points.length - 1];
    const change = Math.round((points[points.length - 1].e1rm - points[0].e1rm) * 10) / 10;
    body = [
      h(
        'div',
        { class: 'chart-head' },
        h('span', { class: 'chart-big' }, `${formatKg(p.e1rm)}`, h('small', {}, ' kg e1RM')),
        h('span', { class: change >= 0 ? 'chart-change is-up' : 'chart-change' }, `${change >= 0 ? '+' : '−'}${formatKg(Math.abs(change))} kg`, h('small', {}, ` in ${range.id === 'all' ? 'total' : range.label}`)),
      ),
      lineChart({
        points: points.map((pt) => ({ date: pt.date, value: pt.e1rm, pr: pt.pr })),
        selected: sel,
        label: `${name} estimated one-rep max, ${points.length} workouts, from ${formatKg(points[0].e1rm)} to ${formatKg(points[points.length - 1].e1rm)} kg`,
        onSelect: (i) => {
          view.chartSel = view.chartSel === i ? null : i;
          view.redraw();
        },
      }),
      h(
        'p',
        { class: 'chart-detail', 'aria-live': 'polite' },
        `${formatShortDate(p.date)} · ${formatKg(p.kg)} kg × ${p.reps}`,
        p.pr ? h('span', { class: 'badge-new' }, 'PR') : null,
      ),
    ];
  }
  return h('section', { class: 'card chart-card' }, select, chips, body);
}

// ---------- Fixing past workouts ----------

function pastWorkoutActions(repo, navigate) {
  const busy = () => {
    const active = repo.getActiveWorkout();
    if (!active) return false;
    toast(`Finish or discard ${active.dayName} first.`);
    return true;
  };
  return {
    edit(w) {
      if (busy()) return;
      if (repo.reopenWorkout(w.id)) navigate('#/workout');
    },
    async remove(w) {
      const ok = await confirmDialog({
        title: `Delete ${w.dayName || 'this workout'}?`,
        body: `The workout from ${formatShortDate(w.date)} and its sets are removed from your history and records.`,
        confirmLabel: 'Delete workout',
        danger: true,
      });
      if (!ok) return;
      const copy = structuredClone(w);
      repo.deleteWorkout(w);
      toast('Workout deleted', { action: 'Undo', onAction: () => repo.saveWorkout(copy) });
    },
    async logOn(date) {
      if (busy()) return;
      const days = repo.getDays().filter((d) => d.exercises.length);
      if (!days.length) {
        toast('Add exercises to a day in Split first.');
        return;
      }
      const id = await actionSheet({
        title: `Which workout on ${formatShortDate(date)}?`,
        actions: days.map((d) => ({ id: d.id, label: d.name, detail: plural(d.exercises.length, 'exercise') })),
      });
      if (id && repo.startWorkout(id, date)) navigate('#/workout');
    },
  };
}

// ---------- Own profile ----------

function ownProfile(view, ctx) {
  const { repo, social, user, navigate } = ctx;
  const stats = repo.getStats();
  const username = social?.username();
  const untagged = untaggedExercises(repo.getCatalog());
  const friendsWithRadar = social ? social.friends().filter((f) => f.profile?.radar) : [];
  const comparing = friendsWithRadar.find((f) => f.uid === view.compareUid);
  if (!comparing) view.compareUid = null;
  view.meLabel = 'You';

  const header = h(
    'section',
    { class: 'card profile-head' },
    avatar(user.displayName, user.photoURL),
    h(
      'div',
      { class: 'profile-id' },
      h('p', { class: 'profile-name' }, user.displayName || 'You'),
      username
        ? h('button', { class: 'profile-handle', type: 'button', onclick: () => usernameSheet(social), 'aria-label': `Username @${username}. Change` }, `@${username}`)
        : social
          ? h('button', { class: 'profile-handle is-unset', type: 'button', onclick: () => usernameSheet(social) }, 'Pick a username')
          : null,
      rankChip(stats.power, () => rankSheet(stats.power)),
    ),
    h('a', { class: 'icon-btn gear', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings }),
  );

  const tagNote = untagged.length
    ? h(
        'p',
        { class: 'tag-note' },
        `${plural(untagged.length, 'exercise')} without a body part ${untagged.length === 1 ? 'doesn’t' : 'don’t'} count. `,
        h('a', { href: '#/split' }, 'Fix in Split'),
      )
    : null;

  return h(
    'div',
    { class: 'profile' },
    header,
    statTiles([
      [ICONS.flame, String(stats.streak.current), 'wk', 'Streak'],
      [ICONS.trophy, String(stats.streak.best), 'wk', 'Best streak'],
      [ICONS.dumbbell, number(stats.totalWorkouts), '', stats.totalWorkouts === 1 ? 'Workout' : 'Workouts'],
    ]),
    sectionTitle('Gym days'),
    gymDays(view, {
      setsOn: (k) => stats.activity[k]?.sets,
      namesOn: (k) => stats.activity[k]?.names,
      workoutsOn: (k) => repo.getWorkouts().filter((w) => w.status === 'done' && w.date === k),
      todayKey: stats.todayKey,
      yearWorkouts: stats.yearWorkouts,
      actions: pastWorkoutActions(repo, navigate),
    }),
    sectionTitle('Body parts', h('span', { class: 'meta' }, `last ${RADAR_DAYS} days`)),
    bodyRadar(view, {
      scores: stats.radar,
      compare: comparing ? { label: comparing.profile.displayName?.split(' ')[0] || comparing.profile.username, scores: comparing.profile.radar } : null,
      compareChoices: friendsWithRadar.map((f) => ({ uid: f.uid, label: f.profile.displayName?.split(' ')[0] || f.profile.username })),
      note: tagNote,
    }),
    sectionTitle('Strength'),
    strengthSection(view, { repo, stats }),
    sectionTitle('Personal records', stats.records.length ? h('span', { class: 'meta' }, plural(stats.records.length, 'exercise')) : null),
    prList(view, stats.records, stats.todayKey),
    sectionTitle('Achievements', h('span', { class: 'meta' }, `${stats.achievements.filter((a) => a.earned).length} of ${stats.achievements.length}`)),
    badgeGrid(view, stats.achievements),
    social ? friendsSection(view, { social, stats, user, navigate }) : null,
  );
}

// ---------- Friend's profile ----------

function friendProfile(view, ctx, uid) {
  const { repo, social, navigate } = ctx;
  const relation = social?.relationTo(uid);
  const p = social?.friendProfile(uid);
  const back = h('div', { class: 'page-bar' }, h('a', { class: 'back-link', href: '#/profile' }, h('span', { html: ICONS.back }), 'Profile'));
  if (relation !== 'friend' || !p) {
    return h(
      'div',
      { class: 'profile' },
      back,
      h(
        'section',
        { class: 'empty' },
        h('h2', { class: 'empty-title' }, relation === 'friend' ? 'Loading their profile…' : 'Not friends'),
        h('p', { class: 'empty-body' }, relation === 'friend' ? 'This needs internet the first time.' : 'You can only see the profiles of people you’re friends with.'),
      ),
    );
  }
  const mine = repo.getStats();
  const first = p.displayName?.split(' ')[0] || p.username;
  const earned = new Set(p.achievements ?? []);
  view.meLabel = first;

  async function more() {
    const choice = await actionSheet({ title: p.displayName || p.username, actions: [{ id: 'unfriend', label: 'Remove friend', danger: true }] });
    if (choice !== 'unfriend') return;
    const ok = await confirmDialog({
      title: `Remove ${p.displayName || p.username}?`,
      body: 'You’ll stop seeing each other’s profiles. You can add each other again later.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await social.unfriend(uid);
      navigate('#/profile');
      toast('Friend removed');
    } catch {
      toast('Connect to the internet and try again.');
    }
  }

  const weekNow = p.week?.start === weekStart(mine.todayKey) ? p.week : { sets: 0, workouts: 0 };
  return h(
    'div',
    { class: 'profile' },
    back,
    h(
      'section',
      { class: 'card profile-head' },
      avatar(p.displayName || p.username, p.photoURL),
      h('div', { class: 'profile-id' }, h('p', { class: 'profile-name' }, p.displayName || p.username), h('p', { class: 'meta' }, `@${p.username}`), rankChip(p.power ?? 0)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'More', html: ICONS.more, onclick: more }),
    ),
    statTiles([
      [ICONS.flame, String(p.streak?.current ?? 0), 'wk', 'Streak'],
      [ICONS.calendar, String(weekNow.workouts), '', 'This week'],
      [ICONS.dumbbell, number(p.totalWorkouts ?? 0), '', p.totalWorkouts === 1 ? 'Workout' : 'Workouts'],
    ]),
    sectionTitle('Gym days'),
    gymDays(view, { setsOn: (k) => p.days?.[k], todayKey: mine.todayKey, yearWorkouts: p.yearWorkouts ?? Object.keys(p.days ?? {}).length }),
    sectionTitle('Body parts', h('span', { class: 'meta' }, `last ${RADAR_DAYS} days`)),
    bodyRadar(view, {
      scores: p.radar,
      compare: view.compareUid === 'me' ? { label: 'You', scores: mine.radar } : null,
      compareChoices: [{ uid: 'me', label: 'Compare with me' }],
    }),
    sectionTitle('Personal records'),
    prList(view, (p.prs ?? []).map((r, i) => ({ ...r, exId: i })), mine.todayKey),
    sectionTitle('Achievements', h('span', { class: 'meta' }, `${earned.size} of ${ACHIEVEMENTS.length}`)),
    badgeGrid(
      view,
      ACHIEVEMENTS.map((a) => ({ ...a, earned: earned.has(a.id), date: null, progress: earned.has(a.id) ? a.goal : 0 })),
    ),
    p.updatedAt ? h('p', { class: 'meta updated-line' }, `Updated ${formatShortDate(dateKey(new Date(p.updatedAt)))}`) : null,
  );
}

// ---------- Render ----------

export function render(el, ctx) {
  const { repo, social, params } = ctx;
  const uid = params[0] || null;
  const view = {
    selectedDay: null,
    radarSel: null,
    compareUid: null,
    exId: null,
    range: '6m',
    chartSel: null,
    showAllPrs: false,
    showAllBadges: false,
    heatScroll: null,
    afterDraw: [],
    redraw: () => draw(),
  };
  repo.tagUntaggedExercises();

  function draw() {
    view.afterDraw = [];
    const scroll = el.scrollTop;
    clear(el).append(uid ? friendProfile(view, ctx, uid) : ownProfile(view, ctx));
    ctx.refreshTitle?.();
    el.scrollTop = scroll;
    view.afterDraw.forEach((fn) => fn());
  }

  const stops = [repo.subscribe(draw)];
  if (social) stops.push(social.subscribe(draw));
  return () => stops.forEach((stop) => stop());
}

// ---------- Invite link: #/add/{username} ----------

export const addView = {
  title: 'Add friend',
  kicker: ({ params }) => (params[0] ? `@${params[0].toLowerCase()}` : ''),
  render(el, { social, params, navigate }) {
    const name = params[0] ?? '';
    const box = h('div', { class: 'profile' });
    el.append(box);
    let person;
    const draw = () => {
      clear(box).append(
        h('div', { class: 'page-bar' }, h('a', { class: 'back-link', href: '#/profile' }, h('span', { html: ICONS.back }), 'Profile')),
        person === undefined
          ? h('section', { class: 'empty' }, h('p', { class: 'empty-body' }, 'Looking them up…'))
          : person
            ? h('section', { class: 'card' }, personCard(social, person, { navigate }))
            : h('section', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'No one found'), h('p', { class: 'empty-body' }, navigator.onLine ? `No one is called @${name}. Ask them for a new link.` : 'Connect to the internet to open invite links.')),
      );
    };
    draw();
    if (!social) return undefined;
    social
      .findUser(name)
      .then((found) => (person = found))
      .catch(() => (person = null))
      .then(draw);
    return social.subscribe(() => person !== undefined && draw());
  },
};

