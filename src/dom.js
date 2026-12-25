// Small helpers for building the page: elements, icons and the controls used in more than one place.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k.startsWith('on') || k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return el;
}

// Drawn on a 20 x 20 grid unless it says otherwise. Lines only, in the colour of the text around them.
const ICONS = {
  back: ['M7.5 2.5L4 6l3.5 3.5', 12], next: ['M4.5 2.5L8 6l-3.500 3.5', 12], down: ['M2.5 4.5L6 8l3.500-3.500', 12],
  paint: ['M3 3h11v5H3zM14 5.500h3V11H9v2M7.500 13h3v4.500h-3z'],
  list: ['M5 3h10v14.500l-2.500-1.500-2.500 1.500-2.500-1.500L5 17.500zM8 7h4M8 10.500h4'],
  check: ['M10 3l7.500 13.500h-15zM10 8v4M10 14.300v.1'],
  trace: ['M3 3h14v14H3zM10 3v6M10 12.500V17M3 10h4'],
  bring: ['M3 6h9v11H3zM8 6V3h9v11h-5M6 11.500h3M7.500 10v3'],
  compass: ['M10 2.500a7.500 7.500 0 100 15 7.500 7.500 0 000-15zM12.800 7.200l-1.700 3.900-3.900 1.700 1.700-3.900z'],
  floors: ['M3 7l7-3.500L17 7l-7 3.500zM3 10.500L10 14l7-3.500M3 14l7 3.500 7-3.500'],
  colours: ['M10 2.800C7 6.500 5 9 5 12a5 5 0 0010 0c0-3-2-5.500-5-9.200zM7.800 12.500a2.300 2.300 0 002 2.200'],
  folder: ['M2.500 5h5l1.500 2h8.500v9h-15z'],
  help: ['M10 2.500a7.500 7.500 0 100 15 7.500 7.500 0 000-15zM7.800 8a2.200 2.200 0 114 1.300c-.8.700-1.800 1-1.800 2.200M10 14v.1'],
  link: ['M8.500 11.500l3-3M9 6.500l1.500-1.500a3.200 3.200 0 014.500 4.500L13.500 11M11 13.500L9.500 15A3.200 3.200 0 015 10.500L6.500 9'],
  picture: ['M5 6h26v24H5zM5 24l8-8 7 7 4-4 7 7M24 13h.1', 36],
};
export function icon(name, size) {
  const [d, box = 20] = ICONS[name], t = document.createElement('template');
  t.innerHTML = `<svg aria-hidden="true" width="${size || box}" height="${size || box}" viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="${box === 36 ? 1.8 : 1.5}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  return t.content.firstChild;
}
export const dots = () => {
  const t = document.createElement('template');
  t.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/></svg>';
  return t.content.firstChild;
};

// Keyboard shortcuts are written the Mac way (⇧⌘Z); elsewhere they read Ctrl+Shift+Z.
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
export const keyName = s => (isMac ? s : s.replace('⇧⌘', 'Ctrl+Shift+').replaceAll('⌘', 'Ctrl+').replace('Ctrl+ ', 'Ctrl ').replace('⌫', 'Delete'));

export const field = (label, ...kids) => h('div', { class: 'field' }, h('label', {}, label), h('div', { class: 'row' }, ...kids));

// A few choices side by side: options [[value, label]]
export function segment(label, value, options, set) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, t]) =>
    h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => set(v) }, t)));
}
// A labelled drop-down: options [[value, label]]
export function choice(label, value, options, set) {
  const el = h('select', { onchange: () => set(el.value) }, options.map(([v, t]) => h('option', { value: v }, t)));
  el.value = value;
  return h('label', { class: 'stack' }, label, el);
}
export const backTo = (text, go) => h('button', { class: 'back', onclick: go }, icon('back'), text);
