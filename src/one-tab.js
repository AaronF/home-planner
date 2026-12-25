// In the browser, only the newest tab saves: two would each write their own copy of the plan over the
// other's. Every tab takes the same lock as it opens, which tells the tab that had it to stop.
import { canUseFolder } from './folder.js';

let stop = false;
export const stopped = () => stop; // checked before anything's saved

// onStop: called once, if a newer tab takes over
export function claimTab(onStop) {
  if (canUseFolder || !navigator.locks) return; // the Mac app only has one window
  navigator.locks.request('home-planner-tab', { steal: true }, () => new Promise(() => {})).catch(e => {
    if (e.name !== 'AbortError') return; // (couldn't take the lock at all: carry on as normal)
    stop = true;
    onStop();
  });
  // brought back by the Back button exactly as it was left, so its plan could be an old one
  addEventListener('pageshow', e => e.persisted && location.reload());
}
