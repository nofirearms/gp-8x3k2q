/* storage/backup.js — ZIP export / import of the whole database and statistics recalculation */

async function zipBuild(ents) {
  const enc = new TextEncoder(),
    parts = [],
    cds = [];
  let off = 0;
  for (const {name, blob} of ents) {
    const nb = enc.encode(name),
      u = new Uint8Array(await blob.arrayBuffer()),
      crc = crc32(u),
      n = u.length,
      hd = new DataView(new ArrayBuffer(30 + nb.length));
    hd.setUint32(0, 0x04034b50, true);
    hd.setUint16(4, 20, true);
    hd.setUint16(6, 0x0800, true);
    hd.setUint16(12, 0x21, true);
    hd.setUint32(14, crc, true);
    hd.setUint32(18, n, true);
    hd.setUint32(22, n, true);
    hd.setUint16(26, nb.length, true);
    new Uint8Array(hd.buffer).set(nb, 30);
    const cd = new DataView(new ArrayBuffer(46 + nb.length));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(14, 0x21, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, n, true);
    cd.setUint32(24, n, true);
    cd.setUint16(28, nb.length, true);
    cd.setUint32(42, off, true);
    new Uint8Array(cd.buffer).set(nb, 46);
    parts.push(hd, blob);
    cds.push(cd);
    off += 30 + nb.length + n;
    if (off > 0xffffffff) throw new Error('Export is larger than 4 GB — export one deck at a time');
  }
  const cdSize = cds.reduce((a, x) => a + x.byteLength, 0),
    eo = new DataView(new ArrayBuffer(22));
  eo.setUint32(0, 0x06054b50, true);
  eo.setUint16(8, ents.length, true);
  eo.setUint16(10, ents.length, true);
  eo.setUint32(12, cdSize, true);
  eo.setUint32(16, off, true);
  return new Blob([...parts, ...cds, eo], {type: 'application/zip'});
}
async function zipRead(file) {
  const size = file.size,
    tail = await file.slice(Math.max(0, size - 65557), size).arrayBuffer(),
    dv = new DataView(tail);
  let p = tail.byteLength - 22;
  while (p >= 0 && dv.getUint32(p, true) != 0x06054b50) p--;
  if (p < 0) throw new Error('Not a ZIP file');
  const total = dv.getUint16(p + 10, true),
    cdSize = dv.getUint32(p + 12, true),
    cdOff = dv.getUint32(p + 16, true),
    cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer()),
    ents = new Map(),
    dec = new TextDecoder();
  let q = 0;
  for (let i = 0; i < total; i++) {
    if (cd.getUint32(q, true) != 0x02014b50) break;
    const method = cd.getUint16(q + 10, true),
      csize = cd.getUint32(q + 20, true),
      nl = cd.getUint16(q + 28, true),
      el = cd.getUint16(q + 30, true),
      cl = cd.getUint16(q + 32, true),
      lo = cd.getUint32(q + 42, true),
      name = dec.decode(new Uint8Array(cd.buffer, q + 46, nl));
    ents.set(name, {method, csize, lo});
    q += 46 + nl + el + cl;
  }
  const get = async name => {
    const e = ents.get(name);
    if (!e) return null;
    const lh = new DataView(await file.slice(e.lo, e.lo + 30).arrayBuffer()),
      st = e.lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true),
      raw = file.slice(st, st + e.csize);
    if (e.method == 0) return raw;
    if (e.method == 8)
      return await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    throw new Error('Unsupported ZIP compression');
  };
  return {names: [...ents.keys()], get};
}
const MIMES = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    flac: 'audio/flac',
    webm: 'audio/webm'
  },
  mimeOf = id => MIMES[(id.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
async function exportAll() {
  toast('Preparing export…');
  const EXT = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'audio/mpeg': 'mp3',
      'audio/wav': 'wav',
      'audio/x-wav': 'wav',
      'audio/ogg': 'ogg',
      'audio/mp4': 'm4a',
      'audio/flac': 'flac',
      'audio/webm': 'webm'
    },
    ents = [],
    seen = new Map();
  const nameOf = async id => {
    if (!id) return '';
    if (seen.has(id)) return seen.get(id);
    const b = await mGet(id);
    if (!b) {
      seen.set(id, '');
      return '';
    }
    const n = /\.[a-z0-9]{2,4}$/i.test(id) ? id : id + '.' + (EXT[b.type] || 'bin');
    seen.set(id, n);
    ents.push({name: 'media/' + n, blob: b});
    return n;
  };
  const data = {
    app: 'guitar-practice',
    format: 2,
    exported: Date.now(),
    decks: [],
    folders: S.folders,
    presets: S.presets || [],
    algos: S.algos,
    legacy: S.legacy,
    deck: S.deck,
    cards: []
  };
  try {
    for (const k0 of S.decks) {
      const kk = JSON.parse(JSON.stringify(k0));
      for (const a of kk.alib || []) a.id = await nameOf(a.id);
      kk.alib = (kk.alib || []).filter(x => x.id);
      data.decks.push(kk);
    }
    for (const c of S.cards) {
      const k = JSON.parse(JSON.stringify(c));
      for (const im of k.imgs || []) if (!im.vid && !im.fb) im.id = await nameOf(im.id);
      for (const a of k.auds || []) if (a.kind != 'bt') a.id = await nameOf(a.id);
      k.imgs = (k.imgs || []).filter(x => x.id || x.vid || x.fb);
      k.auds = (k.auds || []).filter(x => x.id);
      data.cards.push(k);
    }
    ents.unshift({name: 'data.json', blob: new Blob([JSON.stringify(data)], {type: 'application/json'})});
    await saveFile('guitar-practice-backup-' + today() + '.zip', await zipBuild(ents), m => toast(m));
  } catch (e) {
    toast('Export failed: ' + ((e && e.message) || e));
  }
}
async function statsRecalc() {
  const lines = () =>
    S.decks.map(k => {
      let sec = 0,
        reps = 0;
      S.cards
        .filter(c => c.deck == k.id)
        .forEach(c => {
          sec += c.total || 0;
          reps += c.count || 0;
        });
      legacyFor(null, k.id).forEach(m => Object.values(m).forEach(x => (sec += x.sec || 0)));
      reps += ((S.legacy || {}).delReps || {})[k.id] || 0;
      return k.name + ': ' + hms(sec) + ' / ' + reps;
    });
  const before = lines();
  if (
    !(await ask(
      'Recalculate all statistics from the cards that exist now? Totals of each card are rebuilt from its daily history; the history of deleted cards and all old leftovers are discarded. This cannot be undone. Now (time / repetitions) — ' +
        before.join(' | ')
    ))
  )
    return;
  S.cards.forEach(c => {
    const hh = {};
    for (const k in c.hist || {}) {
      const x = c.hist[k];
      if ((x.sec || 0) > 0 || (x.plays || 0) > 0) hh[k] = x;
    }
    c.hist = hh;
    const v = Object.values(hh);
    if (v.length) {
      c.total = v.reduce((a, x) => a + (x.sec || 0), 0);
      c.count = v.reduce((a, x) => a + (x.plays || 0), 0);
    }
  });
  S.legacy = {hist: {}, delReps: {}, epoch: Date.now()};
  scanAll = true;
  await flush();
  draw();
  toast('Statistics recalculated. Now: ' + lines().join(' | '));
}
async function statsRestore(file) {
  let d;
  try {
    if (/\.zip$/i.test(file.name)) {
      const z = await zipRead(file),
        jb = await z.get('data.json');
      if (!jb) throw new Error('no data.json');
      d = JSON.parse(await jb.text());
    } else d = JSON.parse(await file.text());
  } catch (e) {
    toast('Could not read this file (' + ((e && e.message) || e) + ')');
    return;
  }
  if (!d || d.app != 'guitar-practice' || !Array.isArray(d.cards)) {
    toast('Not a Guitar practice export');
    return;
  }
  if (
    !(await ask(
      'Merge statistics from this backup (' +
        d.cards.length +
        ' cards' +
        (d.exported ? ', exported ' + new Date(d.exported).toLocaleDateString() : '') +
        ')? Only training history is added (per day, the larger value wins). Cards, folders and media are not changed. Cards that exist only in the backup are counted as deleted — sync first if they live on another device.'
    ))
  )
    return;
  const b = statTotals(),
    ids = new Set(S.cards.map(c => c.id));
  let upd = 0,
    arch = 0;
  d.cards.forEach(bc => {
    const c = S.cards.find(x => x.id == bc.id);
    if (c) {
      statsMerge(c, bc);
      upd++;
    } else if (bc.hist && Object.keys(bc.hist).length) {
      if (!bc.deck) bc.deck = S.deck;
      archiveHist([bc]);
      arch++;
    }
  });
  if (d.legacy) S.legacy = mergeLegacy(S.legacy, d.legacy);
  scanAll = true;
  await flush();
  const a = statTotals();
  draw();
  toast(
    'Statistics merged: +' +
      hms(Math.max(0, a.sec - b.sec)) +
      ' training time, +' +
      Math.max(0, a.reps - b.reps) +
      ' repetitions (' +
      upd +
      ' cards updated, ' +
      arch +
      ' deleted cards restored)'
  );
}
async function importAll(file) {
  let d,
    z = null;
  try {
    if (/\.zip$/i.test(file.name)) {
      z = await zipRead(file);
      const jb = await z.get('data.json');
      if (!jb) throw new Error('no data.json');
      d = JSON.parse(await jb.text());
    } else d = JSON.parse(await file.text());
  } catch (e) {
    toast('Could not read this file (' + ((e && e.message) || e) + ')');
    return;
  }
  if (!d || d.app != 'guitar-practice' || !Array.isArray(d.cards)) {
    toast('Not a Guitar practice export');
    return;
  }
  const names = z ? z.names.filter(n => n.startsWith('media/')) : [],
    dk = S.decks.find(k => k.id == S.deck);
  if (
    !(await ask(
      'Import ' +
        d.cards.length +
        ' cards, ' +
        (d.folders || []).length +
        ' folders' +
        (names.length ? ', ' + names.length + ' media files' : '') +
        ' into the deck “' +
        (dk ? dk.name : '') +
        '”? Items with the same id are replaced; nothing else is deleted.'
    ))
  )
    return;
  try {
    navigator.storage && navigator.storage.persist && navigator.storage.persist();
  } catch (e) {}
  const m = $('#md');
  m.innerHTML = '';
  const pr = h('div', {}, 'Importing…');
  m.append(h('h3', {}, 'Import'), pr);
  if (!m.open) m.showModal();
  try {
    let k = 0;
    for (const n of names) {
      const id = n.slice(6),
        b = await z.get(n);
      if (b) await mPut(id, b.slice(0, b.size, mimeOf(id)), true);
      if (++k % 20 == 0) {
        pr.textContent = 'Importing media ' + k + ' / ' + names.length;
        await new Promise(r => setTimeout(r));
      }
    }
    pr.textContent = 'Saving…';
    const merge = (a, b) => {
        const mp = new Map((a || []).map(x => [x.id, x]));
        (b || []).forEach(x => mp.set(x.id, x));
        return [...mp.values()];
      },
      oldC = new Map(S.cards.map(c => [c.id, c]));
    (d.folders || []).forEach(f => {
      if (!f.deck) f.deck = S.deck;
    });
    d.cards.forEach(c => {
      if (!c.deck) c.deck = S.deck;
    });
    S.decks = merge(S.decks, d.decks);
    S.folders = merge(S.folders, d.folders);
    S.cards = merge(S.cards, d.cards);
    S.cards.forEach(c => {
      const o = oldC.get(c.id);
      if (o && o !== c) statsMerge(c, o);
    });
    S.presets = merge(S.presets, d.presets);
    S.algos = merge(S.algos, d.algos);
    if (d.legacy) S.legacy = mergeLegacy(S.legacy, d.legacy);
    normalize();
    await migrateMedia();
    scanAll = true;
    await flush();
    m.close();
    tabs();
    draw();
    toast('Imported ' + d.cards.length + ' cards');
  } catch (e) {
    m.close();
    toast(
      e && e.name == 'QuotaExceededError'
        ? 'Import stopped: browser storage is full. Private/incognito windows allow only about 200 MB — use a normal window.'
        : 'Import failed: ' + ((e && e.message) || e)
    );
  }
}
