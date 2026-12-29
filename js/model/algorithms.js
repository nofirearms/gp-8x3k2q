/* model/algorithms.js — Repetition algorithms (formula evaluation) and database normalisation */

function fx(expr, n) {
  const t =
    String(expr)
      .replace(/\[Frequency\]/gi, 'n')
      .match(/\d+\.?\d*|[A-Za-z_]+|[()+\-*/^,]/g) || [];
  let i = 0;
  const F = {
      pow: Math.pow,
      sqrt: Math.sqrt,
      abs: Math.abs,
      min: Math.min,
      max: Math.max,
      floor: Math.floor,
      ceiling: Math.ceil,
      round: Math.round,
      log: Math.log
    },
    peek = () => t[i],
    next = () => t[i++];
  const prim = () => {
    const x = next();
    if (x == '(') {
      const v = add();
      next();
      return v;
    }
    if (x == '-') return -prim();
    if (x == '+') return prim();
    if (x && /^\d/.test(x)) return parseFloat(x);
    if (x && /^[A-Za-z_]/.test(x)) {
      const k = x.toLowerCase();
      if (k == 'n') return n;
      if (peek() == '(') {
        next();
        const a = [];
        if (peek() != ')')
          for (;;) {
            a.push(add());
            if (peek() == ',') next();
            else break;
          }
        next();
        return (F[k] || (() => NaN))(...a);
      }
    }
    return NaN;
  };
  const pw = () => {
      let v = prim();
      while (peek() == '^') {
        next();
        v = Math.pow(v, prim());
      }
      return v;
    },
    mul = () => {
      let v = pw();
      while (peek() == '*' || peek() == '/') {
        const o = next(),
          r = pw();
        v = o == '*' ? v * r : v / r;
      }
      return v;
    },
    add = () => {
      let v = mul();
      while (peek() == '+' || peek() == '-') {
        const o = next(),
          r = mul();
        v = o == '+' ? v + r : v - r;
      }
      return v;
    };
  return add();
}
const algoOf = c => S.algos.find(a => a.id == c.algo) || S.algos[0],
  nfreq = (f, n) => {
    const v = Math.round(fx(f, n));
    return isFinite(v) ? Math.max(0, v) : n;
  },
  ivl = (a, n) => {
    const v = Math.round(fx(a.formula, n));
    return isFinite(v) ? Math.max(1, v) : 1;
  };
function normalize() {
  S.cards.forEach(c =>
    c.parts.forEach(p => {
      if (!p.bpm) p.bpm = c.tempo || 120;
    })
  );
  S.set = Object.assign(
    {
      dayStart: '00:00',
      accent: '#8ee59b',
      sound: 'click',
      vol: 0.7,
      audio: 'mp3:192',
      archCol: '#d9a441',
      infoCol: '#4aa3ff',
      chimeSnd: 'chime',
      chimeVol: 0.6,
      flat: false
    },
    S.set || {}
  );
  if (S.set && S.set.chime === false) {
    S.set.chimeSnd = 'off';
    delete S.set.chime;
  }
  applySettings();
  if (!S.presets) S.presets = [];
  if (!S.legacy) S.legacy = {hist: {}};
  if (!S.algos || !S.algos.length) S.algos = JSON.parse(JSON.stringify(ALGO0));
  if (!S.decks || !S.decks.length) {
    const id = uid();
    S.decks = [{id, name: 'Guitar'}];
    S.deck = id;
  }
  if (!S.decks.find(k => k.id == S.deck)) S.deck = S.decks[0].id;
  S.cards.forEach(c => {
    c.rootsC = c.rootsC || [];
    c.scalesC = c.scalesC || [];
    c.modesC = c.modesC || {};
    c.rootSel = c.rootSel || (c.roots && c.roots[0]) || '';
    c.scaleSel = c.scaleSel || (c.scales && c.scales[0]) || '';
    c.modeSel = c.modeSel || (c.modes && c.modes[0]) || '';
  });
  S.folders.forEach(f => {
    if (!f.deck) f.deck = S.decks[0].id;
    f.state = f.state == 'Inactive' ? 'Archived' : f.state || 'Active';
  });
  S.cards.forEach(c => {
    if (!c.deck) c.deck = (S.folders.find(f => f.id == c.folder) || {}).deck || S.decks[0].id;
  });
  S.decks.forEach(k => trashOf(k.id));
  statsMigrate();
  S.cards.forEach(c => {
    c.name = c.name || '';
    c.tags = c.tags || [];
    c.imgs = c.imgs || [];
    c.auds = c.auds || [];
    c.parts = c.parts || [];
    c.hist = c.hist || {};
    c.state = (c.state == 'Inactive' ? 'Archived' : c.state) || 'Active';
    c.algo = {fib: 'fibonacci', const: 'constant'}[c.algo] || c.algo || 'fibonacci';
    c.freq = c.freq == null ? 2 : c.freq;
    c.due = c.due || today();
    c.created = c.created || Date.now();
    c.count = c.count || 0;
    c.time = c.time || 0;
    c.total = c.total || 0;
    c.tempo = c.tempo || 120;
    c.sub = c.sub || 1;
    c.comment = c.comment || '';
    c.message = c.message || '';
    c.parts.forEach(p => {
      p.name = p.name || '';
      p.min = p.min || 1;
      p.met = p.met !== false;
      p.loop = !!p.loop;
      p.el = p.el || 0;
      p.bpm = p.bpm || c.tempo;
    });
    c.imgs.forEach(im => (im.strokes = im.strokes || []));
  });
}
