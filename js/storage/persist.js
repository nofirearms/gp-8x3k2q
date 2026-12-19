/* storage/persist.js — Applying settings, saving (save/flush) and toast / prompt dialogs */

function applySettings() {
  const a = S.set.accent,
    r = document.documentElement.style,
    rg = (c, al) => 'rgba(' + [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).join(',') + ',' + al + ')';
  r.setProperty('--arch', S.set.archCol);
  r.setProperty('--arch-t', rg(S.set.archCol, 0.18));
  r.setProperty('--info', S.set.infoCol);
  r.setProperty('--info-t', rg(S.set.infoCol, 0.18));
  r.setProperty('--pri', a);
  r.setProperty('--tone', 'rgba(' + [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)).join(',') + ',.16)');
  M.vol = S.set.vol ?? 0.7;
  M.flat = !!S.set.flat;
}
let PEND = new Set(),
  scanAll = false;
function save(...ids) {
  _fm = null;
  V.tabs.forEach(id => PEND.add(id));
  ids.forEach(id => {
    if (id == 'all') scanAll = true;
    else PEND.add(id);
  });
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    flush();
  }, 250);
}
async function flush() {
  if (window.ACTIVE === false) return;
  clearTimeout(saveT);
  if (flushing) await flushing;
  flushing = (async () => {
    const d = await idb;
    if (!d) return;
    const full = scanAll || !perCard,
      pend = PEND;
    scanAll = false;
    PEND = new Set();
    const bad = new Set(V.tabs.filter(id => V.newIds.has(id) || dirty(id))),
      meta = JSON.stringify({
        folders: S.folders,
        decks: S.decks,
        presets: S.presets,
        algos: S.algos,
        legacy: S.legacy,
        set: S.set,
        deck: S.deck
      }),
      ops = [],
      seen = new Set();
    for (const c of S.cards) {
      seen.add(c.id);
      if (V.newIds.has(c.id)) continue;
      if (!full && lastCards.has(c.id) && !pend.has(c.id)) continue;
      let rec = c;
      if (bad.has(c.id)) {
        const a = JSON.parse(V.snap[c.id]);
        rec = {...c};
        REV.forEach((k, i) => (rec[k] = a[i]));
      }
      const js = JSON.stringify(rec);
      if (lastCards.get(c.id) !== js) ops.push([c.id, rec, js]);
    }
    const dels = [...lastCards.keys()].filter(id => !seen.has(id));
    if (!ops.length && !dels.length && meta === lastMeta && perCard) return;
    const ok = await new Promise(res => {
      try {
        const t = d.transaction(['k', 'c'], 'readwrite'),
          kc = t.objectStore('c');
        if (meta !== lastMeta || !perCard) t.objectStore('k').put(JSON.parse(meta), 'meta');
        ops.forEach(([id, rec]) => kc.put(rec, id));
        dels.forEach(id => kc.delete(id));
        if (!perCard) t.objectStore('k').delete('s');
        t.oncomplete = () => res(true);
        t.onerror = t.onabort = () => res(false);
      } catch (e) {
        res(false);
      }
    });
    if (ok) {
      const mc = meta !== lastMeta,
        prev = new Map(ops.map(([id]) => [id, lastCards.get(id)]));
      ops.forEach(([id, , js]) => lastCards.set(id, js));
      dels.forEach(id => lastCards.delete(id));
      lastMeta = meta;
      perCard = true;
      try {
        syHook(ops, dels, mc, prev);
      } catch (e) {
        console.error(e);
      }
    } else toast('Could not save — browser storage may be full');
  })();
  return flushing;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush();
});
addEventListener('pagehide', () => {
  flush();
});
function toast(t) {
  const e = $('#toast');
  e.textContent = t;
  e.style.display = 'block';
  clearTimeout(e.t);
  e.t = setTimeout(() => (e.style.display = 'none'), 2500);
}
function ask(msg, val) {
  return new Promise(r => {
    const d = $('#dlg'),
      i = $('#di');
    $('#dm').textContent = msg;
    i.style.display = val == null ? 'none' : '';
    i.value = val || '';
    d.onclose = () => r(d.returnValue == 'ok' ? (val == null ? true : i.value.trim()) : null);
    d.showModal();
  });
}
