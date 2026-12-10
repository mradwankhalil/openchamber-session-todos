import { h, icon } from '../../shared/dom.ts';
import { TELL_KINDS, elapsedLabel, itemHistory, splitTag, tellMessage, type TodoView } from '../../shared/model.ts';
import type { App } from '../app.ts';

const WORDS: Record<string, string> = {
  added: 'Added',
  started: 'Started',
  finished: 'Finished',
  cancelled: 'Cancelled',
  reopened: 'Reopened',
  gone: 'Left the list',
  returned: 'Came back',
};

const STATUS: Record<TodoView['status'], string> = {
  in_progress: 'In progress',
  pending: 'Next',
  completed: 'Done',
  cancelled: 'Cancelled',
};

export const clock = (at: number, now = Date.now()): string => {
  const date = new Date(at);
  const sameDay = date.toDateString() === new Date(now).toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

/**
 * Why the list says what it says about one item, and what you can do about it.
 * It is drawn twice, inline under the row and in the side column, and CSS shows one;
 * `where` keeps the ids of the two copies apart, so a redraw puts focus back in the copy you were typing in.
 */
export const inspector = (app: Pick<App, 'state' | 'actions' | 'feed'>, view: TodoView, where: 'inline' | 'side'): HTMLElement[] => {
  const { state, actions, feed } = app;
  const { title } = splitTag(view.content);
  const open = view.status === 'pending' || view.status === 'in_progress';
  const history = itemHistory(state.revisions, view.content);
  const spent = history.inProgressMs > 60_000 ? elapsedLabel(history.inProgressMs) : null;
  const ticking = feed.settings.ticking;
  const id = (part: string): string => `${part}-${where}-${view.key}`;

  const notes = (): HTMLElement[] => {
    const draftId = id('note');
    const draft = h('textarea', {
      class: 'note', id: draftId, placeholder: 'Add a note. Kept here, sent only if you choose to.', 'aria-label': 'New note',
      onInput: (event: Event) => actions.setDraft(view.key, (event.target as HTMLTextAreaElement).value),
      onKeydown: (event: KeyboardEvent) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); actions.addNote(view.key); }
      },
    }, state.drafts[view.key] ?? '');
    const parts: (HTMLElement | null)[] = [
      view.notes.length > 0 ? h('div', { class: 'lab' }, `Your notes · ${view.notes.length}`) : null,
      view.notes.length > 0
        ? h('ul', { class: 'notes', 'aria-label': 'Your notes' }, ...view.notes.map((note) => h('li', { class: 'nitem' },
            h('input', {
              type: 'checkbox', class: 'nck', id: id(`inc-${note.id}`), checked: note.include,
              title: 'Add this note when you tell the agent', 'aria-label': `Add to the message: ${note.text.slice(0, 60)}`,
              onChange: () => actions.toggleNote(view.key, note.id),
            }),
            h('label', { class: 'ntext', for: id(`inc-${note.id}`) }, note.text, note.at ? h('time', null, clock(note.at)) : null),
            h('button', { type: 'button', class: 'ib tiny', title: 'Delete this note', 'aria-label': `Delete note: ${note.text.slice(0, 60)}`, onClick: () => actions.deleteNote(view.key, note.id) }, icon('trash')))))
        : null,
      draft,
      h('div', { class: 'nadd' },
        h('button', { type: 'button', class: 'btn', onClick: () => actions.addNote(view.key) }, icon('plus'), 'Add note'),
        h('span', { class: 'faint small' }, h('kbd', null, 'Ctrl'), '+', h('kbd', null, 'Enter'), ' adds')),
    ];
    return parts.filter((node): node is HTMLElement => node !== null);
  };

  const tell = (): HTMLElement[] => {
    const kind = actions.tellKind(view);
    const message = tellMessage(kind, view.content, view.notes.filter((note) => note.include).map((note) => note.text));
    return [
      h('div', { class: 'lab' }, 'Tell the agent'),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'What to tell the agent' },
        ...TELL_KINDS.map((entry) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(entry.kind === kind), onClick: () => actions.setTellKind(view.key, entry.kind) }, entry.label))),
      message
        ? h('div', { class: 'pv', 'aria-label': 'The message' }, message)
        : h('div', { class: 'pv empty-pv' }, 'Tick a note above to say something about this item.'),
    ];
  };

  const parts: (HTMLElement | null)[] = [
    h('h2', null, title),
    h('div', { class: 'stat' },
      h('div', null, h('b', null, STATUS[view.status]), 'Agent says'),
      spent ? h('div', null, h('b', null, spent), 'In progress for') : null,
      view.priority ? h('div', null, h('b', null, view.priority[0]?.toUpperCase() + view.priority.slice(1)), 'Priority') : null),
    view.mine ? h('div', { class: 'notice quiet' }, icon('mine'), h('span', null, 'You ticked this. The agent still lists it as open and doesn\'t know yet.')) : null,
    history.events.length > 0
      ? h('ol', { class: 'hist' }, ...history.events.map((event) => h('li', null, h('time', null, clock(event.at)), h('span', null, WORDS[event.what] ?? event.what))))
      : null,
    ...(open && ticking ? notes() : []),
    ...(open ? tell() : []),
    h('div', { class: 'btns' },
      open ? h('button', { type: 'button', class: 'btn go', disabled: actions.tellText(view) === null, onClick: () => actions.tell(view) }, icon('send'), 'Put in message box') : null,
      open && ticking ? h('button', { type: 'button', class: 'btn', onClick: () => actions.toggleTick(view.key) }, icon(view.mine ? 'ring' : 'mine'), view.mine ? 'Untick' : 'Tick') : null,
      h('button', { type: 'button', class: 'btn', onClick: () => void actions.copy(view.content, 'Item') }, icon('copy'), 'Copy')),
  ];
  return parts.filter((node): node is HTMLElement => node !== null);
};
