import { h, stepper, toast, ICONS } from '../ui.js';

export const title = 'Settings';
export const kicker = 'Account and app';

export function render(el, { repo, user, signOut, checkForUpdate, screenReport }) {
  const syncText = h('p', { class: 'row-detail' });
  const goal = stepper({
    value: repo.getSettings().weeklyGoal,
    min: 1,
    max: 7,
    label: 'weekly goal',
    unit: 'per week',
    onChange: (value) => repo.setWeeklyGoal(value),
  });

  const storageText = h('p', { class: 'row-detail' }, 'Checking…');
  const protectButton = h(
    'button',
    { class: 'btn btn-quiet', type: 'button', hidden: true, onclick: protectStorage },
    'Protect offline data',
  );

  async function showStorage() {
    if (!navigator.storage?.persisted) {
      storageText.textContent = 'This browser can’t protect offline data.';
      return;
    }
    const persisted = await navigator.storage.persisted();
    storageText.textContent = persisted
      ? 'Protected. Chrome won’t clear your offline data to free up space.'
      : 'Not protected yet. Chrome may clear offline data if the phone runs low on space. Unsynced changes would be lost.';
    protectButton.hidden = persisted;
  }

  async function protectStorage() {
    const granted = await navigator.storage.persist();
    if (!granted) toast('Chrome didn’t allow it yet. Installing the app usually fixes this.');
    showStorage();
  }

  el.append(
    h(
      'section',
      { class: 'page' },
      h('div', { class: 'page-bar' }, h('a', { class: 'back-link', href: '#/profile' }, h('span', { html: ICONS.back }), 'Profile')),
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Account'),
        h('p', { class: 'row-main' }, user.displayName || 'Signed in'),
        h('p', { class: 'row-detail' }, user.email),
        syncText,
      ),
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Weekly goal'),
        h('p', { class: 'row-detail' }, 'How many workouts you aim for each week, Sunday to Saturday.'),
        goal,
      ),
      h('div', { class: 'group' }, h('h2', { class: 'group-title' }, 'Offline data'), storageText, protectButton),
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'App updates'),
        h('p', { class: 'row-detail' }, 'New versions download in the background. You’ll see a bar when one is ready.'),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: checkForUpdate }, 'Check for updates'),
      ),
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Screen check'),
        h('p', { class: 'row-detail' }, 'What this phone reports about its screen. Useful if something sits under the phone’s bars.'),
        h('p', { class: 'row-detail screen-report' }, screenReport()),
      ),
      h('button', { class: 'btn btn-danger-quiet', type: 'button', onclick: signOut }, 'Sign out'),
    ),
  );

  showStorage();

  return repo.subscribe(() => {
    goal.setValue(repo.getSettings().weeklyGoal);
    syncText.textContent = repo.hasPendingWrites()
      ? 'Some changes are waiting to sync. They’re saved on this phone and upload when you’re online.'
      : 'All changes are saved to your account.';
  });
}
