/* model/folders.js — Folder tree helpers: colours, paths, archive/info state, due dates per deck */

let _fm = null;
const FMAP = () => _fm || (_fm = new Map(S.folders.map(f => [f.id, f])));
const tone = c => {
  if (c.state == 'Info') return 'info';
  if (c.state == 'Archived') return 'arch';
  const f = FMAP().get(c.folder);
  return f ? (f.state == 'Info' ? 'info' : f.state == 'Archived' ? 'arch' : '') : '';
};
const fcol = (f, anc) => {
  if (!f) return '';
  if (!anc && (f.state == 'Archived' || f.state == 'Info')) return '';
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
const inArch = c => {
  if (c.state == 'Archived') return true;
  let f = FMAP().get(c.folder),
    n = 0;
  while (f && n++ < 50) {
    if (f.state == 'Archived') return true;
    f = FMAP().get(f.p);
  }
  return false;
};
const archDue = cs => {
  const t = today();
  cs.forEach(c => {
    if (inArch(c)) c.due = t;
  });
};
const isInfoCard = c => {
  if (c.state == 'Info') return true;
  const f = FMAP().get(c.folder);
  return !!f && f.state == 'Info';
};
const dueByDeck = () => {
  const td = today(),
    FS = new Map(S.folders.map(f => [f.id, f.state || 'Active'])),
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
