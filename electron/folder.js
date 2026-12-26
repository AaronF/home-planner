// Keeping plans in a folder you choose (e.g. in Google Drive or iCloud Drive, to sync between Macs).
// The page still keeps everything in its own storage as before; when a folder is set it also reads
// from and writes to these files there:
//   plan.json      the plan, wrapped as { rev, base, by, savedAt, plan } (see src/folder.js)
//   versions.json  saved versions
//   colours.json   My colours
//   models/<id>    3D models and traced plan images (raw bytes), with models/<id>.json for the name
//   in-use.json    which Mac has it open (refreshed while open)
import { app, dialog, ipcMain } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const settingsFile = () => path.join(app.getPath('userData'), 'storage.json');
const host = os.hostname().replace(/\.local$/, '');
let folder = null, win = null, poll = null, beat = null;
const known = new Map(); // file name -> "mtime:size" when we last wrote or saw it


// Only plain names inside the folder (and models/<name>), never paths out of it.
function inFolder(name) {
  if (!folder || !/^(models\/)?[\w.-]+$/.test(name)) throw new Error('bad name');
  return path.join(folder, name);
}
const stamp = file => { try { const s = fs.statSync(file); return `${s.mtimeMs}:${s.size}`; } catch { return null; } };

// Write via a temporary file and rename, so a sync service never picks up half a file.
function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

let other = null; // another Mac that had the folder open when we started using it
function heartbeat() {
  clearInterval(beat);
  other = null;
  if (!folder) return;
  try {
    const lock = JSON.parse(fs.readFileSync(inFolder('in-use.json'), 'utf8'));
    if (lock.by !== host && Date.now() - lock.at < 3 * 60_000) other = lock.by; // open elsewhere in the last few minutes
  } catch {}
  const write = () => { try { writeAtomic(inFolder('in-use.json'), JSON.stringify({ by: host, at: Date.now() })); known.set('in-use.json', stamp(inFolder('in-use.json'))); } catch {} };
  write();
  beat = setInterval(write, 60_000);
}

// Watch for changes made on another Mac (polling: file watching is unreliable in synced folders).
function watch() {
  clearInterval(poll);
  if (!folder) return;
  for (const n of ['plan.json', 'versions.json', 'colours.json']) known.set(n, stamp(inFolder(n)));
  poll = setInterval(() => {
    const changed = ['plan.json', 'versions.json', 'colours.json'].filter(n => {
      const s = stamp(inFolder(n));
      if (s === known.get(n)) return false;
      known.set(n, s);
      return s !== null;
    });
    if (changed.length) win?.webContents.send('folder-changed', changed);
  }, 3000);
}

function setFolder(next) {
  if (folder && folder !== next) try { fs.rmSync(inFolder('in-use.json'), { force: true }); } catch {}
  folder = next;
  fs.writeFileSync(settingsFile(), JSON.stringify({ folder }));
  watch();
  heartbeat();
}

export function setupFolder(window) {
  win = window;
  // read here, not on import: development runs switch to their own storage first
  try { folder = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')).folder || null; } catch {}
  if (folder && !fs.existsSync(folder)) folder = null; // e.g. a drive that's gone
  ipcMain.on('folder-info', e => (e.returnValue = { folder, host, other }));
  ipcMain.on('folder-read', (e, name) => {
    try { e.returnValue = fs.readFileSync(inFolder(name), 'utf8'); } catch { e.returnValue = null; }
  });
  ipcMain.on('folder-write', (e, name, text) => {
    try {
      writeAtomic(inFolder(name), text);
      known.set(name, stamp(inFolder(name)));
      e.returnValue = true;
    } catch { e.returnValue = false; }
  });
  ipcMain.handle('folder-read-bin', (e, name) => {
    try { const b = fs.readFileSync(inFolder(name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } catch { return null; }
  });
  ipcMain.handle('folder-write-bin', (e, name, data) => {
    try { writeAtomic(inFolder(name), Buffer.from(data)); return true; } catch { return false; }
  });
  // Pick a folder (doesn't switch to it yet): says whether it already holds a plan.
  ipcMain.handle('folder-choose', async () => {
    const test = !app.isPackaged && process.env.HOME_PLANNER_TEST_FOLDER; // automated tests can't click the picker
    if (test) return { folder: test, hasPlan: fs.existsSync(path.join(test, 'plan.json')) };
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose where to keep your plans',
      message: 'Pick (or create) a folder, e.g. in Google Drive or iCloud Drive to use it on more than one Mac.',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    const dir = r.filePaths[0];
    return { folder: dir, hasPlan: fs.existsSync(path.join(dir, 'plan.json')) };
  });
  // A new project's folder beside the current one: for …/House/12 Example Street/Home Planner, a project
  // called Cottage goes in …/House/Cottage/Home Planner. Or, with parent (where Settings says new projects
  // go), in <parent>/Cottage. Not one that already has a plan in it.
  ipcMain.handle('folder-new', (e, name, parent) => {
    const clean = String(name).replace(/[/:\\]/g, '-').trim();
    if (!clean || clean === '.' || clean === '..') return { error: 'needs a name' };
    if (parent ? !path.isAbsolute(String(parent)) : !folder) return { error: 'there’s no folder to put it in' };
    if (parent && !fs.existsSync(parent)) return { error: `couldn’t find ${parent}` }; // e.g. a drive that's gone
    const dir = parent ? path.join(parent, clean) : path.basename(folder) === 'Home Planner' ? path.join(path.dirname(path.dirname(folder)), clean, 'Home Planner') : path.join(path.dirname(folder), clean);
    if (fs.existsSync(path.join(dir, 'plan.json'))) return { error: `there’s already a plan in ${dir}` };
    try { fs.mkdirSync(dir, { recursive: true }); return { folder: dir }; } catch (err) { return { error: err.message }; }
  });
  // Reading another project's folder (to bring rooms in from it): plain names only, as above.
  const inProject = (dir, name) => {
    if (!path.isAbsolute(String(dir)) || !/^(models\/)?[\w.-]+$/.test(name)) throw new Error('bad name');
    return path.join(dir, name);
  };
  ipcMain.on('project-read', (e, dir, name) => {
    try { e.returnValue = fs.readFileSync(inProject(dir, name), 'utf8'); } catch { e.returnValue = null; }
  });
  ipcMain.handle('project-read-bin', (e, dir, name) => {
    try { const b = fs.readFileSync(inProject(dir, name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } catch { return null; }
  });
  // Switch to a folder ("" or null = back to this Mac's own storage).
  ipcMain.on('folder-set', (e, next) => {
    try { setFolder(next || null); e.returnValue = true; } catch { e.returnValue = false; }
  });
  watch();
  heartbeat();
}

app.on('before-quit', () => { // no longer open here
  if (folder) try { fs.rmSync(inFolder('in-use.json'), { force: true }); } catch {}
});
