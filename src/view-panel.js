// The 3D view's settings, shown in the side panel: how it's lit (with the sky at the chosen time and month,
// and the year's daylight underneath), the walls and roof, and how much of the home to show. The cards'
// pictures are of the plan itself (previews in view3d.js).
import { h, segment, choice } from './dom.js';
import { solarTime, summerTime, sunPosition, sunTimes } from './geom.js';
import { BY_TYPE } from './furniture.js';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FROM = 4, TO = 23; // the part of the day shown
export const hhmm = t => { const m = Math.round(t * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const hoursText = t => { const m = Math.round(t * 60); return `${Math.floor(m / 60)} h ${m % 60} min`; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

const STARS = [[24, 22, 1.1], [58, 46, .8], [83, 17, 1.3], [121, 38, .8], [150, 14, 1], [179, 52, .8], [204, 24, 1.2], [238, 60, .9], [263, 19, 1.1], [40, 78, .8], [102, 70, .9]];
const SKY = `<svg aria-hidden="true" viewBox="0 0 288 156">
<defs><linearGradient id="skyfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient></defs>
<rect width="288" height="122" fill="url(#skyfill)"/>
<g data-k="stars" fill="#fff">${STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
<path data-k="arc" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="2 5" stroke-linecap="round" opacity=".85"/>
<g data-k="sun"><circle r="19" fill="#ffd45c" opacity=".28"/><circle data-k="disc" r="11"/></g>
<g data-k="moon"><circle r="17" fill="#dfe8ff" opacity=".14"/><path d="M4.500 -10A11 11 0 1 0 10.500 3.500 9 9 0 0 1 4.500 -10z" fill="#f3f1e4"/></g>
<rect data-k="ground" y="122" width="288" height="34"/>
<g transform="translate(222 103)"><path data-k="ground" d="M-3 7L18 -7 39 7z"/><rect data-k="ground" y="6" width="36" height="14"/><rect data-k="pane" x="6" y="10" width="7" height="6"/><rect data-k="pane" x="23" y="10" width="7" height="6"/></g>
</svg>`;

// kit: { renderPanel, close (shuts the panel), addRoof (shows the roofs to choose from) }
export function createViewPanel(app, view, kit) {
  let timer = null, shown = null; // the cards on screen: { light: [...], shell: [...] }

  const lat = () => app.state.site.lat;
  const times = m => sunTimes(lat(), m, summerTime(m));
  const isDark = (t = app.sunHour, m = app.sunMonth) => { const { rise, set } = times(m); return t < rise || t > set; };
  const lift = t => sunPosition(lat(), app.sunMonth, solarTime(app.sunMonth, t, summerTime(app.sunMonth))).alt;

  // The cards' pictures, a moment after things settle (each takes the graphics card a few thousandths of a second).
  function takePictures() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!shown?.light[0].isConnected) return;
      const day = isDark() ? 13 : app.sunHour, plain = { trueColour: false };
      const pics = view.previews([
        { ...plain, lighting: 'even' }, { ...plain, lighting: 'sun', sunHour: day }, { ...plain, lighting: 'evening' },
        { cutaway: true, showRoof: false }, { cutaway: false, showRoof: false }, { cutaway: false, showRoof: true },
      ]);
      pics?.forEach((src, i) => ([...shown.light, ...shown.shell][i].style.backgroundImage = `url(${src})`));
    }, 250);
  }
  const card = (name, on, pick) => h('button', { class: 'pic', 'aria-pressed': String(on), onclick: pick }, h('i'), name);
  const change = to => { Object.assign(app, to); app.refresh(); kit.renderPanel(); };

  // ---- the sky and the year ----
  function sunlight() {
    const clock = h('b'), length = h('span'), sky = h('div', { class: 'sky' }), rise = h('span'), set = h('span'), note = h('p', { class: 'note' }), now = h('span', { class: 'now' });
    sky.innerHTML = SKY;
    const part = k => sky.querySelectorAll(`[data-k=${k}]`), stops = sky.querySelectorAll('stop');
    const slider = h('input', { type: 'range', min: FROM, max: TO, step: 0.25, value: app.sunHour, 'aria-label': 'Time of day', oninput: () => {
      app.sunHour = +slider.value;
      app.lighting = isDark() ? 'evening' : 'sun';
      draw();
      app.refresh();
      takePictures();
    } });
    sky.append(rise, set, slider);
    const y = t => 6 + ((clamp(t, FROM, TO) - FROM) / (TO - FROM)) * 78; // down the year strip
    const months = MONTHS.map((name, i) => {
      const t = times(i + 1), text = `${name}, light from ${hhmm(t.rise)} to ${hhmm(t.set)}`;
      return h('button', { title: text, 'aria-label': text, onclick: () => {
        app.sunMonth = i + 1;
        app.lighting = isDark() ? 'evening' : 'sun';
        draw();
        app.refresh();
        takePictures();
      } }, h('i', { style: `top:${y(t.rise)}px;height:${Math.max(4, y(t.set) - y(t.rise))}px` }), h('b', {}, name[0]));
    });

    function draw() {
      const t = times(app.sunMonth), hour = app.sunHour, a = lift(hour), dark = isDark();
      const day = clamp(a / 0.35, 0, 1), night = clamp(-a / 0.16, 0, 1), glow = (top, dusk, late) => (a >= 0 ? mix(dusk, top, day) : mix(dusk, late, night));
      const px = v => 8 + ((clamp(v, FROM, TO) - FROM) / (TO - FROM)) * 272, py = v => 122 - v * 88;
      clock.textContent = slider.ariaValueText = hhmm(hour);
      length.textContent = `${MONTHS[app.sunMonth - 1]}, ${hoursText(t.set - t.rise)} of light`;
      stops[0].setAttribute('stop-color', glow('#5b9fd6', '#5a6fa3', '#0f1830'));
      stops[1].setAttribute('stop-color', glow('#cfe6f5', '#f3b184', '#26355c'));
      part('ground').forEach(el => el.setAttribute('fill', glow('#4a5f50', '#3b4654', '#1a2233')));
      part('pane').forEach(el => el.setAttribute('fill', dark ? '#ffd27a' : '#dcebf5'));
      part('stars')[0].setAttribute('opacity', night);
      const from = Math.max(FROM, t.rise), to = Math.min(TO, t.set), n = 32;
      part('arc')[0].setAttribute('d', to > from ? Array.from({ length: n + 1 }, (_, k) => { const v = from + ((to - from) * k) / n; return `${k ? 'L' : 'M'}${px(v).toFixed(1)} ${py(Math.max(0, lift(v))).toFixed(1)}`; }).join('') : '');
      part('sun')[0].setAttribute('opacity', a >= -0.03 ? 1 : 0);
      part('sun')[0].setAttribute('transform', `translate(${px(hour).toFixed(1)} ${py(Math.max(a, 0.02)).toFixed(1)})`);
      part('disc')[0].setAttribute('fill', mix('#ff9a4d', '#ffd84f', day));
      part('moon')[0].setAttribute('opacity', a < -0.03 ? 1 : 0);
      part('moon')[0].setAttribute('transform', `translate(${clamp(px(hour), 20, 268).toFixed(1)} ${py(0.25 + Math.min(0.5, -a) * 1.1).toFixed(1)})`);
      rise.hidden = set.hidden = t.set - t.rise > 23.9 || t.set - t.rise < 0.1;
      rise.textContent = hhmm(t.rise);
      set.textContent = hhmm(t.set);
      rise.style.left = `${clamp(px(t.rise), 22, 266) / 2.88}%`;
      set.style.left = `${clamp(px(t.set), 22, 266) / 2.88}%`;
      months.forEach((b, i) => b.setAttribute('aria-pressed', String(i === app.sunMonth - 1)));
      now.style.top = `${y(hour)}px`;
      note.textContent = lightText();
      shown?.light.forEach((el, i) => el.parentElement.setAttribute('aria-pressed', String(['even', 'sun', 'evening'][i] === app.lighting)));
    }
    draw();
    return [h('div', { class: 'clock' }, clock, length), sky, h('div', { class: 'year' }, months, now), note];
  }

  // "At 20:00 it's light from April to August."
  function lightText() {
    const lit = MONTHS.map((_, i) => !isDark(app.sunHour, i + 1)), n = lit.filter(Boolean).length, dark = isDark();
    if (dark && !n) return 'It’s dark at this time all year, so your lamps are on.';
    const start = lit.findIndex((on, i) => on && !lit[(i + 11) % 12]), end = lit.findIndex((on, i) => on && !lit[(i + 1) % 12]);
    const when = n === 12 ? 'all year' : start === end ? `only in ${MONTHS[start]}` : `from ${MONTHS[start]} to ${MONTHS[end]}`;
    return `${dark ? 'It’s dark, so your lamps are on. ' : ''}At ${hhmm(app.sunHour)} it’s light ${when}.`;
  }

  // Lighting: even, daylight at the chosen time (or the middle of the day, if that's dark), or evening
  // (or after sunset, if it isn't yet).
  function setLight(l) {
    if (l === 'sun' && isDark()) app.sunHour = 13;
    if (l === 'evening' && !isDark()) app.sunHour = Math.min(22.5, Math.ceil((times(app.sunMonth).set + 1) * 4) / 4);
    if (l !== 'even') app.trueColour = false;
    change({ lighting: l });
  }

  function panel() {
    const { state } = app, roof = state.rooms.some(r => r.items.some(i => BY_TYPE[i.type]?.roof));
    const shell = app.showRoof ? 'roof' : app.cutaway ? 'cut' : 'full';
    const light = [['even', 'Even'], ['sun', 'Daylight'], ['evening', 'Evening']].map(([v, name]) => card(name, app.lighting === v, () => setLight(v)));
    const shells = [
      card('Cut away', shell === 'cut', () => change({ cutaway: true, showRoof: false })),
      card('Full height', shell === 'full', () => change({ cutaway: false, showRoof: false })),
      card('With roof', shell === 'roof', () => change({ cutaway: false, showRoof: true })),
    ];
    shown = { light: light.map(b => b.firstChild), shell: shells.map(b => b.firstChild) };
    takePictures();
    const room = state.rooms.find(r => r.id === app.focus);
    return [
      h('div', { class: 'head' }, h('h2', {}, '3D view'), h('button', { onclick: kit.close }, 'Done')),
      h('h3', {}, 'Light'),
      h('div', { class: 'cards3' }, light),
      app.lighting === 'even' ? [
        h('p', { class: 'note' }, 'Best for judging layout and colour.'),
        h('label', { class: 'check', title: 'Shows paint exactly as picked, without light and shade' }, h('input', { type: 'checkbox', checked: !!app.trueColour, onchange: e => change({ trueColour: e.target.checked }) }), 'Paint without shading'),
      ] : sunlight(),
      h('h3', {}, 'Walls and roof'),
      h('div', { class: 'cards3' }, shells),
      h('p', { class: 'note' }, shell === 'cut' ? 'Walls nearest you are hidden so you can see in.' : shell === 'full' ? 'Every wall stays up as you turn the house.' : roof ? 'The finished house from outside.' : 'There’s no roof on this home yet.'),
      shell === 'roof' && !roof && h('button', { class: 'wide', onclick: kit.addRoof }, 'Choose a roof'),
      state.rooms.length > 1 && [
        h('h3', {}, 'Show'),
        segment('How much to show', room ? 'one' : 'all', [['all', 'Whole home'], ['one', 'Just one room']], v => app.setFocus(v === 'all' ? null : (app.sel?.roomId || app.levelRooms()[0]?.id || state.rooms[0].id))),
        room && choice('Room', room.id, state.rooms.map(r => [r.id, r.name]), id => app.setFocus(id)),
      ],
      state.levels.length > 1 && !room && choice('Floors', app.show3d, [['below', 'This floor and the ones below'], ['this', 'This floor only'], ['all', 'All floors']], v => { change({ show3d: v }); view.frame(); }),
      h('button', { class: 'wide', style: 'margin-top:16px', onclick: () => view.frame() }, 'Centre the house'),
    ];
  }
  // Finished with: let go of the pictures' scene.
  function closed() {
    clearTimeout(timer);
    shown = null;
    view.previews(null);
  }
  return { panel, closed, setLight };
}
