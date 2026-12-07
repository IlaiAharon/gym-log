import { h, clear, stepper, toast, actionSheet, confirmDialog, ICONS, currentLook, setLook } from '../ui.js';

export const title = 'Settings';
export const kicker = 'Account and app';

const PRIVACY_URL = new URL('../../privacy.html', import.meta.url).href;

const versionNumber = (version) => Number(String(version).replace(/^v/, '')) || 0;

export function render(el, { repo, user, signOut, deleteAccount, checkForUpdate, onVersionsChange, listVersions, switchVersion, screenReport }) {
  const syncText = h('p', { class: 'row-detail' });
  const goal = stepper({
    value: repo.getSettings().weeklyGoal,
    min: 1,
    max: 7,
    label: 'weekly goal',
    unit: 'per week',
    onChange: (value) => repo.setWeeklyGoal(value),
  });
  const restText = (seconds) => (seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min` : 'Off');
  const rest = stepper({
    value: repo.getSettings().restSeconds,
    min: 0,
    max: 300,
    step: 15,
    label: 'rest between sets',
    format: restText,
    onChange: (value) => repo.setRestSeconds(value),
  });

  // App version: which one is running, and the others this phone has downloaded.
  const versionText = h(
    'p',
    { class: 'row-detail' },
    'serviceWorker' in navigator ? 'Checking…' : 'This browser can’t keep app versions.',
  );
  const updateButton = h('button', { class: 'btn', type: 'button', hidden: true });
  const switchButton = h('button', { class: 'btn btn-quiet', type: 'button', hidden: true }, 'Switch version');
  let versions = null;
  const stopVersions = onVersionsChange?.((state) => {
    versions = state;
    const newer = versionNumber(state.latest) > versionNumber(state.current);
    clear(versionText).append(
      `You’re on version ${versionNumber(state.current)}.`,
      newer ? ` Version ${versionNumber(state.latest)} is downloaded and ready.` : ' It’s the newest one downloaded.',
    );
    updateButton.hidden = !newer;
    updateButton.textContent = `Update to version ${versionNumber(state.latest)}`;
    updateButton.onclick = () => switchVersion(state.latest);
    switchButton.hidden = false;
  });
  const shortDate = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  switchButton.onclick = async () => {
    if (!versions) return;
    switchButton.disabled = true;
    const all = await listVersions();
    switchButton.disabled = false;
    const picked = await actionSheet({
      title: 'Switch version',
      actions: all.map(({ version, summary, date, downloaded }) => ({
        id: version,
        label: `Version ${versionNumber(version)}${version === versions.current ? ' · in use' : ''}`,
        detail: [
          summary,
          date && shortDate(`${date}T12:00:00`),
          downloaded === null ? 'needs internet' : !summary && downloaded ? `downloaded ${shortDate(downloaded)}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    });
    if (!picked || picked === versions.current) return;
    if (versionNumber(picked) < versionNumber(versions.current)) {
      const confirmed = await confirmDialog({
        title: `Go back to version ${versionNumber(picked)}?`,
        body:
          'Your data stays in your account. This version doesn’t know about anything added since, so it won’t show it, ' +
          'and editing those things there can drop newer details. Switch forward again whenever you like' +
          (versionNumber(picked) < 23 ? ' with the “Back to newest” bar at the top.' : ' from Settings.'),
        confirmLabel: 'Switch',
      });
      if (!confirmed) return;
    }
    switchVersion(picked);
  };

  // Look: white or violet buttons.
  const LOOKS = [
    { id: 'white', name: 'White', detail: 'White buttons' },
    { id: 'violet', name: 'Violet', detail: 'Violet buttons. Try it if buttons look washed out.' },
  ];
  const lookList = h('div', { class: 'option-list look-list', role: 'radiogroup', 'aria-label': 'Look' });
  const drawLooks = () =>
    clear(lookList).append(
      ...LOOKS.map((look) =>
        h(
          'button',
          {
            class: 'option',
            type: 'button',
            role: 'radio',
            'aria-checked': String(currentLook() === look.id),
            onclick: () => {
              setLook(look.id);
              drawLooks();
            },
          },
          h('span', { class: `look-swatch is-${look.id}`, 'aria-hidden': 'true' }),
          h('span', { class: 'option-name' }, look.name),
          h('span', { class: 'option-detail' }, look.detail),
        ),
      ),
    );
  drawLooks();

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
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Rest timer'),
        h('p', { class: 'row-detail' }, 'Counts down after you tick a set, and buzzes when it’s time for the next one. Set it to Off to hide it.'),
        rest,
      ),
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Look'),
        h('p', { class: 'row-detail' }, 'If your phone’s dark mode makes the white buttons look grey, pick Violet.'),
        lookList,
      ),
      h('div', { class: 'group' }, h('h2', { class: 'group-title' }, 'Offline data'), storageText, protectButton),
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'App version'),
        versionText,
        h(
          'p',
          { class: 'row-detail' },
          'New versions download in the background, but nothing changes until you choose to update. You can also go back to any earlier version.',
        ),
        updateButton,
        switchButton,
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: checkForUpdate }, 'Check for updates'),
      ),
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Screen check'),
        h('p', { class: 'row-detail' }, 'What this phone reports about its screen. Useful if something sits under the phone’s bars.'),
        h('p', { class: 'row-detail screen-report' }, screenReport()),
      ),
      h(
        'div',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Privacy'),
        h(
          'p',
          { class: 'row-detail' },
          'What Gym Log keeps, who can see it, and how to remove it. No ads, no tracking, and nothing is sold.',
        ),
        h('a', { class: 'btn btn-quiet', href: PRIVACY_URL }, 'Read the privacy note'),
        h(
          'p',
          { class: 'row-detail' },
          'Deleting your account removes all your data from every phone and from Gym Log’s servers. It can’t be undone.',
        ),
        h('button', { class: 'btn btn-danger-quiet', type: 'button', onclick: deleteAccount }, 'Delete my account'),
      ),
      h('button', { class: 'btn btn-danger-quiet', type: 'button', onclick: signOut }, 'Sign out'),
    ),
  );

  showStorage();

  const stopRepo = repo.subscribe(() => {
    goal.setValue(repo.getSettings().weeklyGoal);
    rest.setValue(repo.getSettings().restSeconds);
    syncText.textContent = repo.hasPendingWrites()
      ? 'Some changes are waiting to sync. They’re saved on this phone and upload when you’re online.'
      : 'All changes are saved to your account.';
  });
  return () => {
    stopRepo?.();
    stopVersions?.();
  };
}
