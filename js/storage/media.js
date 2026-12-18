/* storage/media.js — IndexedDB handle, loading the database and the media (blob) store */

const idb = new Promise(r => {
  try {
    const q = indexedDB.open('gp', 3);
    q.onupgradeneeded = () => {
      const db = q.result;
      ['k', 'm', 'c'].forEach(n => {
        if (!db.objectStoreNames.contains(n)) db.createObjectStore(n);
      });
    };
    q.onsuccess = () => r(q.result);
    q.onerror = () => r(null);
  } catch (e) {
    r(null);
  }
});
let perCard = false,
  lastCards = new Map(),
  lastMeta = '',
  flushing = null,
  saveT = 0;
async function load() {
  const d = await idb;
  if (!d) return;
  const get = (st, key) =>
    new Promise(r => {
      try {
        const q = d.transaction(st).objectStore(st).get(key);
        q.onsuccess = () => r(q.result);
        q.onerror = () => r();
      } catch (e) {
        r();
      }
    });
  const all = st =>
    new Promise(r => {
      try {
        const q = d.transaction(st).objectStore(st).getAll();
        q.onsuccess = () => r(q.result || []);
        q.onerror = () => r([]);
      } catch (e) {
        r([]);
      }
    });
  const meta = await get('k', 'meta');
  if (meta) {
    S = Object.assign({folders: [], cards: []}, meta);
    S.cards = await all('c');
    perCard = true;
  } else {
    const old = await get('k', 's');
    if (old) S = old;
  }
  S.cards = S.cards.map(c =>
    c.name !== undefined
      ? c
      : {
          id: c.id,
          name: c.title,
          folder: c.folder,
          tempo: c.parts[0] ? c.parts[0].bpm : 120,
          roots: c.root && c.root != '—' ? [c.root] : [],
          scales: c.scale ? [c.scale] : [],
          modes: c.mode ? [c.mode] : [],
          degrees: [],
          strings: [],
          strokes: [],
          state: 'Active',
          algo: S.algo == 'const' ? 'const' : 'fib',
          freq: S.algo == 'const' ? S.days : (c.step || 0) + 2,
          score: 0,
          comment: '',
          message: '',
          imgs: c.imgs,
          auds: c.auds.map((a, i) => ({name: 'audio ' + (i + 1), src: a})),
          parts: c.parts.map(p => ({name: '', min: p.min, met: p.met, loop: false, el: 0})),
          due: c.due,
          count: 0,
          last: null,
          created: Date.now(),
          time: 0,
          total: 0
        }
  );
}
const MEM = new Map(),
  URLS = new Map();
async function mPut(id, blob, strict) {
  const d = await idb;
  if (!d) {
    MEM.set(id, blob);
    return;
  }
  return new Promise((res, rej) => {
    const fail = e => {
      if (strict) rej(e || new Error('Browser storage error (it may be full)'));
      else {
        MEM.set(id, blob);
        res();
      }
    };
    try {
      const t = d.transaction('m', 'readwrite');
      t.objectStore('m').put(blob, id);
      t.oncomplete = () => res();
      t.onerror = t.onabort = () => fail(t.error);
    } catch (e) {
      fail(e);
    }
  });
}
async function mGet0(id) {
  if (MEM.has(id)) return MEM.get(id);
  const d = await idb;
  if (!d) return null;
  return new Promise(r => {
    try {
      const q = d.transaction('m').objectStore('m').get(id);
      q.onsuccess = () => r(q.result || null);
      q.onerror = () => r(null);
    } catch (e) {
      r(null);
    }
  });
}
async function mUrl(id) {
  if (!id) return '';
  if (URLS.has(id)) return URLS.get(id);
  const b = await mGet(id);
  if (!b) return '';
  const u = URL.createObjectURL(b);
  URLS.set(id, u);
  return u;
}
async function mAdd(blob) {
  const id = uid() + uid() + uid();
  await mPut(id, blob);
  return id;
}
function d2b(u) {
  const i = u.indexOf(','),
    m = /data:([^;,]*)/.exec(u.slice(0, i)),
    bin = atob(u.slice(i + 1)),
    a = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
  return new Blob([a], {type: m ? m[1] : ''});
}
async function migrateMedia() {
  for (const c of S.cards) {
    for (const im of c.imgs || [])
      if (im.src) {
        im.id = await mAdd(d2b(im.src));
        delete im.src;
      }
    for (const a of c.auds || [])
      if (a.src) {
        a.id = await mAdd(d2b(a.src));
        delete a.src;
      }
  }
}
