// Settings: how the app looks and behaves on this device. They're remembered here, not in the plan, so
// they're the same whichever project is open.
import { h, segment } from './dom.js';
import { setTheme, theme } from './theme.js';
import { canUseFolder, chooseFolder, shortPath } from './folder.js';
import { counted } from './visits.js';

const VIEW = 'home-planner-view';
const VIEWS = [['plan', 'Plan'], ['split', 'Split'], ['3d', '3D']];

// The view to open with. There's no room for both side by side on a phone, which shows the plan instead.
export function firstView(narrow) {
  let v = null;
  try { v = localStorage.getItem(VIEW); } catch {}
  if (!VIEWS.some(([id]) => id === v)) v = 'split';
  return narrow && v === 'split' ? 'plan' : v;
}

// Where new projects start out: 'mac', a folder that each gets its own folder in, or null for the same
// place as the open project. It can still be changed for each one as it's made (showProjects in main.js).
const NEW = 'home-planner-new-projects';
export function newPlace() {
  try { return localStorage.getItem(NEW) || null; } catch { return null; }
}
const setNewPlace = to => { try { to ? localStorage.setItem(NEW, to) : localStorage.removeItem(NEW); } catch {} };

// kit: { narrow() (a phone), snap() -> { on, size }, setSnap({ on, size }) }
export function createSettings(kit) {
  const dlg = h('dialog', { id: 'settings-dlg', 'aria-labelledby': 'settings-title' });
  document.body.append(dlg);
  // a row of choices: picking one draws the window again, and keeps the keyboard where it was
  const pick = (label, value, options, set) => segment(label, value, options, v => {
    set(v);
    render();
    dlg.querySelector(`[aria-label="${label}"] [aria-pressed=true]`)?.focus();
  });
  let problem = null; // with the folder just picked
  async function pickFolder() {
    const got = await chooseFolder();
    problem = got?.hasPlan ? 'That folder is a project itself. Choose the one it’s in, and each new project gets its own folder there.' : null;
    if (got && !problem) setNewPlace(got.folder);
    render();
  }
  function newProjects() {
    const place = newPlace(), dir = place !== 'mac' && place;
    return [
      h('h3', {}, 'Keep new projects'),
      pick('Keep new projects', dir ? 'folder' : place || 'same', [['same', 'Same as this one'], ['mac', 'On this Mac'], ['folder', 'In a folder']], v => {
        problem = null;
        if (v !== 'folder') setNewPlace(v === 'mac' ? v : null);
        else if (!dir) pickFolder();
      }),
      problem && h('p', { class: 'problem', role: 'alert' }, problem),
      dir && h('p', { class: 'storage-where' }, 'In ', h('b', { title: dir }, shortPath(dir))),
      dir && h('button', { onclick: pickFolder }, 'Choose a different folder…'),
      h('p', { class: 'note' }, dir ? 'Each new project gets its own folder in there.' : place ? 'New projects stay on this Mac.' : 'The same place as the open project: on this Mac, or in a folder beside its own.',
        ' Projects you already have don’t move.'),
    ];
  }
  function render() {
    const snap = kit.snap(), narrow = kit.narrow();
    const grid = pick('Grid size', snap.size, [[1, '1 cm'], [5, '5 cm'], [10, '10 cm'], [25, '25 cm']], size => kit.setSnap({ size }));
    if (!snap.on) grid.childNodes.forEach(b => (b.disabled = true));
    dlg.replaceChildren(
      h('div', { class: 'head' }, h('h2', { id: 'settings-title' }, 'Settings'), h('button', { onclick: () => dlg.close() }, 'Done')),
      h('h3', {}, 'Appearance'),
      pick('Appearance', theme(), [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], setTheme),
      h('p', { class: 'note' }, `Automatic matches your ${/iPhone|iPad|Android/.test(navigator.userAgent) ? 'device' : 'computer'}. Prints and saved pictures always stay light.`),
      h('h3', {}, 'Open with'),
      pick('Open with', firstView(narrow), narrow ? VIEWS.filter(([id]) => id !== 'split') : VIEWS, v => { try { localStorage.setItem(VIEW, v); } catch {} }),
      h('p', { class: 'note' }, 'What you see first when you open Home Planner.'),
      h('h3', {}, 'Snapping'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: snap.on, onchange: e => { kit.setSnap({ on: e.target.checked }); grid.childNodes.forEach(b => (b.disabled = !e.target.checked)); } }), 'Snap to walls, corners and furniture'),
      grid,
      h('p', { class: 'note' }, 'Also in the Snap menu under the plan.'),
      ...(canUseFolder ? newProjects().filter(Boolean) : []),
      ...(counted ? [h('h3', {}, 'Privacy'), h('p', { class: 'note' }, 'Visits to this website are counted anonymously. Your plans are never sent.')] : []));
  }
  return () => {
    if (dlg.open) return;
    problem = null;
    render();
    dlg.showModal();
  };
}
