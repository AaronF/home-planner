// Plans kept in a folder you choose (Mac app only; the files are described in electron/folder.js).
// plan.json carries a revision: each save records the revision it was based on, so a change that
// arrives from another Mac can be told apart: built on ours (just load it) or made at the same time
// as ours (a conflict: keep both).
const api = window.homePlannerApp; // only in the Mac app

export const canUseFolder = !!api;
export const HERE = api ? 'on this Mac' : 'in this browser'; // where plans are when they're not in a folder
export const folderInfo = () => (api ? api.folderInfo() : { folder: null });
export const inFolder = () => !!folderInfo().folder;
export const onFolderChange = fn => api?.onChange(fn);
export const chooseFolder = () => api.choose();
export const setFolder = dir => api.setFolder(dir);
export const newFolder = (name, parent) => api.newFolder(name, parent); // in parent, or beside the open one; { folder } or { error }
export const shortPath = dir => dir.replace(/^\/Users\/[^/]+/, '~');
// Another project's folder, read only (bringing rooms in from it).
export function readFrom(dir, name) {
  try { return JSON.parse(api.readFrom(dir, name)); } catch { return null; }
}
export const readBinFrom = (dir, name) => api.readBinFrom(dir, name);

let myRev = null; // revision of the plan.json we last wrote or loaded

export function readPlanFile() {
  try {
    const f = JSON.parse(api.read('plan.json'));
    return Array.isArray(f?.plan?.rooms) ? f : null;
  } catch {
    return null;
  }
}
export const adopt = file => (myRev = file.rev);

// planJson: the plan as JSON text. Returns false if it couldn't be written.
export function writePlan(planJson) {
  const rev = crypto.randomUUID(), { host } = folderInfo();
  const ok = api.write('plan.json', `{"rev":"${rev}","base":${JSON.stringify(myRev)},"by":${JSON.stringify(host)},"savedAt":"${new Date().toISOString()}","plan":${planJson}}`);
  if (ok) myRev = rev;
  return ok;
}

// What to do with a plan.json that changed on disk: 'ours' (nothing), 'newer' (built on ours: load
// it) or 'conflict' (both Macs changed it).
export const compare = file => (file.rev === myRev ? 'ours' : file.base === myRev ? 'newer' : 'conflict');

export function readJSON(name) {
  try { return JSON.parse(api.read(name)); } catch { return null; }
}
export const writeJSON = (name, value) => api.write(name, JSON.stringify(value));
