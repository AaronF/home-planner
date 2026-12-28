import { WALL_T, area, interiorPoint, itemCorners, linkWalls, pointInPolygon, roomOuter, wallInfo } from './geom.js';
import { BY_TYPE, CATALOGUE, TILTS, WORKTOPS, pictureKey, tiltDims, tvDims, tvInches } from './furniture.js';
import { RUG_COLOUR2, RUG_PATTERNS } from './textures.js';
import { copyModelToFolder, fromDataUrl, getModel, loadModel, modelIds, modelSize, putModel, toDataUrl } from './models.js';
import * as folder from './folder.js';
import * as projects from './projects.js';
import { claimTab, stopped } from './one-tab.js';
import { h, field, icon, choice, backTo, isMac, keyName } from './dom.js';
import { exampleHome } from './example.js';
import { createViewPanel } from './view-panel.js';
import { createProjectTab } from './project-tab.js';
import { createPhotoRenderer, exportGlb } from './render.js';
import { createPlan } from './plan.js';
import { elevationImage } from './elevation.js';
import { stand } from './stacking.js';
import { isDark, onTheme } from './theme.js';
import { createSettings, firstView, newPlace } from './settings.js';
import { createView3d } from './view3d.js';
import { createCompare } from './compare.js';
import { countVisit } from './visits.js';

// Approximate on-screen colours; paste a manufacturer's hex into the box for exact ones.
const PAINTS = [
  ['Brilliant White', '#f7f7f4'], ['Chalk', '#efebe4'], ['Linen', '#e6dccb'], ['Stone', '#cfc5b4'],
  ['Mushroom', '#b4a596'], ['Greige', '#a9a196'], ['Pale Sage', '#c9d1bd'], ['Sage', '#9fae95'],
  ['Olive', '#6f7552'], ['Forest', '#3e5243'], ['Duck Egg', '#bfd3cf'], ['Powder Blue', '#b5c7d6'],
  ['Denim', '#5b7590'], ['Navy', '#283a52'], ['Inky Blue', '#2b3340'], ['Blush', '#e8cfc6'],
  ['Plaster Pink', '#d9b2a2'], ['Terracotta', '#b7694c'], ['Oxblood', '#6b2b2b'], ['Ochre', '#c99a3e'],
  ['Mustard', '#d4a937'], ['Charcoal', '#3c3b3a'], ['Off Black', '#262626'],
];
const FLOORS = [
  ['Light Oak', '#cfae84'], ['Oak', '#b48a5f'], ['Walnut', '#6b4a33'], ['Grey Wash', '#9a958d'],
  ['Cream', '#e4dccb'], ['Oatmeal', '#c9bca4'], ['Charcoal', '#4a4846'], ['White Tile', '#ecebe7'], ['Slate', '#55585b'],
];
const FABRICS = [
  ['Pale Grey', '#c9c7c2'], ['Mid Grey', '#8b8f94'], ['Charcoal', '#3c3b3a'], ['Oatmeal', '#cbbfa8'], ['Camel', '#b9a58a'],
  ['Navy', '#283a52'], ['Bottle Green', '#2f4f3e'], ['Mustard', '#d4a937'], ['Rust', '#a4532f'], ['Blush', '#e1bfb2'],
  ['White', '#f2f0eb'], ['Black', '#1c1c1e'], ['Light Oak', '#cfae84'], ['Oak', '#b48a5f'], ['Walnut', '#6b4a33'],
];
claimTab(showStopped);
const { STORE, VERSIONS } = projects; // where the open project's plan and saved versions are kept
const projectNote = projects.setup(), project = projects.open();
const uid = () => Math.random().toString(36).slice(2, 9);

const newSkirting = () => ({ on: true, height: 15, colour: '#f7f7f4' });
const newWall = () => ({ thickness: WALL_T, paint: '#efebe4', dado: { on: false, height: 90, rail: '#f7f7f4', below: '#efebe4' }, skirting: newSkirting(), openings: [] });
const newRoom = (points, name) => ({
  id: uid(), name, height: 240, points, walls: points.map(newWall), items: [],
  floor: { colour: '#b48a5f', material: 'wood' },
});
const newLevel = (id, name, elevation) => ({ id, name, elevation });

// Fill in fields added since a plan was saved.
function upgrade(s) {
  s.levels ??= [newLevel('ground', 'Ground floor', 0)];
  s.site ??= { north: 0, lat: 52 }; // north: degrees clockwise from the top of the plan to north
  for (const r of s.rooms) {
    r.level ??= s.levels[0].id;
    r.items ??= [];
    for (const w of r.walls) {
      w.thickness ??= WALL_T;
      w.skirting ??= newSkirting();
    }
  }
  return s;
}
// The plan comes from the chosen folder if there is one (Mac app), otherwise this computer's storage.
function load() {
  if (folder.inFolder()) {
    const f = folder.readPlanFile();
    if (f) {
      folder.adopt(f);
      try { localStorage.setItem(STORE, JSON.stringify(f.plan)); } catch {}
      return upgrade(f.plan);
    }
  }
  try {
    const s = projects.cacheIsMine() && JSON.parse(localStorage.getItem(STORE));
    if (Array.isArray(s?.rooms)) return upgrade(s);
  } catch {}
  return upgrade({ version: 1, rooms: [] }); // the starting screen takes it from here
}
// This computer's storage always gets a copy (it's what the app falls back to); the folder too, if
// one's chosen. False if either couldn't be written.
function save(json) {
  if (stopped()) return true; // (showStopped is over the page)
  let ok = true;
  try { localStorage.setItem(STORE, json); } catch { ok = false; }
  if (folder.inFolder() && !folder.writePlan(json)) ok = false;
  if (!project.folder) projects.keep(project, 'plan', json).catch(() => showSaved(false)); // a project on this Mac
  return ok;
}

// Saved versions of the whole plan, kept apart from undo history (and written into saved files).
// "My colours": named colours you keep (e.g. from a paint brand) for use in every plan. They're not
// part of a plan; they're stored next to the saved versions and go into Save a copy… too.
const COLOURS = 'home-planner-colours';
let myColours = [];
try { myColours = JSON.parse(localStorage.getItem(COLOURS)) || []; } catch {}
function storeColours() {
  if (stopped()) return;
  try {
    localStorage.setItem(COLOURS, JSON.stringify(myColours));
    if (folder.inFolder() && !folder.writeJSON('colours.json', myColours)) throw new Error();
  } catch {
    notify('My colours couldn’t be stored.', true);
  }
}
const myColourPairs = () => myColours.map(c => [c.name, c.hex]);

let versions = [];
try { versions = (projects.cacheIsMine() && JSON.parse(localStorage.getItem(VERSIONS))) || []; } catch {}
function storeVersions() {
  if (stopped()) return;
  try {
    localStorage.setItem(VERSIONS, JSON.stringify(versions));
    if (folder.inFolder() && !folder.writeJSON('versions.json', versions)) throw new Error();
    if (!project.folder) projects.keep(project, 'versions', JSON.stringify(versions)).catch(() => notify('Saved versions couldn’t be stored.', true));
  } catch {
    notify('Saved versions couldn’t be stored. Use Save a copy… to keep everything, then delete some old versions.', true);
  }
}
// In a folder, its saved versions are the ones that count (another Mac may have added or deleted
// some). My colours are shared by every project: any the folder has that this Mac doesn't join in.
// ponytail: a colour deleted here comes back from another project's folder that still has it.
if (folder.inFolder()) {
  versions = folder.readJSON('versions.json') ?? versions;
  const theirs = folder.readJSON('colours.json') || [];
  myColours = [...myColours, ...theirs.filter(c => !myColours.some(m => m.id === c.id))];
}

// ---- telling people their work is saved (it saves on every change) ----
const toasts = document.getElementById('toasts');
function notify(text, warn, action) { // action: [what its button says, what it does]
  const t = h('div', { class: 'toast' + (warn ? ' warn' : '') }, h('span', {}, text),
    action && h('button', { class: 'act', onclick: () => { t.remove(); action[1](); } }, action[0]),
    h('button', { onclick: () => t.remove(), title: 'Dismiss' }, '×'));
  toasts.append(t);
  if (!warn && !action) setTimeout(() => t.remove(), 6000); // warnings and questions stay until dismissed
}
let saveFailed = false;
function showSaved(ok) {
  const status = document.getElementById('savestatus');
  status.querySelector('summary').textContent = ok ? 'Saved' : 'Not saved';
  status.classList.toggle('failed', !ok);
  document.getElementById('lastsaved').textContent = ok
    ? `Last change saved at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
    : folder.inFolder() ? 'Your latest changes are NOT saved: the plans folder couldn’t be written to.' : 'Your latest changes are NOT saved, because storage is full.';
  if (ok && saveFailed) toasts.querySelectorAll('.toast.warn').forEach(t => t.remove()); // saving again: clear the warning
  if (!ok && !saveFailed) notify(folder.inFolder()
    ? 'Your latest changes couldn’t be saved to the plans folder (is the drive or sync app still there?). Use Save a copy… to keep them.'
    : 'Your latest changes couldn’t be saved: storage is full. Use Save a copy… now to keep your plan, then delete some old saved versions to make room.', true);
  saveFailed = !ok;
}

// Browsers can throw away what a site has stored (Safari does after a week or so without a visit). Ask
// this one not to, and every couple of weeks of changes suggest keeping a copy as a file.
const REMINDED = 'home-planner-reminded', FORTNIGHT = 14 * 24 * 3600e3;
let askedToKeep = false;
function lookAfter() {
  if (folder.canUseFolder || !app.state.rooms.length) return;
  if (!askedToKeep) navigator.storage?.persist?.().catch(() => {});
  askedToKeep = true;
  try {
    const last = Math.max(new Date(project.copied || 0), new Date(localStorage.getItem(REMINDED) || 0));
    if (Date.now() - last < FORTNIGHT) return;
    localStorage.setItem(REMINDED, new Date().toISOString());
  } catch { return; }
  notify('Your plan is kept in this browser only. Save a copy now and then, in case the browser clears it.', false, ['Save a copy…', () => document.getElementById('save').click()]);
}

// Another tab has taken over (see one-tab.js). Nothing here can be changed until it's taken back.
function showStopped() {
  document.exitPointerLock?.();
  addEventListener('keydown', e => { e.stopImmediatePropagation(); if (e.key === 'Escape') e.preventDefault(); }, true);
  const dlg = h('dialog', { class: 'stopped', onclose: () => dlg.showModal() },
    h('h2', {}, 'Home Planner is open in another tab'),
    h('p', {}, 'Only one tab can be used at a time, so they don’t save over each other. ', saveFailed ? h('b', {}, 'The latest changes in this tab couldn’t be saved, so save a copy before you carry on.') : 'Everything you did here is saved.'),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: () => location.reload() }, 'Use this tab instead'),
      saveFailed && h('button', { onclick: () => document.getElementById('save').click() }, 'Save a copy…')));
  document.body.append(dlg);
  dlg.showModal();
}

const app = {
  state: load(),
  sel: null,
  tool: 'select',
  snap: 5,
  cutaway: true,
  show3d: 'below', // 3D: 'all' floors, this floor and 'below', or 'this' floor only
  focus: null, // room shown on its own in 3D
  walking: false,
  // the side panel: which tab, which screen of the Project tab, and whether the 3D view's settings are over it
  tab: 'rooms', page: '', viewOpen: false,
  lighting: 'even', // 3D light: 'even', 'sun' (daylight for sunMonth / sunHour) or 'evening'
  sunMonth: new Date().getMonth() + 1,
  sunHour: 14,
  dark: isDark(),
  touch: matchMedia('(pointer: coarse)').matches, // is it being used with fingers? Kept up to date, as some computers have both
};
document.body.classList.toggle('touch', app.touch);
addEventListener('pointerdown', e => {
  app.touch = e.pointerType !== 'mouse';
  document.body.classList.toggle('touch', app.touch);
}, true);
const phone = matchMedia('(max-width: 820px)'), small = matchMedia('(max-width: 600px)'); // as in style.css
app.level = app.state.levels[0].id;

const levelsByHeight = () => [...app.state.levels].sort((a, b) => a.elevation - b.elevation);
app.levelRooms = () => app.state.rooms.filter(r => r.level === app.level);
app.roomsBelow = (level = app.level) => {
  const cur = app.state.levels.find(l => l.id === level);
  const below = levelsByHeight().filter(l => l.elevation < cur.elevation).at(-1);
  return below ? app.state.rooms.filter(r => r.level === below.id) : [];
};

// ---- history (whole-state snapshots; plans are small) ----
let past = [], future = [], last = JSON.stringify(app.state);

app.refresh = () => { plan.draw(); view.refresh(); compare.refresh(); };
app.commit = ({ panel = true } = {}) => {
  const now = JSON.stringify(app.state);
  if (now !== last) {
    past.push(last);
    if (past.length > 300) past.shift();
    future = [];
    last = now;
    showSaved(save(now));
    lookAfter();
  }
  app.refresh();
  if (panel) renderPanel();
};
function travel(from, to) {
  if (!from.length) return;
  to.push(last);
  last = from.pop();
  app.state = JSON.parse(last);
  showSaved(save(last));
  if (!app.state.levels.some(l => l.id === app.level)) app.level = app.state.levels[0].id;
  if (!app.state.rooms.some(r => r.id === app.focus)) app.focus = null;
  if (!selection().room) app.sel = null;
  app.picked = null;
  app.refresh();
  renderPanel();
}
// Back to how things were before a drag that was given up half way.
app.revert = () => {
  app.state = JSON.parse(last);
  app.refresh();
};
// Dragging something that isn't selected moves the plan instead, on a touch screen: say so, once.
app.onDragUnselected = () => {
  try {
    if (localStorage.getItem('home-planner-told-drag')) return;
    localStorage.setItem('home-planner-told-drag', 'yes');
  } catch { return; }
  notify('To move something, tap it first, then drag it.');
};
const undo = () => travel(past, future);
const redo = () => travel(future, past);

// single: choose just that piece even if it's in a group (otherwise a grouped piece picks up its group)
app.select = (sel, { single } = {}) => {
  const grouped = !single && sel?.itemId && app.state.rooms.flatMap(r => r.items).find(i => i.id === sel.itemId)?.group;
  if (grouped) return app.selectGroup(grouped);
  const room = app.state.rooms.find(r => r.id === sel?.roomId);
  if (room && room.level !== app.level) app.level = room.level; // picked in 3D on another floor
  app.sel = sel;
  app.picked = null;
  app.refresh();
  renderPanel();
};

app.setLevel = id => {
  app.level = id;
  app.picked = null;
  if (selection().room?.level !== id) app.sel = null;
  plan.cancel();
  app.refresh();
  renderPanel();
  requestAnimationFrame(() => { plan.fit(); view.frame(); });
};

app.setFocus = id => {
  app.focus = id;
  document.getElementById('focus').hidden = !id;
  document.getElementById('focus-name').textContent = app.state.rooms.find(r => r.id === id)?.name || '';
  if (id) app.sel = { roomId: id };
  keepTab = true; // (chosen from the 3D view's settings, or by double-clicking)
  app.refresh();
  renderPanel();
  requestAnimationFrame(view.frame);
};

let panelWas = false; // on a phone the panel gets out of the way while walking
app.onWalk = on => {
  if (on) panelWas = !document.body.classList.contains('sheet-shut');
  if (phone.matches && panelWas) showSheet(!on);
  const hint = document.getElementById('walk-hint');
  hint.hidden = !on;
  hint.querySelector('.by-mouse').hidden = app.touch;
  hint.querySelector('.by-touch').hidden = !app.touch;
  document.getElementById('walk').textContent = on ? 'Stop walking' : 'Walk around';
};

function saveVersion(name) {
  versions.unshift({ id: uid(), name: name || `Version ${versions.length + 1}`, date: new Date().toISOString(), thumb: view.thumbnail(), state: structuredClone(app.state) });
  storeVersions();
  renderPanel();
}

// Before New / Open… / opening a version replaces the plan, keep it in Saved versions,
// unless it's empty or already saved exactly as it is.
function keepCurrent(what, quiet) {
  const now = JSON.stringify(app.state);
  if (!app.state.rooms.length || versions.some(v => JSON.stringify(v.state) === now)) return;
  saveVersion(`Before ${what}, ${new Date().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`);
  if (!quiet) notify('Your previous plan was kept in Saved versions, so you can go back to it.');
}

// ---- the plans folder (Mac app): keep everything in a folder you choose, e.g. one that syncs ----
const when = () => new Date().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
const mergeById = (a, b) => [...a, ...b.filter(x => !a.some(y => y.id === x.id))];
// 3D models and traced plan images the plan or its saved versions use
const usedModelIds = () => [...new Set([app.state, ...versions.map(v => v.state)].flatMap(s => [
  ...s.rooms.flatMap(r => r.items.map(i => i.modelId)), ...s.levels.map(l => l.trace?.imageId)]).filter(Boolean))];

// Show a plan that arrived from the folder (another Mac), without writing it back.
function applyFromFolder(file, note) {
  folder.adopt(file);
  past.push(last);
  future = [];
  app.state = upgrade(structuredClone(file.plan));
  last = JSON.stringify(app.state);
  try { localStorage.setItem(STORE, last); } catch {}
  if (!app.state.levels.some(l => l.id === app.level)) app.level = app.state.levels[0].id;
  if (!selection().room) app.sel = null;
  app.picked = null;
  app.refresh();
  renderPanel();
  if (note) notify(note);
}

function folderChanged(names) {
  if (names.includes('plan.json')) {
    const f = folder.readPlanFile();
    const how = f && folder.compare(f);
    if (how === 'newer') applyFromFolder(f, `Updated with changes made on ${f.by}.`);
    else if (how === 'conflict') {
      if (JSON.stringify(upgrade(structuredClone(f.plan))) === last) folder.adopt(f); // same plan anyway
      else { // both Macs changed it: theirs opens, this Mac's is kept
        saveVersion(`This Mac’s plan before ${f.by}’s changes, ${when()}`);
        applyFromFolder(f, `${f.by} changed the plan at the same time as this Mac. Their version is open; this Mac’s is in Saved versions.`);
      }
    }
  }
  for (const [name, key, set] of [['versions.json', VERSIONS, v => (versions = v)], ['colours.json', COLOURS, v => (myColours = v)]]) {
    const v = names.includes(name) && folder.readJSON(name);
    if (Array.isArray(v)) {
      set(v);
      try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
      renderPanel();
    }
  }
}

// Move everything into a folder you pick. If it's empty: copy the plan, saved versions, My colours,
// models and images there and check they arrived. If it already has a plan (e.g. from your other
// Mac): open that one, keep this Mac's plan in Saved versions, and merge versions and colours.
// Either way nothing is deleted from this Mac; if anything goes wrong it stays as it was.
async function moveToFolder() {
  for (const id of usedModelIds()) await getModel(id).catch(() => {}); // anything only in the old folder comes here first
  const pick = await folder.chooseFolder();
  if (!pick) return;
  const before = { dir: folder.folderInfo().folder, versions: [...versions], colours: [...myColours] };
  const name = pick.folder.split('/').pop();
  if (!folder.setFolder(pick.folder)) return notify('Couldn’t use that folder.', true);
  try {
    for (const id of await modelIds()) { // models and images first: they're the big ones
      const rec = await getModel(id);
      await copyModelToFolder(id, rec);
      const back = await window.homePlannerApp.readBin(`models/${id}`);
      if (back?.byteLength !== rec.data.byteLength) throw new Error(`${rec.name} didn’t copy properly`);
    }
    if (pick.hasPlan) {
      const f = folder.readPlanFile();
      if (!f) throw new Error('the plan already there couldn’t be read');
      versions = mergeById(folder.readJSON('versions.json') || [], versions);
      myColours = mergeById(folder.readJSON('colours.json') || [], myColours);
      storeColours();
      keepCurrent(`moving to ${name}`, true); // (also stores the merged versions)
      storeVersions();
      applyFromFolder(f, `Now using “${name}”. The plan that was already there is open; this Mac’s is in Saved versions.`);
      projects.update(project, { folder: pick.folder });
    } else {
      if (!folder.writeJSON('versions.json', versions) || !folder.writeJSON('colours.json', myColours) || !folder.writePlan(last)) throw new Error('it couldn’t be written to');
      const f = folder.readPlanFile(); // check it all arrived
      if (JSON.stringify(f?.plan) !== last || folder.readJSON('versions.json')?.length !== versions.length || folder.readJSON('colours.json')?.length !== myColours.length) {
        throw new Error('what arrived there didn’t match');
      }
      folder.adopt(f);
      projects.update(project, { folder: pick.folder });
      notify(`“${project.name}” is now kept in “${name}” and saves there as you work. This Mac keeps a copy too.`);
    }
  } catch (e) {
    folder.setFolder(before.dir);
    versions = before.versions;
    myColours = before.colours;
    storeVersions();
    storeColours();
    notify(`Couldn’t move your plans to “${name}”: ${e.message}. Nothing has changed.`, true);
  }
  renderPanel();
}

async function moveToThisMac() {
  for (const id of usedModelIds()) await getModel(id).catch(() => {}); // fetch any models only the folder has
  folder.setFolder(null);
  projects.update(project, { folder: null });
  showSaved(save(last)); // this Mac's copy is current; make sure (and kept as a project on this Mac)
  storeVersions();
  storeColours();
  notify(`“${project.name}” is kept on this Mac now. The copy in the folder is left as it was.`);
  renderPanel();
}

function storageSection() {
  const dir = folder.folderInfo().folder, short = dir && folder.shortPath(dir);
  return [
    h('p', { class: 'storage-where' }, dir ? ['In ', h('b', { title: dir }, short)] : 'On this Mac'),
    h('div', { class: 'row' },
      h('button', { onclick: moveToFolder }, dir ? 'Choose a different folder…' : 'Choose a folder…'),
      dir && h('button', { onclick: moveToThisMac }, 'Keep on this Mac instead')),
    h('p', { class: 'note' }, dir
      ? 'Everything saves straight to this folder, so a sync app (Google Drive, iCloud Drive, Dropbox) can share it with your other Macs. Changes made on another Mac show up here within a few seconds. Edit on one Mac at a time.'
      : 'To use your plans on more than one Mac, keep them in a folder that syncs, e.g. in Google Drive or iCloud Drive. Everything is moved there and checked, and this Mac keeps its own copy too.'),
  ];
}

function openVersion(v) {
  keepCurrent('opening a version');
  app.state = upgrade(structuredClone(v.state));
  app.level = app.state.levels[0].id;
  app.sel = null;
  app.setFocus(null);
  app.commit(); // undo flips straight back, so two layouts can be compared
  plan.fit();
  view.frame();
}

// ---- tracing over a floor plan image (one per floor; the image itself lives with the models) ----
app.trace = () => app.state.levels.find(l => l.id === app.level)?.trace;
app.onScaleLine = () => {
  renderPanel();
  setTimeout(() => document.querySelector('.scale-ask input')?.focus()); // after the click has moved focus
};

async function loadTrace(file) {
  const id = uid(), data = await file.arrayBuffer();
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([data]));
  try { await img.decode(); } catch { return notify(`Couldn't read ${file.name} as an image.`, true); }
  try { await putModel(id, { name: file.name, data }); } catch { return notify(`Couldn't store ${file.name}: storage is full.`, true); }
  // start it about 12 m across, here on the plan; Set scale fixes the size
  const level = app.state.levels.find(l => l.id === app.level), scale = 1200 / img.naturalWidth;
  level.trace = { imageId: id, x: 0, y: 0, scale, opacity: 0.5 };
  app.sel = null;
  Object.assign(app, { tab: 'project', page: 'trace', viewOpen: false });
  app.commit();
  app.setTool('scale');
  plan.fitTrace(img.naturalWidth * scale, img.naturalHeight * scale);
}

function applyScale(real) {
  const t = app.trace(), { a, b } = app.scaleLine;
  const px = Math.hypot(b[0] - a[0], b[1] - a[1]) / t.scale; // the line's length in image pixels
  if (!(real > 0) || px < 1) return;
  const k = real / px; // keep point a where it is on the plan
  t.x = a[0] - ((a[0] - t.x) / t.scale) * k;
  t.y = a[1] - ((a[1] - t.y) / t.scale) * k;
  t.scale = k;
  app.setTool('select');
  app.commit();
}

function addLevel() {
  const top = levelsByHeight().at(-1);
  const height = Math.max(240, ...app.state.rooms.filter(r => r.level === top.id).map(r => r.height));
  const n = app.state.levels.length;
  const lv = newLevel(uid(), ['First floor', 'Second floor', 'Third floor'][n - 1] || `Floor ${n + 1}`, top.elevation + height + 25);
  app.state.levels.push(lv);
  app.commit();
  app.setLevel(lv.id);
}

function deleteLevel(lv) {
  if (app.state.levels.length < 2) return;
  app.state.levels.splice(app.state.levels.indexOf(lv), 1);
  app.state.rooms = app.state.rooms.filter(r => r.level !== lv.id);
  app.commit(); // undo brings it back
  app.setLevel(levelsByHeight()[0].id);
}

let roomTool = 'rect'; // how the Room tool draws: 'rect', or 'draw' for corner by corner
app.setTool = tool => {
  if (tool !== 'select') compare.end(); // drawing needs the plan
  if (tool !== 'select' && main.className === 'only-3d') setView(phone.matches ? 'plan' : 'split');
  if (tool !== 'scale') app.scaleLine = null;
  if (tool !== 'place') app.placing = null;
  const letGo = tool !== 'select' && !!app.picked; // what's added next is what's selected
  if (letGo) app.picked = null;
  if (tool === 'rect' || tool === 'draw') roomTool = tool;
  app.tool = tool;
  plan.cancel();
  const shown = tool === 'rect' || tool === 'draw' ? 'room' : tool;
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === shown)));
  document.getElementById('roomshape').hidden = shown !== 'room';
  document.querySelectorAll('[data-shape]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.shape === tool)));
  if (letGo || app.tab === 'furnish' || app.page === 'trace') renderPanel();
  showStart();
};

// ---- edits ----
app.addRoom = points => {
  const room = newRoom(points.map(p => [...p]), `Room ${app.state.rooms.length + 1}`);
  room.level = app.level;
  app.state.rooms.push(room);
  app.setTool('select');
  app.sel = { roomId: room.id };
  if (app.tab === 'project' && app.page === 'trace') keepTab = true; // on to the next room
  app.commit();
};

app.addOpening = (room, i, type, u) => {
  const len = wallInfo(room.points)[i].len;
  const op = type === 'door'
    ? { id: uid(), type, width: 83, height: 198, sill: 0 }
    : { id: uid(), type, width: 120, height: 120, sill: 90 };
  op.offset = Math.round(Math.max(0, Math.min(len - op.width, (u ?? len / 2) - op.width / 2)));
  room.walls[i].openings.push(op);
  app.setTool('select');
  app.sel = { roomId: room.id, wall: i, opId: op.id };
  app.commit();
};

// A note on this floor's plan at `at`, with an arrow to `to` if given; opens it to type in.
app.addNote = (at, to) => {
  const level = app.state.levels.find(l => l.id === app.level), note = { id: uid(), x: Math.round(at[0]), y: Math.round(at[1]), text: '' };
  if (to) note.to = to.map(Math.round);
  (level.notes ??= []).push(note);
  app.setTool('select');
  app.sel = { noteId: note.id };
  app.commit();
  setTimeout(() => document.querySelector('#panel textarea')?.focus());
};

function notePanel(note) {
  const level = app.state.levels.find(l => l.notes?.includes(note));
  return [
    backTo('All rooms', () => app.select(null)),
    h('h2', {}, 'Note'),
    h('div', { style: 'height:10px' }),
    h('textarea', { rows: 4, value: note.text, placeholder: 'e.g. Move this socket 30 cm left', oninput: e => { note.text = e.target.value; app.refresh(); }, onchange: () => app.commit({ panel: false }) }),
    checkField('Arrow pointing at something', !!note.to, v => (note.to = v ? [note.x, note.y + 120] : undefined)),
    h('p', { class: 'note' }, 'Drag the note to move it', note.to ? ', and the round handle to point the arrow' : '', '. Notes print with both plan exports.'),
    h('h3', {}, ''),
    h('button', { class: 'danger', onclick: () => { level.notes.splice(level.notes.indexOf(note), 1); app.select(null); app.commit(); } }, 'Delete note'),
  ];
}

// Insert a corner at distance u along wall i, splitting it in two.
app.splitWall = (room, i, u) => {
  const w = wallInfo(room.points)[i], wall = room.walls[i];
  const copy = structuredClone(wall);
  wall.openings = wall.openings.filter(o => o.offset + o.width / 2 <= u);
  copy.openings = copy.openings.filter(o => o.offset + o.width / 2 > u).map(o => ({ ...o, offset: Math.max(0, o.offset - u) }));
  room.points.splice(i + 1, 0, [w.a[0] + w.d[0] * u, w.a[1] + w.d[1] * u].map(v => Math.round(v * 10) / 10));
  room.walls.splice(i + 1, 0, copy);
  app.sel = { roomId: room.id, vertex: i + 1 };
  app.commit();
};

// at: where it's been placed ({ x, y, rot }); without it, the middle of the room.
app.addItem = (room, def, at) => {
  const c = interiorPoint(room.points);
  const it = { id: uid(), type: def.type, name: def.label, x: Math.round(c[0]), y: Math.round(c[1]), w: def.w, d: def.d, h: def.h, rot: 0, elev: def.elev || 0, colour: def.colour };
  if (def.roof) coverFloor(it);
  if (def.ceiling) it.elev = room.height - def.h; // hangs from the ceiling
  if (def.modelId) Object.assign(it, { modelId: def.modelId, native: [def.w, def.d, def.h] });
  if (at) Object.assign(it, { x: at.x, y: at.y, rot: at.rot });
  else if (def.wall) { // sockets and switches: on the room's longest wall, in the middle (settle turns it to face in)
    const w = wallInfo(room.points).reduce((a, b) => (b.len > a.len ? b : a));
    [it.x, it.y] = [0, 1].map(k => Math.round(w.a[k] + w.d[k] * (w.len / 2) + w.n[k] * (it.d / 2 + 1)));
  }
  if (!def.roof && !at) [it.x, it.y] = plan.settle(it); // don't start out through a wall
  room.items.push(it);
  if (stand(it, app.levelRooms()) && !def.roof && !at) [it.x, it.y] = plan.settle(it); // (higher up, it may meet a rail or clear one)
  if (app.tool === 'place') app.setTool('select');
  app.picked = null;
  app.sel = { roomId: room.id, itemId: it.id };
  if (app.tab === 'furnish') { keepTab = true; justAdded = it.id; } // so more can be added
  app.commit();
};
// Chosen in the Furnish tab: the next click on the plan puts it there (Enter puts it in the middle of the
// room that's selected). A roof goes straight on.
let justAdded = null;
app.place = def => {
  const room = selection().room || app.state.rooms.find(r => r.id === app.focus) || app.levelRooms()[0];
  if (!room) return notify('Add a room to this floor first, then there’s somewhere to put it.');
  if (def.roof) return app.addItem(room, def);
  justAdded = null;
  app.placing = def;
  app.setTool('place');
};
const placeInRoom = () => app.addItem(selection().room || app.levelRooms()[0], app.placing);

// Size a new roof over every room on this floor, with a 30 cm overhang, sitting on the tallest wall.
function coverFloor(it) {
  const rooms = app.levelRooms(), pts = rooms.flatMap(roomOuter), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs) - 30, Math.max(...xs) + 30, Math.min(...ys) - 30, Math.max(...ys) + 30];
  Object.assign(it, { x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2), w: Math.round(x1 - x0), d: Math.round(y1 - y0) });
  if (it.d > it.w) Object.assign(it, { rot: 90, w: it.d, d: it.w }); // ridge along the long side
  if (it.type !== 'flatroof') it.h = Math.round((it.d / 2) * Math.tan((35 * Math.PI) / 180)); // 35° pitch
  it.elev = Math.max(...rooms.map(r => r.height));
  Object.assign(app, { showRoof: true, cutaway: false });
}

function duplicateItem(room, it) {
  const copy = { ...it, id: uid(), x: it.x + 20, y: it.y + 20, got: undefined }; // (another one to buy)
  room.items.push(copy);
  app.sel = { roomId: room.id, itemId: copy.id };
  app.commit();
}

// ---- several pieces of furniture at once ----
// app.picked: Set of item ids when two or more are selected (app.sel is then null).
app.pickedItems = () => app.state.rooms.flatMap(room => room.items.filter(it => app.picked?.has(it.id)).map(it => ({ room, it })));
app.setPicked = list => {
  if (list.length === 1) return app.select({ roomId: list[0].room.id, itemId: list[0].it.id }, { single: true });
  app.sel = null;
  app.picked = list.length ? new Set(list.map(({ it }) => it.id)) : null;
  app.refresh();
  renderPanel();
};
app.togglePick = (room, it) => {
  const list = app.picked ? app.pickedItems() : [];
  const { item, room: r } = selection();
  if (item && !app.picked) list.push({ room: r, it: item });
  const with_ = it.group ? groupMembers(it.group) : [{ room, it }]; // a group comes and goes as a whole
  if (list.some(p => p.it === it)) app.setPicked(list.filter(p => !with_.some(w => w.it === p.it)));
  else app.setPicked([...list, ...with_.filter(w => !list.some(p => p.it === w.it))]);
};

// ---- groups: pieces that select, move, rotate, copy and delete together (it.group = group id) ----
const groupMembers = id => app.state.rooms.flatMap(room => room.items.filter(it => it.group === id).map(it => ({ room, it })));
app.selectGroup = id => app.setPicked(groupMembers(id));
function groupPicked() {
  const id = uid();
  for (const { it } of app.pickedItems()) it.group = id;
  app.commit();
}
function ungroupPicked() {
  for (const { it } of app.pickedItems()) delete it.group;
  app.commit();
}
// The selection as one group, if it's exactly the members of one.
function pickedGroup() {
  const list = app.pickedItems(), id = list[0]?.it.group;
  return id && list.every(p => p.it.group === id) && groupMembers(id).length === list.length ? id : null;
}
// Turn the selection about its middle, in 90° steps (clockwise on the plan for k > 0).
function rotatePicked(k) {
  const list = selectedItems(), pts = list.flatMap(({ it }) => itemCorners(it));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const r = (k * Math.PI) / 180, cos = Math.round(Math.cos(r)), sin = Math.round(Math.sin(r));
  for (const { it } of list) {
    const dx = it.x - c[0], dy = it.y - c[1];
    [it.x, it.y] = [Math.round((c[0] + dx * cos - dy * sin) * 10) / 10, Math.round((c[1] + dx * sin + dy * cos) * 10) / 10];
    it.rot = (((it.rot + k) % 360) + 360) % 360;
  }
  app.commit();
}
const selectedItems = () => {
  if (app.picked) return app.pickedItems();
  const { room, item } = selection();
  return item ? [{ room, it: item }] : [];
};

// Copy / paste: pasted pieces land 30 cm on from the originals, in whichever room on this floor
// they fall in (so they can go to another floor too).
let clipboard = [], pastes = 0;
function copyItems(cut) {
  const list = selectedItems();
  if (!list.length) return;
  clipboard = list.map(({ it }) => structuredClone(it));
  pastes = 0;
  if (cut) {
    for (const { room, it } of list) room.items.splice(room.items.indexOf(it), 1);
    app.select(null);
    app.commit();
  }
}
function pasteItems() {
  const rooms = app.levelRooms();
  if (!clipboard.length) return;
  if (!rooms.length) return notify('Add a room to this floor first.', true);
  const shift = 30 * ++pastes, added = [], groups = new Map(); // copies of a group make a new group
  for (const src of clipboard) {
    const it = { ...structuredClone(src), id: uid(), x: src.x + shift, y: src.y + shift, got: undefined };
    if (it.group) it.group = groups.get(src.group) || groups.set(src.group, uid()).get(src.group);
    const room = rooms.find(r => pointInPolygon([it.x, it.y], r.points)) || selection().room || rooms[0];
    room.items.push(it);
    added.push({ room, it });
  }
  app.setPicked(added);
  app.commit();
}

// Line up / space out the selection, by each piece's footprint.
function arrange(how) {
  const list = selectedItems().map(p => {
    const c = itemCorners(p.it), xs = c.map(q => q[0]), ys = c.map(q => q[1]);
    return { ...p, lo: [Math.min(...xs), Math.min(...ys)], hi: [Math.max(...xs), Math.max(...ys)] };
  });
  const k = how.axis, mid = p => (p.lo[k] + p.hi[k]) / 2;
  if (how.distribute) {
    if (list.length < 3) return;
    list.sort((a, b) => mid(a) - mid(b));
    const first = mid(list[0]), step = (mid(list.at(-1)) - first) / (list.length - 1);
    list.forEach((p, i) => (p.it[k ? 'y' : 'x'] += first + i * step - mid(p)));
  } else {
    const target = how.to === 'lo' ? Math.min(...list.map(p => p.lo[k])) : how.to === 'hi' ? Math.max(...list.map(p => p.hi[k]))
      : list.reduce((s, p) => s + mid(p), 0) / list.length;
    for (const p of list) p.it[k ? 'y' : 'x'] += target - (how.to === 'lo' ? p.lo[k] : how.to === 'hi' ? p.hi[k] : mid(p));
  }
  app.commit();
}

function multiPanel() {
  const list = app.pickedItems(), btn = (label, how, title) => h('button', { title, onclick: () => arrange(how) }, label), group = pickedGroup();
  return [
    backTo('All rooms', () => app.select(null)),
    h('h2', { style: 'margin-bottom:12px' }, group ? `Group of ${list.length} pieces` : `${list.length} pieces selected`),
    h('div', { class: 'row' },
      group ? h('button', { onclick: ungroupPicked, title: 'Let these be selected and moved separately again' }, 'Ungroup')
        : h('button', { onclick: groupPicked, title: 'Keep these together: clicking any of them selects them all' }, 'Group'),
      h('button', { onclick: () => rotatePicked(-90), title: 'Turn them all 90° anticlockwise, about their middle' }, '⟲ 90°'),
      h('button', { onclick: () => rotatePicked(90), title: 'Turn them all 90° clockwise, about their middle' }, '⟳ 90°')),
    group && h('p', { class: 'note' }, 'Clicking any piece selects the whole group. To change one piece, click its name below.'),
    h('div', { class: 'list', style: 'margin-top:8px' }, list.map(({ room, it }) => h('button', { onclick: () => app.select({ roomId: room.id, itemId: it.id }, { single: true }) }, it.name, h('span', {}, room.name)))),
    fold('Line up'),
    h('div', { class: 'row' }, btn('Left', { axis: 0, to: 'lo' }), btn('Centre', { axis: 0, to: 'mid' }, 'Centres in a vertical line'), btn('Right', { axis: 0, to: 'hi' })),
    h('div', { class: 'row', style: 'margin-top:4px' }, btn('Top', { axis: 1, to: 'lo' }), btn('Middle', { axis: 1, to: 'mid' }, 'Centres in a horizontal line'), btn('Bottom', { axis: 1, to: 'hi' })),
    list.length > 2 && fold('Space out evenly'),
    list.length > 2 && h('div', { class: 'row' }, btn('Across', { axis: 0, distribute: true }), btn('Down', { axis: 1, distribute: true })),
    h('h3', {}, ''), // end of the sections: the rest always shows
    app.touch ? h('p', { class: 'note' }, 'Drag any of them to move them all. Press and hold a piece to add it or take it out.') : h('p', { class: 'note' }, 'Drag any of them to move them all. Arrow keys nudge. ', h('kbd', {}, keyName('⌘C')), ' / ', h('kbd', {}, keyName('⌘V')), ' copy and paste (also onto another floor), ', h('kbd', {}, keyName('⌘D')), ' duplicates, ', h('kbd', {}, keyName('⌫')), ' deletes.'),
    h('div', { class: 'row' },
      h('button', { onclick: () => { copyItems(); pasteItems(); } }, 'Duplicate'),
      h('button', { class: 'danger', onclick: deleteSelection }, 'Delete')),
  ];
}

function deleteVertex(room, i) {
  const n = room.points.length;
  if (n <= 3) return;
  const prev = (i - 1 + n) % n, shift = wallInfo(room.points)[prev].len;
  room.walls[prev].openings.push(...room.walls[i].openings.map(o => ({ ...o, offset: o.offset + shift })));
  room.points.splice(i, 1);
  room.walls.splice(i, 1);
  app.sel = { roomId: room.id };
  app.commit();
}

// Give every wall in the room one wall's look: its paint or wallpaper, panelling or tiles, dado (height,
// rail and what's below it) and skirting. Doors and windows stay where they are. Undo puts it back.
function copyLook(room, from) {
  const look = { paint: from.paint, finish: from.finish, dado: from.dado, skirting: from.skirting };
  for (const w of room.walls) if (w !== from) Object.assign(w, structuredClone(look));
  app.commit();
  notify(`Every wall in ${room.name} now looks like wall ${room.walls.indexOf(from) + 1}. Undo (${keyName('⌘Z')}) puts them back.`);
}
function copyLookRow(room) {
  const pick = h('select', {}, room.walls.map((w, k) => h('option', { value: k }, `Wall ${k + 1}`)));
  return h('div', { class: 'row copy-look' }, 'Make every wall look like', pick,
    h('button', { title: 'Paint or wallpaper, dado and rail, and skirting', onclick: () => copyLook(room, room.walls[+pick.value]) }, 'Copy'));
}

// Change wall i's length by sliding the next wall along (keeps rectangles square).
function setWallLength(room, i, len) {
  const w = wallInfo(room.points)[i], k = len - w.len, n = room.points.length;
  for (const j of [(i + 1) % n, (i + 2) % n]) {
    const p = room.points[j];
    room.points[j] = [p[0] + w.d[0] * k, p[1] + w.d[1] * k].map(v => Math.round(v * 10) / 10);
  }
}

// Turn wall i about its start corner to the given angle (degrees anticlockwise from east).
function setWallAngle(room, i, angle) {
  const w = wallInfo(room.points)[i], r = (angle * Math.PI) / 180;
  room.points[(i + 1) % room.points.length] = [w.a[0] + Math.cos(r) * w.len, w.a[1] - Math.sin(r) * w.len].map(v => Math.round(v * 10) / 10);
}
const wallAngle = w => Math.round(((Math.atan2(-w.d[1], w.d[0]) * 180) / Math.PI + 360) % 360);

function deleteSelection() {
  const { note } = selection();
  if (note) {
    const level = app.state.levels.find(l => l.notes?.includes(note));
    level.notes.splice(level.notes.indexOf(note), 1);
    app.select(null);
    return app.commit();
  }
  if (app.picked) {
    for (const { room, it } of app.pickedItems()) room.items.splice(room.items.indexOf(it), 1);
    app.select(null);
    return app.commit();
  }
  const { room, wall, op, item } = selection();
  if (item) {
    room.items.splice(room.items.indexOf(item), 1);
    app.sel = { roomId: room.id };
    app.commit();
  } else if (op) {
    wall.openings.splice(wall.openings.indexOf(op), 1);
    app.sel = { roomId: room.id, wall: app.sel.wall };
    app.commit();
  } else if (room && app.sel.vertex != null) deleteVertex(room, app.sel.vertex);
  else if (room && app.sel.wall == null) {
    app.state.rooms.splice(app.state.rooms.indexOf(room), 1);
    app.sel = null;
    app.commit();
  }
}

function selection() {
  const room = app.state.rooms.find(r => r.id === app.sel?.roomId);
  const wall = room?.walls[app.sel.wall];
  const op = wall?.openings.find(o => o.id === app.sel.opId);
  const item = room?.items.find(i => i.id === app.sel.itemId);
  const note = app.sel?.noteId && app.state.levels.flatMap(l => l.notes || []).find(n => n.id === app.sel.noteId);
  return { room, wall, op, item, note };
}

// ---- panel ----
function numField(label, value, set, { min = 1, max = 5000, unit = 'cm' } = {}) {
  const el = h('input', { type: 'number', value: Math.round(value), min, max });
  el.oninput = () => {
    const v = +el.value;
    if (el.value !== '' && v >= min && v <= max) { set(v); app.refresh(); }
  };
  el.onchange = () => app.commit({ panel: false });
  return field(label, el, unit);
}

function checkField(label, value, set) {
  return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: value, onchange: e => { set(e.target.checked); app.commit(); } }), label);
}

function selectField(label, value, options, set) {
  const el = h('select', { onchange: () => { set(el.value); app.commit(); } }, options.map(([v, t]) => h('option', { value: v }, t)));
  el.value = value;
  return field(label, el);
}

function usedColours() {
  const s = new Set();
  for (const r of app.state.rooms) {
    s.add(r.floor.colour);
    for (const w of r.walls) [w.paint, w.dado.on && w.dado.below, w.dado.on && w.dado.rail, w.skirting.on && w.skirting.colour].forEach(c => c && s.add(c));
  }
  return [...s].map(c => [[...myColourPairs(), ...PAINTS, ...FLOORS].find(p => p[1] === c)?.[0] || c, c]);
}

// '#rrggbb' from whatever the eyedropper gives back ('#rrggbb' or 'rgb(r, g, b)').
function toHex(c) {
  const m = c.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return (m ? '#' + m.slice(1, 4).map(v => (+v).toString(16).padStart(2, '0')).join('') : c).toLowerCase();
}

// The colours to choose from as big named swatches, then ways to get any other. set(colour) is called as it
// changes; final says it's settled.
function colourPicker(value, set, presets) {
  const picker = h('input', { type: 'color', value, 'aria-label': 'Any colour' });
  const hex = h('input', { type: 'text', class: 'hex', value, maxLength: 7, spellcheck: false, 'aria-label': 'Colour code' });
  // eyedropper: any colour on screen, e.g. a swatch on a paint brand's website (Chrome and the Mac app)
  const dropper = 'EyeDropper' in window && h('button', {
    class: 'mini', title: 'Pick a colour from anywhere on your screen, e.g. a paint brand’s website',
    onclick: async () => {
      try { apply(toHex((await new EyeDropper().open()).sRGBHex), true); } catch {} // cancelled
    },
  }, 'Pick from screen');
  // save the current colour to My colours, with a name
  const saveRow = h('div', { class: 'row save-colour', hidden: true });
  const saveName = h('input', { type: 'text', placeholder: 'Name, e.g. F&B Hague Blue', onkeydown: e => { if (e.key === 'Enter') saveColour(); } });
  function saveColour() {
    const n = saveName.value.trim();
    if (!n) return saveName.focus();
    myColours.push({ id: uid(), name: n, hex: picker.value });
    storeColours();
    renderPanel();
  }
  saveRow.append(saveName, h('button', { class: 'mini', onclick: saveColour }, 'Save'), h('button', { class: 'mini', onclick: () => (saveRow.hidden = true) }, 'Cancel'));
  const saveButton = h('button', { class: 'mini', title: 'Keep this colour, with a name, to use in any plan', onclick: () => {
    saveRow.hidden = false;
    saveName.value = '';
    saveName.focus();
  } }, 'Save to My colours');
  function apply(c, final) {
    picker.value = hex.value = c;
    set(c, final);
  }
  picker.oninput = () => apply(picker.value, false);
  picker.onchange = () => apply(picker.value, true);
  hex.onchange = () => {
    const v = hex.value.trim().replace(/^#?/, '#').toLowerCase();
    /^#[0-9a-f]{6}$/.test(v) ? apply(v, true) : (hex.value = picker.value);
  };
  const mine = myColourPairs();
  const used = usedColours().filter(([, c]) => !presets.some(p => p[1] === c) && !mine.some(p => p[1] === c));
  const group = (title, list) => list.length > 0 && [title && h('div', { class: 'swatches-label' }, title), h('div', { class: 'swatches' }, list.map(p => swatch(p, value, c => apply(c, true))))];
  return [
    group('', presets), group('My colours', mine), group('Used in this plan', used),
    h('div', { class: 'swatches-label' }, 'Any other colour'),
    h('div', { class: 'row' }, picker, hex),
    h('div', { class: 'row colour-tools' }, dropper, saveButton),
    saveRow,
  ].flat(Infinity).filter(Boolean);
}
const swatch = ([name, c], value, pick) => h('button', { class: 'swatch' + (c === value ? ' on' : ''), title: name, 'aria-pressed': String(c === value), onclick: () => pick(c) }, h('i', { style: `background:${c}` }), name);

// A colour setting: one line until it's opened, with the colour and its name.
function colourField(label, value, set, presets = PAINTS) {
  const nameOf = c => colourName(c, presets);
  const chip = h('i', { class: 'chip', style: `background:${value}` }), name = h('span', {}, nameOf(value));
  // which one's open survives the panel being redrawn (e.g. after picking a swatch)
  const key = `${JSON.stringify(app.sel)}#${colourCount++}`;
  const inside = h('div', { class: 'inside' }), change = h('span', { class: 'change' }, 'Change');
  const fill = () => inside.firstChild || inside.append(...colourPicker(value, (c, final) => {
    name.textContent = nameOf(c);
    chip.style.background = c;
    set(c);
    final ? app.commit() : app.refresh();
  }, presets));
  const box = h('details', { class: 'colour-field', open: openColour === key, ontoggle: () => {
    change.textContent = box.open ? 'Close' : 'Change';
    if (box.open) {
      fill();
      openColour = key;
      document.querySelectorAll('#panel details.colour-field[open]').forEach(d => d !== box && (d.open = false)); // one at a time
    } else if (openColour === key) openColour = null;
  } }, h('summary', {}, chip, h('span', { class: 'two-line' }, label ? [h('small', {}, label), name] : name), change), inside);
  if (box.open) fill();
  return box;
}
let openColour = null, colourCount = 0;

// ---- panel sections: each heading folds away; which are open is remembered (per title) ----
const SECTIONS = 'home-planner-sections';
const OPEN_BY_DEFAULT = ['Wall', 'Above the dado', 'Line up', 'Size and place'];
let openSections;
try { openSections = JSON.parse(localStorage.getItem(SECTIONS)); } catch {}
openSections ??= Object.fromEntries(OPEN_BY_DEFAULT.map(t => [t, true]));
// Turn a flat panel (fold() headings followed by their fields) into folding sections. Anything before
// the first heading stays visible; an empty heading is just a gap.
const fold = title => h('h3', { class: 'fold' }, title);
function foldSections(nodes) {
  const out = [];
  let body = null;
  for (const n of nodes) {
    if (n.tagName === 'H3' && n.classList.contains('fold')) {
      const key = n.textContent;
      const d = h('details', { class: 'section', open: !!openSections[key], ontoggle: () => {
        openSections[key] = d.open;
        try { localStorage.setItem(SECTIONS, JSON.stringify(openSections)); } catch {}
      } }, h('summary', {}, n.textContent));
      body = h('div', { class: 'section-body' });
      d.append(body);
      out.push(d);
    } else if (n.tagName === 'H3' && !n.textContent) {
      body = null;
      out.push(h('div', { class: 'section-gap' }));
    } else (body ? body.append(n) : out.push(n));
  }
  return out;
}

function pickFile(then) {
  const input = h('input', { type: 'file', accept: '.json,application/json' });
  input.onchange = async () => {
    try {
      const s = JSON.parse(await input.files[0].text());
      if (!Array.isArray(s.rooms)) throw new Error('not a plan');
      for (const [id, m] of Object.entries(s.models || {})) await putModel(id, { name: m.name, data: await fromDataUrl(m.data) });
      delete s.models;
      then(withColours(s), input.files[0].name.replace(/\.json$/i, ''));
    } catch (e) {
      notify(`Couldn't open that file: ${e.message}`, true);
    }
  };
  input.click();
}

// A plans folder, as "Where plans are saved" keeps one (e.g. a synced copy, or a backup of it):
// plan.json, versions.json, colours.json and models/. Only read, never written to; it arrives in the
// same shape as a saved file.
function pickFolder(then) {
  const input = h('input', { type: 'file', webkitdirectory: true });
  input.onchange = async () => {
    try {
      const files = new Map([...input.files].map(f => [f.webkitRelativePath.split('/').slice(1).join('/'), f])); // paths inside the folder
      const json = async name => (files.has(name) ? JSON.parse(await files.get(name).text()) : null);
      const s = (await json('plan.json'))?.plan;
      if (!Array.isArray(s?.rooms)) throw new Error('there’s no plan in it. Choose the folder that has plan.json in it (with versions.json and models).');
      for (const [path, f] of files) { // 3D models and traced plan images
        const id = path.match(/^models\/([\w-]+)$/)?.[1];
        if (id) await putModel(id, { name: (await json(`models/${id}.json`))?.name || 'model', data: await f.arrayBuffer() });
      }
      s.versions = (await json('versions.json')) || [];
      s.colours = (await json('colours.json')) || [];
      then(withColours(s), projects.nameOf(input.files[0].webkitRelativePath.split('/')[0]));
    } catch (e) {
      notify(`Couldn't open that folder: ${e.message}`, true);
    }
  };
  input.click();
}

// My colours that came with a plan join this computer's; the plan itself, brought up to date.
function withColours(s) {
  const newColours = (s.colours || []).filter(c => !myColours.some(x => x.hex === c.hex && x.name === c.name));
  if (newColours.length) { myColours.push(...newColours); storeColours(); }
  delete s.colours;
  return upgrade(s);
}

// Add another plan's rooms (fresh ids) to the right of this one.
function importRooms(s) {
  delete s.versions;
  const xs = app.levelRooms().flatMap(r => roomOuter(r).map(p => p[0]));
  const left = Math.min(...s.rooms.flatMap(r => r.points.map(p => p[0])));
  const dx = xs.length ? Math.ceil(Math.max(...xs) / 50) * 50 + 100 - left : 0;
  for (const r of s.rooms) {
    r.id = uid();
    r.level = app.level;
    r.points = r.points.map(([x, y]) => [x + dx, y]);
    for (const it of r.items) { it.id = uid(); it.x += dx; }
    for (const w of r.walls) for (const o of w.openings) o.id = uid();
    app.state.rooms.push(r);
  }
  app.sel = null;
  app.commit();
  plan.fit();
  view.frame();
}

const link = (text, sel) => h('a', { href: '#', onclick: e => { e.preventDefault(); app.select(sel); } }, text);
const roomArea = r => `${(Math.abs(area(r.points)) / 10000).toFixed(1)} m²`;

function myColoursSection() {
  if (!myColours.length) return h('p', { class: 'sub' }, 'Keep colours you like, with their names, to use in any plan. Open any colour and choose “Save to My colours”. “Pick from screen” copies a colour from anywhere, such as a paint brand’s website.');
  return [h('p', { class: 'sub' }, 'These show under every colour setting, in all your projects.'), h('div', { class: 'list', style: 'margin-top:12px' }, myColours.map(c => h('div', { class: 'my-colour' },
    h('i', { style: `background:${c.hex}` }),
    h('input', { type: 'text', value: c.name, title: c.hex, 'aria-label': 'Colour name', onchange: e => { c.name = e.target.value.trim() || c.name; storeColours(); renderPanel(); } }),
    h('button', { class: 'plain danger square', style: 'width:32px', title: 'Remove from My colours (anything already painted keeps its colour)', 'aria-label': `Remove ${c.name}`, onclick: () => { myColours = myColours.filter(x => x !== c); storeColours(); renderPanel(); } }, '✕'))))];
}

// ---- Rooms tab ----
const levelNow = () => app.state.levels.find(l => l.id === app.level);
const newSize = { w: 400, d: 350 }; // for a room added by typing its size
function roomsPanel() {
  const rooms = app.levelRooms(), num = k => h('input', { type: 'number', value: newSize[k], min: 50, 'aria-label': k === 'w' ? 'Width' : 'Depth', style: 'width:72px', oninput: e => (newSize[k] = +e.target.value) });
  const add = () => {
    const { w, d } = newSize, xs = rooms.flatMap(r => roomOuter(r).map(p => p[0])), x = xs.length ? Math.ceil(Math.max(...xs) / 50) * 50 + 50 : 0;
    if (!(w >= 50 && d >= 50)) return;
    app.addRoom([[x, 0], [x + w, 0], [x + w, d], [x, d]]);
    plan.fit();
  };
  return [
    h('h2', { style: 'margin-bottom:8px' }, levelNow().name),
    !rooms.length && h('p', { class: 'sub' }, app.roomsBelow().length ? 'No rooms on this floor yet. The floor below shows as dashed lines, to draw over.' : 'No rooms yet. Draw the first one on the plan.'),
    h('div', { class: 'lines' }, rooms.map(r => h('button', { onclick: () => app.select({ roomId: r.id }) },
      h('span', { class: 'room-chip' }, h('i', { style: `background:${r.walls[0].paint}` }), h('i', { style: `background:${r.floor.colour}` })), h('span', { class: 'grow' }, r.name), h('span', {}, roomArea(r))))),
    h('button', { class: 'wide', style: 'margin-top:12px', onclick: () => app.setTool(roomTool) }, 'Add a room'),
    fold('Add a room by its size'),
    h('div', { class: 'row' }, num('w'), 'by', num('d'), 'cm', h('button', { onclick: add }, 'Add')),
  ];
}

// Eight colours to start from: this room's, ones you've kept, then a spread of paints.
const FIRST_PAINTS = ['Chalk', 'Sage', 'Forest', 'Powder Blue', 'Denim', 'Plaster Pink', 'Terracotta', 'Ochre'].map(n => PAINTS.find(p => p[0] === n));
let morePaints = null; // the room whose full choice of colours is showing
function wallColours(room) {
  const paint = room.walls[0].paint, same = room.walls.every(w => w.paint === paint), value = same ? paint : null;
  const all = c => room.walls.forEach(w => (w.paint = c)), more = morePaints === room.id;
  const list = [...myColourPairs().slice(0, 4), ...FIRST_PAINTS].filter((p, i, a) => a.findIndex(q => q[1] === p[1]) === i).slice(0, 8);
  if (value && !list.some(p => p[1] === value)) list[7] = [colourName(value), value];
  return [
    h('div', { class: 'head baseline' }, h('h3', {}, 'Wall colour'), h('span', { class: 'sub' }, same ? colourName(paint) : 'Different on each wall')),
    more ? colourPicker(value || paint, (c, final) => { all(c); final ? app.commit() : app.refresh(); }, PAINTS)
      : h('div', { class: 'swatches' }, list.map(p => swatch(p, value, c => { all(c); app.commit(); }))),
    room.walls.some(w => w.finish) && h('p', { class: 'note' }, 'Where a wall has wallpaper, panelling or tiles, this is its background colour.'),
    h('div', { class: 'row even', style: 'margin-top:12px' },
      h('button', { 'aria-expanded': String(more), onclick: () => { morePaints = more ? null : room.id; renderPanel(); } }, more ? 'Fewer colours' : 'More colours'),
      h('button', { title: 'Or click any wall, on the plan or in 3D', onclick: () => app.select({ roomId: room.id, wall: 0 }) }, 'Just one wall')),
  ];
}

let changingFloor = null; // the room whose floor is being changed
function floorCard(room) {
  const open = changingFloor === room.id, { floor } = room;
  return [
    h('h3', {}, 'Floor'),
    h('details', { class: 'colour-field', open, ontoggle: e => { if (e.target.open !== (changingFloor === room.id)) { changingFloor = e.target.open ? room.id : null; renderPanel(); } } },
      h('summary', {}, h('i', { class: 'chip', style: `background:${floor.colour}` }), h('span', { class: 'two-line' }, FLOOR_NAMES[floor.material], h('small', {}, colourName(floor.colour, FLOORS))), h('span', { class: 'change' }, open ? 'Close' : 'Change')),
      open && h('div', { class: 'inside' }, selectField('Finish', floor.material, Object.entries(FLOOR_NAMES), v => (floor.material = v)),
        colourPicker(floor.colour, (c, final) => { floor.colour = c; final ? app.commit() : app.refresh(); }, FLOORS))),
  ];
}

function roomPanel(room) {
  const ws = wallInfo(room.points), xs = room.points.map(p => p[0]), ys = room.points.map(p => p[1]), size = a => ((Math.max(...a) - Math.min(...a)) / 100).toFixed(2);
  return [
    backTo('All rooms', () => app.select(null)),
    h('input', { type: 'text', class: 'title-input', value: room.name, 'aria-label': 'Room name', title: 'Rename', oninput: e => { room.name = e.target.value; app.refresh(); }, onchange: () => app.commit() }),
    h('p', { class: 'sub', style: 'margin-top:2px' }, `${roomArea(room)}, ${size(xs)} × ${size(ys)} m${room.points.length > 4 ? ' at its widest' : ''}`),
    wallColours(room),
    floorCard(room),
    h('div', { class: 'head' }, h('h3', { style: 'margin-bottom:4px' }, 'Furniture'), h('button', { class: 'link', style: 'margin:20px -8px 0 0', onclick: goFurnish }, 'Add furniture')),
    room.items.length ? h('div', { class: 'lines' }, room.items.map(it => h('button', { onclick: () => app.select({ roomId: room.id, itemId: it.id }) }, BY_TYPE[it.type] ? pictureOf(pictured(it)) : h('i', { style: 'width:52px' }), h('span', { class: 'grow' }, it.name), h('span', { class: 'note' }, `${Math.round(it.w)} × ${Math.round(it.d)}`))))
      : h('p', { class: 'sub', style: 'margin-top:0' }, 'Nothing in here yet.'),
    h('div', { style: 'height:4px' }),
    fold('Walls'),
    numField('Ceiling height', room.height, v => (room.height = v), { min: 150, max: 600 }),
    h('div', { class: 'lines' }, ws.map((w, i) => h('button', { onclick: () => app.select({ roomId: room.id, wall: i }) },
      h('i', { style: `width:28px;height:28px;border-radius:4px;box-shadow:inset 0 0 0 1px var(--ring);background:${room.walls[i].paint}` }), h('span', { class: 'grow' }, `Wall ${i + 1}`), h('span', {}, `${Math.round(w.len)} cm`)))),
    room.walls.length > 1 && copyLookRow(room),
    h('button', { class: 'wide', style: 'margin-top:8px', onclick: () => showElevation(room, 0), title: 'Each wall drawn flat, with sockets and switches measured, to view and print' }, 'See the walls drawn flat'),
    fold('Look at this room'),
    h('div', { class: 'row even' },
      h('button', { onclick: () => app.setFocus(app.focus === room.id ? null : room.id) }, app.focus === room.id ? 'Show whole home' : 'Only this, in 3D'),
      h('button', { onclick: () => { if (main.className === 'only-plan') setView('split'); view.walk(true, room); } }, 'Walk around')),
    h('h3', {}, ''),
    h('button', { class: 'danger', onclick: deleteSelection }, 'Delete room'),
  ];
}

// ---- Furnish tab ----
// A catalogue piece's picture. Each is drawn once, a few at a time so the list appears straight away.
const pictures = new Map(), wanted = [];
const pictureName = def => pictureKey(def) + (app.dark ? ' dark' : '');
const pictured = it => ({ ...BY_TYPE[it.type], colour: it.colour, curved: it.curved ?? BY_TYPE[it.type].curved }); // a piece as it's been changed
function pictureOf(def) {
  const img = h('img', { alt: '' });
  if (pictures.has(pictureName(def))) img.src = pictures.get(pictureName(def));
  else {
    if (!wanted.length) setTimeout(drawPictures);
    wanted.push([img, def]);
  }
  return img;
}
function drawPictures() {
  for (const [img, def] of wanted.splice(0, 6)) {
    if (!img.isConnected) continue; // the panel's moved on
    if (!pictures.has(pictureName(def))) pictures.set(pictureName(def), view.picture(def));
    img.src = pictures.get(pictureName(def));
  }
  if (wanted.length) setTimeout(drawPictures);
}

const KINDS = { 'Structure': 'Stairs', 'Fixtures': 'Heating', 'Wall decor': 'On the wall', 'Electrics & lighting': 'Lights and sockets', 'Roof': 'Roofs' }; // shorter names
const kinds = [...CATALOGUE.map(([c]) => c), 'own'].sort((a, b) => order(a) - order(b));
function order(c) { const i = ['Living', 'Bedroom', 'Kitchen', 'Bathroom', 'Dining', 'Electrics & lighting'].indexOf(c); return i < 0 ? 99 : i; }
const furnish = { kind: 'Living', query: '', all: false };
function goFurnish(kind) {
  if (typeof kind === 'string') Object.assign(furnish, { kind, query: '', all: furnish.all || order(kind) === 99 });
  closeView(true);
  app.tab = 'furnish';
  renderPanel();
}
function furnishPanel() {
  const body = h('div'), chips = h('div', { class: 'chips' });
  const tile = def => h('button', { 'aria-pressed': String(app.placing?.type === def.type), title: `${def.label}: ${def.w} × ${def.d} × ${def.h} cm`, onclick: () => (app.placing?.type === def.type ? app.setTool('select') : app.place(def)) },
    pictureOf(def), h('span', {}, def.label), h('small', {}, `${def.w} × ${def.d} cm`));
  const draw = () => {
    const q = furnish.query.trim().toLowerCase(), pick = k => { Object.assign(furnish, { kind: k, query: '' }); renderPanel(); };
    chips.replaceChildren(...kinds.filter((k, i) => furnish.all || i < 6 || k === furnish.kind).map(k => h('button', { 'aria-pressed': String(k === furnish.kind && !q), onclick: () => pick(k) }, k === 'own' ? 'Your own' : KINDS[k] || k)),
      h('button', { onclick: () => { furnish.all = !furnish.all; draw(); } }, furnish.all ? 'Fewer' : 'More'));
    const defs = q ? CATALOGUE.flatMap(([, d]) => d).filter(d => d.label.toLowerCase().includes(q)) : CATALOGUE.find(([c]) => c === furnish.kind)?.[1];
    body.replaceChildren(...[
      !q && furnish.kind === 'own' ? ownThings() : defs.length ? h('div', { class: 'tiles' }, defs.map(tile)) : h('p', { class: 'sub' }, 'Nothing matches that. Try a shorter word, or add a plain box from Your own.'),
      !q && furnish.kind === 'Roof' && h('p', { class: 'note' }, 'A roof goes over the whole floor. You can change its size afterwards.')].flat(Infinity).filter(Boolean));
  };
  const added = app.state.rooms.flatMap(room => room.items.map(it => ({ room, it }))).find(p => p.it.id === justAdded);
  draw();
  return [
    added && h('div', { class: 'added', role: 'status' }, h('span', {}, `${added.it.name} added to the ${added.room.name}`), h('button', { class: 'link', style: 'margin:0', onclick: () => { justAdded = null; app.tab = 'rooms'; app.select({ roomId: added.room.id, itemId: added.it.id }, { single: true }); } }, 'Change it')),
    h('label', { class: 'stack', style: 'margin-top:0' }, 'Find furniture', h('input', { type: 'search', placeholder: 'Try sofa or lamp', value: furnish.query, oninput: e => { furnish.query = e.target.value; draw(); } })),
    chips, body,
  ];
}

async function addModel(file) {
  const id = uid();
  try { await putModel(id, { name: file.name, data: await file.arrayBuffer() }); } catch { return notify(`Couldn't store ${file.name}: storage is full.`, true); }
  const model = await loadModel(id);
  if (!model) return notify(`Couldn't read ${file.name}. It needs to be a .glb file, or a .gltf with its textures built in.`, true);
  const s = modelSize(model);
  app.place({ type: 'model', modelId: id, label: file.name.replace(/\.(glb|gltf)$/i, ''), w: Math.round(s.x), d: Math.round(s.z), h: Math.round(s.y), colour: '#b9a58a' });
}

// A plain box of any size, for anything not in the catalogue, and your own 3D models.
const boxDef = { type: 'custom', label: 'Custom box', w: 100, d: 50, h: 100, elev: 0, colour: '#b9a58a' };
function ownThings() {
  const def = boxDef, num = (k, min = 1) => h('input', { type: 'number', value: def[k], min, oninput: e => (def[k] = +e.target.value) });
  const input = h('input', { type: 'file', accept: '.glb,.gltf', 'aria-label': '3D model file', onchange: () => input.files[0] && addModel(input.files[0]) });
  return [
    h('h3', {}, 'A plain box'),
    h('p', { class: 'note' }, 'For anything that isn’t here. Set a height off the floor for things on the wall, like a boiler.'),
    field('Name', h('input', { type: 'text', value: def.label, oninput: e => (def.label = e.target.value || 'Custom box') })),
    h('div', { class: 'grid3' }, field('Width', num('w')), field('Depth', num('d')), field('Height', num('h'))),
    field('Height off floor', num('elev', 0), 'cm'),
    h('button', { class: 'wide', onclick: () => def.w > 0 && def.d > 0 && def.h > 0 && def.elev >= 0 && app.place({ ...def }) }, 'Place it on the plan'),
    h('h3', {}, 'Your own 3D model'),
    h('p', { class: 'note' }, 'A .glb file, or a .gltf with its textures built in. Many furniture makers publish these, and Sketchfab and Poly Haven have lots. It arrives at its real size.'),
    input,
  ];
}

const TV_SIZES = [32, 43, 50, 55, 65, 75, 85];
function itemPanel(room, it) {
  // a TV's size in inches, kept in step with its width and height, and its name if that's still "TV (55")"
  const tv = it.type === 'tv', inches = () => tvInches(it.w, it.h), show = (el, v) => el.querySelector('input').value = v;
  const resized = from => {
    if (!tv) return;
    if (/^TV \(\d+"\)$/.test(it.name)) title.value = it.name = `TV (${inches()}")`;
    if (from === 'inches') { show(wide, it.w); show(tall, it.h); } else show(screen, inches());
    sizes.childNodes.forEach((b, i) => b.setAttribute('aria-pressed', String(TV_SIZES[i] === inches())));
  };
  const setInches = v => { [it.w, it.h] = tvDims(v); resized('inches'); };
  const title = h('input', { type: 'text', class: 'title-input', value: it.name, 'aria-label': 'Name', title: 'Rename', oninput: e => { it.name = e.target.value; app.refresh(); }, onchange: () => app.commit() });
  const wide = numField('Width', it.w, v => { it.w = v; resized(); }, { min: 1, max: 2000 }), tall = numField('Height', it.h, v => { it.h = v; resized(); }, { min: 1, max: 600 });
  const screen = tv && numField('Screen size', inches(), setInches, { min: 10, max: 150, unit: 'inches' });
  const sizes = tv && h('div', { class: 'seg tight', role: 'group', 'aria-label': 'Common screen sizes in inches' }, TV_SIZES.map(v => h('button', { 'aria-pressed': String(v === inches()), onclick: () => { setInches(v); show(screen, v); app.commit({ panel: false }); } }, `${v}"`)));
  const turn = k => { it.rot = (((it.rot + k) % 360) + 360) % 360; app.commit(); }, def = BY_TYPE[it.type];
  return [
    backTo(room.name, () => app.select({ roomId: room.id })),
    def && Object.assign(pictureOf(pictured(it)), { className: 'item-picture' }),
    title,
    it.group && h('p', { class: 'note' }, 'Part of a group. ', h('a', { href: '#', onclick: e => { e.preventDefault(); app.selectGroup(it.group); } }, 'Select the whole group'), '.'),
    screen, sizes,
    it.type === 'model'
      ? h('button', { style: 'margin-top:8px', onclick: () => { [it.w, it.d, it.h] = tiltDims(it.tilt, it.native); app.commit(); } }, 'Back to the model’s own size')
      : def?.shape !== 'worktop' && colourField(def?.rug ? 'Background' : 'Colour', it.colour, c => (it.colour = c), FABRICS),
    def?.rug && selectField('Pattern', it.pattern || 'plain', Object.entries(RUG_PATTERNS), v => (it.pattern = v === 'plain' ? undefined : v)),
    def?.rug && it.pattern && colourField('Pattern colour', it.colour2 || RUG_COLOUR2, c => (it.colour2 = c), FABRICS),
    def?.shape === 'enclosure' && selectField('Glass', (it.curved ?? !!def.curved) ? 'curved' : 'square', [['square', 'Square corner'], ['curved', 'Curved corner']], v => (it.curved = (v === 'curved') === !!def.curved ? undefined : v === 'curved')),
    def?.worktop && selectField('Worktop', it.top || 'laminate', Object.entries(WORKTOPS).map(([k, t]) => [k, t.label]), v => (it.top = v === 'laminate' ? undefined : v)),
    it.type === 'model' && selectField('Lying', it.tilt || '', Object.entries(TILTS).map(([k, t]) => [k, t.label]), v => { // keeps its proportions
      [it.w, it.d, it.h] = tiltDims(v, tiltDims(it.tilt, [it.w, it.d, it.h]));
      it.tilt = v || undefined;
    }),
    it.type === 'model' && checkField('Flip (mirror left to right)', !!it.flip, v => (it.flip = v || undefined)),
    fold('Size and place'),
    h('div', { class: 'grid3' },
      wide,
      numField('Depth', it.d, v => (it.d = v), { min: 1, max: 2000 }),
      tall),
    numField('Height off floor', it.elev || 0, v => { it.elev = v; delete it.ownElev; delete it.feet; }, { min: 0, max: 600 }),
    h('div', { class: 'row', style: 'align-items:flex-end' },
      numField('Turned', it.rot, v => (it.rot = v % 360), { min: 0, max: 359, unit: '°' }),
      h('div', { class: 'row', style: 'margin-bottom:10px' }, h('button', { onclick: () => turn(-90), title: 'Turn 90° anticlockwise' }, '⟲ 90°'), h('button', { onclick: () => turn(90), title: 'Turn 90° clockwise' }, '⟳ 90°'))),
    h('div', { class: 'row' },
      numField('Across', it.x, v => (it.x = v), { min: -100000, max: 100000 }),
      numField('Down', it.y, v => (it.y = v), { min: -100000, max: 100000 })),
    fold('Price and link'),
    field('Price (£)', h('input', { type: 'number', min: 0, step: 0.01, value: it.price ?? '', oninput: e => (it.price = e.target.value === '' ? undefined : +e.target.value), onchange: () => app.commit({ panel: false }) })),
    field('Link to a shop', h('input', { type: 'url', style: 'width:100%', placeholder: 'https://…', value: it.link ?? '', oninput: e => (it.link = e.target.value.trim() || undefined), onchange: () => app.commit({ panel: false }) })),
    checkField('Bought', !!it.got, v => (it.got = v || undefined)),
    h('h3', {}, ''), // end of the sections: the rest always shows
    h('div', { class: 'row even' },
      h('button', { onclick: () => duplicateItem(room, it), title: keyName('⌘D') }, 'Duplicate'),
      h('button', { class: 'danger', onclick: deleteSelection, title: keyName('⌫') }, 'Delete')),
  ];
}

// ---- projects: a house each, switched between here ----
const projectsDlg = document.getElementById('projects-dlg');
const capital = s => s[0].toUpperCase() + s.slice(1);
const whereKept = p => (p.folder ? `In ${folder.shortPath(p.folder)}` : capital(folder.HERE));
function showTitle() {
  document.title = `${project.name} · Home Planner`;
  document.getElementById('project-name').textContent = project.name;
  const others = projects.all().filter(p => p !== project).sort((a, b) => (b.opened || '').localeCompare(a.opened || '')).slice(0, 5);
  document.getElementById('other-projects').replaceChildren(...others.map(p => h('button', { onclick: () => openProject(p) }, `Switch to ${p.name}`)), ...(others.length ? [h('hr')] : []));
}
const openProject = p => projects.switchTo(p).catch(e => notify(`Couldn’t open “${p.name}”: ${e.message}.`, true));

// opts.start: a plan (with its versions) to begin a new project with, e.g. from Open…, called opts.name
function showProjects(opts = {}) {
  projects.update(project, { thumb: view.thumbnail() || project.thumb });
  const beside = !!project.folder && folder.inFolder(); // new folders go next to this one
  const place = folder.canUseFolder ? newPlace() : null, parent = place !== 'mac' && place; // as chosen in Settings
  let name = opts.name || '', startWith = opts.start ? 'given' : 'empty', where = parent ? 'parent' : beside && !place ? 'beside' : 'mac', into = 'new';
  const choose = (value, options, set) => {
    const el = h('select', { onchange: () => set(el.value) }, options.filter(Boolean).map(([v, t]) => h('option', { value: v }, t)));
    el.value = value;
    return el;
  };
  let problem = null; // said in the window, as messages elsewhere would be behind it
  const fail = text => { problem = text; render(); };
  async function remove(p) {
    if (!p.folder && !confirm(`Delete “${p.name}”? Its plan and saved versions go too, and this can’t be undone.`)) return;
    await projects.remove(p);
    showTitle();
    render();
  }
  async function create() {
    if (into === 'replace') { projectsDlg.close(); return replacePlan(opts.start); }
    const n = name.trim();
    if (!n) return projectsDlg.querySelector('.new-project input')?.focus();
    const start = startWith === 'given' ? { plan: { ...opts.start, versions: undefined }, versions: opts.start.versions || [] }
      : startWith === 'copy' ? { plan: app.state, versions } : { plan: upgrade({ version: 1, rooms: [] }), versions: [] };
    let dir = null;
    if (where === 'beside' || where === 'parent') {
      const r = await folder.newFolder(n, where === 'parent' ? parent : null);
      if (r.error) return fail(`Couldn’t make a folder for “${n}”: ${r.error}.`);
      dir = r.folder;
    } else if (where === 'choose') {
      const pick = await folder.chooseFolder();
      if (!pick) return;
      if (pick.hasPlan) return fail('That folder already has a plan in it. To open it as a project, use “Add a project folder…”.');
      dir = pick.folder;
    }
    await projects.create(n, dir, start).catch(e => fail(`Couldn’t start “${n}”: ${e.message}.`));
  }
  async function addFolder() {
    const pick = await folder.chooseFolder();
    if (!pick) return;
    if (!pick.hasPlan) return fail('There’s no plan in that folder. Choose the folder with plan.json in it.');
    const known = projects.all().find(p => p.folder === pick.folder);
    if (known) return known === project ? fail('That’s the project you have open.') : openProject(known);
    await projects.create(projects.nameOf(pick.folder), pick.folder).catch(e => fail(`Couldn’t open that folder: ${e.message}.`));
  }
  function render() {
    projectsDlg.replaceChildren(
      h('div', { class: 'head' }, h('h2', {}, 'Projects'), h('button', { onclick: () => projectsDlg.close() }, 'Close')),
      h('p', { class: 'note' }, 'Each project is a separate plan, with its own saved versions. My colours are shared by all of them.'),
      h('div', { class: 'projects' }, projects.all().map(p => h('div', { class: 'project' + (p === project ? ' on' : '') },
        p.thumb ? h('img', { src: p.thumb, alt: '' }) : h('div', { class: 'nothumb' }),
        h('div', {},
          h('input', { type: 'text', value: p.name, title: 'Rename', onchange: e => {
            const v = e.target.value.trim();
            if (!v) return (e.target.value = p.name);
            projects.update(p, { name: v });
            if (p === project) showTitle();
          } }),
          h('div', { class: 'note' }, whereKept(p), p === project ? ', open now' : p.opened ? `, last opened ${new Date(p.opened).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : '')),
        p === project ? h('span') : h('div', { class: 'row' },
          h('button', { onclick: () => openProject(p) }, 'Open'),
          h('button', { class: 'plain danger', onclick: () => remove(p), title: p.folder ? 'Take it off this list; its folder is left as it is' : 'Delete its plan and saved versions' }, p.folder ? 'Remove' : 'Delete'))))),
      h('div', { class: 'new-project' },
        h('h3', {}, opts.start ? `Open “${opts.name}”` : 'New project'),
        opts.start && field('Open it', choose(into, [['new', 'As a new project'], ['replace', `In “${project.name}”, replacing its plan (kept in Saved versions)`]], v => { into = v; render(); })),
        into === 'new' && [
          field('Name', h('input', { type: 'text', value: name, placeholder: 'e.g. Cottage', oninput: e => (name = e.target.value), onkeydown: e => { if (e.key === 'Enter') create(); } })),
          !opts.start && field('Start with', choose(startWith, [['empty', 'An empty plan'], ['copy', `A copy of “${project.name}”, with its saved versions`]], v => (startWith = v))),
          field('Keep it', choose(where, [
            parent && ['parent', `In a new folder in ${folder.shortPath(parent)}`],
            beside && ['beside', 'In a new folder beside this project’s (it can sync like this one)'],
            folder.canUseFolder && ['choose', 'In a folder I choose…'],
            ['mac', capital(folder.HERE)],
          ], v => (where = v))),
        ],
        problem && h('p', { class: 'problem', role: 'alert' }, problem),
        h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: create }, into === 'replace' ? 'Open' : 'Create and open'),
          folder.canUseFolder && !opts.start && h('button', { onclick: addFolder, title: 'A project folder made on another Mac, or one you’ve copied: the folder with plan.json in it' }, 'Add a project folder…'))),
    );
  }
  render();
  if (!projectsDlg.open) projectsDlg.showModal();
  if (opts.start) setTimeout(() => projectsDlg.querySelector('.new-project input')?.focus());
}

// ---- wall elevations: one wall at a time, flat, to view and print ----
function showElevation(room, i) {
  const dlg = document.getElementById('elev'), rooms = app.state.rooms.filter(r => r.level === room.level), n = room.walls.length;
  const go = k => { i = (i + k + n) % n; render(); };
  function render() {
    const c = elevationImage(room, i, rooms);
    dlg.replaceChildren(
      h('div', { class: 'head', style: 'flex-wrap:wrap' },
        h('div', { class: 'row' }, h('button', { onclick: () => go(-1), title: 'Previous wall' }, '‹'), h('h2', {}, `${room.name}: wall ${i + 1} of ${n}`), h('button', { onclick: () => go(1), title: 'Next wall' }, '›')),
        h('div', { class: 'row' },
          h('button', { onclick: () => printImages([c]) }, 'Print this wall'),
          h('button', { onclick: () => printImages(room.walls.map((_, k) => elevationImage(room, k, rooms))), title: 'One wall per page' }, 'Print every wall'),
          h('button', { onclick: () => c.toBlob(b => download(`${room.name} wall ${i + 1}.png`, URL.createObjectURL(b))) }, 'Save image'),
          h('button', { onclick: () => dlg.close() }, 'Close'))),
      h('img', { class: 'elev-img', src: (app.dark ? elevationImage(room, i, rooms, true) : c).toDataURL('image/png'), alt: `${room.name}, wall ${i + 1}` }));
  }
  render();
  if (!dlg.open) dlg.showModal();
}

// ---- names for colours, patterns and money ----
const colourName = (c, prefer = []) => [...prefer, ...myColourPairs(), ...PAINTS, ...FLOORS, ...FABRICS, ...GROUTS].find(p => p[1] === c)?.[0] || c;
const money = v => '£' + v.toLocaleString(undefined, { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
const PATTERN_NAMES = { stripes: 'Striped', trellis: 'Trellis', spots: 'Spotted', shaker: 'Shaker panels', tongue: 'Tongue and groove', metro: 'Metro 20 × 10', square: 'Square 10 × 10' };
const FLOOR_NAMES = { wood: 'Wood boards', herringbone: 'Herringbone', tile: 'Tiles (30 cm)', largetile: 'Large tiles (60 cm)', checker: 'Black and white tiles', carpet: 'Carpet', plain: 'Plain' };

// Paint, wallpaper, panelling or tiles for one band of a wall: obj[colourKey] is the main colour,
// obj.finish the rest (absent = paint).
const FINISH_TYPES = {
  wallpaper: { label: 'Wallpaper', patterns: [['stripes', 'Stripes'], ['trellis', 'Trellis'], ['spots', 'Spots']], colour2: ['Pattern colour', '#ffffff'] },
  panelling: { label: 'Panelling', patterns: [['shaker', 'Shaker panels'], ['tongue', 'Tongue and groove']] },
  tiles: { label: 'Tiles', patterns: [['metro', 'Metro (20 × 10)'], ['square', 'Square (10 × 10)']], colour2: ['Grout', '#d9d4cb'] },
};
const GROUTS = [['White', '#f2f0eb'], ['Light grey', '#d9d4cb'], ['Mid grey', '#9a958d'], ['Charcoal', '#3c3b3a']];
function finishFields(obj, colourKey) {
  const fin = obj.finish || { type: 'paint' }, t = FINISH_TYPES[fin.type];
  return [
    selectField('Finish', fin.type, [['paint', 'Paint'], ...Object.entries(FINISH_TYPES).map(([k, v]) => [k, v.label])], v => {
      obj.finish = v === 'paint' ? undefined : { type: v, pattern: FINISH_TYPES[v].patterns[0][0], colour2: FINISH_TYPES[v].colour2?.[1] };
    }),
    t && selectField('Style', fin.pattern, t.patterns, v => (obj.finish.pattern = v)),
    colourField(fin.type === 'paint' ? 'Colour' : fin.type === 'tiles' ? 'Tile colour' : fin.type === 'wallpaper' ? 'Background' : 'Colour', obj[colourKey], c => (obj[colourKey] = c)),
    t?.colour2 && colourField(t.colour2[0], fin.colour2, c => (obj.finish.colour2 = c), fin.type === 'tiles' ? GROUTS : PAINTS),
  ];
}

function wallPanel(room, i) {
  const wall = room.walls[i], w = wallInfo(room.points)[i], n = room.walls.length, d = wall.dado, sk = wall.skirting;
  const shared = linkWalls(app.levelRooms())[app.levelRooms().indexOf(room)][i];
  const go = k => app.select({ roomId: room.id, wall: (i + k + n) % n });
  return [
    backTo(room.name, () => app.select({ roomId: room.id })),
    h('div', { class: 'head' }, h('h2', {}, `Wall ${i + 1} of ${n}`), h('div', { class: 'row' },
      h('button', { class: 'square', style: 'width:36px;height:36px', onclick: () => go(-1), title: 'Previous wall', 'aria-label': 'Previous wall' }, icon('back')),
      h('button', { class: 'square', style: 'width:36px;height:36px', onclick: () => go(1), title: 'Next wall', 'aria-label': 'Next wall' }, icon('next')))),
    fold(d.on ? 'Above the dado' : 'Wall'),
    finishFields(wall, 'paint'),
    h('button', { class: 'wide', onclick: () => copyLook(room, wall), title: 'Paint or wallpaper, dado and rail, and skirting, as on this wall' }, 'Copy this look to every wall'),
    fold('Dado'),
    checkField('Split the wall at dado height', d.on, v => (d.on = v)),
    d.on && numField('Dado height', d.height, v => (d.height = v), { min: 20, max: room.height - 10 }),
    d.on && checkField('Rail along the split', !d.noRail, v => (d.noRail = !v)),
    d.on && !d.noRail && colourField('Rail colour', d.rail, c => (d.rail = c)),
    d.on && fold('Below the dado'),
    d.on && finishFields(d, 'below'),
    fold('Skirting'),
    checkField('Skirting board', sk.on, v => (sk.on = v)),
    sk.on && numField('Skirting height', sk.height, v => (sk.height = v), { min: 3, max: 40 }),
    sk.on && colourField('Skirting colour', sk.colour, c => (sk.colour = c)),
    fold('Doors and windows'),
    h('div', { class: 'list' }, wall.openings.map(o =>
      h('button', { onclick: () => app.select({ roomId: room.id, wall: i, opId: o.id }) },
        openingName(o), h('span', {}, `${o.width} × ${o.height}`)))),
    shared.openings.filter(o => o.foreign).map(o =>
      h('p', { class: 'note' }, `${openingName(o.src.op)} from `, link(o.src.room.name, { roomId: o.src.room.id, wall: o.src.wall, opId: o.src.op.id }), ` comes through this wall.`)),
    h('div', { class: 'row even', style: 'margin-top:8px' },
      h('button', { onclick: () => app.addOpening(room, i, 'door') }, 'Add a door'),
      h('button', { onclick: () => app.addOpening(room, i, 'window') }, 'Add a window')),
    fold('Size and place'),
    h('div', { class: 'grid3' },
      numField('Length', w.len, v => setWallLength(room, i, v)),
      numField('Angle', wallAngle(w), v => setWallAngle(room, i, v), { min: 0, max: 360, unit: '°' }),
      numField('Thickness', wall.thickness, v => (wall.thickness = v), { min: 2, max: 60 })),
    shared.partners.length > 0 && h('p', { class: 'note' },
      'Backs onto ', shared.partners.map((p, k) => [k ? ', ' : '', link(p.room.name, { roomId: p.room.id, wall: p.wall })]),
      `. Where they meet it's one wall ${Math.round(shared.partners[0].gap)} cm thick (the gap between the rooms); each side has its own paint, and doors and windows cut through both.`),
    h('button', { class: 'wide', onclick: () => showElevation(room, i), title: 'This wall drawn flat, with sockets and switches measured, to view and print' }, 'See this wall drawn flat'),
  ];
}

// [value, label, usual width, usual height]
const DOOR_TYPES = [['', 'Door', 83, 198], ['french', 'French doors', 150, 210], ['sliding', 'Sliding patio door', 180, 210], ['bifold', 'Bi-fold doors', 240, 210], ['garage', 'Garage door', 230, 200]];
const openingName = op => op.type === 'window' ? 'Window' : DOOR_TYPES.find(t => t[0] === (op.style || ''))[1];
const FRAMES = [['White', '#f7f7f4'], ['Anthracite grey', '#3c3f43'], ['Black', '#1c1c1e'], ['Oak', '#b48a5f']];

// Change a door's type, resizing it to the usual size for that type (kept centred, and within the wall).
function setDoorType(room, i, op, v) {
  const [, , width, height] = DOOR_TYPES.find(t => t[0] === v), len = wallInfo(room.points)[i].len;
  const centre = op.offset + op.width / 2;
  op.style = v || undefined;
  op.width = Math.min(width, Math.floor(len));
  op.height = Math.min(height, room.height);
  op.offset = Math.round(Math.max(0, Math.min(len - op.width, centre - op.width / 2)));
}

function openingPanel(room, i, op) {
  const len = wallInfo(room.points)[i].len;
  return [
    backTo(`Wall ${i + 1}`, () => app.select({ roomId: room.id, wall: i })),
    h('h2', {}, openingName(op)),
    selectField('Type', op.type, [['door', 'Door'], ['window', 'Window']], v => {
      op.type = v;
      if (v === 'window') op.sill ||= 90;
    }),
    numField('Width', op.width, v => (op.width = v), { min: 10, max: Math.floor(len) }),
    numField('Height', op.height, v => (op.height = v), { min: 10, max: room.height }),
    op.type === 'window' && numField('Sill height', op.sill, v => (op.sill = v), { min: 0, max: room.height - 10 }),
    numField('From start of wall', op.offset, v => (op.offset = v), { min: 0, max: Math.floor(len) }),
    op.type === 'window' && fold('Bay'),
    op.type === 'window' && selectField('Bay', op.bay || '', [['', 'No (flat window)'], ['angled', 'Angled bay'], ['square', 'Square bay']], v => (op.bay = v || undefined)),
    op.type === 'window' && op.bay && numField('Bay depth', op.bayDepth ?? 45, v => (op.bayDepth = v), { min: 10, max: 150 }),
    op.type === 'window' && op.bay && h('p', { class: 'note' }, 'Sticks out from the sill up; the wall below stays straight. For a bay that goes down to the floor, draw it into the room’s outline instead.'),
    op.type === 'window' && fold('Curtains and blinds'),
    op.type === 'window' && selectField('Curtains or blind', op.treatment?.type || '', [['', 'None'], ['curtains', 'Curtains'], ['blind', 'Roman blind']],
      v => (op.treatment = v ? { colour: '#cbbfa8', length: 'floor', ...op.treatment, type: v } : undefined)),
    op.type === 'window' && op.treatment?.type === 'curtains' && selectField('Curtain length', op.treatment.length, [['floor', 'To the floor'], ['sill', 'Just below the sill']], v => (op.treatment.length = v)),
    op.type === 'window' && op.treatment && h('p', { class: 'note' }, 'Open by day, closed in the Evening view.'),
    op.type === 'window' && op.treatment && colourField('Fabric colour', op.treatment.colour, c => (op.treatment.colour = c), FABRICS),
    op.type === 'door' && selectField('Door type', op.style || '', DOOR_TYPES.map(([v, t]) => [v, t]), v => setDoorType(room, i, op, v)),
    op.type === 'door' && op.style && colourField(op.style === 'garage' ? 'Door colour' : 'Frame colour', op.frame || '#f7f7f4', c => (op.frame = c), FRAMES),
    op.type === 'door' && !op.style && checkField('Hinge on the other side', !!op.flip, v => (op.flip = v)),
    op.type === 'door' && op.style !== 'sliding' && op.style !== 'garage' && checkField(op.style === 'bifold' ? 'Folds outwards' : 'Opens outwards (into the next room, or outside)', !!op.out, v => (op.out = v)),
    h('h3', {}, ''),
    h('button', { class: 'danger', onclick: deleteSelection }, `Delete ${op.type}`),
  ];
}

function vertexPanel(room, i) {
  const p = room.points[i];
  return [
    backTo(room.name, () => app.select({ roomId: room.id })),
    h('h2', {}, `Corner ${i + 1}`),
    numField('Across', p[0], v => (p[0] = v), { min: -100000, max: 100000 }),
    numField('Down', p[1], v => (p[1] = v), { min: -100000, max: 100000 }),
    h('h3', {}, ''),
    room.points.length > 3 && h('button', { class: 'danger', onclick: deleteSelection }, 'Remove corner'),
  ];
}

// Floor buttons over the plan.
function renderLevels() {
  const levels = levelsByHeight();
  document.getElementById('levels').replaceChildren(
    ...levels.map(lv => h('button', { 'aria-pressed': String(levels.length > 1 && lv.id === app.level), onclick: () => app.setLevel(lv.id) }, lv.name)),
    h('button', { class: 'square', style: 'width:36px;height:36px;font-size:18px', onclick: addLevel, title: 'Add a floor above', 'aria-label': 'Add a floor' }, '+'));
}

// ---- the side panel ----
let keepTab = false; // what's selected is about to change, but stay on this tab
const panelEl = document.getElementById('panel');
// On a phone the side panel is along the bottom, and can be shut to give the plan more room. It opens when
// something's selected, unless it was shut by hand.
let shutByHand = false;
const sheetBtn = document.getElementById('sheet');
function showSheet(on) {
  if (phone.matches && on === document.body.classList.contains('sheet-shut')) requestAnimationFrame(plan.reveal);
  document.body.classList.toggle('sheet-shut', !on);
  sheetBtn.setAttribute('aria-expanded', String(on));
  sheetBtn.title = on ? 'Hide this panel' : 'Show this panel';
  if (on) shutByHand = false;
}
sheetBtn.onclick = () => { const on = document.body.classList.contains('sheet-shut'); showSheet(on); shutByHand = !on; };
document.getElementById('tabs').addEventListener('click', e => e.target.closest('[data-tab]') && showSheet(true));

function renderPanel() {
  renderLevels();
  colourCount = 0;
  const { room, op, item, note } = selection(), s = app.sel, selKey = JSON.stringify([s, app.picked && [...app.picked]]);
  // picking something shows it, unless it's part of what you're doing here (such as moving what's in the way)
  if (selKey !== panelEl.dataset.sel && (s || app.picked) && !keepTab && !(app.tab === 'project' && app.page === 'check' && !app.viewOpen)) {
    if (app.viewOpen) closeView(true);
    app.tab = 'rooms';
  }
  if (selKey !== panelEl.dataset.sel && (s || app.picked) && !shutByHand) showSheet(true);
  keepTab = false;
  app.checks = app.tab === 'project' && app.page === 'check' && !compare.on() ? projectTab.checks : null;
  const content = app.viewOpen ? viewPanel.panel()
    : compare.on() ? compare.panel()
    : app.tab === 'furnish' ? furnishPanel()
    : app.tab === 'project' ? projectTab.panel(app.page)
    : app.picked ? multiPanel()
    : note ? notePanel(note)
    : !room ? roomsPanel()
    : item ? itemPanel(room, item)
    : op ? openingPanel(room, s.wall, op)
    : s.vertex != null && room.points[s.vertex] ? vertexPanel(room, s.vertex)
    : s.wall != null && room.walls[s.wall] ? wallPanel(room, s.wall)
    : roomPanel(room);
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(!app.viewOpen && !compare.on() && b.dataset.tab === app.tab)));
  document.getElementById('viewoptions').setAttribute('aria-pressed', String(app.viewOpen));
  // working by keyboard: put the focus back on the same button once it's drawn again
  const at = document.activeElement?.matches('#panel :is(button, summary):focus-visible') ? [...panelEl.querySelectorAll('button, summary')].indexOf(document.activeElement) : -1;
  const label = document.activeElement?.textContent, top = panelEl.scrollTop, key = [app.viewOpen, compare.on(), app.tab, app.page, app.tab === 'rooms' && selKey].join();
  panelEl.replaceChildren(...foldSections(content ? [content].flat(Infinity).filter(Boolean) : []));
  panelEl.scrollTop = key === panelEl.dataset.key ? top : 0; // somewhere new: start at the top
  if (at >= 0) { const b = panelEl.querySelectorAll('button, summary')[at]; if (b?.textContent === label) b.focus({ preventScroll: true }); }
  panelEl.dataset.key = key;
  panelEl.dataset.sel = selKey;
  plan.draw(); // (what it shows depends on the tab)
  showStart();
}

document.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => {
  const again = !app.viewOpen && app.tab === b.dataset.tab;
  if (compare.on()) compare.end();
  closeView(true);
  if (app.tool === 'place' || app.tool === 'scale' || app.tool === 'traceMove') app.setTool('select');
  if (b.dataset.tab === 'project') { app.page = ''; projectTab.reset(); }
  if (b.dataset.tab !== 'furnish') justAdded = null;
  app.tab = b.dataset.tab;
  if (again && app.tab === 'rooms') return app.select(null); // back to the list
  renderPanel();
}));
// A screen of the Project tab ('' for the list of them).
function goPage(page) {
  if (app.page === 'trace' && (app.tool === 'scale' || app.tool === 'traceMove')) app.setTool('select');
  projectTab.reset();
  Object.assign(app, { tab: 'project', page });
  if (page === 'check' || page === 'trace') {
    if (main.className === 'only-3d') setView('split');
    app.sel = app.picked = null;
  }
  app.refresh();
  renderPanel();
}
function closeView(quiet) {
  if (!app.viewOpen) return;
  app.viewOpen = false;
  viewPanel.closed();
  if (!quiet) renderPanel();
}

// ---- wiring ----
const main = document.querySelector('main');
const plan = createPlan(document.getElementById('plan'), app);
if (!document.createElement('canvas').getContext('webgl2')) { // everything after this needs it
  document.getElementById('work').replaceChildren(h('div', { class: 'no3d' },
    h('h1', {}, 'Home Planner can’t draw in 3D here'),
    h('p', {}, 'It needs WebGL 2, which this browser doesn’t have or has turned off. Try an up-to-date Chrome, Edge, Firefox or Safari, and check that hardware acceleration is on in its settings.'),
    h('p', {}, 'Any plans you’ve already made are still saved.')));
  throw new Error('No WebGL 2');
}
const view = createView3d(document.getElementById('view-pane'), app);
const viewPanel = createViewPanel(app, view, { renderPanel, close: () => closeView(), addRoof: () => goFurnish('Roof') });
const compare = createCompare(app, view, {
  h, field, colourField, colourName: c => colourName(c), money: v => money(v), notify, saveVersion, renderPanel,
  versions: () => versions, prepare: v => upgrade(structuredClone(v.state)), useVersion: v => openVersion(v),
  setView: v => setView(v), viewNow: () => main.className.replace('only-', ''), download: (...a) => download(...a),
});
const projectTab = createProjectTab(app, {
  renderPanel, renderLevels, notify, money, colourName, project, go: goPage, goFurnish: () => goFurnish(), picture: pictureOf, undo,
  names: { PATTERN_NAMES, FLOOR_NAMES, GROUTS },
  versions: () => versions, storeVersions, saveVersion, openVersion, compare: v => { closeView(true); compare.start({ version: v }); },
  copyVersion: v => { versions.splice(versions.indexOf(v) + 1, 0, { ...structuredClone(v), id: uid(), name: `${v.name} copy`, date: new Date().toISOString() }); storeVersions(); },
  deleteVersion: v => { versions = versions.filter(x => x !== v); storeVersions(); renderPanel(); },
  newProject: v => showProjects({ start: { ...structuredClone(v.state), versions: [] }, name: v.name }),
  levels: levelsByHeight, level: levelNow, addLevel, deleteLevel, roomsInOrder: () => levelsByHeight().flatMap(l => app.state.rooms.filter(r => r.level === l.id)),
  myColours: () => myColours, coloursPage: myColoursSection, wherePage: storageSection, canUseFolder: folder.canUseFolder, whereKept: () => whereKept(project),
  loadTrace, applyScale, roomTool: () => roomTool,
  otherProjects: () => projects.all().filter(p => p !== project), pickFile, importRooms,
  planOf: async p => { const s = await projects.planOf(p); if (!Array.isArray(s?.rooms)) throw new Error('no plan'); return upgrade(structuredClone(s)); },
});
onTheme(() => {
  app.dark = isDark();
  app.refresh();
  renderPanel();
});
document.getElementById('viewoptions').onclick = () => {
  if (app.viewOpen) return closeView();
  if (app.tool !== 'select') app.setTool('select');
  app.viewOpen = true;
  showSheet(true);
  renderPanel();
};
document.getElementById('compare').onclick = () => {
  if (!app.state.rooms.length) return notify('Add a room first, then there’s something to compare.');
  closeView(true);
  showSheet(true); // (it has the choices, and Done)
  compare.start();
};

document.querySelectorAll('[data-tool]').forEach(b => (b.onclick = () => app.setTool(b.dataset.tool === 'room' ? roomTool : b.dataset.tool)));
document.querySelectorAll('[data-shape]').forEach(b => (b.onclick = () => app.setTool(b.dataset.shape)));
document.getElementById('undo').onclick = undo;
document.getElementById('redo').onclick = redo;
// Snapping, the grid size and Lock walls are remembered on this computer (a convenience, not part of the plan)
const snapOn = document.getElementById('snapon'), lockWalls = document.getElementById('lockwalls');
try {
  app.snapOn = localStorage.getItem('home-planner-snap') !== 'off';
  app.wallsLocked = localStorage.getItem('home-planner-lock') === 'on';
  const grid = +localStorage.getItem('home-planner-grid');
  if ([1, 5, 10, 25].includes(grid)) app.snap = grid;
} catch { app.snapOn = true; }
const showSnap = () => {
  snapOn.checked = app.snapOn;
  lockWalls.checked = !!app.wallsLocked;
  document.getElementById('snaplabel').textContent = `Snap: ${app.snapOn ? `${app.snap} cm` : 'off'}${app.wallsLocked ? ', walls locked' : ''}`;
  document.querySelectorAll('[data-snap]').forEach(b => { b.setAttribute('aria-pressed', String(+b.dataset.snap === app.snap)); b.disabled = !app.snapOn; });
};
function setSnap({ on = app.snapOn, size = app.snap }) {
  app.snapOn = on;
  app.snap = size;
  try {
    localStorage.setItem('home-planner-snap', on ? 'on' : 'off');
    localStorage.setItem('home-planner-grid', size);
  } catch {}
  showSnap();
}
snapOn.onchange = () => setSnap({ on: snapOn.checked });
lockWalls.onchange = () => {
  app.wallsLocked = lockWalls.checked;
  try { localStorage.setItem('home-planner-lock', app.wallsLocked ? 'on' : 'off'); } catch {}
  showSnap();
};
document.querySelectorAll('[data-snap]').forEach(b => (b.onclick = () => setSnap({ size: +b.dataset.snap })));
showSnap();

const showSettings = createSettings({ narrow: () => small.matches, snap: () => ({ on: app.snapOn, size: app.snap }), setSnap });
const openSettings = () => {
  if (app.walking) view.walk(false); // (it has the mouse)
  showSettings();
};
document.getElementById('settings').onclick = document.getElementById('settings-item').onclick = openSettings;
window.homePlannerApp?.onSettings?.(openSettings); // Settings… in the Mac app's menu

// ---- the starting screen: for a home with nothing in it yet ----
const START = [
  ['Draw a room', 'Mark two corners. Add the rest of your home a room at a time.',
    '<path d="M70 38h110v84H70z" fill="var(--art-floor)" stroke="var(--ink)" stroke-width="8"/><path d="M70 38h110v84" fill="none" stroke="var(--accent)" stroke-width="3" stroke-dasharray="1 7" stroke-linecap="round"/><rect x="176" y="118" width="9" height="9" fill="var(--raised)" stroke="var(--accent)" stroke-width="2.500"/><rect x="65" y="33" width="9" height="9" fill="var(--raised)" stroke="var(--accent)" stroke-width="2.500"/><g font-size="11" font-weight="600" text-anchor="middle" fill="var(--paper)"><rect x="107" y="30" width="36" height="16" rx="4" fill="var(--accent)"/><text x="125" y="42">420</text></g>',
    () => app.setTool('rect')],
  ['Trace a floor plan', 'Use a picture from an estate agent and draw over it.',
    '<g opacity=".45" fill="none" stroke="var(--ink)" stroke-width="4"><path d="M52 30h146v100H52zM128 30v58M128 88h70M52 88h40"/></g><g font-size="10" fill="var(--muted)" text-anchor="middle"><text x="90" y="62">Lounge</text><text x="163" y="62">Kitchen</text><text x="125" y="114">Bedroom</text></g><path d="M52 30h76v58H52z" fill="var(--accent)" fill-opacity=".16" stroke="var(--accent)" stroke-width="4"/>',
    () => goPage('trace')],
  ['Open an example', 'A furnished flat to look round and change.',
    '<path d="M46 32h158v96H46z" fill="var(--art-floor)" stroke="var(--ink)" stroke-width="7"/><path d="M140 32v96M140 78h64" stroke="var(--ink)" stroke-width="5"/><g fill="var(--raised)" stroke="var(--muted)" stroke-width="1.800"><rect x="60" y="56" width="22" height="50" rx="4" fill="var(--edge)"/><rect x="66" y="60" width="15" height="21" rx="2"/><rect x="66" y="82" width="15" height="21" rx="2"/><rect x="98" y="66" width="18" height="30" rx="2"/><rect x="160" y="86" width="36" height="36" rx="3"/><rect x="164" y="89" width="13" height="8" rx="3"/><rect x="179" y="89" width="13" height="8" rx="3"/><circle cx="172" cy="56" r="11"/></g>',
    () => {
      app.state = upgrade(exampleHome({ newRoom, newLevel, uid }));
      app.level = app.state.levels[0].id;
      app.commit();
      plan.fit();
      view.frame();
    }],
];
const startEl = document.getElementById('start');
function showStart() {
  const on = !app.state.rooms.length && app.tool === 'select' && !app.state.levels.some(l => l.trace) && !(app.tab === 'project' && app.page);
  if (startEl.hidden === !on) return;
  startEl.hidden = !on;
  if (on && !startEl.firstChild) startEl.append(
    h('h1', {}, 'How would you like to start?'),
    h('div', { class: 'start-choices' }, START.map(([name, what, art, go]) => {
      const b = h('button', { onclick: go }, h('b', {}, name), h('span', {}, what));
      b.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true" viewBox="0 0 250 160">${art}</svg>`);
      return b;
    })),
    h('button', { class: 'link', onclick: () => pickFile(s => replacePlan(s)) }, 'Open a saved file instead'));
}

// ---- export ----
const download = (name, href) => h('a', { href, download: name }).click();
// Print just these pictures, one per page (the print dialog can also save a PDF).
function printImages(canvases) {
  const pages = h('div', { id: 'print-plan' }, canvases.map(c => h('img', { src: c.toDataURL('image/png') })));
  document.body.append(pages);
  Promise.all([...pages.children].map(img => img.decode())).then(() => { window.print(); pages.remove(); });
}
const planTitle = () => app.state.levels.length > 1 ? `Floor plan: ${app.state.levels.find(l => l.id === app.level).name}` : 'Floor plan';
const outlineTitle = () => planTitle() + ' – walls and measurements';
const EXPORTS = {
  png(outline) {
    const title = outline ? outlineTitle() : planTitle(), c = plan.exportImage(title, outline);
    if (!c) return notify('There’s nothing on this floor to export yet.', true);
    c.toBlob(b => download(`${title}.png`, URL.createObjectURL(b)));
  },
  print(outline) {
    const c = plan.exportImage(outline ? outlineTitle() : planTitle(), outline);
    if (!c) return notify('There’s nothing on this floor to print yet.', true);
    printImages([c]);
  },
  outlinePng: () => EXPORTS.png(true),
  outlinePrint: () => EXPORTS.print(true),
  async glb() {
    if (!app.state.rooms.length) return notify('There’s nothing to export yet.', true);
    download('Home Planner 3D.glb', URL.createObjectURL(await exportGlb(view)));
  },
  shot() {
    if (main.className === 'only-plan') setView('split');
    requestAnimationFrame(() => {
      const url = view.snapshot();
      if (url) download('3D view.png', url);
    });
  },
};
const exportMenu = document.getElementById('export');
exportMenu.querySelectorAll('[data-export]').forEach(b => (b.onclick = () => { exportMenu.open = false; EXPORTS[b.dataset.export](); }));
// clicking anywhere else closes the header's drop-downs
const photo = createPhotoRenderer(view, download);
document.getElementById('render').onclick = () => {
  if (phone.matches) showSheet(false); // more room for the picture
  photo.open();
};
addEventListener('click', e => document.querySelectorAll('details.menu[open]').forEach(m => m.contains(e.target) || (m.open = false)));
document.getElementById('savewhere').textContent = /Electron/.test(navigator.userAgent) ? 'in the app on this computer' : 'in this browser on this computer';
document.getElementById('unfocus').onclick = () => app.setFocus(null);
document.getElementById('walk').onclick = () => view.walk(!app.walking);

function setView(v) {
  main.className = v === 'split' ? 'split' : `only-${v}`;
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  if (v === 'plan' && app.viewOpen) closeView();
  requestAnimationFrame(plan.draw);
}
document.querySelectorAll('[data-view]').forEach(b => (b.onclick = () => { compare.end(); setView(b.dataset.view); }));

const projectMenu = document.getElementById('projectmenu');
projectMenu.querySelectorAll('button').forEach(b => b.addEventListener('click', () => (projectMenu.open = false)));
document.getElementById('projects-btn').onclick = () => showProjects();
document.getElementById('save').onclick = async () => {
  // models go in the file too, so it opens anywhere
  const plans = [app.state, ...versions.map(v => v.state)];
  const ids = [...plans.flatMap(s => s.rooms.flatMap(r => r.items)).map(i => i.modelId), ...plans.flatMap(s => s.levels.map(l => l.trace?.imageId))];
  const models = {};
  for (const id of new Set(ids.filter(Boolean))) {
    const rec = await getModel(id);
    if (rec) models[id] = { name: rec.name, data: await toDataUrl(rec.data) };
  }
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ ...app.state, versions, models, colours: myColours }, null, 1)], { type: 'application/json' })), download: 'home-plan.json' });
  a.click();
  URL.revokeObjectURL(a.href);
  projects.update(project, { copied: new Date().toISOString() });
};
// a mention of the Mac app, to people in a browser on a Mac
document.getElementById('getapp').hidden = folder.canUseFolder || !isMac;
countVisit();
for (const [id, keys] of [['undo', '⌘Z'], ['redo', '⇧⌘Z']]) {
  const b = document.getElementById(id);
  b.title = b.title.replace(keys, keyName(keys));
}
// Open… into the open project, replacing its plan (which is kept in Saved versions).
const replacePlan = s => {
  keepCurrent('opening a file');
  for (const v of s.versions || []) if (!versions.some(x => x.id === v.id)) versions.push(v);
  storeVersions();
  delete s.versions;
  app.state = s;
  app.level = s.levels[0].id;
  app.focus = null;
  app.sel = null;
  app.commit();
  plan.fit();
  view.frame();
};
const opened = (s, name) => showProjects({ start: s, name }); // as a new project, or into this one
document.getElementById('open').onclick = () => pickFile(opened);
document.getElementById('openfolder').onclick = () => pickFolder(opened);

addEventListener('keydown', e => {
  if (app.walking) { // the 3D view has the keys; Esc stops
    if (photo.isOpen()) return; // except while there's a photo in front of it
    if (e.key === 'Escape') view.walk(false);
    if (e.code === 'KeyR') { // render from where they're standing, and carry on from there afterwards
      photo.open();
      document.exitPointerLock();
    }
    return e.preventDefault();
  }
  if (e.target.closest?.('input, select, textarea') || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') {
    e.preventDefault();
    return e.shiftKey ? redo() : undo();
  }
  if (compare.on()) { // nothing's selected, so there's nothing else for keys to do
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !photo.isOpen()) compare.end();
    return;
  }
  const items = selectedItems();
  if (e.metaKey || e.ctrlKey) {
    const act = { d: () => { copyItems(); pasteItems(); }, c: () => copyItems(), x: () => copyItems(true), v: pasteItems }[k];
    if (act && (items.length || k === 'v')) { e.preventDefault(); act(); }
    return;
  }
  if (app.tool === 'place' && e.key === 'Enter' && !e.target.closest?.('button, summary, a')) { e.preventDefault(); return placeInRoom(); }
  if (plan.key(e)) return e.preventDefault();
  const nudge = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (items.length && nudge) {
    e.preventDefault();
    for (const { it } of items) {
      it.x += nudge[0] * app.snap * (e.shiftKey ? 10 : 1);
      it.y += nudge[1] * app.snap * (e.shiftKey ? 10 : 1);
    }
    return app.commit({ panel: items.length === 1 && stand(items[0].it, app.levelRooms()) }); // (the panel shows its height)
  }
  if (k === 'v') app.setTool('select');
  else if (k === 'd') app.setTool('draw');
  else if (k === 'r') app.setTool('rect');
  else if (k === 'm') app.setTool('measure');
  else if (k === 'n') app.setTool('note');
  else if (k === 'escape') {
    const menus = document.querySelectorAll('details.menu[open]');
    if (menus.length) return menus.forEach(m => (m.open = false));
    if (app.tool !== 'select') return app.setTool('select');
    if (app.viewOpen) return closeView();
    if (app.focus) return app.setFocus(null);
    app.select(null);
  }
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSelection(); }
});

folder.onFolderChange(folderChanged);
showTitle();
if (projectNote) notify(projectNote, true);
{ const other = folder.folderInfo().other;
  if (other) notify(`These plans look like they're also open on ${other}. Edit on one Mac at a time so changes don't clash.`, true); }

setView(firstView(small.matches));
small.onchange = () => { if (small.matches && main.className === 'split') setView('plan'); }; // (there's no room for both)
showSheet(app.state.rooms.length > 0);
app.setTool('select');
renderPanel();
requestAnimationFrame(() => { plan.fit(); view.frame(); });
