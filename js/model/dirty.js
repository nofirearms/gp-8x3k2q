/* model/dirty.js — Unsaved-change tracking for cards in the edit panel */

/* unsaved-change tracking */
const REV = [
  'name',
  'tags',
  'tempo',
  'rootsC',
  'scalesC',
  'modesC',
  'roots',
  'scales',
  'modes',
  'degrees',
  'strings',
  'strokes',
  'state',
  'folder',
  'deck',
  'algo',
  'score',
  'comment',
  'message',
  'imgs',
  'auds'
];
const snapOf = c => JSON.stringify(REV.map(k => c[k])),
  dirty = id => {
    const c = S.cards.find(x => x.id == id);
    return !!c && V.snap[id] !== undefined && V.snap[id] !== snapOf(c);
  };
function bulkSet(ids, fn) {
  S.cards.forEach(c => {
    if (!ids.includes(c.id)) return;
    const was = dirty(c.id);
    fn(c);
    if (!was && V.snap[c.id] !== undefined) V.snap[c.id] = snapOf(c);
  });
}
const revert = id => {
  const c = S.cards.find(x => x.id == id),
    a = JSON.parse(V.snap[id]);
  REV.forEach((k, i) => (c[k] = a[i]));
};
function sv() {
  const bad = V.tabs.filter(id => V.newIds.has(id) || dirty(id));
  if (!bad.length) return S;
  return {
    ...S,
    cards: S.cards
      .filter(c => !V.newIds.has(c.id))
      .map(c => {
        if (!bad.includes(c.id)) return c;
        const a = JSON.parse(V.snap[c.id]),
          o = {...c};
        REV.forEach((k, i) => (o[k] = a[i]));
        return o;
      })
  };
}
