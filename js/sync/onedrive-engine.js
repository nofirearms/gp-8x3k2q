/* sync/onedrive-engine.js — OneDrive sync, part 2: sync state, change hook, media fetch, merge helpers, pull / push, run loop */

/* --- state --- */
async function syInit() {
  const lg = await idbGet('k', 'synclog');
  if (Array.isArray(lg)) SY.log = lg.concat(SY.log);
  let st = await idbGet('k', 'sync');
  st = Object.assign(
    {
      on: false,
      delta: '',
      root: '',
      cards: {},
      dirty: {},
      del: {},
      up: {},
      fx: {},
      last: 0,
      selfDel: {},
      rec: 0
    },
    st || {}
  );
  ['meta', 'legacy'].forEach(k => (st.fx[k] = st.fx[k] || {etag: '', h: '', mod: 0, dirty: 0}));
  st.on = !!(localStorage.getItem('gp_auth') && localStorage.getItem('gp_on'));
  SY.st = st;
  if (st.on) syKick(1500, 'app start');
}
let _syT = 0;
function syPut(st) {
  clearTimeout(_syT);
  _syT = setTimeout(() => idbPut('k', 'sync', st), 300);
}
const syMode = () => localStorage.getItem('gp_symode') || 'chg';
function syKick(ms, why) {
  const m = syMode();
  if (m == 'man' || (m != 'chg' && why != 'app start')) return;
  clearTimeout(SY.timer);
  if (why) SY.why = why;
  SY.timer = setTimeout(() => {
    const w = SY.why;
    SY.why = '';
    syncRun(w);
  }, ms);
}
/* which top-level fields of a card differ between two JSON copies (for the sync log) */
function syWhat(a, b) {
  if (!a) return 'new on this device';
  try {
    const x = JSON.parse(a),
      y = JSON.parse(b),
      out = [];
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (JSON.stringify(x[k]) === JSON.stringify(y[k])) continue;
      if (k == 'parts' && Array.isArray(x[k]) && Array.isArray(y[k]) && x[k].length == y[k].length) {
        const nz = ps => JSON.stringify(ps.map(p => ({...p, el: 0})));
        if (nz(x[k]) === nz(y[k])) {
          out.push('parts.el');
          continue;
        }
      }
      out.push(k);
    }
    return out.join(', ') || 'formatting only';
  } catch (e) {
    return 'unknown';
  }
}
/* --- called by flush() after local changes are written --- */
function syHook(ops, dels, mc, prev) {
  const st = SY.st;
  if (!st || !st.on) return;
  let ch = 0,
    now = Date.now(),
    shown = 0,
    more = 0;
  for (const [id, , js] of ops) {
    const e = st.cards[id] || (st.cards[id] = {etag: '', h: '', mod: 0});
    /* a timer position alone is not a change: it is reset to zero at every start */
    const old = prev && prev.get(id);
    if (e.h !== hs(js) && !(old && syWhat(old, js) == 'parts.el')) {
      e.mod = now;
      st.dirty[id] = 1;
      ch = 1;
      /* diagnostics: why was this card marked as changed here? */
      if (shown < 12) {
        const c = S.cards.find(x => x.id == id);
        syLog('✎ “' + ((c && c.name) || 'Untitled') + '” changed here: ' + syWhat(prev && prev.get(id), js));
        shown++;
      } else more++;
    }
  }
  if (more) syLog('✎ … and ' + more + ' more card(s) changed here');
  for (const id of dels) {
    if (st.cards[id]) {
      if (st.cards[id].etag) {
        st.del[id] = 1;
        if (st.cards[id].iid) st.selfDel[st.cards[id].iid] = 1;
      }
      delete st.cards[id];
      delete st.dirty[id];
      ch = 1;
    }
  }
  if (mc) {
    const e = st.fx.meta;
    if (e.etag && e.h !== hs(syMeta())) {
      e.mod = now;
      e.dirty = 1;
      ch = 1;
    }
    if (S.legacy) {
      const g = st.fx.legacy;
      if (g.etag && g.h !== hs(JSON.stringify(S.legacy))) {
        g.mod = now;
        g.dirty = 1;
        ch = 1;
      }
    }
  }
  if (ch) {
    syPut(st);
    syKick(15000, 'local changes');
  }
}
/* --- media: fetched from OneDrive only when a card needs it --- */
async function mGet(id) {
  const b = await mGet0(id),
    st = SY.st;
  if (
    b ||
    !id ||
    !st ||
    !st.on ||
    !(st.up[id] || S.decks.some(k => (k.alib || []).some(a => a.id == id))) ||
    SY.fail.has(id) ||
    !navigator.onLine
  )
    return b;
  if (SY.media.has(id)) return SY.media.get(id);
  const p = (async () => {
    try {
      const r = await gf('/me/drive/special/approot:/' + mn(id) + ':/content');
      if (!r.ok) throw 0;
      const x = await r.blob(),
        t = x.type && x.type != 'application/octet-stream' ? x.type : mimeOf(id),
        bb = x.slice(0, x.size, t);
      await mPut(id, bb);
      return bb;
    } catch (e) {
      SY.fail.add(id);
      return null;
    } finally {
      SY.media.delete(id);
    }
  })();
  SY.media.set(id, p);
  return p;
}
/* --- reconcile: compare local synced cards with the names that exist in OneDrive (catches deletions the delta did not describe) --- */
async function syRec(st) {
  const set = new Map();
  let u = '/me/drive/items/' + st.root + '/children?$select=id,name&$top=1000';
  while (u) {
    const r = await gf(u);
    if (!r.ok) throw new Error('list ' + r.status);
    const j = await r.json();
    for (const x of j.value) set.set(x.name, x.id);
    u = j['@odata.nextLink'] || '';
  }
  const miss = [];
  for (const c of S.cards) {
    const e = st.cards[c.id];
    if (!e || !e.etag || st.dirty[c.id] || (V.tabs.includes(c.id) && dirty(c.id))) continue;
    const i = set.get(nm(c.id));
    if (i) e.iid = i;
    else miss.push(c.id);
  }
  return set.size ? miss : [];
}
/* --- meta merge helpers (v1.18): never lose stats / audio library / folders between devices --- */
function syKn(o, st) {
  const k = {};
  (o.folders || []).forEach(f => (k[f.id] = 1));
  (o.decks || []).forEach(d => {
    k[d.id] = 1;
    (d.afold || []).forEach(f => (k[f.id] = 1));
  });
  st.kn = k;
}
function syMhist(n, o) {
  if (!o) return;
  n.hist = mergeHist(n.hist, o.hist);
  n.base = {
    sec: Math.max((n.base || {}).sec || 0, (o.base || {}).sec || 0),
    reps: Math.max((n.base || {}).reps || 0, (o.base || {}).reps || 0)
  };
}
/* local state is kept, the OneDrive copy (m) is merged into it */
function syMergeMeta(m, st) {
  const kn = st.kn || {},
    lu = (st.lu = st.lu || {});
  let n = 0;
  (m.folders || []).forEach(rf => {
    const l = S.folders.find(x => x.id == rf.id);
    if (l) syMhist(l, rf);
    else if (!kn[rf.id]) {
      S.folders.push(rf);
      n++;
    }
  });
  (m.decks || []).forEach(rd => {
    const l = S.decks.find(x => x.id == rd.id);
    if (!l) {
      if (!kn[rd.id]) {
        S.decks.push(rd);
        n++;
      }
      return;
    }
    syMhist(l, rd);
    const al = (l.alib = l.alib || []),
      af = (l.afold = l.afold || []);
    (rd.afold || []).forEach(f => {
      if (!kn[f.id] && !af.some(x => x.id == f.id)) {
        af.push(f);
        n++;
      }
    });
    (rd.alib || []).forEach(a => {
      if (!a.id) return;
      const x = al.find(y => y.id == a.id);
      if (x) {
        if (a.lid && !x.lid) x.lid = a.lid;
        if (a.fid && !x.fid && af.some(f => f.id == a.fid)) {
          x.fid = a.fid;
          n++;
        }
      } else if (!lu[a.id]) {
        al.push(a);
        n++;
      }
      st.up[a.id] = 1;
    });
    if (!l.asel && rd.asel) l.asel = rd.asel;
  });
  (m.decks || []).forEach(rd =>
    (rd.alib || []).forEach(a => {
      if (a.id) lu[a.id] = 1;
    })
  );
  S.presets = S.presets || [];
  (m.presets || []).forEach(p => {
    if (!S.presets.some(x => x.id == p.id)) S.presets.push(p);
  });
  syKn(m, st);
  return n;
}
/* OneDrive copy wins, but things that exist only here (created while sync was off) are kept */
function syLocalExtras(lf, ldk, st) {
  const kn = st.kn || {};
  let n = 0;
  lf.forEach(f => {
    if (!kn[f.id] && !S.folders.some(x => x.id == f.id)) {
      S.folders.push(f);
      n++;
    }
  });
  ldk.forEach(d0 => {
    const r = S.decks.find(x => x.id == d0.id);
    if (!r) {
      if (!kn[d0.id]) {
        S.decks.push(d0);
        n++;
      }
      return;
    }
    const af = (r.afold = r.afold || []);
    (d0.afold || []).forEach(f => {
      if (!kn[f.id] && !af.some(x => x.id == f.id)) {
        af.push(f);
        n++;
      }
    });
  });
  return n;
}
/* --- pull --- */
async function syPull(st) {
  syLog(
    st.delta
      ? 'Pull: asking OneDrive what changed since the last sync'
      : 'Pull: first sync — reading the full OneDrive listing'
  );
  let u = st.delta || '/me/drive/items/' + st.root + '/delta',
    items = [],
    nd = '';
  while (u) {
    const r = await gf(u);
    if (r.status == 410) {
      syLog('OneDrive reset the change token — re-reading the full listing', 'warn');
      st.delta = '';
      return syPull(st);
    }
    if (!r.ok) throw new Error('delta ' + r.status);
    const j = await r.json();
    items.push(...j.value);
    u = j['@odata.nextLink'] || '';
    nd = j['@odata.deltaLink'] || nd;
  }
  const byName = new Map(S.cards.map(c => [nm(c.id), c.id])),
    dl = [],
    fx = {},
    gone = [],
    applied = [],
    first = !st.delta;
  let rec = false;
  for (const it of items) {
    if (it.deleted && !it.name) {
      if (st.selfDel[it.id]) delete st.selfDel[it.id];
      else rec = true;
      continue;
    }
    if (it.folder || !it.name) continue;
    if (it.name == 'meta.json' || it.name == 'legacy.json') {
      const e = st.fx[it.name == 'meta.json' ? 'meta' : 'legacy'];
      if (!it.deleted && e.etag !== it.eTag) fx[it.name == 'meta.json' ? 'meta' : 'legacy'] = it;
      continue;
    }
    if (!/^c_.*\.json$/.test(it.name)) continue;
    const id = byName.get(it.name);
    if (it.deleted) {
      if (id && st.cards[id] && !st.dirty[id]) gone.push(id);
      continue;
    }
    const e = id && st.cards[id];
    if (e && e.etag === it.eTag) {
      e.iid = it.id;
      continue;
    }
    if (id && !e) {
      const js = JSON.stringify(S.cards.find(c => c.id == id));
      if (it.size === new Blob([js]).size) {
        st.cards[id] = {etag: it.eTag, h: hs(js), mod: 0, iid: it.id};
        continue;
      }
    }
    dl.push(it);
  }
  syLog(
    'Pull: ' +
      items.length +
      ' item(s) reported by OneDrive, ' +
      dl.length +
      ' card file(s) to download' +
      (fx.meta ? ', folders/settings changed' : '') +
      (fx.legacy ? ', history changed' : '')
  );
  if (first) st.rec = 2;
  else if (rec || st.rec !== 2) {
    syLog('Checking for cards deleted on OneDrive…');
    const ms = await syRec(st);
    if (ms.length) syLog(ms.length + ' card(s) no longer exist on OneDrive', 'warn');
    gone.push(...ms);
    st.rec = 2;
  }
  let ch = 0;
  for (const k of ['meta', 'legacy']) {
    const it = fx[k];
    if (!it) continue;
    const e = st.fx[k],
      rm = Date.parse(it.lastModifiedDateTime) || 0;
    const r = await gf('/me/drive/items/' + it.id + '/content');
    if (!r.ok) throw new Error('get ' + r.status);
    const m = await r.json();
    if (e.dirty && e.etag && e.mod > rm) {
      if (k == 'meta') {
        const x = syMergeMeta(m, st);
        syLog(
          'Merged OneDrive ' +
            'folders and settings' +
            ' into the local copy (statistics, audio library' +
            (x ? ', ' + x + ' new item(s)' : '') +
            ')',
          'warn'
        );
      } else {
        S.legacy = mergeLegacy(S.legacy, m);
        syLog('Merged OneDrive practice history into the local copy', 'warn');
      }
      e.etag = it.eTag;
      e.dirty = 1;
      e.mod = Date.now();
      ch = 1;
      continue;
    }
    if (
      k == 'meta' &&
      S.folders.length > 5 &&
      (m.folders || []).length < S.folders.length / 2 &&
      !(await ask(
        'The OneDrive copy has far fewer folders (' +
          (m.folders || []).length +
          ' vs ' +
          S.folders.length +
          ' here). Replace the folders here with it?'
      ))
    ) {
      e.etag = it.eTag;
      e.dirty = 1;
      e.mod = Date.now();
      continue;
    }
    if (k == 'meta') {
      const lf = S.folders,
        ldk = S.decks;
      S.folders = m.folders || [];
      st.lu = st.lu || {};
      const ld = S.decks;
      S.decks = m.decks && m.decks.length ? m.decks : S.decks;
      S.decks.forEach(k2 =>
        (k2.alib || []).forEach(a => {
          if (a.id) {
            st.up[a.id] = 1;
            st.lu[a.id] = 1;
          }
        })
      );
      let kept = 0;
      if (S.decks !== ld)
        ld.forEach(k0 => {
          const r = S.decks.find(x => x.id == k0.id);
          if (r)
            (k0.alib || []).forEach(a => {
              if (a.id && !st.lu[a.id] && !(r.alib || []).some(x => x.id == a.id)) {
                (r.alib = r.alib || []).push(a);
                kept++;
              }
            });
        });
      {
        const mh = (n, o) => {
          if (o && (o.hist || n.hist)) {
            n.hist = mergeHist(n.hist, o.hist);
            const b = Math.max((n.base || {}).sec || 0, (o.base || {}).sec || 0),
              r = Math.max((n.base || {}).reps || 0, (o.base || {}).reps || 0);
            n.base = {sec: b, reps: r};
          }
        };
        S.folders.forEach(n =>
          mh(
            n,
            lf.find(x => x.id == n.id)
          )
        );
        S.decks.forEach(n =>
          mh(
            n,
            ldk.find(x => x.id == n.id)
          )
        );
      }
      kept += syLocalExtras(lf, ldk, st);
      syKn(m, st);
      S.presets = m.presets || [];
      S.algos = m.algos || S.algos;
      S.set = Object.assign({}, S.set, m.set);
      e.h = hs(syMeta());
      if (kept) {
        e.dirty = 1;
        e.mod = Date.now();
        syLog(
          'Kept ' + kept + ' local item(s) (audio library / folders) missing from OneDrive settings',
          'warn'
        );
      }
    } else {
      S.legacy = mergeLegacy(S.legacy, m);
      e.h = hs(JSON.stringify(m));
    }
    syLog(
      '↓ ' + (k == 'meta' ? 'folders and settings' : 'practice history') + ' updated from OneDrive',
      'dl'
    );
    const kd = k == 'legacy' && e.h !== hs(JSON.stringify(S.legacy));
    e.etag = it.eTag;
    e.mod = kd ? Date.now() : rm;
    e.dirty = kd ? 1 : 0;
    ch = 1;
  }
  let n = 0,
    perr = null;
  try {
    await pool(dl, 6, async it => {
      const r = await gf('/me/drive/items/' + it.id + '/content');
      if (!r.ok) throw new Error('get ' + r.status);
      const c = await r.json(),
        id = c.id,
        e = st.cards[id] || (st.cards[id] = {etag: '', h: '', mod: 0}),
        rm = Date.parse(it.lastModifiedDateTime) || 0;
      SY.msg = 'Downloading ' + ++n + ' / ' + dl.length;
      syUi('syncing');
      if (st.dirty[id] && e.etag && e.mod > rm) {
        const j = S.cards.findIndex(x => x.id == id);
        if (j >= 0) {
          statsMerge(S.cards[j], c);
          applied.push(id);
        }
        syLog(
          'Kept local “' +
            (c.name || 'Untitled') +
            '” (changed here after the OneDrive copy), statistics merged',
          'warn'
        );
        e.etag = it.eTag;
        return;
      }
      if (V.tabs.includes(id) && dirty(id)) {
        syLog('“' + (c.name || 'Untitled') + '” is open with unsaved edits — kept the local version', 'warn');
        st.dirty[id] = 1;
        e.mod = Date.now();
        e.etag = it.eTag;
        return;
      }
      const i = S.cards.findIndex(x => x.id == id);
      let ex = 0;
      if (i >= 0) {
        /* compare the numbers, not the JSON text: merging must not look like a change when nothing changed */
        const sg = z => {
            const h = z.hist || {};
            return (
              Object.keys(h)
                .sort()
                .map(k => k + ':' + [h[k].sec, h[k].plays, h[k].added, h[k].at].map(v => v || 0).join(','))
                .join(';') +
              '|' +
              (z.count || 0) +
              '|' +
              (z.total || 0)
            );
          },
          b0 = sg(c);
        statsMerge(c, S.cards[i]);
        ex = b0 !== sg(c);
        if (V.tabs.includes(id))
          (c.parts || []).forEach((p, j) => (p.el = ((S.cards[i].parts || [])[j] || {}).el || 0));
      }
      (c.parts || []).forEach(p => {
        if (!p.bpm) p.bpm = c.tempo || 120;
      });
      /* the hash is set together with the card: an autosave in the middle of a download must not see it as a local change */
      e.h = hs(JSON.stringify(c));
      if (i < 0) S.cards.push(c);
      else S.cards[i] = c;
      e.etag = it.eTag;
      e.iid = it.id;
      if (ex) {
        st.dirty[id] = 1;
        e.mod = Date.now();
      } else {
        e.mod = rm;
        delete st.dirty[id];
      }
      applied.push(id);
      syCap('dl', '↓ ' + (c.name || 'Untitled') + (i < 0 ? ' (new)' : ''), 'dl');
      [...(c.imgs || []), ...(c.auds || [])].forEach(m => {
        if (m.id) st.up[m.id] = 1;
      });
      if (applied.length % 100 == 0) {
        await flush();
        await idbPut('k', 'sync', st);
      }
    });
  } catch (e) {
    perr = e;
    syLog('Download failed: ' + (e.message || e), 'err');
  }
  syCapEnd('dl', 'card(s) downloaded');
  if (SY.stop) perr = new Error('stopped');
  if (
    gone.length > 20 &&
    gone.length > S.cards.length * 0.2 &&
    !(await ask('OneDrive reports ' + gone.length + ' deleted cards. Delete them here too?'))
  ) {
    syLog('Deleting ' + gone.length + ' card(s) here was declined — local cards kept', 'warn');
    gone.length = 0;
  }
  if (gone.length) {
    syLog(
      '✕ removing ' +
        gone.length +
        ' card(s) deleted on OneDrive: ' +
        gone
          .slice(0, 8)
          .map(id => {
            const c0 = S.cards.find(x => x.id == id);
            return c0 ? c0.name || 'Untitled' : id;
          })
          .join(', ') +
        (gone.length > 8 ? ', …' : ''),
      'warn'
    );
    const g = new Set(gone);
    archiveHist(S.cards.filter(c => g.has(c.id)));
    S.cards = S.cards.filter(c => !g.has(c.id));
    V.tabs = V.tabs.filter(x => !g.has(x));
    if (g.has(V.cur)) V.cur = null;
    gone.forEach(id => {
      delete st.cards[id];
      delete st.dirty[id];
    });
    ch = 1;
  }
  if (applied.length || ch) {
    normalize();
    applied.forEach(id => {
      PEND.add(id);
      const c = S.cards.find(x => x.id == id);
      if (c) st.cards[id].h = hs(JSON.stringify(c));
    });
    applySettings();
    await flush();
    tabs();
    draw();
  }
  try {
    for (const dk of S.decks)
      for (const a of dk.alib || []) {
        if (!a.id || SY.stop) continue;
        if (!(await mGet0(a.id))) {
          SY.fail.delete(a.id);
          syCap('dl', '↓ audio library file ' + (a.name || a.id), 'dl');
          if (!(await mGet(a.id)))
            syLog('Could not download audio library file “' + (a.name || a.id) + '”', 'warn');
        }
      }
  } catch (e) {
    syLog('Audio library download failed: ' + (e.message || e), 'err');
  }
  if (!items.length && !n && !gone.length && !ch) syLog('Pull: nothing new on OneDrive');
  if (perr) throw perr;
  syCheck();
  if (nd) st.delta = nd;
}
/* --- push --- */
async function syPush(st) {
  for (const c of S.cards) {
    const e = st.cards[c.id];
    if (!e || (!e.etag && !st.dirty[c.id])) {
      st.cards[c.id] = e || {etag: '', h: '', mod: Date.now()};
      st.dirty[c.id] = 1;
    }
  }
  if (!st.fx.meta.etag && !st.fx.meta.dirty) {
    st.fx.meta.dirty = 1;
    st.fx.meta.mod = Date.now();
  }
  if (st.fx.meta.etag && !st.fx.meta.dirty && st.fx.meta.h !== hs(syMeta())) {
    st.fx.meta.dirty = 1;
    st.fx.meta.mod = Date.now();
  }
  if (
    S.legacy &&
    st.fx.legacy.etag &&
    !st.fx.legacy.dirty &&
    st.fx.legacy.h !== hs(JSON.stringify(S.legacy))
  ) {
    st.fx.legacy.dirty = 1;
    st.fx.legacy.mod = Date.now();
  }
  if (S.legacy && !st.fx.legacy.etag && !st.fx.legacy.dirty) {
    st.fx.legacy.dirty = 1;
    st.fx.legacy.mod = Date.now();
  }
  const ids = Object.keys(st.dirty),
    dl = Object.keys(st.del);
  let n = 0;
  const tot = ids.length + dl.length;
  syLog(
    'Push: ' +
      ids.length +
      ' card(s) to upload, ' +
      dl.length +
      ' to delete' +
      (st.fx.meta.dirty ? ', folders/settings' : '') +
      (st.fx.legacy.dirty ? ', history' : '')
  );
  await pool(dl, 4, async id => {
    const r = await gf('/me/drive/special/approot:/' + nm(id), {method: 'DELETE'});
    if (r.ok || r.status == 404) {
      delete st.del[id];
      syCap('ul', '✕ deleted on OneDrive: ' + id + (r.status == 404 ? ' (already gone)' : ''), 'up');
    } else throw new Error('del ' + r.status);
  });
  syCheck();
  await pool(ids, 4, async id => {
    const e0 = st.cards[id],
      m0 = e0 && e0.mod,
      rec = await idbGet('c', id);
    if (!rec) {
      delete st.dirty[id];
      return;
    }
    for (const m of [...(rec.imgs || []), ...(rec.auds || [])]) {
      if (m.id && !st.up[m.id]) {
        const b = await mGet0(m.id);
        if (b) {
          syCap(
            'md',
            '↑ media file ' +
              (b.size < 1048576 ? Math.round(b.size / 1024) + ' KB' : (b.size / 1048576).toFixed(1) + ' MB') +
              (b.type ? ' (' + b.type + ')' : ''),
            'up'
          );
          await gput(mn(m.id), b);
          st.up[m.id] = 1;
        }
      }
    }
    const js = JSON.stringify(rec),
      it = await gput(nm(id), new Blob([js], {type: 'application/json'})),
      e = st.cards[id];
    syCap('ul', '↑ ' + (rec.name || 'Untitled'), 'up');
    if (e) {
      e.etag = it.eTag;
      e.iid = it.id;
      e.h = hs(js);
      if (e.mod === m0) delete st.dirty[id];
    }
    SY.msg = 'Uploading ' + (++n + dl.length) + ' / ' + tot;
    syUi('syncing');
    if (n % 50 == 0) syPut(st);
  });
  syCheck();
  st.lu = st.lu || {};
  for (const dk of S.decks)
    for (const m of dk.alib || []) {
      syCheck();
      if (m.id && !st.lu[m.id]) {
        const b = await mGet0(m.id);
        if (b) {
          syCap(
            'md',
            '↑ audio library file ' +
              (b.size < 1048576 ? Math.round(b.size / 1024) + ' KB' : (b.size / 1048576).toFixed(1) + ' MB'),
            'up'
          );
          await gput(mn(m.id), b);
          st.up[m.id] = 1;
          st.lu[m.id] = 1;
        }
      }
    }
  syCapEnd('md', 'media file(s) uploaded');
  syCapEnd('ul', 'card(s) uploaded or deleted');
  for (const k of ['meta', 'legacy']) {
    syCheck();
    const e = st.fx[k];
    if (!e.dirty) continue;
    const js = k == 'meta' ? syMeta() : JSON.stringify(S.legacy || null),
      it = await gput(k + '.json', new Blob([js], {type: 'application/json'}));
    e.etag = it.eTag;
    e.h = hs(js);
    e.dirty = 0;
    if (k == 'meta') syKn(S, st);
    syLog('↑ ' + (k == 'meta' ? 'folders and settings' : 'practice history') + ' uploaded', 'up');
  }
}
function syCheck() {
  if (SY.stop) throw new Error('stopped');
}
/* stop button: files already in transfer finish, nothing new starts; auto-sync waits for "Sync now" */
function syStop() {
  if (!SY.busy || SY.stop) return;
  SY.stop = SY.paused = true;
  syLog('Stopping… auto-sync is paused until “Sync now”', 'warn');
}
async function syncRun(why) {
  if (window.ACTIVE === false) return;
  const st = SY.st;
  if (!st || !st.on) return;
  if (SY.busy) {
    if (why == 'manual') syLog('A sync is already running — please wait');
    return SY.busy;
  }
  if (why == 'manual') SY.paused = false;
  else if (SY.paused) return;
  /* no automatic sync while a training timer is running: try again after it stops */
  else if (Object.values(RS).some(s => s.run)) {
    syKick(15000, why);
    return;
  }
  if (!navigator.onLine) {
    syLog('Offline — sync postponed', 'warn');
    syUi('offline');
    return;
  }
  SY.busy = (async () => {
    const t0 = Date.now(),
      man = why == 'manual';
    SY.n = {ul: 0, md: 0, dl: 0};
    SY.buf = [];
    SY.act = 0;
    try {
      syUi('syncing');
      SY.msg = 'Syncing…';
      syLog('── Sync started' + (why ? ' (' + why + ')' : '') + ' ──');
      {
        const pc = Object.keys(st.dirty).length,
          pd = Object.keys(st.del).length;
        if (pc || pd) syLog('Waiting to upload: ' + pc + ' changed card(s), ' + pd + ' deletion(s)');
      }
      if (!st.root) {
        syLog('Looking up the OneDrive app folder…');
        const r = await gf('/me/drive/special/approot?select=id');
        if (!r.ok) throw new Error('root ' + r.status);
        st.root = (await r.json()).id;
      }
      await syPull(st);
      await syPush(st);
      st.last = Date.now();
      await idbPut('k', 'sync', st);
      SY.fail.clear();
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      if (SY.act || man) {
        syFlush();
        syLog('Sync finished in ' + sec + ' s', 'ok');
      } else {
        SY.buf = null;
        syLog('Sync (' + (why || 'auto') + '): up to date, nothing to transfer (' + sec + ' s)');
      }
      syUi('ok');
      if (man) toast('Sync finished');
    } catch (e) {
      await idbPut('k', 'sync', st);
      syFlush();
      if (e.message == 'stopped') {
        syLog('Sync stopped', 'warn');
        syUi('stopped');
        return;
      }
      console.error(e);
      syLog(
        'Sync failed: ' +
          (e.message == 'signin'
            ? 'sign-in required'
            : e instanceof TypeError
              ? 'no connection (' + e.message + ')'
              : e.message),
        'err'
      );
      syUi(e.message == 'signin' ? 'signin' : e instanceof TypeError ? 'offline' : 'error', e);
    } finally {
      SY.busy = null;
      SY.stop = false;
      SY.buf = null;
    }
  })();
  return SY.busy;
}
