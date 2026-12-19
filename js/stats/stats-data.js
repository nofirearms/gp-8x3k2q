/* stats/stats-data.js — Statistics data model (merge, migration, totals), card info and deleting cards */

/* --- statistics are only ever merged (per-day maximum), never overwritten --- */
function mergeHist(a, b) {
  const o = {};
  for (const src of [a || {}, b || {}])
    for (const k in src) {
      const x = src[k],
        y = o[k];
      if (!y) o[k] = Object.assign({}, x);
      else {
        y.sec = Math.max(y.sec || 0, x.sec || 0);
        y.plays = Math.max(y.plays || 0, x.plays || 0);
        if (x.added || y.added) y.added = Math.max(y.added || 0, x.added || 0);
        if ((x.at || 0) > (y.at || 0)) y.at = x.at;
      }
    }
  return o;
}
function mergeLegacy(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const ea = a.epoch || 0,
    eb = b.epoch || 0;
  if (ea > eb) return a;
  if (eb > ea) return b;
  const o = Object.assign({}, a, b);
  o.hist = {};
  for (const k of new Set([...Object.keys(a.hist || {}), ...Object.keys(b.hist || {})]))
    o.hist[k] = mergeHist((a.hist || {})[k], (b.hist || {})[k]);
  o.delReps = {};
  for (const k of new Set([...Object.keys(a.delReps || {}), ...Object.keys(b.delReps || {})]))
    o.delReps[k] = Math.max((a.delReps || {})[k] || 0, (b.delReps || {})[k] || 0);
  return o;
}
function statsMerge(c, o) {
  c.hist = mergeHist(c.hist, o.hist);
  c.count = Math.max(c.count || 0, o.count || 0);
  c.total = Math.max(c.total || 0, o.total || 0);
  c.time = Math.max(c.time || 0, o.time || 0);
}
function trashOf(dk) {
  const id = 'trash-' + dk;
  let f = S.folders.find(x => x.id == id);
  if (!f) {
    f = {
      id,
      name: 'Trash',
      p: null,
      deck: dk,
      state: 'Archived',
      trash: true,
      algo: 'constant',
      startFreq: 1
    };
    S.folders.push(f);
    _fm = null;
  }
  return f;
}
function statsMigrate() {
  const need = S.decks.some(k => !k.hist) || S.folders.some(f => !f.hist);
  if (!need) return;
  const fm = new Map(S.folders.map(f => [f.id, f])),
    addTo = (o, c) => {
      const hh = o.hist,
        tot = Object.values(c.hist || {}).reduce(
          (a, x) => [a[0] + (x.sec || 0), a[1] + (x.plays || 0)],
          [0, 0]
        );
      for (const k in c.hist || {}) {
        const x = c.hist[k],
          y = hh[k] || (hh[k] = {sec: 0, plays: 0, added: 0});
        y.sec += x.sec || 0;
        y.plays += x.plays || 0;
        if ((x.at || 0) > (y.at || 0)) y.at = x.at;
      }
      o.base.sec += Math.max(0, (c.total || 0) - tot[0]);
      o.base.reps += Math.max(0, (c.count || 0) - tot[1]);
      if (!isInfoCard(c)) {
        const k = dkey(c.created || 0),
          y = hh[k] || (hh[k] = {sec: 0, plays: 0, added: 0});
        y.added = (y.added || 0) + 1;
      }
    };
  const inc = new Map();
  S.decks.forEach(k => {
    if (!k.hist) {
      k.hist = {};
      k.base = {sec: 0, reps: 0};
      inc.set(k.id, k);
    }
  });
  S.folders.forEach(f => {
    if (!f.hist) {
      f.hist = {};
      f.base = {sec: 0, reps: 0};
      inc.set(f.id, f);
    }
  });
  S.cards.forEach(c => {
    const dk = inc.get(c.deck);
    if (dk) addTo(dk, c);
    let f = fm.get(c.folder);
    const seen = new Set();
    while (f && !seen.has(f.id)) {
      seen.add(f.id);
      if (inc.get(f.id) === f) addTo(f, c);
      f = fm.get(f.p);
    }
  });
  /* cards deleted earlier are kept in the deck */
  S.decks.forEach(k => {
    if (inc.get(k.id) !== k) return;
    legacyFor(null, k.id).forEach(m => {
      for (const d in m) {
        const x = m[d],
          y = k.hist[d] || (k.hist[d] = {sec: 0, plays: 0, added: 0});
        y.sec += x.sec || 0;
        y.plays += x.plays || 0;
      }
    });
    const extra = ((S.legacy || {}).delReps || {})[k.id] || 0,
      pl = legacyFor(null, k.id).reduce(
        (a, m) => a + Object.values(m).reduce((b, x) => b + (x.plays || 0), 0),
        0
      );
    k.base.reps += Math.max(0, extra - pl);
  });
}
function statTotals() {
  let sec = 0,
    reps = 0;
  S.cards.forEach(c => {
    sec += c.total || 0;
    reps += c.count || 0;
  });
  const L = S.legacy || {};
  Object.entries(L.hist || {}).forEach(([k, m]) => {
    if (k.startsWith('del:')) Object.values(m).forEach(x => (sec += x.sec || 0));
  });
  Object.values(L.delReps || {}).forEach(n => (reps += n));
  return {sec, reps};
}
function legacyFor(ids, deck) {
  const hh = (S.legacy && S.legacy.hist) || {},
    live = new Set(S.cards.map(c => c.id));
  return Object.entries(hh)
    .filter(([k]) =>
      k.startsWith('del:')
        ? !ids && k.startsWith('del:' + deck + ':') && !live.has(k.slice(k.lastIndexOf(':') + 1))
        : ids && ids.includes(k)
    )
    .map(([, v]) => v);
}
function archiveHist(cs) {
  S.legacy = S.legacy || {hist: {}};
  const L = S.legacy;
  L.hist = L.hist || {};
  L.delReps = L.delReps || {};
  cs.forEach(c => {
    const m = {};
    let any = false;
    for (const k in c.hist || {}) {
      const x = c.hist[k];
      if (x.sec > 0 || x.plays > 0) {
        m[k] = {sec: x.sec, plays: x.plays};
        any = true;
      }
    }
    const key = 'del:' + c.deck + ':' + c.id;
    if (L.hist[key]) {
      L.hist[key] = mergeHist(L.hist[key], m);
      return;
    }
    if (any) L.hist[key] = m;
    L.delReps[c.deck] = (L.delReps[c.deck] || 0) + (c.count || 0);
  });
}
function cardInfo(c) {
  const fo = S.folders.find(f => f.id == c.folder),
    dk = S.decks.find(k => k.id == c.deck),
    im = c.imgs && c.imgs[0],
    tags = [c.rootSel, c.scaleSel, c.modeSel].filter(Boolean).join(' · '),
    kv = (l, v) => [h('span', {cls: 'mut'}, l), h('b', {}, v)];
  return [
    h(
      'h2',
      {
        style:
          'margin:0;font-size:20px;font-weight:500;color:' +
          ({info: 'var(--info)', arch: 'var(--arch)'}[tone(c)] || ccol(c) || 'var(--pri)')
      },
      c.name || 'Untitled'
    ),
    h('div', {cls: 'mut'}, [dk && dk.name, fo && fpath(fo.id)].filter(Boolean).join(' / ')),
    tags ? h('div', {}, tags) : null,
    c.tags && c.tags.length
      ? h('div', {cls: 'tags'}, ...c.tags.map(t => h('span', {cls: 'tag', style: 'padding:1px 8px'}, t)))
      : null,
    im ? (im.vid ? vthumb(im) : thumb(im)) : null,
    h(
      'div',
      {cls: 'stat'},
      ...(isInfoCard(c)
        ? []
        : [
            ...kv('Next review', inDays(c.due) + ' (' + (dayDiff(c.due) < 0 ? today() : c.due) + ')'),
            ...kv('Last training', rel(c.last)),
            ...kv('Algorithm', algoOf(c).name + ' · step ' + c.freq),
            ...kv('Finished', c.count || 0),
            ...kv('Total time', hms(c.total || 0))
          ]),
      ...kv('Created', dkey(c.created || 0))
    ),
    c.auds.length ? h('div', {cls: 'mut'}, 'Audio: ' + c.auds.map(a => a.name).join(', ')) : null,
    c.message ? h('div', {style: 'font-style:italic'}, c.message) : null,
    c.comment ? h('div', {cls: 'mut', style: 'white-space:pre-wrap'}, c.comment) : null,
    h(
      'div',
      {cls: 'row', style: 'justify-content:center;gap:4px'},
      h('button', {cls: 'tb g', title: 'Train', onclick: () => openCard(c.id)}, ic('play_arrow', 22)),
      h('button', {cls: 'tb', title: 'Edit', onclick: () => openCard(c.id, true)}, ic('edit', 22)),
      h(
        'button',
        {
          cls: 'tb',
          title: 'Duplicate',
          onclick: () => {
            dupCard(c.id);
            draw();
          }
        },
        ic('content_copy', 22)
      ),
      h('button', {cls: 'tb', title: 'Delete', onclick: () => delCards([c.id])}, ic('delete', 22))
    )
  ].filter(Boolean);
}
async function delCards(ids) {
  const set = new Set(ids),
    all = S.cards.filter(c => set.has(c.id)),
    tr = new Set(S.folders.filter(f => f.trash).map(f => f.id)),
    perm = all.filter(c => tr.has(c.folder)),
    soft = all.filter(c => !tr.has(c.folder));
  if (
    perm.length &&
    !(await ask(
      'Permanently delete ' +
        perm.length +
        ' card(s) from Trash together with all their files? This cannot be undone.'
    ))
  )
    return;
  soft.forEach(c => {
    c.folder = trashOf(c.deck).id;
  });
  if (soft.length) archDue(soft);
  archiveHist(perm);
  const pm = new Set(perm.map(c => c.id));
  S.cards = S.cards.filter(c => !pm.has(c.id));
  ids.forEach(id => {
    delete RS[id];
    delete V.snap[id];
    delete V.mode[id];
    V.newIds.delete(id);
    checked.delete(id);
  });
  V.tabs = V.tabs.filter(x => !set.has(x));
  if (set.has(V.cur)) V.cur = null;
  if (set.has(selCard)) selCard = null;
  if (soft.length) toast('Moved ' + soft.length + ' card(s) to Trash');
  save(...soft.map(c => c.id));
  tabs();
  draw();
}
