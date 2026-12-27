/* sync/onedrive-ui.js — OneDrive sync, part 3: status text, sync button, sign-out, background triggers */

/* --- UI --- */
function syText() {
  const st = SY.st;
  if (!st || !st.on) return 'Not signed in. Your data stays only in this browser.';
  const t = st.last ? new Date(st.last).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}) : '';
  return (
    {
      ok: 'Synced' + (t ? ' at ' + t : ''),
      syncing: SY.msg || 'Syncing…',
      offline: 'Offline — changes will upload when the connection is back',
      signin: 'Please sign in again',
      error: 'Sync error: ' + (SY.err || 'unknown') + ' (will retry)',
      off: 'Ready',
      stopped: 'Sync stopped — press “Sync now” to continue'
    }[SY.state] || ''
  );
}
function syUi(s, e) {
  if (s) SY.state = s;
  if (e) SY.err = e.message;
  const b = $('#sy'),
    st = SY.st,
    on = st && st.on;
  if (b) {
    b.style.display = on ? '' : 'none';
    const bad = SY.state == 'signin' || SY.state == 'error' || SY.state == 'offline';
    b.style.color = bad ? 'var(--err)' : SY.state == 'ok' ? 'var(--pri)' : '';
    b.style.animation = SY.state == 'syncing' ? 'syp 1s infinite' : '';
    b.title = 'OneDrive sync — ' + syText();
    const p = b.querySelector('path');
    if (p) p.setAttribute('d', bad ? IC.cloud_off : IC.cloud);
  }
  const sb = $('#systop');
  if (sb) sb.style.display = SY.state == 'syncing' ? '' : 'none';
  const t = $('#sys');
  if (t) t.textContent = syText();
  const t2 = $('#sys2');
  if (t2) t2.textContent = syText();
}
function syClick() {
  if (SY.state == 'signin') syLogin();
  else syncRun('manual');
}
async function syOut() {
  if (!(await ask('Sign out of OneDrive? Data stays on this device and in OneDrive.'))) return;
  localStorage.removeItem('gp_auth');
  localStorage.removeItem('gp_on');
  syLog('Signed out of OneDrive');
  SY.st = {
    on: false,
    delta: '',
    root: '',
    cards: {},
    dirty: {},
    del: {},
    up: {},
    selfDel: {},
    rec: 0,
    fx: {meta: {etag: '', h: '', mod: 0, dirty: 0}, legacy: {etag: '', h: '', mod: 0, dirty: 0}},
    last: 0
  };
  await idbPut('k', 'sync', SY.st);
  SY.state = 'off';
  syUi();
  settings();
}
function syCtl() {
  const on = SY.st && SY.st.on;
  return h(
    'div',
    {style: 'display:flex;flex-direction:column;gap:6px'},
    on
      ? h(
          'div',
          {cls: 'row', style: 'margin:0'},
          h('button', {onclick: () => syncRun('manual')}, ic('cloud', 18), 'Sync now'),
          h('button', {onclick: syOut}, 'Sign out')
        )
      : h('button', {onclick: syLogin}, ic('cloud', 18), 'Sign in with Microsoft'),
    h('div', {id: 'sys', cls: 'mut', style: 'font-size:12px'}, syText()),
    h(
      'select',
      {
        title: 'Automatic synchronization',
        onchange: e => {
          localStorage.setItem('gp_symode', e.target.value);
          syLog('Auto-sync mode: ' + e.target.selectedOptions[0].textContent);
          if (e.target.value == 'chg') syKick(1000, 'mode changed');
        }
      },
      [
        ['chg', 'Auto: on changes, on open/close, every 5 min'],
        ['1', 'Auto: every 1 min'],
        ['5', 'Auto: every 5 min'],
        ['15', 'Auto: every 15 min'],
        ['30', 'Auto: every 30 min'],
        ['60', 'Auto: every hour'],
        ['man', 'Off — manual only (cloud button)']
      ].map(([v, l]) => h('option', {value: v, selected: v == syMode()}, l))
    ),
    h('button', {onclick: syLogDlg}, ic('list', 18), 'Show sync log')
  );
}
document.addEventListener('visibilitychange', () => {
  if (SY.st && SY.st.on) {
    if (document.hidden) {
      if (syMode() == 'chg') setTimeout(() => syncRun('app hidden'), 800);
    } else syKick(500, 'app opened');
  }
});
addEventListener('online', () => {
  SY.fail.clear();
  syKick(1000, 'back online');
});
setInterval(() => {
  const m = syMode(),
    min = m == 'chg' ? 5 : +m;
  if (!min || document.hidden || !SY.st || !SY.st.on || SY.busy) return;
  if (Date.now() - (SY.st.last || 0) >= min * 60000 - 5000) syncRun('periodic');
}, 30000);
