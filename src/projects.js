// Projects: separate plans (a house each), each with its own saved versions. A project is kept in a
// plans folder (the Mac app's "Where plans are saved", which can sync between Macs) or on this Mac.
//
// Which projects there are is kept per Mac, in localStorage. The open project's plan and saved
// versions are in localStorage too, under the keys the app has always used (STORE, VERSIONS), so
// everything else works as it did; CACHED says whose they are. A project on this Mac also keeps a copy
// in IndexedDB, which is where it lives while another project is open. Switching points the storage
// at the other project, puts its plan in the cache and reloads the page.
import * as folder from './folder.js';
import { stopped } from './one-tab.js';
import { copyModelToFolder, getModel, projectStore, putModel } from './models.js';

export const STORE = 'home-planner', VERSIONS = 'home-planner-versions';
const LIST = 'home-planner-projects', OPEN = 'home-planner-project', CACHED = 'home-planner-cached';
const uid = () => Math.random().toString(36).slice(2, 9);
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

let list = [], current = null;
export const all = () => list;
export const open = () => current;
const store = () => stopped() || localStorage.setItem(LIST, JSON.stringify(list));

// A project's name from its folder: …/House/12 Example Street/Home Planner is "12 Example Street".
export function nameOf(dir) {
  const parts = dir.split('/').filter(Boolean);
  return (parts.at(-1) === 'Home Planner' && parts.length > 1 ? parts.at(-2) : parts.at(-1)) || 'My home';
}

// At startup: which project is open (making the first one, from whatever's here, on first run).
// Returns a warning to show, if any.
export function setup() {
  const dir = folder.folderInfo().folder;
  list = read(LIST) || [];
  if (!list.length) { // first run with projects: what's here now becomes the first project; nothing is moved
    current = { id: uid(), name: dir ? nameOf(dir) : 'My home', folder: dir || null };
    list = [current];
    localStorage.setItem(CACHED, current.id);
    if (!dir) keep(current, 'plan', localStorage.getItem(STORE)).then(() => keep(current, 'versions', localStorage.getItem(VERSIONS) || '[]')).catch(() => {});
  } else {
    current = list.find(p => p.id === localStorage.getItem(OPEN)) || list[0];
    // the storage points somewhere else (e.g. changed in Where plans are saved): go by the storage
    if (dir && current.folder !== dir) current = list.find(p => p.folder === dir) || add({ name: nameOf(dir), folder: dir });
    // stopped half way through switching to a project on this Mac: stay with the one in the cache
    if (!dir && !current.folder && localStorage.getItem(CACHED) !== current.id) current = list.find(p => p.id === localStorage.getItem(CACHED) && !p.folder) || current;
  }
  current.opened = new Date().toISOString();
  localStorage.setItem(OPEN, current.id);
  store();
  if (current.folder && !dir) return `Couldn’t find the folder for “${current.name}” (${current.folder}). This is the copy kept on this Mac; changes made now won’t reach the folder.`;
  return null;
}
// Is the plan in the cache this project's?
export const cacheIsMine = () => localStorage.getItem(CACHED) === current.id;

function add(p) {
  const q = { id: uid(), ...p };
  list.push(q);
  store();
  return q;
}
export function update(p, changes) {
  Object.assign(p, changes);
  store();
}

// A project on this Mac: its plan (JSON text) or versions (JSON text) into IndexedDB.
export const keep = async (p, what, json) => stopped() || projectStore.put(`${p.id}:${what}`, json);
const kept = async (p, what) => projectStore.get(`${p.id}:${what}`);

// Switch to project p (start: a plan and versions for a new one), then reload. Throws if p can't be
// opened, leaving everything as it was.
export async function switchTo(p, start) {
  const before = folder.folderInfo().folder;
  if (folder.canUseFolder && !folder.setFolder(p.folder || null)) throw new Error('its folder couldn’t be used');
  try {
    let plan, versions;
    if (start) {
      plan = JSON.stringify(start.plan);
      versions = JSON.stringify(start.versions || []);
      if (p.folder) {
        if (!folder.writePlan(plan) || !folder.writeJSON('versions.json', start.versions || [])) throw new Error('its folder couldn’t be written to');
        const ids = new Set([...start.plan.rooms.flatMap(r => r.items.map(i => i.modelId)), ...start.plan.levels.map(l => l.trace?.imageId)].filter(Boolean));
        for (const id of ids) { const rec = await getModel(id); if (rec) await copyModelToFolder(id, rec); } // so another Mac has them
      } else {
        await keep(p, 'plan', plan);
        await keep(p, 'versions', versions);
      }
    } else if (p.folder) {
      const f = folder.readPlanFile();
      if (!f) throw new Error('there’s no plan in its folder');
      plan = JSON.stringify(f.plan);
      versions = JSON.stringify(folder.readJSON('versions.json') || []);
    } else {
      plan = await kept(p, 'plan');
      versions = (await kept(p, 'versions')) || '[]';
      if (!plan) throw new Error(`its plan isn’t ${folder.HERE}`);
    }
    localStorage.setItem(STORE, plan);
    localStorage.setItem(VERSIONS, versions);
    localStorage.setItem(CACHED, p.id);
    localStorage.setItem(OPEN, p.id);
  } catch (e) {
    if (folder.canUseFolder) folder.setFolder(before);
    throw e;
  }
  location.reload();
}

// A new project: kept in a folder (dir) or on this Mac (no dir), starting with start = { plan, versions }.
export async function create(name, dir, start) {
  const p = add({ name, folder: dir || null });
  try {
    await switchTo(p, start);
  } catch (e) {
    list = list.filter(x => x !== p);
    store();
    throw e;
  }
}

// Off the list. A folder is left as it is; a project on this Mac is deleted.
export async function remove(p) {
  if (p === current) return;
  list = list.filter(x => x !== p);
  store();
  if (!p.folder) { await projectStore.delete(`${p.id}:plan`); await projectStore.delete(`${p.id}:versions`); }
}

// Another project's plan, to bring rooms in from (and its models, so they come too).
export async function planOf(p) {
  if (!p.folder) return JSON.parse((await kept(p, 'plan')) || 'null');
  const f = folder.readFrom(p.folder, 'plan.json');
  if (!f?.plan) return null;
  for (const id of new Set(f.plan.rooms.flatMap(r => r.items.map(i => i.modelId)).filter(Boolean))) {
    if (await getModel(id)) continue;
    const data = await folder.readBinFrom(p.folder, `models/${id}`);
    if (data) await putModel(id, { name: folder.readFrom(p.folder, `models/${id}.json`)?.name || 'model', data });
  }
  return f.plan;
}
