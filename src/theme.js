// Light or dark. 'auto' follows the computer or phone. The choice stays on this device, not in the plan.
// index.html sets the first one before anything shows, so there's no flash of the wrong one.
const KEY = 'home-planner-theme', system = matchMedia('(prefers-color-scheme: dark)');
let choice = 'auto', changed = () => {};
try { choice = localStorage.getItem(KEY) || 'auto'; } catch {}

export const theme = () => choice;
export const isDark = () => choice === 'dark' || (choice === 'auto' && system.matches);
export const onTheme = fn => (changed = fn);

function apply() {
  document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
  window.homePlannerApp?.theme?.(choice); // the Mac app's title bar and menus match
  changed();
}
export function setTheme(to) {
  choice = to;
  try { localStorage.setItem(KEY, to); } catch {}
  apply();
}
system.addEventListener('change', () => choice === 'auto' && apply());
apply();
