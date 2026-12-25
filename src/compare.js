// Compare: two to four saved versions, or paint colours on the same walls, side by side in the 3D view
// from one shared camera, and optionally each at three times of day. This decides what each picture shows
// and draws the side panel and labels; view3d.js (compare, standIn) draws the pictures.
import { quantities } from './quantities.js';
import { keyName, segment } from './dom.js';

export const MAX = 4;
const TIMES = [
  { time: 'Morning, 9:00', lighting: 'sun', sunHour: 9 },
  { time: 'Midday, 13:00', lighting: 'sun', sunHour: 13 },
  { time: 'Evening, lamps on', lighting: 'evening' },
];
const letter = i => 'ABCD'[i];

// The plan with one wall of a room (or every wall: 'all') painted. The plan given isn't changed.
export function painted(state, roomId, wall, colour) {
  return { ...state, rooms: state.rooms.map(r => r.id !== roomId ? r
    : { ...r, walls: r.walls.map((w, i) => (wall === 'all' || i === +wall ? { ...w, paint: colour } : w)) }) };
}
// How many pictures across.
export const columns = (n, times) => (times ? TIMES.length : n === 4 ? 2 : n);

// ui: the bits of main.js it needs (h, field, colourField, colourName, money, versions(), prepare(version),
// useVersion(version), saveVersion(name), renderPanel, setView(v), viewNow(), notify, download)
export function createCompare(app, view, ui) {
  const { h, field } = ui, pane = document.getElementById('view-pane'), labels = document.getElementById('compare-labels');
  let c = null; // { mode: 'layouts' | 'paint', picks: ['now' or version ids], colours, room, wall, times, inside, back }
  const plans = new Map(); // versions brought up to date, by id

  const roomOf = id => app.state.rooms.find(r => r.id === id);
  function planOf(v) {
    if (!plans.has(v.id)) plans.set(v.id, ui.prepare(v));
    return plans.get(v.id);
  }

  // What's being compared: [{ name, state, use (makes it the plan), cost }]
  function options() {
    if (c.mode === 'paint') {
      return !roomOf(c.room) ? [] : c.colours.map(colour => ({
        name: ui.colourName(colour), colour, state: painted(app.state, c.room, c.wall, colour),
        use: () => {
          const room = roomOf(c.room);
          room.walls.forEach((w, i) => { if (c.wall === 'all' || i === +c.wall) w.paint = colour; });
          end();
          app.commit();
          ui.notify(`${room.name} is painted ${ui.colourName(colour)}. Undo (${keyName('⌘Z')}) puts it back.`);
        },
      }));
    }
    const list = c.picks.map(id => {
      if (id === 'now') return { name: 'On screen now', state: app.state };
      const v = ui.versions().find(x => x.id === id);
      return v && { name: v.name, state: planOf(v), use: () => { end(); ui.useVersion(v); } };
    }).filter(Boolean);
    for (const o of list) o.cost = quantities(o.state).total;
    return list;
  }

  // Draw it all again: the pictures, then a label on each.
  function refresh() {
    if (!c) return;
    const opts = options(), cells = opts.flatMap((o, i) => (c.times ? TIMES : [{}]).map((t, k) => ({ o, i, k, ...t })));
    const cols = columns(opts.length, c.times);
    if (!cells.length) return end();
    view.compare(cells.map(({ o, lighting, sunHour }) => ({
      state: o.state,
      level: o.state.levels.some(l => l.id === app.level) ? app.level : o.state.levels[0].id,
      focus: o.state.rooms.some(r => r.id === app.focus) ? app.focus : null,
      ...(lighting && { lighting }), ...(sunHour && { sunHour }),
    })), cols);
    const priced = opts.some(o => o.cost > 0), first = opts[0].cost;
    labels.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    labels.style.gridTemplateRows = `repeat(${Math.ceil(cells.length / cols)}, 1fr)`;
    labels.replaceChildren(...cells.map(({ o, i, k, time }) => {
      const diff = o.cost - first;
      const money = priced && !k && `${ui.money(o.cost)}${i && diff ? ` (${diff > 0 ? '+' : '−'}${ui.money(Math.abs(diff))})` : ''}`;
      return h('div', {}, h('div', { class: 'compare-label' },
        h('b', {}, letter(i)), o.colour && h('i', { style: `background:${o.colour}` }),
        h('span', {}, [k ? null : o.name, time, money].filter(Boolean).join(', ')),
        o.use && !k && h('button', { class: 'mini', onclick: o.use, title: c.mode === 'paint' ? 'Paint the walls this colour' : 'Open this version (what’s on screen now is kept in Saved versions)' }, 'Use this')));
    }));
  }

  const changed = () => { refresh(); ui.renderPanel(); };
  const select = (value, options, set) => {
    const el = h('select', { onchange: () => { set(el.value); changed(); } }, options.map(([v, t]) => h('option', { value: v }, t)));
    el.value = value;
    return el;
  };

  // Start comparing. opts.version: the saved version to put beside what's on screen. Otherwise paint,
  // if a room or wall is selected or there's nothing saved yet to compare with.
  function start({ version } = {}) {
    if (c || !app.state.rooms.length) return;
    if (app.walking) view.walk(false);
    const saved = ui.versions(), room = roomOf(app.sel?.roomId) || roomOf(app.focus) || app.levelRooms()[0] || app.state.rooms[0];
    const wall = app.sel?.roomId === room.id && room.walls[app.sel.wall] ? String(app.sel.wall) : 'all';
    const colour = room.walls[wall === 'all' ? 0 : +wall].paint;
    c = {
      mode: version || (saved.length && !app.sel) ? 'layouts' : 'paint',
      picks: ['now', version?.id || saved[0]?.id].filter(Boolean), colours: [colour, colour === '#9fae95' ? '#b5c7d6' : '#9fae95'],
      room: room.id, wall, times: false, inside: false, back: ui.viewNow(),
    };
    app.comparing = true;
    pane.classList.add('comparing');
    labels.hidden = false;
    ui.setView('3d');
    app.select(null); // (draws the panel and the pictures)
  }
  function end() {
    if (!c) return;
    const { back } = c;
    c = null;
    app.comparing = false;
    plans.clear();
    view.compare(null);
    pane.classList.remove('comparing');
    labels.hidden = true;
    labels.replaceChildren();
    ui.setView(back);
    app.refresh();
    ui.renderPanel();
  }
  function stand(on) {
    c.inside = on;
    view.standIn(on ? roomOf(c.room) : null);
    changed();
  }

  function panel() {
    const saved = ui.versions(), room = roomOf(c.room), paint = c.mode === 'paint', list = paint ? c.colours : c.picks;
    const remove = i => list.length > 1 && h('button', { class: 'plain danger square', style: 'width:32px', title: 'Take it out', 'aria-label': 'Take it out', onclick: () => { list.splice(i, 1); changed(); } }, '✕');
    const name = h('input', { type: 'text', placeholder: 'e.g. Sofa under the window' });
    const rooms = app.state.rooms.map(r => [r.id, r.name]);
    const setRoom = v => { c.room = v; c.wall = 'all'; if (c.inside) view.standIn(roomOf(v)); };
    return [
      h('div', { class: 'head' }, h('h2', {}, 'Compare'), h('button', { onclick: end, title: 'Back to the plan (Esc)' }, 'Done')),
      field('What to compare', select(c.mode, [['layouts', 'Saved versions'], ['paint', 'Paint colours']], v => (c.mode = v))),
      paint && [
        field('Room', select(c.room, rooms, setRoom)),
        field('Walls', select(c.wall, [['all', 'Every wall'], ...room.walls.map((w, i) => [String(i), `Wall ${i + 1}`])], v => (c.wall = v))),
        room.walls.some((w, i) => (c.wall === 'all' || i === +c.wall) && w.finish) && h('p', { class: 'note' }, 'Where these walls have wallpaper, panelling or tiles, this is their background colour.'),
      ],
      list.map((x, i) => h('div', { class: 'compare-pick' }, h('b', {}, letter(i)),
        paint ? ui.colourField('', x, v => (c.colours[i] = v)) : select(x, [['now', 'On screen now'], ...saved.map(v => [v.id, v.name])], v => (c.picks[i] = v)),
        remove(i))),
      list.length < MAX && (paint || saved.length > 0) && h('button', { onclick: () => {
        list.push(paint ? ['#5b7590', '#b7694c', '#c9d1bd', '#283a52'].find(x => !list.includes(x)) : saved.find(v => !list.includes(v.id))?.id || 'now');
        changed();
      } }, paint ? 'Add another colour' : 'Add another version'),
      !paint && !saved.length && h('div', {}, h('p', { class: 'note' }, 'There’s nothing saved to compare with yet. Save the layout as it is now, press Done, move things round, then come back here.'),
        h('div', { class: 'row' }, name, h('button', { onclick: () => { ui.saveVersion(name.value.trim()); c.picks.push(ui.versions()[0].id); changed(); } }, 'Save version'))),
      field('Light', select(c.times ? 'times' : 'same', [['same', 'As set in View'], ['times', 'Morning, midday and evening']], v => (c.times = v === 'times'))),
      field('Look from', segment('Look from', c.inside, [[false, 'Outside'], [true, 'In the room']], stand),
        !paint && c.inside && select(c.room, rooms, setRoom)),
      h('p', { class: 'note' }, c.inside ? 'Drag any picture to look round: they all turn together.' : 'Drag or scroll on any picture: they all move together.',
        ' View changes the light, walls and roof in all of them.', !paint && ' Costs are the prices in each shopping list.'),
      h('button', { class: 'wide', onclick: saveImage, title: 'All the pictures with their labels, e.g. to send to someone' }, 'Save as image'),
    ];
  }

  // Everything on screen, with the labels drawn on where they are now.
  async function saveImage() {
    const img = new Image();
    img.src = view.snapshot();
    await img.decode();
    const out = document.createElement('canvas'), g = out.getContext('2d'), box = pane.getBoundingClientRect(), k = img.width / box.width;
    out.width = img.width;
    out.height = img.height;
    g.drawImage(img, 0, 0);
    g.scale(k, k);
    g.font = '600 13px system-ui';
    g.textBaseline = 'middle';
    for (const el of labels.querySelectorAll('.compare-label')) {
      const r = el.getBoundingClientRect(), text = `${el.querySelector('b').textContent}   ${el.querySelector('span').textContent}`;
      const x = r.left - box.left, y = r.top - box.top;
      g.fillStyle = '#ffffff';
      g.beginPath(); g.roundRect(x, y, g.measureText(text).width + 20, r.height, 8); g.fill();
      g.fillStyle = '#1d2023';
      g.fillText(text, x + 10, y + r.height / 2);
    }
    out.toBlob(b => ui.download('Compare.png', URL.createObjectURL(b)));
  }

  return { start, end, refresh, panel, on: () => !!c };
}
