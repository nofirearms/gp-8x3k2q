/* core/utils.js — Time, date and formatting helpers */

const p2 = n => String(n).padStart(2, '0'),
  mmss = s => p2(Math.floor(s / 60)) + ':' + p2(s % 60),
  hms = s => p2(Math.floor(s / 3600)) + ':' + mmss(s % 3600);
const fd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()),
  dayOff = () => {
    const [a, b] = ((S.set || {}).dayStart || '00:00').split(':');
    return (+a * 60 + +b) * 60000;
  },
  dkey = ts => fd(new Date(ts - dayOff())),
  today = () => dkey(Date.now()),
  addDays = n => {
    const d = new Date(Date.now() - dayOff());
    d.setDate(d.getDate() + n);
    return fd(d);
  };

/* Button with a second action on long press (or right click): accent dot in the corner,
   a 1px outline fills while it is held, the action runs when the outline is full */
const HOLD_MS = 500;
function holdBtn(b, action) {
  let t = 0,
    fired = false,
    x = 0,
    y = 0;
  const stop = () => {
      clearTimeout(t);
      b.classList.remove('holding');
    },
    run = () => {
      stop();
      fired = true;
      action(b);
    };
  b.classList.add('hold');
  b.style.setProperty('--hold', HOLD_MS + 'ms');
  b.addEventListener('pointerdown', e => {
    fired = false;
    if (e.button > 0) return;
    x = e.clientX;
    y = e.clientY;
    stop();
    b.classList.add('holding');
    t = setTimeout(run, HOLD_MS);
  });
  b.addEventListener('pointermove', e => {
    if (Math.hypot(e.clientX - x, e.clientY - y) > 10) stop();
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => b.addEventListener(k, stop));
  b.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (!fired) run();
  });
  const click = b.onclick;
  b.onclick = e => {
    if (fired && e.detail) {
      fired = false;
      return;
    }
    click && click.call(b, e);
  };
  return b;
}
/* small list that drops down under a button */
function popMenu(btn, title, items) {
  document.querySelectorAll('.popm').forEach(x => x.remove());
  const r = btn.getBoundingClientRect(),
    m = h(
      'div',
      {cls: 'popm'},
      h('div', {cls: 'mut', style: 'font-size:11px;padding:2px 8px'}, title),
      ...items.map(i =>
        h(
          'button',
          {
            cls: 'chip' + (i.on ? ' on' : ''),
            onclick: () => {
              m.remove();
              i.pick();
            }
          },
          ...[].concat(i.label)
        )
      )
    );
  m.style.left = Math.max(6, Math.min(r.left, innerWidth - 150)) + 'px';
  m.style.top = r.bottom + 4 + 'px';
  document.body.append(m);
  if (r.bottom + 4 + m.offsetHeight > innerHeight) m.style.top = Math.max(6, r.top - 4 - m.offsetHeight) + 'px';
  const off = e => {
    if (m.contains(e.target)) return;
    m.remove();
    document.removeEventListener('pointerdown', off, true);
  };
  setTimeout(() => document.addEventListener('pointerdown', off, true), 0);
}
