// Shared UI helpers: screen transitions, delegated actions, bottom sheets.
const app = () => document.getElementById('app');

export function show(html, actions = {}, after, instant = false) {
  const root = app();
  const swap = () => {
    root.innerHTML = html;
    root._actions = actions;
    root.classList.remove('out'); root.classList.add('in');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('in')));
    window.scrollTo(0, 0);
    after && after(root);
  };
  if (instant) { root.innerHTML = html; root._actions = actions; after && after(root); return; }
  if (root.innerHTML) { root.classList.add('out'); setTimeout(swap, 140); } else swap();
}

// One click listener for the app root and one for the sheet layer.
function delegate(el, getActions) {
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-a]');
    if (!t || !el.contains(t)) return;
    const fn = getActions()?.[t.dataset.a];
    if (fn) fn(t.dataset.v, t, e);
  });
}
export function initUI() {
  delegate(app(), () => app()._actions);
  delegate(document.getElementById('sheet'), () => sheetActions);
}

let sheetActions = {};
export function sheet(html, actions = {}, after) {
  const layer = document.getElementById('sheet');
  layer.innerHTML = `<div class="scrim" data-a="__close"></div><div class="panel">${html}</div>`;
  sheetActions = { __close: closeSheet, ...actions };
  layer.classList.add('open');
  after && after(layer.querySelector('.panel'));
}
export function closeSheet() {
  const layer = document.getElementById('sheet');
  layer.classList.remove('open');
  setTimeout(() => { if (!layer.classList.contains('open')) layer.innerHTML = ''; }, 260);
}
export function confirmSheet({ title, body = '', yes, no = 'Cancel', danger = false }) {
  return new Promise(res => {
    sheet(`<h3>${title}</h3>${body ? `<p class="muted">${body}</p>` : ''}
      <button class="btn ${danger ? 'danger' : 'primary'}" data-a="y">${yes}</button>
      <button class="btn ghost" data-a="n">${no}</button>`,
      { y: () => { closeSheet(); res(true); }, n: () => { closeSheet(); res(false); }, __close: () => { closeSheet(); res(false); } });
  });
}
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200);
}

export const icon = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  history: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};

// Time boxes format as you type, like a microwave: 1 -> 0:01, 13 -> 0:13, 130 -> 1:30.
export function liveTime(input) {
  input.addEventListener('focus', () => setTimeout(() => input.select(), 0));   // typing replaces the old value
  input.addEventListener('input', () => {
    const d = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(-4);
    input.value = d ? `${+d.slice(0, -2) || 0}:${d.slice(-2).padStart(2, '0')}` : '';
  });
}
