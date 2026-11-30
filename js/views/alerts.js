// Food › Alerts (#/alerts): meal alerts with a time, what to eat and which
// days, plus notification permission, push (alerts while the app is closed)
// and a calendar file as a fallback.
import { h, clear, toast } from '../ui.js';
import { mealName, describeDays, alertsCalendar, nextAlert } from '../nutrition.js';
import { getRecipe } from '../recipes/index.js';
import { describeAlert, notificationState, showAlert } from '../reminders.js';
import { foodTabs, alertSheet, foodFacts } from './food-ui.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// One tap to get started; every alert can be edited afterwards.
export const STARTER_PLAN = [
  { time: '08:00', meal: 'breakfast', recipeId: 'protein-overnight-oats' },
  { time: '11:00', meal: 'snack', recipeId: 'cottage-cheese-rice-cakes' },
  { time: '13:30', meal: 'lunch', recipeId: 'chicken-burrito-bowl' },
  { time: '17:00', meal: 'snack', recipeId: 'pre-workout-smoothie' },
  { time: '20:00', meal: 'dinner', recipeId: 'honey-garlic-salmon' },
];

export const title = 'Meal alerts';
export const kicker = 'When to eat, and what';

export function render(el, ctx) {
  const { repo, getRegistration, push } = ctx;
  let busy = false;
  const pushStatus = () => push?.status() ?? 'unconfigured';

  function permissionCard() {
    const state = notificationState();
    if (state === 'granted' && pushStatus() === 'on') return null; // the push card covers it
    if (state === 'granted') {
      return h(
        'section',
        { class: 'card notice notice-ok' },
        h('p', { class: 'notice-text' }, 'Notifications are on.'),
        h(
          'button',
          {
            class: 'btn btn-quiet btn-small',
            type: 'button',
            onclick: async () => {
              const shown = await showAlert({ id: 'test', time: '', what: 'Test alert', meal: 'snack', recipeId: null }, getRegistration?.());
              if (shown) toast('Sent. Check your notifications.');
            },
          },
          'Send a test',
        ),
      );
    }
    if (state === 'unsupported') {
      return h('section', { class: 'card notice' }, h('p', { class: 'notice-text' }, 'This browser can’t show notifications. Alerts appear inside Gym Log while it’s open.'));
    }
    if (state === 'denied') {
      return h(
        'section',
        { class: 'card notice' },
        h('p', { class: 'notice-title' }, 'Notifications are blocked'),
        h('p', { class: 'notice-text' }, 'To allow them, open Chrome’s settings for this site (or long-press the Gym Log icon › App info › Notifications), then come back.'),
      );
    }
    return h(
      'section',
      { class: 'card notice' },
      h('p', { class: 'notice-title' }, 'Turn on notifications'),
      h('p', { class: 'notice-text' }, 'So Gym Log can tell you when it’s time to eat, and what.'),
      h(
        'button',
        {
          class: 'btn btn-small',
          type: 'button',
          onclick: async () => {
            const result = await Notification.requestPermission();
            if (result === 'granted') toast('Notifications are on');
            draw();
          },
        },
        'Turn on',
      ),
    );
  }

  function alertRow(alert) {
    const recipe = alert.recipeId ? getRecipe(alert.recipeId) : null;
    const toggle = h('input', {
      class: 'switch',
      type: 'checkbox',
      role: 'switch',
      checked: alert.on,
      'aria-label': `${alert.time} alert ${alert.on ? 'on' : 'off'}`,
      onchange: (e) => repo.setReminderOn(alert.id, e.target.checked),
    });
    return h(
      'li',
      { class: alert.on ? 'alert-row' : 'alert-row is-off' },
      h(
        'button',
        { class: 'alert-main', type: 'button', onclick: () => alertSheet({ repo, alert }), 'aria-label': `Edit ${alert.time} alert` },
        h('span', { class: 'alert-time' }, alert.time),
        h(
          'span',
          { class: 'alert-text' },
          h('span', { class: 'alert-what' }, alert.what || recipe?.name || mealName(alert.meal)),
          h('span', { class: 'alert-meta' }, [mealName(alert.meal), describeDays(alert.days), recipe ? foodFacts(recipe) : null].filter(Boolean).join(' · ')),
        ),
      ),
      toggle,
    );
  }

  function addStarterPlan() {
    for (const item of STARTER_PLAN) {
      const recipe = getRecipe(item.recipeId);
      repo.saveReminder({ ...item, what: recipe?.name ?? '', on: true });
    }
    toast('Added 5 alerts. Tap one to change it.');
  }

  async function turnOn() {
    busy = true;
    draw();
    try {
      const result = await push.enable();
      if (result === 'on') toast('Alerts are on for this phone, even when Gym Log is closed');
      else if (result === 'denied') toast('Notifications are blocked. Allow them in the app’s settings first.');
      else if (result === 'default') toast('Allow notifications to get alerts while the app is closed.');
      else toast('This browser can’t get alerts while the app is closed.');
    } catch (err) {
      console.error('Push sign-up failed', err);
      toast(navigator.onLine ? 'Couldn’t turn on alerts. Try again in a minute.' : 'Turning this on needs internet.');
    } finally {
      busy = false;
      draw();
    }
  }

  async function turnOff() {
    busy = true;
    draw();
    await push.disable();
    busy = false;
    toast('Alerts while closed are off for this phone');
    draw();
  }

  // Alerts while the app is closed: push when it's set up, a calendar file otherwise.
  function closedCard(reminders) {
    const status = pushStatus();
    const calendarButton = (quiet = true) =>
      h(
        'button',
        { class: quiet ? 'btn btn-quiet' : 'btn', type: 'button', disabled: !reminders.length, onclick: () => downloadCalendar(reminders) },
        'Add to calendar',
      );
    const title = h('h2', { class: 'group-title' }, 'When Gym Log is closed');

    if (status === 'on') {
      const others = push.deviceCount() - 1;
      return h(
        'section',
        { class: 'group info-group push-on' },
        title,
        h('p', { class: 'row-detail push-state' }, 'On for this phone. Alerts arrive even when the app is closed.'),
        others > 0 ? h('p', { class: 'row-detail' }, `Also on for ${plural(others, 'other device', 'other devices')}.`) : null,
        push.state.error ? h('p', { class: 'field-status', 'data-tone': 'bad' }, 'Couldn’t save your alerts for the server. They’ll sync when you’re back online.') : null,
        h(
          'div',
          { class: 'button-row' },
          h(
            'button',
            {
              class: 'btn btn-tonal btn-small',
              type: 'button',
              disabled: busy,
              onclick: () => {
                push.sendTest();
                toast('Test sent to the server. It should arrive within a minute; you can close the app.');
              },
            },
            'Send a test',
          ),
          h('button', { class: 'btn btn-quiet btn-small', type: 'button', disabled: busy, onclick: turnOff }, 'Turn off'),
        ),
      );
    }
    if (status === 'off') {
      return h(
        'section',
        { class: 'group info-group' },
        title,
        h('p', { class: 'row-detail' }, 'Turn this on and your meal alerts arrive even when Gym Log is closed or your phone is locked.'),
        h('button', { class: 'btn', type: 'button', disabled: busy || notificationState() === 'denied', onclick: turnOn }, busy ? 'Turning on…' : 'Turn on for this phone'),
        notificationState() === 'denied' ? h('p', { class: 'row-detail push-note' }, 'Allow notifications first (see above).') : null,
      );
    }
    return h(
      'section',
      { class: 'group info-group' },
      title,
      h(
        'p',
        { class: 'row-detail' },
        status === 'unsupported'
          ? 'This browser can’t get alerts while Gym Log is closed. Until then, alerts arrive while the app is open or running in the background.'
          : 'Alerts arrive while Gym Log is open or running in the background, and catch up on the last hour when you open it. Android pauses apps that sit unused, so one can be late.',
      ),
      h('p', { class: 'row-detail' }, 'For alerts you can rely on even when the app is closed, add them to your phone’s calendar.'),
      calendarButton(),
    );
  }

  function downloadCalendar(reminders) {
    const active = reminders.filter((r) => r.on);
    if (!active.length) {
      toast('Turn on at least one alert first.');
      return;
    }
    const ics = alertsCalendar(active, describeAlert);
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const link = h('a', { href: url, download: 'gym-log-meal-alerts.ics' });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Downloaded. Open the file to add the alerts to your calendar.');
  }

  function content() {
    const reminders = repo.getReminders();
    const next = nextAlert(reminders);
    return h(
      'div',
      { class: 'page' },
      foodTabs('alerts'),
      permissionCard(),
      reminders.length
        ? [
            h(
              'h2',
              { class: 'section-title' },
              h('span', {}, 'Your alerts'),
              next ? h('span', { class: 'meta' }, `Next at ${next.reminder.time}`) : null,
            ),
            h('section', { class: 'card list-card' }, h('ul', { class: 'alert-list' }, reminders.map(alertRow))),
            h('div', { class: 'page-actions' }, h('button', { class: 'btn btn-big', type: 'button', onclick: () => alertSheet({ repo }) }, 'Add an alert')),
          ]
        : [
            h(
              'div',
              { class: 'empty' },
              h('h2', { class: 'empty-title' }, 'Never miss a meal'),
              h('p', { class: 'empty-body' }, 'Set a time, pick what to eat, and Gym Log reminds you. Start with a plan of five meals and change it to suit your day.'),
            ),
            h(
              'div',
              { class: 'page-actions' },
              h('button', { class: 'btn btn-big', type: 'button', onclick: addStarterPlan }, 'Add a 5-meal plan'),
              h('button', { class: 'btn btn-big btn-quiet', type: 'button', onclick: () => alertSheet({ repo }) }, 'Add one alert'),
            ),
          ],
      closedCard(reminders),
    );
  }

  function draw() {
    const scroll = el.scrollTop;
    clear(el).append(content());
    el.scrollTop = scroll;
  }

  const onVisible = () => document.visibilityState === 'visible' && draw(); // permission may change in settings
  document.addEventListener('visibilitychange', onVisible);
  const stops = [repo.subscribe(draw)];
  if (push) stops.push(push.subscribe(draw));
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    stops.forEach((stop) => stop());
  };
}
