/* model/folders.js — Folder tree helpers: colours, paths, archive/info state, due dates per deck */

let _fm = null;
const FMAP = () => _fm || (_fm = new Map(S.folders.map(f => [f.id, f])));
/* state a folder behaves with: everything inside an archived folder is archived too (stored states are not changed,
   so restoring the parent brings the subfolders back as they were) */
const fstate = id => {
  let f = FMAP().get(id),
    n = 0;
  const own = (f && f.state) || 'Active';
  while (f && n++ < 50) {
    if (f.state == 'Archived') return 'Archived';
    f = FMAP().get(f.p);
  }
  return own;
};
const tone = c => {
  const s = fstate(c.folder);
  if (c.state == 'Archived' || s == 'Archived') return 'arch';
  if (c.state == 'Info') return 'info';
  return s == 'Info' ? 'info' : '';
};
const fcol = (f, anc) => {
  if (!f) return '';
  if (!anc && ['Archived', 'Info'].includes(fstate(f.id))) return '';
  let g = f,
    n = 0;
  while (g && n++ < 50) {
    if (g.color) return g.color;
    g = FMAP().get(g.p);
  }
  return '';
};
const ccol = c => (tone(c) ? '' : fcol(FMAP().get(c.folder)));
const fpath = fid => {
  const p = [];
  let g = FMAP().get(fid),
    n = 0;
  while (g && n++ < 50) {
    p.unshift(g.name);
    g = FMAP().get(g.p);
  }
  return p.join(' / ');
};
const inArch = c => c.state == 'Archived' || fstate(c.folder) == 'Archived';
const archDue = cs => {
  const t = today();
  cs.forEach(c => {
    if (inArch(c)) c.due = t;
  });
};
/* folder reminder: {on, mode: 'date' | 'period', date, days, msg, next} */
const remOn = f => !!(f && f.rem && f.rem.on && f.rem.next);
const remDue = f => remOn(f) && f.rem.next <= today();
const inDaysKey = n => dkey(Date.now() + n * 864e5);
const isInfoCard = c => {
  const s = fstate(c.folder);
  return s != 'Archived' && (c.state == 'Info' || s == 'Info');
};
const dueByDeck = () => {
  const td = today(),
    FS = new Map(S.folders.map(f => [f.id, fstate(f.id)])),
    m = {};
  S.decks.forEach(k => (m[k.id] = [0, 0]));
  S.cards.forEach(c => {
    if ((c.state || 'Active') != 'Active' || (FS.get(c.folder) || 'Active') != 'Active' || !m[c.deck]) return;
    m[c.deck][1]++;
    if (c.due <= td) m[c.deck][0]++;
  });
  return m;
};
const sub = id => {
  const r = [id];
  S.folders.filter(f => f.p === id).forEach(f => r.push(...sub(f.id)));
  return r;
};
const depth = f => (f.p ? 1 + depth(S.folders.find(x => x.id == f.p) || {}) : 0);
