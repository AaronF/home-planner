// The Project tab: saved versions, then a screen each for what to buy, checking the layout and setting up.
// It's drawn again whenever anything changes, so what's half done (which menu is open, which rooms are
// ticked) is kept here.
import { h, icon, dots, segment, choice, backTo, keyName } from './dom.js';
import { area, linkWalls, sunTimes, wallInfo } from './geom.js';
import { BY_TYPE, ELECTRICS } from './furniture.js';
import { checkLayout } from './checks.js';
import { quantities } from './quantities.js';
import { hoursText } from './view-panel.js';
import { setTheme, theme } from './theme.js';

const TITLES = {
  paint: 'Paint and flooring', shop: 'Shopping list', check: 'Check the layout', trace: 'Trace a floor plan', bring: 'Bring in rooms',
  place: 'Location and north', floors: 'Floors', colours: 'My colours', where: 'Where it’s kept', help: 'Tips and shortcuts',
};
const TOWNS = [['Plymouth', 50.4], ['London', 51.5], ['Cardiff', 51.5], ['Birmingham', 52.5], ['Manchester', 53.5], ['Belfast', 54.6], ['Newcastle', 55], ['Glasgow', 55.9], ['Edinburgh', 55.9], ['Inverness', 57.5]];
const n1 = v => (Math.round(v * 10) / 10).toLocaleString(undefined, { minimumFractionDigits: 1 });
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const listed = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const tinText = t => [[5, '5 L'], [2.5, '2.5 L'], [1, '1 L']].filter(([k]) => t[k]).map(([k, l]) => (t[k] > 1 ? `${t[k]} × ${l}` : l)).join(' + ') || 'None';
const areaOf = r => `${(Math.abs(area(r.points)) / 10000).toFixed(1)} m²`;

// kit: the bits of main.js it needs (see where it's made there)
// Only ever a web address, whatever's in the plan (which might be someone else's file)
const webLink = url => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

export function createProjectTab(app, kit) {
  const { renderPanel, notify, money, colourName } = kit;
  let menu = null; // the saved version whose menu is open: { id, mode: 'more' | 'name' | 'delete' }
  let scope = 'all', coats = 2, coverage = 12, copied = false; // paint and flooring
  let hot = null, showSmall = false; // checks: the one picked, and whether small gaps are listed
  let bring = null; // { from (a project, or null for a file), name, plan, picked: Set, added }

  // ---- saved versions ----
  function versionCard(v) {
    const mode = menu?.id === v.id ? menu.mode : null, set = m => { menu = m && { id: v.id, mode: m }; renderPanel(); };
    const when = new Date(v.date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    const rename = e => { v.name = e.value.trim() || v.name; menu = null; kit.storeVersions(); renderPanel(); };
    return h('div', { class: 'version' },
      h('div', { class: 'version-top' },
        v.thumb ? h('img', { src: v.thumb, alt: '' }) : h('div', { class: 'nothumb' }),
        h('div', { class: 'version-text' },
          h('div', { class: 'head' }, h('span', {}, v.name), h('button', { class: 'more', title: 'Rename, copy or delete', 'aria-label': `More for ${v.name}`, 'aria-expanded': String(!!mode), onclick: () => set(mode ? null : 'more') }, dots())),
          h('span', { class: 'note' }, when),
          h('div', { class: 'row' }, h('button', { onclick: () => kit.openVersion(v), title: `Undo (${keyName('⌘Z')}) flips straight back` }, 'Open'), h('button', { onclick: () => kit.compare(v), title: 'See it next to what’s on screen now' }, 'Compare')))),
      mode === 'more' && [
        h('div', { class: 'row even' },
          h('button', { onclick: () => set('name') }, 'Rename'),
          h('button', { onclick: () => { kit.copyVersion(v); menu = null; renderPanel(); } }, 'Copy'),
          h('button', { class: 'danger', onclick: () => set('delete') }, 'Delete')),
        h('button', { onclick: () => { menu = null; renderPanel(); kit.newProject(v); } }, 'Start a new project from this')],
      mode === 'name' && h('div', { class: 'row' },
        h('input', { type: 'text', class: 'version-name', value: v.name, 'aria-label': 'Version name', onkeydown: e => { if (e.key === 'Enter') rename(e.target); if (e.key === 'Escape') set(null); } }),
        h('button', { onclick: e => rename(e.currentTarget.previousSibling) }, 'Done')),
      mode === 'delete' && h('div', { class: 'row' }, h('span', { class: 'grow', style: 'flex:1' }, 'Delete this version?'),
        h('button', { onclick: () => set(null) }, 'Keep'),
        h('button', { class: 'primary danger', onclick: () => { menu = null; kit.deleteVersion(v); } }, 'Delete')));
  }
  function saveNow() {
    kit.saveVersion();
    menu = { id: kit.versions()[0].id, mode: 'name' }; // give it a name straight away, if they like
    renderPanel();
    document.querySelector('.version-name')?.select();
  }

  // ---- the list of screens ----
  const row = (page, picture, sub) => h('button', { onclick: () => kit.go(page) },
    h('span', { class: 'icon-tile' }, icon(picture)), h('span', { class: 'two-line' }, TITLES[page], h('small', {}, sub)), h('span', { class: 'go' }, icon('next')));

  function home() {
    const { left, unpriced } = shopping(), live = issues().filter(i => !i.hidden);
    const count = t => live.filter(t).length, doors = count(i => i.kind === 'door'), walls = count(i => i.kind === 'wall'), tight = count(i => i.kind === 'gap' && !i.small), wired = count(i => i.kind === 'electric');
    const problems = [doors && many(doors, 'blocked door'), walls && many(walls, 'piece') + ' in a wall', tight && many(tight, 'tight gap'), wired && many(wired, 'socket or light', 'sockets or lights') + ' to check'].filter(Boolean);
    const site = app.state.site, trace = app.trace();
    return [
      h('h2', {}, kit.project.name),
      h('p', { class: 'note' }, kit.whereKept()),
      h('h3', {}, 'Saved versions'),
      h('div', { class: 'card' }, kit.versions().map(versionCard), h('button', { class: 'save-now', onclick: saveNow }, 'Save what’s on screen now')),
      h('h3', {}, 'Buying and building'),
      h('div', { class: 'card' },
        row('paint', 'paint', 'How much to buy for each room'),
        row('shop', 'list', left > 0 ? `${money(left)} still to buy` : unpriced ? 'Add prices to see what it comes to' : 'Everything you’ve put in your rooms'),
        row('check', 'check', !app.levelRooms().length ? 'Doors, walkways and sockets' : problems.length ? listed(problems.slice(0, 2)) + (problems.length > 2 ? ' and more' : '') : live.length ? 'Only small gaps' : 'Nothing to fix')),
      h('h3', {}, 'Set up'),
      h('div', { class: 'card' },
        row('trace', 'trace', trace ? 'There’s a picture under this floor' : 'Draw over a picture from an estate agent'),
        row('bring', 'bring', 'Copy them from another plan'),
        row('place', 'compass', site.town ? `${site.town}, and which way is north` : 'Sets where the sun comes in'),
        row('floors', 'floors', listed(kit.levels().map(l => l.name))),
        row('colours', 'colours', kit.myColours().length ? many(kit.myColours().length, 'colour') + ' you’ve kept' : 'Keep paint colours by name'),
        kit.canUseFolder && row('where', 'folder', kit.whereKept()),
        row('help', 'help', 'Drawing, dragging and keys')),
      h('h3', {}, 'Appearance'),
      segment('Appearance', theme(), [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], setTheme),
      h('p', { class: 'note' }, `Automatic matches your ${/iPhone|iPad|Android/.test(navigator.userAgent) ? 'device' : 'computer'}. Prints and saved pictures always stay light.`),
    ];
  }

  // ---- paint, wallpaper, tiles, floors and trim ----
  function paintPage() {
    const all = kit.roomsInOrder(), { levels } = app.state;
    if (scope !== 'all' && !levels.some(l => scope === `level:${l.id}`) && !all.some(r => scope === `room:${r.id}`)) scope = 'all';
    const rooms = scope === 'all' ? all : all.filter(r => scope === `level:${r.level}` || scope === `room:${r.id}`);
    const opts = { coats, coverage }, q = quantities(app.state, rooms, opts), each = rooms.map(r => [r.name, quantities(app.state, [r], opts)]);
    const text = [`${TITLES.paint}: ${scope === 'all' ? 'whole home' : levels.find(l => scope === `level:${l.id}`)?.name || rooms[0]?.name}`];
    const set = f => { f(); copied = false; renderPanel(); };
    // which rooms something's for: the ones whose own list has it too
    const where = (kind, x, keys) => {
      if (rooms.length < 2) return '';
      const names = each.filter(([, e]) => e[kind].some(y => keys.every(k => y[k] === x[k]))).map(([name]) => name);
      return (names.length > 3 ? many(names.length, 'room') : listed(names)) + ', ';
    };
    const line = (colour, name, sub, buy) => { text.push([name, sub, buy].join('\t')); return h('div', { class: 'buy' }, h('i', { style: `background:${colour}` }), h('span', { class: 'two-line' }, name, h('small', {}, sub)), h('b', {}, buy)); };
    const group = (title, lines) => {
      const at = text.length, made = lines().filter(Boolean);
      if (!made.length) return null;
      text.splice(at, 0, '', title);
      return [h('h3', {}, title), h('div', { class: 'lines' }, made)];
    };
    const { PATTERN_NAMES, FLOOR_NAMES, GROUTS } = kit.names, byArea = (a, b) => b.area - a.area;
    const groups = [
      group('Paint', () => [
        ...q.paint.sort(byArea).map(p => line(p.colour, colourName(p.colour), `${where('paint', p, ['colour'])}${n1(p.area)} m²`, tinText(p.tins))),
        q.ceiling.area > 0 && line('#ffffff', 'White', `Ceilings, ${n1(q.ceiling.area)} m²`, tinText(q.ceiling.tins))]),
      group('Wallpaper', () => q.wallpaper.map(p => line(p.colour, `${PATTERN_NAMES[p.pattern]}, ${colourName(p.colour)}`, `${where('wallpaper', p, ['pattern', 'colour', 'colour2'])}${many(p.drops, 'drop')}, plus a spare roll`, many(p.rolls + 1, 'roll')))),
      group('Tiles', () => q.tiles.map(t => line(t.colour, `${PATTERN_NAMES[t.pattern]}, ${colourName(t.colour)}`, `${where('tiles', t, ['pattern', 'colour', 'grout'])}${n1(t.area)} m², ${colourName(t.grout, GROUTS).toLowerCase()} grout`, `${t.count.toLocaleString()} tiles`))),
      group('Panelling', () => q.panelling.map(p => line(p.colour, `${PATTERN_NAMES[p.pattern]}, ${colourName(p.colour)}`, `${where('panelling', p, ['pattern', 'colour'])}${n1(p.area)} m²`, `${n1(p.run)} m of wall`))),
      group('Floors and skirting', () => [
        ...q.floors.sort(byArea).map(f => line(f.colour, `${FLOOR_NAMES[f.material]}, ${colourName(f.colour)}`, `${where('floors', f, ['material', 'colour'])}${n1(f.area)} m²`, `${n1(f.buy)} m²`)),
        ...q.skirting.map(s => line(s.colour, 'Skirting', `${colourName(s.colour)}, ${n1(s.length)} m`, `${n1(s.buy)} m`)),
        ...q.rail.map(s => line(s.colour, 'Dado rail', `${colourName(s.colour)}, ${n1(s.length)} m`, `${n1(s.buy)} m`))]),
    ];
    const options = [['all', 'Whole home'], ...(levels.length > 1 ? kit.levels().map(l => [`level:${l.id}`, l.name]) : []), ...all.map(r => [`room:${r.id}`, r.name])];
    if (!all.length) return h('p', { class: 'sub' }, 'Draw a room first, and what it needs shows here.');
    return [
      choice('For', scope, options, v => set(() => (scope = v))),
      h('p', { style: 'margin:14px 0 6px;font-weight:500' }, 'Coats of paint'),
      segment('Coats of paint', coats, [[1, '1'], [2, '2'], [3, '3']], v => set(() => (coats = v))),
      h('label', { class: 'check', style: 'margin-top:6px' }, 'A litre covers', h('input', { type: 'number', min: 1, max: 30, value: coverage, style: 'width:64px', onchange: e => { if (+e.target.value > 0) set(() => (coverage = +e.target.value)); } }), 'm²'),
      groups,
      h('p', { class: 'note' }, `Doors and windows are taken off the walls. Tiles, floors and skirting include 10% spare.${q.wallpaper.length ? ' Wallpaper is in whole drops from 10.05 × 0.53 m rolls.' : ''}`),
      copyButton(text),
    ];
  }
  const copyButton = text => h('button', { class: 'wide', onclick: () => navigator.clipboard.writeText(text.join('\n')).then(() => { copied = true; renderPanel(); }), title: 'Pastes into a spreadsheet as columns' }, copied ? 'Copied' : 'Copy the list');

  // ---- shopping list: what's in each room, ticked off as it's bought ----
  const isRoof = it => BY_TYPE[it.type]?.roof;
  function shopping() {
    const rooms = [], wired = [];
    const into = (list, it) => {
      const same = list.find(r => r.name === it.name && r.price === it.price && r.link === it.link && !!r.got === !!it.got);
      same ? same.items.push(it) : list.push({ name: it.name, price: it.price, link: it.link, got: !!it.got, items: [it] });
    };
    for (const room of kit.roomsInOrder()) {
      const list = [];
      for (const it of room.items) if (!isRoof(it)) into(ELECTRICS.has(it.type) ? wired : list, it);
      if (list.length) rooms.push({ name: room.name, list });
    }
    if (wired.length) rooms.push({ name: 'Sockets, switches and lights', list: wired });
    const every = rooms.flatMap(r => r.list), sum = l => l.reduce((n, r) => n + (r.price || 0) * r.items.length, 0);
    return { rooms, total: sum(every), left: sum(every.filter(r => !r.got)), sum, unpriced: rooms.flatMap(r => (r.list === wired ? [] : r.list)).filter(r => !(r.price > 0)).reduce((n, r) => n + r.items.length, 0) };
  }
  function shopPage() {
    const { rooms, total, left, sum, unpriced } = shopping();
    if (!rooms.length) return [h('p', { class: 'sub' }, 'Whatever you put in your rooms is listed here, to price and tick off.'), h('button', { class: 'wide', onclick: kit.goFurnish }, 'Add furniture')];
    const text = ['Item\tRoom\tHow many\tPrice each\tTotal\tBought\tLink'];
    const change = (r, to) => { for (const it of r.items) Object.assign(it, to); copied = false; app.commit(); };
    return [
      total > 0 && [
        h('div', { class: 'head big-number' }, h('b', {}, money(left)), h('span', { class: 'sub' }, `${money(total - left)} of ${money(total)} bought`)),
        h('p', { class: 'sub', style: 'margin:2px 0 0' }, 'still to buy'),
        h('div', { class: 'progress' }, h('div', { style: `width:${Math.round(((total - left) / total) * 100)}%` }))],
      h('p', { class: 'note' }, 'Tick what you’ve bought. Change a price when you find the one you want.', unpriced > 0 && total > 0 && ` ${many(unpriced, 'thing has', 'things have')} no price yet.`),
      rooms.map(room => [
        h('div', { class: 'head baseline' }, h('h3', {}, room.name), sum(room.list) > 0 && h('span', { class: 'sub' }, money(sum(room.list)))),
        h('div', { class: 'lines' }, room.list.map(r => {
          const def = BY_TYPE[r.items[0].type], n = r.items.length;
          text.push([r.name, room.name, n, r.price ?? '', r.price ? r.price * n : '', r.got ? 'yes' : '', r.link ?? ''].join('\t'));
          return h('div', { class: `shop${r.got ? ' got' : ''}` },
            h('label', {}, h('input', { type: 'checkbox', checked: r.got, onchange: e => change(r, { got: e.target.checked || undefined }) }), def ? kit.picture(def) : h('i', { class: 'nopic' }), h('span', {}, r.name)),
            n > 1 && h('span', { class: 'times' }, `×${n}`),
            r.link && h('a', { href: webLink(r.link), target: '_blank', rel: 'noopener', title: r.link, 'aria-label': `Open the link for ${r.name}` }, icon('link')),
            h('span', { class: 'price' }, h('input', { type: 'text', inputMode: 'decimal', value: r.price ?? '', 'aria-label': `Price of ${r.name} in pounds`, onchange: e => {
              const v = parseFloat(e.target.value.replace(/[^0-9.]/g, ''));
              change(r, { price: v >= 0 ? v : undefined });
              if (!(v >= 0)) e.target.value = '';
            } })));
        }))]),
      h('div', { style: 'height:16px' }),
      copyButton(text),
      h('p', { class: 'note' }, 'To add a link to a shop, select the piece and open Price and link.'),
    ];
  }

  // ---- checks: hidden ones are remembered in the plan (app.state.hiddenChecks: their keys) ----
  function issues() {
    const hidden = new Set(app.state.hiddenChecks), seen = new Set();
    return checkLayout(app.levelRooms()).filter(i => !seen.has(i.key) && seen.add(i.key)).map(i => ({ ...i, hidden: hidden.has(i.key) }));
  }
  // for plan.js to draw, worked out as things move
  const checks = { get list() { return issues().filter(i => !i.hidden && (!i.small || showSmall || i.key === hot)); }, get hot() { return hot; } };
  function checkPage() {
    const all = issues(), live = all.filter(i => !i.hidden), small = live.filter(i => i.small), nHidden = all.length - live.length;
    if (hot && !live.some(i => i.key === hot)) hot = null;
    const pick = i => { hot = hot === i.key ? null : i.key; app.refresh(); renderPanel(); };
    const hide = i => { (app.state.hiddenChecks ??= []).push(i.key); hot = null; app.commit(); };
    const list = found => h('div', { class: 'card' }, found.map(i => h('div', { class: `issue-row${i.key === hot ? ' on' : ''}` },
      h('button', { class: 'issue', 'aria-pressed': String(i.key === hot), onclick: () => pick(i) }, h('span', { class: 'two-line' }, i.name, h('small', {}, i.detail || i.room)), i.how && h('b', {}, i.how)),
      i.key === hot && h('div', { class: 'row' }, h('button', { class: 'mini', onclick: () => hide(i) }, 'It’s fine, hide this')))));
    const group = (title, test, note) => { const found = live.filter(test); return found.length > 0 && [h('h3', { style: note ? 'margin-bottom:2px' : '' }, title), note && h('p', { class: 'note', style: 'margin:0 0 10px' }, note), list(found)]; };
    const wired = app.levelRooms().some(r => r.items.some(it => ELECTRICS.has(it.type)));
    return [
      app.state.levels.length > 1 && h('p', { class: 'sub' }, kit.level().name),
      h('p', { class: 'sub' }, live.length ? 'Pick one to see it in red on the plan. You can move things while this is open.' : 'Nothing in the way of doors, and no walkways under 60 cm.'),
      group('Blocked doors', i => i.kind === 'door'),
      group('In a wall', i => i.kind === 'wall'),
      group('Tight to walk through', i => i.kind === 'gap' && !i.small, 'Under 60 cm, about the narrowest comfortable gap.'),
      small.length > 0 && h('button', { class: 'wide', style: 'margin:20px 0 10px', 'aria-expanded': String(showSmall), onclick: () => { showSmall = !showSmall; hot = null; app.refresh(); renderPanel(); } }, `${showSmall ? 'Hide' : 'Show'} ${many(small.length, 'small gap')}, usually fine`),
      small.length > 0 && showSmall && list(small),
      group('Sockets and lights', i => i.kind === 'electric'),
      nHidden > 0 && h('p', {}, h('button', { class: 'link', onclick: () => { app.state.hiddenChecks = (app.state.hiddenChecks || []).filter(k => !all.some(i => i.key === k)); app.commit(); } }, `Show ${nHidden} hidden again`)),
      !live.some(i => i.kind === 'electric') && [h('h3', { style: 'margin-bottom:4px' }, 'Sockets and lights'), h('p', { class: 'sub' }, wired ? 'Nothing to flag against UK guidance.' : 'None on this floor yet. Once you add some, they’re checked against UK guidance here.')],
      wired && [
        h('p', { class: 'note' }, 'Checked against bathroom zones (BS 7671, shaded blue on the plan: zone 1 over the bath or shower, zone 2 within 60 cm of it, both up to 225 cm; no sockets in the paler area within 3 m), heights of 45–120 cm for new homes (Approved Document M), and keeping sockets 30 cm from sinks and hobs (IET guidance).'),
        h('p', { class: 'note' }, 'This is a guide, not a sign-off. Work in bathrooms and new circuits must be done or certified by a registered electrician (Part P in England and Wales; Scotland and Northern Ireland have their own rules).')],
    ];
  }

  // ---- tracing over a picture of a floor plan ----
  function tracePage() {
    const t = app.trace(), pick = () => {
      const input = h('input', { type: 'file', accept: 'image/*', onchange: () => input.files[0] && kit.loadTrace(input.files[0]) });
      input.click();
    };
    if (!t) {
      const drop = h('button', { class: 'drop', onclick: pick, ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
        ondrop: e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) kit.loadTrace(e.dataTransfer.files[0]); } },
        icon('picture'), 'Choose a picture', h('small', {}, 'Or drop one here'));
      return [h('p', { class: 'sub' }, `Put a floor plan under the ${kit.level().name.toLowerCase()} and draw your rooms over it.`), h('div', { style: 'height:8px' }), drop,
        h('p', { class: 'note' }, 'A screenshot of the listing or a photo of a printed plan both work.')];
    }
    if (app.tool === 'scale') {
      const ready = !!app.scaleLine?.b, length = h('input', { type: 'number', min: 1, placeholder: '420', 'aria-label': 'Length of the red line in centimetres', disabled: !ready, onkeydown: e => { if (e.key === 'Enter') kit.applyScale(+length.value); } });
      return h('div', { class: 'scale-ask' },
        h('h3', {}, ready ? 'How long is the red line?' : 'Mark a wall you know the length of'),
        h('p', { class: 'sub' }, ready ? 'This sets the size of everything else.' : 'Click one end of it on the picture, then the other. The longest wall you know works best.'),
        h('div', { class: 'row length' }, length, 'cm', h('button', { class: 'primary', disabled: !ready, onclick: () => kit.applyScale(+length.value) }, 'Set the size')),
        h('p', {}, h('button', { class: 'link', onclick: () => app.setTool('select') }, 'Skip this for now')));
    }
    const moving = app.tool === 'traceMove';
    return [
      h('p', { class: 'sub' }, 'Now draw each room over the picture.'),
      h('button', { class: 'primary wide', style: 'margin-top:8px', onclick: () => app.setTool(kit.roomTool()) }, app.levelRooms().length ? 'Draw the next room' : 'Draw the first room'),
      h('label', { class: 'stack' }, 'How strong the picture looks',
        h('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: t.opacity, oninput: e => { t.opacity = +e.target.value; app.refresh(); }, onchange: () => app.commit({ panel: false }) })),
      h('div', { class: 'row even', style: 'margin-top:16px' },
        h('button', { onclick: () => app.setTool('scale') }, 'Change the size'),
        h('button', { 'aria-pressed': String(moving), class: moving ? 'active' : '', onclick: () => app.setTool(moving ? 'select' : 'traceMove') }, moving ? 'Stop moving' : 'Move it')),
      h('div', { class: 'row even', style: 'margin-top:8px' },
        h('button', { class: 'danger', onclick: () => { delete kit.level().trace; app.setTool('select'); app.commit(); } }, 'Remove the picture')),
    ];
  }

  // ---- rooms from another project, or a saved file ----
  function roomShape(r) {
    const xs = r.points.map(p => p[0]), ys = r.points.map(p => p[1]), [x, y] = [Math.min(...xs), Math.min(...ys)], w = Math.max(...xs) - x, d = Math.max(...ys) - y, k = Math.min(50 / w, 42 / d);
    const t = document.createElement('template');
    t.innerHTML = `<svg aria-hidden="true" width="56" height="48" viewBox="0 0 56 48" stroke="var(--ink)" stroke-width="2.5"><path/></svg>`;
    const path = t.content.querySelector('path');
    path.setAttribute('d', `M${r.points.map(p => `${((p[0] - x) * k + 28 - (w * k) / 2).toFixed(1)} ${((p[1] - y) * k + 24 - (d * k) / 2).toFixed(1)}`).join('L')}z`);
    path.setAttribute('fill', r.floor.colour);
    path.setAttribute('fill-opacity', '.4');
    return t.content.firstChild;
  }
  function bringFrom(p) {
    bring = { from: p, name: p.name, plan: null, picked: new Set() };
    const mine = bring;
    kit.planOf(p).then(plan => { mine.plan = plan; }, () => { mine.failed = true; }).then(() => { if (bring === mine) renderPanel(); });
  }
  function bringPage() {
    const others = kit.otherProjects();
    if (!bring && others.length) bringFrom(others[0]);
    const fromFile = () => kit.pickFile((plan, name) => { bring = { from: null, name, plan, picked: new Set() }; renderPanel(); });
    const { plan, picked, added } = bring || {}, n = picked?.size, floors = plan?.levels.length > 1;
    const add = () => {
      const rooms = plan.rooms.filter(r => picked.has(r.id));
      bring.added = many(rooms.length, 'room');
      picked.clear();
      kit.importRooms({ ...structuredClone(plan), rooms: structuredClone(rooms) });
    };
    const options = [...others.map((p, i) => [String(i), p.name]), ...(bring && !bring.from ? [['file', bring.name]] : [])];
    return [
      h('p', { class: 'sub' }, 'Rooms arrive with their walls, colours and furniture.'),
      options.length > 0 && choice('Copy from', bring?.from ? String(others.indexOf(bring.from)) : 'file', options, v => { if (v !== 'file') bringFrom(others[+v]); renderPanel(); }),
      bring?.failed && h('p', {}, `The plan in “${bring.name}” couldn’t be read. If it’s in a folder, check the folder is still there.`),
      bring && !plan && !bring.failed && h('p', { class: 'sub' }, 'Reading the plan…'),
      plan && !plan.rooms.length && h('p', { class: 'sub' }, 'There are no rooms in that plan.'),
      plan?.rooms.length > 0 && [
        h('div', { class: 'card', style: 'margin-top:16px' }, plan.rooms.map(r => h('label', { class: 'bring' },
          h('input', { type: 'checkbox', checked: picked.has(r.id), onchange: e => { e.target.checked ? picked.add(r.id) : picked.delete(r.id); bring.added = null; renderPanel(); } }),
          roomShape(r), h('span', { class: 'two-line' }, r.name, floors && h('small', {}, plan.levels.find(l => l.id === r.level)?.name)), h('span', { class: 'sub' }, areaOf(r))))),
        h('button', { class: 'primary wide', style: 'margin-top:16px', disabled: !n, onclick: add }, n ? `Add ${many(n, 'room')}` : 'Tick the rooms you want')],
      added && h('div', { class: 'added', role: 'status', style: 'margin:12px 0 0' }, h('span', {}, `${added} added beside your plan. Drag to move.`), h('button', { class: 'link', style: 'margin:0', onclick: () => { bring.added = null; kit.undo(); } }, 'Undo')),
      h('button', { class: 'wide', style: 'margin-top:12px', onclick: fromFile }, options.length ? 'Choose a saved file instead' : 'Choose a saved file'),
    ];
  }

  // ---- which way is north, and where in the world ----
  // Which way each room's outside windows and glass doors face, in degrees clockwise from the top of the plan.
  function outlooks() {
    return kit.levels().flatMap(lv => {
      const rooms = app.state.rooms.filter(r => r.level === lv.id), links = linkWalls(rooms);
      return rooms.map((r, k) => ({ name: r.name, turn: wallInfo(r.points).flatMap((w, i) =>
        r.walls[i].openings.some(o => o.type === 'window' || ['french', 'sliding', 'bifold'].includes(o.style)) && !links[k][i].partners.length ? [(Math.atan2(-w.n[0], w.n[1]) * 180) / Math.PI] : []) }));
    });
  }
  function placePage() {
    const { site } = app.state, rooms = kit.roomsInOrder().filter(r => r.level === kit.levels()[0].id), looks = outlooks(), rad = Math.PI / 180;
    const t = document.createElement('template'), pts = rooms.flatMap(r => r.points), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], k = 105 / Math.max(x1 - x0, y1 - y0, 1);
    const foot = rooms.map(r => `M${r.points.map(p => `${((p[0] - (x0 + x1) / 2) * k).toFixed(1)} ${((p[1] - (y0 + y1) / 2) * k).toFixed(1)}`).join('L')}z`).join('');
    t.innerHTML = `<svg class="compass" aria-hidden="true" viewBox="-130 -130 260 260"><circle r="112" fill="var(--plan)"/><circle r="112" fill="none" stroke="var(--line)" stroke-width="22"/>
      <path data-k="arc" fill="none" stroke="#ffc93d" stroke-width="6" stroke-linecap="round"/><path d="${foot}" fill="var(--muted)" stroke="var(--plan)" stroke-width="1.6"/>
      <circle data-k="spot" r="15" fill="var(--accent)"/>${['N', 'E', 'S', 'W'].map(d => `<text data-k="${d}">${d}</text>`).join('')}</svg>`;
    const ring = t.content.firstChild, part = name => ring.querySelector(`[data-k=${name}]`), facing = h('span'), slider = h('input', { type: 'range', min: 0, max: 359, step: 1, value: site.north });
    const suns = [['Morning', 90], ['Midday', 180], ['Evening', 270]].map(([when, from]) => { const who = h('span'); return { from, who, el: h('div', { class: 'sun-row' }, h('b', {}, when), who) }; });
    const words = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
    function draw() {
      const at = (deg, r) => [Math.sin(deg * rad) * r, -Math.cos(deg * rad) * r].map(v => v.toFixed(1));
      ['N', 'E', 'S', 'W'].forEach((d, i) => { const [x, y] = at(site.north + i * 90, 112); part(d).setAttribute('x', x); part(d).setAttribute('y', +y + 5.2); });
      part('N').style.fill = 'var(--paper)';
      const [x, y] = at(site.north, 112), a = at(site.north + 90, 86), b = at(site.north + 270, 86);
      part('spot').setAttribute('cx', x);
      part('spot').setAttribute('cy', y);
      part('arc').setAttribute('d', `M${a}A86 86 0 0 1 ${b}`);
      facing.textContent = slider.ariaValueText = `The bottom of the plan faces ${words[Math.round((((180 - site.north) % 360) + 360) % 360 / 45) % 8]}`;
      for (const s of suns) s.who.textContent = listed(looks.filter(r => r.turn.some(v => Math.abs((((v - site.north - s.from) % 360) + 540) % 360 - 180) <= 50)).map(r => r.name)) || 'No windows on this side';
    }
    const turn = north => { site.north = ((north % 360) + 360) % 360; slider.value = site.north; draw(); app.refresh(); };
    const toPointer = e => { const b = ring.getBoundingClientRect(); turn(Math.round((Math.atan2(e.clientX - b.left - b.width / 2, b.top + b.height / 2 - e.clientY) / rad) / 5) * 5); };
    ring.onpointerdown = e => { ring.setPointerCapture(e.pointerId); toPointer(e); };
    ring.onpointermove = e => { if (e.buttons) toPointer(e); };
    ring.onpointerup = () => app.commit({ panel: false });
    slider.oninput = () => turn(+slider.value);
    slider.onchange = () => app.commit({ panel: false });
    draw();
    const known = TOWNS.some(([name]) => name === site.town), other = !known && (site.town === 'other' || site.lat !== 52);
    const length = m => { const d = sunTimes(site.lat, m); return hoursText(d.set - d.rise); };
    return [
      h('p', { class: 'sub' }, 'Turn the ring until N points north. A phone compass or a map will tell you.'),
      ring,
      h('label', { class: 'stack', style: 'margin-top:10px' }, facing, slider),
      looks.length > 0 && [h('h3', {}, 'When each room gets the sun'), h('div', { class: 'lines' }, suns.map(s => s.el))],
      choice('Nearest town', known ? site.town : other ? 'other' : '', [...(known || other ? [] : [['', 'Choose a town']]), ...TOWNS.map(([name]) => [name, name]), ['other', 'Somewhere else']], v => {
        site.town = v;
        site.lat = TOWNS.find(([name]) => name === v)?.[1] ?? site.lat;
        app.commit();
      }),
      other && h('label', { class: 'check' }, 'Latitude', h('input', { type: 'number', min: -66, max: 66, step: 0.1, value: site.lat, onchange: e => { const v = +e.target.value; if (v >= -66 && v <= 66) site.lat = v; app.commit(); } }), '°'),
      h('p', { class: 'note' }, `Longest day ${length(site.lat < 0 ? 12 : 6)}, shortest ${length(site.lat < 0 ? 6 : 12)}.`),
    ];
  }

  // ---- floors, and help ----
  function floorsPage() {
    const levels = kit.levels();
    return [
      h('p', { class: 'sub' }, 'Name each floor and say how high it sits.'),
      h('div', { class: 'lines', style: 'margin-top:12px' }, levels.map(lv => h('div', { class: 'level-row' },
        h('input', { type: 'text', value: lv.name, 'aria-label': 'Name', oninput: e => { lv.name = e.target.value; kit.renderLevels(); }, onchange: () => app.commit({ panel: false }) }),
        h('input', { type: 'number', value: lv.elevation, min: -1000, max: 10000, 'aria-label': `Height of the ${lv.name} in centimetres`,
          oninput: e => { if (e.target.value !== '') { lv.elevation = +e.target.value; app.refresh(); } }, onchange: () => app.commit({ panel: false }) }), 'cm',
        levels.length > 1 && h('button', { class: 'plain danger square', style: 'width:32px', title: `Delete the ${lv.name} and its rooms (undo brings them back)`, 'aria-label': `Delete the ${lv.name}`, onclick: () => kit.deleteLevel(lv) }, '✕')))),
      h('button', { class: 'wide', style: 'margin-top:12px', onclick: kit.addLevel }, 'Add a floor'),
      h('p', { class: 'note' }, 'The height is from the ground floor up: the ceiling height, plus about 25 cm for the floor between.'),
    ];
  }
  const keys = (...rows) => h('div', { class: 'lines' }, rows.map(([k, what]) => h('div', { class: 'sun-row' }, h('b', { class: 'note' }, keyName(k).split(' ').map((x, i) => [i ? ' ' : '', h('kbd', {}, x)])), h('span', {}, what))));
  const touchHelp = () => [
    h('h3', {}, 'Getting round'),
    h('p', {}, 'Drag with one finger to move the plan or turn the 3D view. Pinch to zoom. Double-tap a room to see just that one in 3D.'),
    h('p', {}, 'In Walk around, drag to look and push the circle to walk.'),
    h('h3', {}, 'Drawing'),
    h('p', {}, 'Drag from one corner of a room to the opposite one. Rooms snap to each other’s corners, so draw them one at a time and join them up. Then select a wall to type its exact length.'),
    h('p', {}, 'For doors, windows and furniture, slide to the exact spot before you lift your finger. Double-tap a wall to add a corner.'),
    h('h3', {}, 'Moving things'),
    h('p', {}, 'Tap something to select it, then drag it. The round handle turns a piece. Furniture goes flush against walls it’s near, unless you turn snapping off in the Snap menu.'),
    h('p', {}, 'Press and hold furniture on the plan to select several pieces.'),
    h('p', { class: 'note' }, 'All sizes are in centimetres.'),
  ];
  const helpPage = () => app.touch ? touchHelp() : [
    h('h3', {}, 'Drawing'),
    h('p', {}, 'Rooms snap to each other’s corners, so draw them one at a time and join them up. While drawing, type a length and press Enter to fix a wall exactly. Adding an angle, like 300<30, works too.'),
    h('p', {}, 'Double-click a wall to add a corner.'),
    h('h3', {}, 'Moving things'),
    h('p', {}, 'Furniture goes flush against walls it’s near. Hold Shift while dragging to turn snapping off for that move. The round handle turns a piece.'),
    h('p', {}, 'Shift-click picks several pieces, or hold Shift and drag a box round them. In 3D, click a piece to select it, then drag it.'),
    h('h3', {}, 'Looking round'),
    h('p', {}, 'Scroll to zoom, and drag empty space to move the plan. Double-click a room to see just that one in 3D.'),
    h('h3', {}, 'Keys'),
    keys(['V', 'Select'], ['R', 'Rectangular room'], ['D', 'Room, corner by corner'], ['M', 'Measure'], ['N', 'Note'], ['⌘ Z', 'Undo'], ['⌘ C', `Copy, and ${keyName('⌘V')} to paste, also onto another floor`], ['⌘ D', 'Duplicate'], ['⌫', 'Delete'], ['← →', 'Nudge what’s selected, further with Shift'], ['Esc', 'Stop, or go back']),
    h('p', { class: 'note' }, 'All sizes are in centimetres.'),
  ];

  const PAGES = { paint: paintPage, shop: shopPage, check: checkPage, trace: tracePage, bring: bringPage, place: placePage, floors: floorsPage, colours: kit.coloursPage, where: kit.wherePage, help: helpPage };
  return {
    checks,
    panel: page => (page ? [backTo('Project', () => kit.go('')), h('h2', {}, TITLES[page]), PAGES[page]()] : home()),
    // moving to another screen: nothing's half done
    reset() { menu = null; hot = null; showSmall = false; copied = false; bring = null; },
  };
}
