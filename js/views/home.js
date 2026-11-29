import { h } from '../ui.js';
import { dateKey, formatLongDate } from '../logic.js';

export const title = 'Today';

export function render(el, { user }) {
  const firstName = user.displayName?.split(' ')[0];
  el.append(
    h(
      'section',
      { class: 'page' },
      h('p', { class: 'page-date' }, formatLongDate(dateKey())),
      h(
        'div',
        { class: 'empty' },
        h('h2', { class: 'empty-title' }, firstName ? `Ready when you are, ${firstName}.` : 'Ready when you are.'),
        h(
          'p',
          { class: 'empty-body' },
          'You’re signed in, and everything you log saves to your account. The next update adds the split editor, so you can set up days like Push, Pull and Legs and start logging.',
        ),
      ),
    ),
  );
}
