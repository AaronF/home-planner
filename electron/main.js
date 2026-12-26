// Mac app shell: one window showing the built planner (dist/). Plans, versions and models are kept
// in the app's own storage, exactly as in the browser.
//
// That storage lives in ~/Library/Application Support/Home Planner, outside the app, so it survives
// quitting, reinstalling and updating. It's tied to the productName and to loading the page from
// file://; change either and a new version starts with empty storage.
import { app, BrowserWindow, Menu, MenuItem, dialog, ipcMain, nativeTheme, shell } from 'electron';
import path from 'node:path';
import pkg from '../package.json' with { type: 'json' };
import { isNewer, latestRelease } from './updates.js';
import { setupFolder } from './folder.js';

// development runs (npm run app) get their own storage, so they can't touch real plans
if (!app.isPackaged) app.setPath('userData', app.getPath('userData') + ' (dev)');

const current = `${app.getVersion()} (${pkg.buildNumber})`; // as in About; build/number.js counts the builds
const repo = pkg.repository.replace(/^github:/, '');

// Tell people when a newer release is out. At launch it stays quiet unless there is one;
// from the menu it always answers.
async function checkForUpdates(win, asked) {
  const latest = await latestRelease(repo);
  if (latest && isNewer(latest.version, app.getVersion())) {
    const { response } = await dialog.showMessageBox(win, {
      message: `Home Planner ${latest.version} is available`,
      detail: `You have ${current}. Download the new version, then drag it into Applications to replace this one. Your plans are kept.`,
      buttons: ['Download', 'Later'],
    });
    if (response === 0) shell.openExternal(latest.url);
  } else if (asked) {
    await dialog.showMessageBox(win, latest
      ? { message: 'You’re up to date', detail: `You have ${current}, the latest version.` }
      : { message: 'Couldn’t check for updates', detail: 'You might be offline, or the releases page isn’t public.' });
  }
}

const paper = () => (nativeTheme.shouldUseDarkColors ? '#1c1e21' : '#ffffff');

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, backgroundColor: paper(),
    show: false, // until the page has said whether it's light or dark, so it doesn't flash
    webPreferences: { preload: path.join(import.meta.dirname, 'preload.cjs') }, // folder storage
  });
  win.once('ready-to-show', () => win.show());
  // the title bar, menus and dialogs match what's chosen in the app (see src/theme.js)
  ipcMain.on('theme', (e, to) => { nativeTheme.themeSource = to === 'light' || to === 'dark' ? to : 'system'; });
  nativeTheme.on('updated', () => win.isDestroyed() || win.setBackgroundColor(paper()));
  setupFolder(win);
  win.loadFile(path.join(import.meta.dirname, '../dist/index.html'));
  // shopping-list links open in the normal browser, not inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // the page can read and write the plans folder, so nothing else may ever load in its place
  const page = url => url.split(/[?#]/)[0];
  win.webContents.on('will-navigate', e => { if (page(e.url) !== page(win.webContents.getURL())) e.preventDefault(); });

  const menu = Menu.getApplicationMenu();
  menu.items[0].submenu.insert(1, new MenuItem({ label: 'Check for Updates…', click: () => checkForUpdates(win, true) }));
  menu.items[0].submenu.insert(2, new MenuItem({ type: 'separator' }));
  menu.items[0].submenu.insert(3, new MenuItem({ label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => win.webContents.send('settings') }));
  Menu.setApplicationMenu(menu);
  if (app.isPackaged) checkForUpdates(win, false);
});

app.on('window-all-closed', () => app.quit());
