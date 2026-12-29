/* sync/onedrive-auth.js — OneDrive sync, part 1: config, log, sign-in (OAuth PKCE), tokens, Graph API helpers */

/* ===== OneDrive sync (v1.16) ===== */
IC.cloud =
  'M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z';
IC.cloud_off =
  'M19.35 10.04C18.67 6.59 15.64 4 12 4c-1.48 0-2.85.43-4.01 1.17l1.46 1.46C10.21 6.23 11.08 6 12 6c3.04 0 5.5 2.46 5.5 5.5v.5H19c1.66 0 3 1.34 3 3 0 1.13-.64 2.11-1.56 2.62l1.45 1.45C23.16 18.16 24 16.68 24 15c0-2.64-2.05-4.78-4.65-4.96zM3 5.27l2.75 2.74C2.56 8.15 0 10.77 0 14c0 3.31 2.69 6 6 6h11.73l2 2L21 20.73 4.27 4 3 5.27zM7.73 10l8 8H6c-2.21 0-4-1.79-4-4s1.79-4 4-4h1.73z';
const SY = {
  cid: '79c42ad7-ab51-4260-8c2e-f1c03cf1b570',
  auth: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/',
  scope: 'Files.ReadWrite.AppFolder offline_access User.Read',
  G: 'https://graph.microsoft.com/v1.0',
  redir: location.origin + location.pathname.replace(/index\.html$/, ''),
  st: null,
  busy: null,
  timer: 0,
  state: 'off',
  msg: '',
  media: new Map(),
  fail: new Set()
};
const nm = id => 'c_' + String(id).replace(/[^\w.-]/g, '_') + '.json',
  mn = id => 'm_' + String(id).replace(/[^\w.-]/g, '_');
function hs(s) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
async function idbGet(s, k) {
  const d = await idb;
  if (!d) return;
  return new Promise(r => {
    try {
      const q = d.transaction(s).objectStore(s).get(k);
      q.onsuccess = () => r(q.result);
      q.onerror = () => r();
    } catch (e) {
      r();
    }
  });
}
async function idbPut(s, k, v) {
  const d = await idb;
  if (!d) return;
  return new Promise(r => {
    try {
      const t = d.transaction(s, 'readwrite');
      t.objectStore(s).put(v, k);
      t.oncomplete = () => r(true);
      t.onerror = t.onabort = () => r(false);
    } catch (e) {
      r(false);
    }
  });
}
async function pool(a, n, f) {
  let i = 0;
  await Promise.all(
    Array.from({length: Math.min(n, a.length)}, async () => {
      while (i < a.length && !SY.stop) {
        const x = a[i++];
        await f(x);
      }
    })
  );
}
const syMeta = () =>
  JSON.stringify({folders: S.folders, decks: S.decks, presets: S.presets, algos: S.algos, set: S.set});
const b64u = b =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
/* --- sync log (v1.17) --- */
SY.log = [];
SY.lt = 0;
SY.buf = null;
SY.act = 0;
SY.n = {ul: 0, md: 0, dl: 0};
const SYACT = {up: 1, dl: 1, warn: 1, err: 1};
const syTime = t => {
  const d = new Date(t);
  return (
    (d.toDateString() == new Date().toDateString() ? '' : fd(d).slice(5) + ' ') +
    d.toLocaleTimeString([], {hour12: false})
  );
};
const syLine = e => h('div', {cls: 'll ' + (e.l || '')}, h('span', {cls: 'mut'}, syTime(e.t) + '  '), e.m);
function syAdd(e) {
  SY.log.push(e);
  if (SY.log.length > 500) SY.log.splice(0, SY.log.length - 500);
  clearTimeout(SY.lt);
  SY.lt = setTimeout(() => idbPut('k', 'synclog', SY.log), 1200);
  const b = $('#syl');
  if (b) {
    const nb = b.scrollHeight - b.scrollTop - b.clientHeight < 40;
    b.append(syLine(e));
    if (nb) b.scrollTop = b.scrollHeight;
  }
}
function syLog(m, l) {
  const e = {t: Date.now(), m: String(m), l: l || ''};
  if (SY.buf) {
    SY.buf.push(e);
    if (SYACT[e.l]) SY.act = 1;
  } else syAdd(e);
}
function syFlush() {
  const b = SY.buf || [];
  SY.buf = null;
  b.forEach(syAdd);
}
function syCap(k, m, l) {
  SY.n[k] = (SY.n[k] || 0) + 1;
  if (SY.n[k] <= 25) syLog(m, l);
}
function syCapEnd(k, label) {
  const n = SY.n[k] || 0;
  if (n > 25) syLog('… and ' + (n - 25) + ' more', k == 'dl' ? 'dl' : 'up');
  if (n) syLog(n + ' ' + label, 'ok');
}
function syLogDlg() {
  const d = $('#md');
  d.innerHTML = '';
  d.classList.add('wide');
  const box = h(
      'div',
      {id: 'syl'},
      ...(SY.log.length ? SY.log.map(syLine) : [h('div', {cls: 'mut'}, 'Nothing logged yet.')])
    ),
    st = h('div', {id: 'sys2', cls: 'mut', style: 'font-size:12px;margin:0 0 6px'}, syText());
  d.append(
    h('h3', {}, 'OneDrive sync log'),
    st,
    box,
    h(
      'div',
      {cls: 'row'},
      h('button', {cls: 'g', onclick: () => syncRun('manual')}, ic('cloud', 18), 'Sync now'),
      h(
        'button',
        {id: 'systop', onclick: syStop, style: SY.state == 'syncing' ? '' : 'display:none'},
        'Stop'
      ),
      h(
        'button',
        {
          onclick: async () => {
            try {
              await navigator.clipboard.writeText(SY.log.map(e => syTime(e.t) + '  ' + e.m).join('\n'));
              toast('Log copied');
            } catch (e) {
              toast('Could not copy the log');
            }
          }
        },
        ic('content_copy', 18),
        'Copy'
      ),
      h(
        'button',
        {
          onclick: async () => {
            SY.log = [];
            await idbPut('k', 'synclog', SY.log);
            box.replaceChildren(h('div', {cls: 'mut'}, 'Log cleared.'));
          }
        },
        'Clear'
      ),
      h('button', {onclick: () => d.close()}, 'Close')
    )
  );
  d.onclose = () => {
    d.classList.remove('wide');
    d.onclose = null;
  };
  if (!d.open) d.showModal();
  box.scrollTop = box.scrollHeight;
}
/* --- sign-in (OAuth code + PKCE, no libraries) --- */
async function syLogin() {
  if (!crypto.subtle) {
    toast('Sign-in needs https (open the GitHub Pages address)');
    return;
  }
  const v = b64u(crypto.getRandomValues(new Uint8Array(32))),
    ch = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))),
    s = b64u(crypto.getRandomValues(new Uint8Array(12)));
  await flush();
  localStorage.setItem('gp_pkce', JSON.stringify({v, s}));
  syLog('Redirecting to Microsoft sign-in…');
  await idbPut('k', 'synclog', SY.log);
  location.href =
    SY.auth +
    'authorize?' +
    new URLSearchParams({
      client_id: SY.cid,
      response_type: 'code',
      redirect_uri: SY.redir,
      scope: SY.scope,
      code_challenge: ch,
      code_challenge_method: 'S256',
      state: s,
      response_mode: 'query'
    });
}
async function tokenReq(p) {
  const r = await fetch(SY.auth + 'token', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({client_id: SY.cid, scope: SY.scope, ...p})
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || 'auth');
  const o = JSON.parse(localStorage.getItem('gp_auth') || '{}');
  localStorage.setItem(
    'gp_auth',
    JSON.stringify({
      access_token: j.access_token,
      refresh_token: j.refresh_token || o.refresh_token,
      exp: Date.now() + (j.expires_in - 120) * 1000
    })
  );
  syLog(p.grant_type == 'refresh_token' ? 'Access token refreshed' : 'Signed in to Microsoft', 'ok');
  return j.access_token;
}
async function syBoot() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return;
  const pk = JSON.parse(localStorage.getItem('gp_pkce') || 'null');
  localStorage.removeItem('gp_pkce');
  history.replaceState(null, '', SY.redir);
  if (q.get('error')) {
    syLog('Sign-in failed: ' + (q.get('error_description') || q.get('error')), 'err');
    toast('Sign-in failed: ' + (q.get('error_description') || q.get('error')));
    return;
  }
  if (!pk || pk.s !== q.get('state')) return;
  try {
    await tokenReq({
      grant_type: 'authorization_code',
      code: q.get('code'),
      redirect_uri: SY.redir,
      code_verifier: pk.v
    });
    localStorage.setItem('gp_on', '1');
  } catch (e) {
    syLog('Sign-in failed: ' + e.message, 'err');
    toast('Sign-in failed: ' + e.message);
  }
}
async function tok() {
  const a = JSON.parse(localStorage.getItem('gp_auth') || 'null');
  if (!a) throw new Error('signin');
  if (a.exp > Date.now()) return a.access_token;
  try {
    return await tokenReq({grant_type: 'refresh_token', refresh_token: a.refresh_token});
  } catch (e) {
    if (e instanceof TypeError) throw e;
    syLog('Token refresh failed: ' + e.message, 'err');
    throw new Error('signin');
  }
}
async function gf(p, o = {}, n = 0) {
  const t = await tok(),
    r = await fetch(p.startsWith('http') ? p : SY.G + p, {
      ...o,
      headers: {...(o.headers || {}), Authorization: 'Bearer ' + t}
    });
  if ([429, 502, 503, 504].includes(r.status) && n < 4) {
    const w = +r.headers.get('Retry-After') || 2;
    syLog(
      'OneDrive asked to slow down (HTTP ' + r.status + ') — waiting ' + w + ' s, retry ' + (n + 1) + '/4',
      'warn'
    );
    await new Promise(x => setTimeout(x, w * 1000));
    return gf(p, o, n + 1);
  }
  return r;
}
async function gput(name, b) {
  const p = '/me/drive/special/approot:/' + name;
  if (b.size < 4e6) {
    const r = await gf(p + ':/content', {
      method: 'PUT',
      headers: {'Content-Type': b.type || 'application/octet-stream'},
      body: b
    });
    if (!r.ok) throw new Error('upload ' + r.status);
    return r.json();
  }
  const s = await gf(p + ':/createUploadSession', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: '{"item":{"@microsoft.graph.conflictBehavior":"replace"}}'
  });
  if (!s.ok) throw new Error('session ' + s.status);
  const {uploadUrl} = await s.json(),
    C = 3276800;
  let r;
  for (let o = 0; o < b.size; o += C) {
    const e = Math.min(o + C, b.size);
    r = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {'Content-Range': 'bytes ' + o + '-' + (e - 1) + '/' + b.size},
      body: b.slice(o, e)
    });
    if (!r.ok && r.status != 202) throw new Error('chunk ' + r.status);
  }
  return r.json();
}
