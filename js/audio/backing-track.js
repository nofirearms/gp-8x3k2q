/* audio/backing-track.js — Backing track generator engine (BT): styles, chords, drums, bass, keys */

/* ===== backing track generator ===== */
const BT = (() => {
  const R = Math.random,
    pick = a => a[(Math.random() * a.length) | 0],
    BASE = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11},
    NF = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
    NS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const SOUNDS = {
    keys: {rhodes: 'Rhodes', piano: 'Piano', wurli: 'Wurli', organ: 'Organ', clav: 'Clav', pad: 'Pad',
      warmpad: 'Warm pad', deep: 'Deep EP (sustain)', dub: 'Dub chord', dubpad: 'Dub pad'},
    bass: {
      finger: 'Finger',
      pick: 'Pick',
      slap: 'Slap',
      upright: 'Upright',
      fretless: 'Fretless',
      synth: 'Synth',
      sub: 'Sub 808',
      reese: 'Reese',
      moog: 'Fat analog',
      growl: 'Driven'
    },
    kit: {acoustic: 'Acoustic', brushes: 'Brushes', tight: 'Tight funk', boombap: 'Boom-bap', e808: '808',
      punch: 'Punchy', studio: 'Modern studio', heavy: 'Heavy', crisp: 'Modern pop', click: 'Metronome'}
  };
  /* style: label, tempo, example chords, default sounds */
  const STY = {
    jazz: {
      label: 'Jazz — swing',
      bpm: 140,
      kit: 'acoustic',
      bass: 'upright',
      keys: 'piano',
      t: 'Dm7 | G7 | Cmaj7 | A7alt\nDm7 | G7 | Cmaj7 A7 | Dm7 G7'
    },
    ballad: {
      label: 'Jazz — ballad (brushes)',
      bpm: 64,
      kit: 'brushes',
      bass: 'upright',
      keys: 'piano',
      t: 'Cmaj7 | Am7 | Dm7 | G7\nEm7 A7 | Dm7 | Dm7 G7 | Cmaj7'
    },
    bossa: {
      label: 'Jazz — bossa nova',
      bpm: 128,
      kit: 'brushes',
      bass: 'upright',
      keys: 'piano',
      t: 'Cmaj7 | Dm7 G7 | Em7 A7 | Dm7 G7\nCmaj7 | Am7 D7 | Dm7 G7 | Cmaj7'
    },
    funk: {
      label: 'Funk',
      bpm: 100,
      kit: 'tight',
      bass: 'slap',
      keys: 'clav',
      t: 'Em7 | A9 | Em7 | A9 | Dmaj7 | Dm7 | Em7 | A9'
    },
    funk2: {
      label: 'Funk — slow groove',
      bpm: 82,
      kit: 'tight',
      bass: 'finger',
      keys: 'wurli',
      t: 'Am7 | D9 | Am7 | D9\nFmaj7 | E7#9 | Am7 | D9'
    },
    fusion: {
      label: 'Fusion',
      bpm: 112,
      kit: 'acoustic',
      bass: 'fretless',
      keys: 'rhodes',
      t: 'Dm9 | G13 | Cmaj9 | Cmaj9 | Fm9 | Bb13 | Ebmaj9 | A7alt'
    },
    hiphop: {
      label: 'Hip hop — boom-bap',
      bpm: 90,
      kit: 'boombap',
      bass: 'finger',
      keys: 'rhodes',
      t: 'Am9 | Fmaj9 | Dm9 | E7#9'
    },
    lofi: {
      label: 'Hip hop — lo-fi',
      bpm: 76,
      kit: 'boombap',
      bass: 'upright',
      keys: 'rhodes',
      t: 'Fmaj9 | Em7 | Dm9 | Cmaj9\nFmaj9 | Em7 A7 | Dm9 | G13'
    },
    nujazz: {
      label: 'Nu jazz — broken beat',
      bpm: 118,
      kit: 'tight',
      bass: 'fretless',
      keys: 'rhodes',
      t: 'Dm9 | G13 | Cmaj9 | A7alt\nDm9 | G13 | Cmaj9 | Cmaj9'
    },
    club: {
      label: 'Nu jazz — club',
      bpm: 122,
      kit: 'e808',
      bass: 'finger',
      keys: 'wurli',
      t: 'Cm9 | F13 | Bbmaj9 | Ebmaj9\nAm7b5 | D7alt | Gm9 | Gm9'
    },
    neosoul: {
      label: 'Neo-soul — lazy groove',
      bpm: 76,
      kit: 'boombap',
      bass: 'finger',
      keys: 'rhodes',
      t: 'Abmaj9 | Gm9 C13 | Fm9 | Bb13 Ebmaj9\nAbmaj9 | Gm9 C13 | Fm9 Bb13 | Ebmaj9'
    },
    rnb: {
      label: 'R&B — modern (808)',
      bpm: 68,
      kit: 'e808',
      bass: 'synth',
      keys: 'rhodes',
      t: 'Cm9 | Abmaj9 | Ebmaj9 | Bb13'
    },
    trap: {
      label: 'Trap',
      bpm: 140,
      kit: 'e808',
      bass: 'synth',
      keys: 'pad',
      t: 'Cm9 | Abmaj9 | Fm9 | G7alt'
    },
    house: {
      label: 'Deep house',
      bpm: 124,
      kit: 'tight',
      bass: 'synth',
      keys: 'piano',
      t: 'Am9 | Dm9 | Fmaj9 | G13'
    },
    garage: {
      label: 'UK garage — 2-step',
      bpm: 132,
      kit: 'tight',
      bass: 'synth',
      keys: 'rhodes',
      t: 'Ebmaj9 | Dm9 | Cm9 | Bbmaj9'
    },
    dnb: {
      label: 'Drum & bass — liquid',
      bpm: 172,
      kit: 'tight',
      bass: 'synth',
      keys: 'pad',
      t: 'Dm9 | Bbmaj9 | Fmaj9 | C13'
    },
    amapiano: {
      label: 'Amapiano',
      bpm: 112,
      kit: 'tight',
      bass: 'synth',
      keys: 'piano',
      t: 'Fm9 | Dbmaj9 | Abmaj9 | Eb13'
    },
    afrobeats: {
      label: 'Afrobeats',
      bpm: 104,
      kit: 'tight',
      bass: 'finger',
      keys: 'rhodes',
      t: 'Gm9 | Ebmaj7 | Bbmaj7 | F9'
    }
  };
  const MODS = ['neosoul', 'rnb', 'trap', 'house', 'garage', 'dnb', 'amapiano', 'afrobeats'];
  const HUM = {
    lofi: 0.024,
    hiphop: 0.012,
    ballad: 0.012,
    club: 0.004,
    neosoul: 0.022,
    rnb: 0.006,
    trap: 0.002,
    house: 0.003,
    garage: 0.006,
    dnb: 0.002,
    amapiano: 0.005,
    afrobeats: 0.008
  };
  const DEG = {1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 12, 9: 14, 10: 16, 11: 17, 12: 19, 13: 21};
  /* "b3b79" (degrees) or "Eb Bb D" (notes): voices keep the written order, each one is the nearest above the previous -> semitones above the root */
  function parseVoicing(str, r) {
    const out = [];
    let prev = -1;
    const acc = a => (a === '#' ? 1 : a === 'b' ? -1 : 0),
      add = x => {
        x = ((x % 12) + 12) % 12;
        while (x <= prev) x += 12;
        out.push(x);
        prev = x;
      };
    for (const ch of str.split(/[\s,.;]+/).filter(Boolean)) {
      let m = /^([#b]?)(1[0-3])$/.exec(ch);
      if (m) {
        add(DEG[+m[2]] + acc(m[1]));
        continue;
      }
      const re = /([#b]?)(\d)|([A-G])([#b]?)/g;
      let t;
      while ((t = re.exec(ch))) {
        if (t[2]) {
          const d = DEG[+t[2]];
          if (d == null) return null;
          add(d + acc(t[1]));
        } else add(BASE[t[3]] + acc(t[4]) - r);
      }
    }
    return out.length ? out : null;
  }
  function parseChord(s) {
    const m = /^([A-G])([#b]?)([^(\/]*)(?:\(([^)]*)\))?(?:\/([A-G])([#b]?))?$/.exec(s);
    if (!m) return null;
    const pc = (b, a) => (BASE[b] + (a === '#' ? 1 : a === 'b' ? -1 : 0) + 12) % 12,
      r = pc(m[1], m[2]),
      q = m[3],
      bass = m[5] ? pc(m[5], m[6]) : r;
    if (m[4] != null) {
      const vo = parseVoicing(m[4], r);
      if (!vo) return null;
      const pcs = vo.map(x => x % 12),
        has = (...a) => a.find(x => pcs.includes(x));
      return {
        name: s,
        r,
        iv: [0, has(3, 4) ?? 4, has(7, 6, 8) ?? 7, has(10, 11) ?? 10],
        ext: 14,
        b: bass,
        vo
      };
    }
    let iv;
    if (/^(maj|M|Δ)/.test(q)) iv = [0, 4, 7, 11];
    else if (/^(m7b5|ø)/.test(q)) iv = [0, 3, 6, 10];
    else if (/^(dim|o|°)/.test(q)) iv = [0, 3, 6, 9];
    else if (/^(m|-)/.test(q)) iv = /6/.test(q) && !/7|9|11|13/.test(q) ? [0, 3, 7, 9] : [0, 3, 7, 10];
    else if (/sus/.test(q)) iv = [0, 5, 7, 10];
    else if (/alt/.test(q)) iv = [0, 4, 8, 10];
    else if (q === '' || /^(6|add)/.test(q)) iv = [0, 4, 7, 9];
    else iv = [0, 4, 7, 10];
    const ext = /alt|b9/.test(q) ? 13 : /#9/.test(q) ? 15 : /13/.test(q) ? 21 : 14;
    return {name: s, r, iv, ext, b: bass};
  }
  function parseProg(txt) {
    const bad = [],
      bars = [];
    txt.split(/\||\n/).forEach(seg => {
      const tk = seg.match(/[^\s(]+(?:\([^)]*\)(?:\/[A-G][#b]?)?)?/g) || [];
      if (!tk.length) return;
      const cs = tk
        .map(t => {
          const c = parseChord(t);
          if (!c) bad.push(t);
          return c;
        })
        .filter(Boolean);
      if (!cs.length) return;
      const n = cs.length,
        map = n === 1 ? [0, 0, 0, 0] : n === 2 ? [0, 0, 1, 1] : n === 3 ? [0, 0, 1, 2] : [0, 1, 2, 3];
      bars.push(map.map(i => cs[i]));
    });
    return {bars, bad};
  }
  function transpose(txt, n) {
    const sh = /(^|[\s|\/(])[A-G]#/.test(txt) && !/(^|[\s|\/(])[A-G]b/.test(txt),
      T = sh ? NS : NF,
      mv = (b, a) => T[(((BASE[b] + (a === '#' ? 1 : a === 'b' ? -1 : 0) + n) % 12) + 12) % 12];
    return txt.replace(/[^\s|(]+(?:\([^)]*\)(?:\/[A-G][#b]?)?)?/g, tk => {
      const m = /^([A-G])([#b]?)([^(\/]*)(?:\(([^)]*)\))?(?:\/([A-G])([#b]?))?$/.exec(tk);
      if (!m) return tk;
      const inner = m[4] != null ? '(' + m[4].replace(/([A-G])([#b]?)/g, (x, b, a) => mv(b, a)) + ')' : '';
      return mv(m[1], m[2]) + m[3] + inner + (m[5] ? '/' + mv(m[5], m[6]) : '');
    });
  }
  function near(pc, ref) {
    let n = ref + ((((pc - ref) % 12) + 12) % 12);
    if (n > ref + 6) n -= 12;
    while (n < 28) n += 12;
    while (n > 52) n -= 12;
    return n;
  }
  const bp = pc => 31 + ((((pc - 31) % 12) + 12) % 12);
  function voice(c, st) {
    if (c.vo) {
      let prev = 0,
        out = [];
      c.vo.forEach((x, k) => {
        let n = 52 + ((((c.r + x - 52) % 12) + 12) % 12);
        if (k) while (n <= prev) n += 12;
        prev = n;
        out.push(n);
      });
      while (out[out.length - 1] > 74) out = out.map(n => n - 12);
      return out;
    }
    const [, i3, i5, i7] = c.iv;
    const o = [i3, i7, c.ext, i5];
    if (['fusion', 'nujazz', 'club', 'lofi', 'neosoul', 'rnb', 'garage', 'dnb', 'amapiano'].includes(st)) o.push(i3 === 3 ? 17 : 21);
    let prev = 0,
      out = [];
    o.forEach((x, k) => {
      let n = 52 + ((((c.r + x - 52) % 12) + 12) % 12);
      if (k) while (n <= prev) n += 12;
      prev = n;
      out.push(n);
    });
    while (out[out.length - 1] > 74) out = out.map(n => n - 12);
    return out;
  }
  /* ---------- audio ---------- */
  let ctx,
    bus = null,
    mg,
    noise,
    lastBass = 36,
    bv = null,
    cfg = null,
    timer = null,
    tick = 0,
    barIdx = 0,
    nextT = 0,
    plan = null,
    bars = [],
    uiQ = [],
    playing = false,
    uiCb = null,
    key = null,
    dout = null /* drum output of the hit being built */,
    echo = null,
    mvol = null /* master volume changed in the card panel and not saved yet */,
    D = null;
  const subs = new Set(),
    KSC = new Map();
  const vols = () => S.set.bt || (S.set.bt = {master: 0.9, d: 0.8, b: 0.9, k: 0.8});
  function init() {
    ctx = AC();
    if (bus) return;
    const comp = ctx.createDynamicsCompressor();
    mg = ctx.createGain();
    comp.connect(mg);
    mg.connect(ctx.destination);
    const mk = () => {
      const g = ctx.createGain();
      g.connect(comp);
      return g;
    };
    bus = {d: mk(), b: mk(), k: mk()};
    const rv = ctx.createConvolver(),
      len = (ctx.sampleRate * 1.4) | 0,
      ib = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ib.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    rv.buffer = ib;
    const rg = ctx.createGain();
    rg.gain.value = 0.22;
    bus.k.connect(rg);
    rg.connect(rv);
    rv.connect(comp);
    /* dub echo for the dub keys */
    echo = ctx.createGain();
    const dl = ctx.createDelay(1),
      fb = ctx.createGain(),
      lp = ctx.createBiquadFilter();
    dl.delayTime.value = 0.38;
    fb.gain.value = 0.42;
    lp.frequency.value = 1100;
    echo.connect(dl);
    dl.connect(lp);
    lp.connect(fb);
    fb.connect(dl);
    lp.connect(bus.k);
    const nl = (ctx.sampleRate * 2) | 0;
    noise = ctx.createBuffer(1, nl, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nl; i++) nd[i] = R() * 2 - 1;
  }
  const master = () => mvol ?? vols().master;
  function setMix() {
    if (!bus) return;
    /* drums, bass and keys belong to the track / preset; old ones without a mix use the former common values */
    const v = {...vols(), ...((cfg && cfg.mix) || {})};
    bus.d.gain.value = v.d;
    bus.b.gain.value = v.b;
    bus.k.gain.value = v.k;
    if (playing) mg.gain.value = master();
  }
  function nz(t, type, f, q, v, d, att) {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    const g = ctx.createGain();
    if (att) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + att);
      g.gain.exponentialRampToValueAtTime(0.001, t + att + d);
    } else {
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
    }
    s.connect(fl);
    fl.connect(g);
    g.connect(dout || bus.d);
    s.start(t, R() * 1.5);
    s.stop(t + d + (att || 0) + 0.05);
  }
  function tone(t, f, v, d) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(dout || bus.d);
    o.start(t);
    o.stop(t + d + 0.02);
  }
  /* soft clipping */
  const shaper = k => {
    const w = ctx.createWaveShaper(),
      c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) c[i] = Math.tanh(k * (i / 511.5 - 1)) / Math.tanh(k);
    w.curve = c;
    return w;
  };
  /* drum kits built from parameters */
  const mkKit = p => ({
    k(t, v) {
      const o = ctx.createOscillator(),
        g = ctx.createGain();
      o.frequency.setValueAtTime(p.kf0, t);
      o.frequency.exponentialRampToValueAtTime(p.kf1, t + p.ksw);
      g.gain.setValueAtTime(v * p.kv, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + p.kd);
      o.connect(g);
      g.connect(dout || bus.d);
      o.start(t);
      o.stop(t + p.kd + 0.02);
      if (p.kc) nz(t, 'highpass', 3000, 0.7, v * p.kc, 0.02);
    },
    sn(t, v) {
      nz(t, 'bandpass', p.sf, p.sq, v * p.sv, p.sd);
      if (p.st) tone(t, p.st, v * p.stv, p.std);
      if (p.clap) {
        nz(t + 0.011, 'bandpass', p.sf * 0.7, 0.8, v * p.sv * 0.7, p.sd);
        nz(t + 0.022, 'bandpass', p.sf * 0.7, 0.8, v * p.sv * 0.6, p.sd * 1.2);
      }
    },
    rim(t, v) {
      tone(t, p.rf || 1750, v * 0.35, 0.03);
      nz(t, 'bandpass', 3600, 1.2, v * 0.55, 0.035);
    },
    hat(t, v, d) {
      nz(t, 'highpass', p.hf, 0.7, v * p.hv, d);
    },
    oh(t, v) {
      nz(t, 'highpass', p.hf * 0.9, 0.6, v * p.hv, p.ohd || 0.35);
    },
    ride(t, v) {
      p.br
        ? nz(t, 'bandpass', p.rf2, 0.6, v * p.rv, p.rd, p.br)
        : nz(t, 'bandpass', p.rf2, 0.9, v * p.rv, p.rd);
    }
  });
  const KITS = {
    acoustic: mkKit({
      kf0: 150,
      kf1: 48,
      ksw: 0.1,
      kd: 0.3,
      kv: 1,
      kc: 0.15,
      sf: 2000,
      sq: 0.6,
      sv: 0.8,
      sd: 0.17,
      st: 190,
      stv: 0.5,
      std: 0.1,
      hf: 7500,
      hv: 0.4,
      rf2: 8500,
      rv: 0.3,
      rd: 0.4
    }),
    brushes: mkKit({
      kf0: 105,
      kf1: 50,
      ksw: 0.08,
      kd: 0.22,
      kv: 0.6,
      sf: 3600,
      sq: 0.5,
      sv: 0.45,
      sd: 0.2,
      hf: 6000,
      hv: 0.3,
      ohd: 0.3,
      rf2: 4600,
      rv: 0.3,
      rd: 0.3,
      br: 0.03,
      rf: 1500
    }),
    tight: mkKit({
      kf0: 130,
      kf1: 55,
      ksw: 0.06,
      kd: 0.2,
      kv: 1,
      kc: 0.5,
      sf: 2400,
      sq: 0.8,
      sv: 1,
      sd: 0.12,
      st: 225,
      stv: 0.6,
      std: 0.08,
      hf: 8800,
      hv: 0.45,
      ohd: 0.22,
      rf2: 9000,
      rv: 0.3,
      rd: 0.3
    }),
    boombap: mkKit({
      kf0: 120,
      kf1: 42,
      ksw: 0.12,
      kd: 0.45,
      kv: 1.1,
      kc: 0.2,
      sf: 1800,
      sq: 0.5,
      sv: 0.95,
      sd: 0.2,
      st: 175,
      stv: 0.7,
      std: 0.14,
      hf: 6500,
      hv: 0.33,
      ohd: 0.3,
      rf2: 7500,
      rv: 0.25,
      rd: 0.35,
      rf: 1300
    }),
    e808: mkKit({
      kf0: 95,
      kf1: 38,
      ksw: 0.25,
      kd: 0.95,
      kv: 1.1,
      sf: 1500,
      sq: 0.9,
      sv: 0.9,
      sd: 0.1,
      clap: 1,
      hf: 9500,
      hv: 0.3,
      ohd: 0.4,
      rf2: 9500,
      rv: 0.25,
      rd: 0.3,
      rf: 1900
    }),
    punch: mkKit({kf0: 190, kf1: 52, ksw: 0.05, kd: 0.28, kv: 1.3, kc: 0.6, sf: 2600, sq: 0.6, sv: 1.15, sd: 0.16,
      st: 200, stv: 0.9, std: 0.1, hf: 8500, hv: 0.42, rf2: 8800, rv: 0.3, rd: 0.35}),
    studio: mkKit({kf0: 160, kf1: 45, ksw: 0.08, kd: 0.4, kv: 1.25, kc: 0.45, sf: 3200, sq: 0.45, sv: 1, sd: 0.24,
      st: 185, stv: 0.8, std: 0.13, hf: 9800, hv: 0.38, ohd: 0.32, rf2: 9800, rv: 0.28, rd: 0.45}),
    heavy: mkKit({kf0: 140, kf1: 38, ksw: 0.1, kd: 0.55, kv: 1.4, kc: 0.35, sf: 1500, sq: 0.45, sv: 1.25, sd: 0.28,
      st: 155, stv: 1, std: 0.18, hf: 7000, hv: 0.36, rf2: 6800, rv: 0.3, rd: 0.5}),
    crisp: mkKit({kf0: 210, kf1: 48, ksw: 0.035, kd: 0.34, kv: 1.3, kc: 0.7, sf: 3000, sq: 0.8, sv: 1, sd: 0.13,
      st: 240, stv: 0.5, std: 0.06, clap: 1, hf: 10500, hv: 0.45, ohd: 0.25, rf2: 10000, rv: 0.25, rd: 0.3}),
    /* plain metronome: the style's drums are silent, the scheduler clicks the beats */
    click: {k() {}, sn() {}, rim() {}, hat() {}, oh() {}, ride() {}}
  };
  /* the modern kits are driven into soft clipping */
  const DRIVE = {punch: 2, studio: 1.6, heavy: 2.8, crisp: 1.8},
    driven = (name, kit) => {
      if (!DRIVE[name]) return kit;
      const w = shaper(DRIVE[name]);
      w.connect(bus.d);
      return Object.fromEntries(
        Object.entries(kit).map(([k, f]) => [
          k,
          (...a) => {
            dout = w;
            f.apply(kit, a);
            dout = null;
          }
        ])
      );
    };
  let dKey = '',
    dKit = null;
  /* keys */
  const K = {
    n(t, notes, dur, vel) {
      const inst = cfg.inst,
        out = ctx.createGain();
      let dst = bus.k;
      vel *= 0.8 + R() * 0.4;
      const sc = (vel * 0.5) / Math.sqrt(notes.length);
      const stopAt = e => e,
        osc = (ty, f, g0, t0, t1, det) => {
          const o = ctx.createOscillator(),
            g = ctx.createGain();
          o.type = ty;
          o.frequency.value = f;
          if (det) o.detune.value = det;
          g.gain.value = g0;
          o.connect(g);
          g.connect(out);
          o.start(t0);
          o.stop(t1);
          return o;
        };
      /* dark sustained sounds: [waves as [type, ratio, level, detune], cutoff, attack, release, echo, level] */
      const DK = {
        warmpad: [[['sawtooth', 1, 0.35, -9], ['sawtooth', 1, 0.35, 9], ['sine', 0.5, 0.35]], 800, 0.35, 1.4, 0, 0.8],
        deep: [[['sine', 1, 1], ['triangle', 1, 0.45, 5], ['sine', 2, 0.15]], 1400, 0.008, 1.8, 0, 0.9],
        dub: [[['sawtooth', 1, 0.45, -8], ['square', 1, 0.25, 8]], 900, 0.006, 0.25, 0.7, 0.9],
        dubpad: [[['triangle', 1, 0.8, -12], ['triangle', 1, 0.8, 12], ['sawtooth', 0.5, 0.2]], 650, 0.18, 1.2, 0.45, 0.9]
      }[inst];
      if (DK) {
        const [waves, cut, att, rel, send, lvl] = DK,
          fl = ctx.createBiquadFilter(),
          hold = t + Math.max(att + 0.02, inst === 'dub' ? Math.min(dur, 0.18) : dur),
          e = hold + rel;
        fl.type = 'lowpass';
        fl.frequency.value = cut;
        out.gain.setValueAtTime(0, t);
        out.gain.linearRampToValueAtTime(sc * lvl, t + att);
        out.gain.setValueAtTime(sc * lvl, hold);
        out.gain.linearRampToValueAtTime(0, e);
        out.connect(fl);
        fl.connect(dst);
        if (send) {
          const s = ctx.createGain();
          s.gain.value = send;
          fl.connect(s);
          s.connect(echo);
        }
        notes.forEach(n => {
          const f = 440 * 2 ** ((n - 69) / 12);
          waves.forEach(([ty, m, a, det]) => osc(ty, f * m, a, t, e + 0.02, det));
        });
        return;
      }
      if (inst === 'organ') {
        const e = t + Math.max(0.06, dur) + 0.1;
        out.gain.setValueAtTime(0, t);
        out.gain.linearRampToValueAtTime(sc * 1.2, t + 0.012);
        out.gain.setValueAtTime(sc * 1.2, t + Math.max(0.05, dur));
        out.gain.linearRampToValueAtTime(0, e);
        out.connect(dst);
        notes.forEach(n => {
          const f = 440 * 2 ** ((n - 69) / 12);
          [
            [0.5, 0.5],
            [1, 1],
            [2, 0.7],
            [3, 0.35],
            [4, 0.25]
          ].forEach(([m, a]) => osc('sine', f * m, a, t, e + 0.02));
        });
        return;
      }
      if (inst === 'pad') {
        const fl = ctx.createBiquadFilter();
        fl.type = 'lowpass';
        fl.frequency.value = 1300;
        fl.connect(dst);
        dst = fl;
        const e = t + dur + 0.7;
        out.gain.setValueAtTime(0, t);
        out.gain.linearRampToValueAtTime(sc * 0.55, t + 0.3);
        out.gain.setValueAtTime(sc * 0.55, t + Math.max(0.31, dur));
        out.gain.linearRampToValueAtTime(0, e);
        out.connect(dst);
        notes.forEach(n => {
          const f = 440 * 2 ** ((n - 69) / 12);
          osc('sawtooth', f, 0.5, t, e + 0.02, -7);
          osc('sawtooth', f, 0.5, t, e + 0.02, 7);
        });
        return;
      }
      if (inst === 'clav') {
        const fl = ctx.createBiquadFilter();
        fl.type = 'lowpass';
        fl.Q.value = 2;
        fl.frequency.setValueAtTime(4800, t);
        fl.frequency.exponentialRampToValueAtTime(1100, t + 0.18);
        fl.connect(dst);
        dst = fl;
        const rel = Math.min(dur, 0.35) + 0.08;
        out.gain.setValueAtTime(0, t);
        out.gain.linearRampToValueAtTime(sc * 1.1, t + 0.002);
        out.gain.exponentialRampToValueAtTime(0.0008, t + rel);
        out.connect(dst);
        notes.forEach(n => {
          const f = 440 * 2 ** ((n - 69) / 12);
          osc('sawtooth', f, 1, t, t + rel + 0.05);
          osc('square', f * 2, 0.25, t, t + rel + 0.05);
        });
        return;
      }
      if (inst === 'wurli') {
        const fl = ctx.createBiquadFilter();
        fl.type = 'lowpass';
        fl.frequency.value = 2500;
        fl.connect(dst);
        dst = fl;
        const rel = Math.min(dur + 0.2, 1.8);
        out.gain.setValueAtTime(0, t);
        out.gain.linearRampToValueAtTime(sc * 1.15, t + 0.004);
        out.gain.exponentialRampToValueAtTime(0.0008, t + rel);
        out.connect(dst);
        notes.forEach(n => {
          const f = 440 * 2 ** ((n - 69) / 12);
          osc('triangle', f, 1, t, t + rel + 0.05);
          osc('square', f, 0.22, t, t + rel + 0.05);
          osc('sine', f * 2, 0.18, t, t + rel + 0.05);
        });
        return;
      }
      const rel = Math.min(dur + 0.25, 2.5);
      out.connect(dst);
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(sc, t + 0.005);
      out.gain.exponentialRampToValueAtTime(0.0008, t + rel);
      notes.forEach(n => {
        const f = 440 * 2 ** ((n - 69) / 12);
        if (inst === 'rhodes') {
          const c = ctx.createOscillator(),
            m = ctx.createOscillator(),
            mgn = ctx.createGain();
          c.frequency.value = f;
          m.frequency.value = f;
          mgn.gain.setValueAtTime(f * 1.4 * vel, t);
          mgn.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.5);
          m.connect(mgn);
          mgn.connect(c.frequency);
          c.connect(out);
          c.start(t);
          m.start(t);
          c.stop(t + rel + 0.05);
          m.stop(t + rel + 0.05);
        } else
          [
            [1, 1, 'triangle'],
            [2, 0.3, 'sine'],
            [3, 0.1, 'sine']
          ].forEach(([h, a, ty]) => osc(ty, f * h, a, t, t + rel + 0.05));
      });
    }
  };
  /* bass: additive plucked-string model (harmonics with their own decay, no noise), rendered once per note and cached */
  const BV = {
    finger: {len: 2, p: 1.5, pos: 0.25, tau: 0.9, d: 0.9, b: 0, click: 0, cf: 900, sub: 0.35, rel: 0.14},
    pick: {
      len: 1.6,
      p: 1.05,
      pos: 0.15,
      tau: 0.8,
      d: 0.55,
      b: 1.5,
      click: 0.14,
      cf: 1100,
      sub: 0.2,
      rel: 0.1
    },
    slap: {len: 1.1, p: 0.8, pos: 0.12, tau: 0.5, d: 0.35, b: 3, click: 0.3, cf: 1300, sub: 0.1, rel: 0.06},
    upright: {
      len: 1.5,
      p: 1.9,
      pos: 0.3,
      tau: 0.5,
      d: 1.3,
      b: 0.3,
      click: 0.12,
      cf: 600,
      sub: 0.5,
      rel: 0.08
    },
    fretless: {len: 2, p: 1.8, pos: 0.2, tau: 1.2, d: 1, b: 0, click: 0, cf: 800, sub: 0.45, rel: 0.16, gl: 1}
  };
  function ksBuf(n, kind) {
    const key = kind + '|' + n;
    let r = KSC.get(key);
    if (r) return r;
    const P = BV[kind],
      sr = ctx.sampleRate,
      f = 440 * 2 ** ((n - 69) / 12),
      N = Math.round(sr * P.len),
      y = new Float32Array(N),
      H = Math.max(6, Math.min(32, Math.floor(4500 / f)));
    for (let h = 1; h <= H; h++) {
      const fh = f * h;
      if (fh >= sr / 2.2) break;
      let a = Math.pow(h, -P.p) * (0.4 + 0.6 * Math.abs(Math.sin(Math.PI * h * P.pos)));
      if (h === 1) a *= 1 + P.sub;
      const w = (2 * Math.PI * fh) / sr,
        c2 = 2 * Math.cos(w),
        r0 = Math.exp(-1 / ((sr * P.tau) / (1 + P.d * (h - 1)))),
        r1 = Math.exp(-1 / (sr * 0.008)),
        bb = (P.b * h) / 10;
      let sp = -Math.sin(w),
        sc = 0,
        e = 1,
        bx = 1;
      for (let i = 0; i < N; i++) {
        y[i] += a * e * (1 + bb * bx) * sc;
        const sn = c2 * sc - sp;
        sp = sc;
        sc = sn;
        e *= r0;
        bx *= r1;
      }
    }
    const ar = Math.round(sr * 0.003);
    for (let i = 0; i < ar; i++) y[i] *= i / ar;
    if (P.click) {
      const L = Math.round(sr * 0.03);
      for (let i = 0; i < L; i++)
        y[i] += P.click * Math.sin((2 * Math.PI * P.cf * i) / sr) * Math.exp(-i / (sr * 0.004));
    }
    let m = 1e-6;
    for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(y[i]));
    const k2 = 0.9 / m,
      tl = Math.min(600, N);
    for (let i = 0; i < N; i++) {
      y[i] *= k2;
      if (i > N - tl) y[i] *= (N - i) / tl;
    }
    const buf = ctx.createBuffer(1, N, sr);
    buf.getChannelData(0).set(y);
    r = {buf, rate: 1};
    KSC.set(key, r);
    return r;
  }
  const B = {
    n(t, n, dur, v) {
      const kind = cfg.bass,
        d = Math.max(0.08, dur);
      /* thick synth basses: [waves as [type, ratio, level, detune], cutoff from, to, level, drive] */
      const SB = {
        sub: [[['sine', 1, 1], ['triangle', 1, 0.35], ['sine', 2, 0.12]], 900, 500, 0.85, 1.5],
        reese: [[['sawtooth', 1, 0.45, -16], ['sawtooth', 1, 0.45, 16], ['sine', 1, 0.7]], 800, 420, 0.6, 0],
        moog: [[['sawtooth', 1, 0.55], ['square', 1, 0.35, -7], ['sine', 1, 0.6]], 1500, 280, 0.6, 1.6],
        growl: [[['sawtooth', 1, 0.6, 6], ['square', 2, 0.18], ['sine', 1, 0.6]], 1900, 600, 0.45, 3]
      }[kind];
      if (SB) {
        const [waves, f0, f1, lvl, drv] = SB,
          f = 440 * 2 ** ((n - 69) / 12),
          mix = ctx.createGain(),
          fl = ctx.createBiquadFilter(),
          g = ctx.createGain();
        fl.type = 'lowpass';
        fl.Q.value = 2;
        fl.frequency.setValueAtTime(f0, t);
        fl.frequency.exponentialRampToValueAtTime(f1, t + 0.18);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v * lvl, t + 0.008);
        g.gain.setTargetAtTime(0, t + d * 0.85, 0.05);
        waves.forEach(([ty, m, a, det]) => {
          const o = ctx.createOscillator(),
            og = ctx.createGain();
          o.type = ty;
          o.frequency.value = f * m;
          o.detune.value = det || 0;
          og.gain.value = a;
          o.connect(og);
          og.connect(mix);
          o.start(t);
          o.stop(t + d + 0.4);
        });
        if (drv) {
          const w = shaper(drv);
          mix.connect(w);
          w.connect(fl);
        } else mix.connect(fl);
        fl.connect(g);
        g.connect(bus.b);
        return;
      }
      if (kind === 'synth') {
        const f = 440 * 2 ** ((n - 69) / 12),
          o = ctx.createOscillator(),
          o2 = ctx.createOscillator(),
          fl = ctx.createBiquadFilter(),
          g = ctx.createGain();
        o.type = 'sawtooth';
        o2.type = 'sine';
        fl.type = 'lowpass';
        fl.Q.value = 4;
        fl.frequency.setValueAtTime(2200, t);
        fl.frequency.exponentialRampToValueAtTime(380, t + 0.14);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v * 0.55, t + 0.006);
        g.gain.setTargetAtTime(0, t + d * 0.75, 0.04);
        o.frequency.value = f;
        o2.frequency.value = f;
        const sg = ctx.createGain();
        sg.gain.value = 0.8;
        o.connect(fl);
        fl.connect(g);
        o2.connect(sg);
        sg.connect(g);
        g.connect(bus.b);
        o.start(t);
        o2.start(t);
        o.stop(t + d + 0.3);
        o2.stop(t + d + 0.3);
        return;
      }
      const P = BV[kind] || BV.finger,
        b = ksBuf(n, BV[kind] ? kind : 'finger'),
        src = ctx.createBufferSource(),
        g = ctx.createGain();
      src.buffer = b.buf;
      src.playbackRate.value = b.rate;
      if (P.gl) {
        src.detune.setValueAtTime(-70, t);
        src.detune.linearRampToValueAtTime(0, t + 0.05);
      }
      g.gain.setValueAtTime(v * 0.85, t);
      g.gain.setValueAtTime(v * 0.85, t + d);
      g.gain.linearRampToValueAtTime(0, t + d + P.rel);
      src.connect(g);
      g.connect(bus.b);
      src.start(t);
      src.stop(Math.min(t + d + P.rel + 0.02, t + b.buf.duration / b.rate));
    }
  };
  /* ---------- patterns ---------- */
  const BF = [
    [
      [0, 'r', 1],
      [3, 'r', 0.5],
      [6, 'o', 0.8],
      [10, 'r', 0.9],
      [12, '5', 0.7],
      [14, '7', 0.7]
    ],
    [
      [0, 'r', 1],
      [2, 'r', 0.5],
      [5, 'o', 0.7],
      [7, '7', 0.7],
      [10, 'r', 0.9],
      [13, '5', 0.7],
      [15, 'r', 0.5]
    ]
  ];
  const BX = [
    [
      [0, 'r', 1],
      [3, 'r', 0.5],
      [6, '5', 0.8],
      [8, 'o', 0.7],
      [10, '7', 0.8],
      [12, '5', 0.7],
      [14, '3', 0.6],
      [15, 'ap', 0.6]
    ],
    [
      [0, 'r', 1],
      [2, 'o', 0.6],
      [4, '5', 0.7],
      [6, '7', 0.8],
      [8, 'r', 0.9],
      [11, '3', 0.6],
      [13, '5', 0.7],
      [15, 'ap', 0.6]
    ]
  ];
  const BH = [
    [
      [0, 'r', 1],
      [10, 'r', 0.9]
    ],
    [
      [0, 'r', 1],
      [6, 'r', 0.7],
      [10, 'o', 0.8],
      [14, '5', 0.6]
    ],
    [
      [0, 'r', 1],
      [3, 'r', 0.6],
      [10, 'r', 0.9],
      [12, '7', 0.6]
    ]
  ];
  const BN = [
    [
      [0, 'r', 1],
      [3, '5', 0.6],
      [6, 'o', 0.8],
      [10, '7', 0.7],
      [13, 'r', 0.6]
    ],
    [
      [0, 'r', 1],
      [5, 'r', 0.6],
      [7, '5', 0.7],
      [10, 'o', 0.8],
      [14, 'ap', 0.6]
    ],
    [
      [0, 'r', 1],
      [6, 'r', 0.7],
      [8, '3', 0.7],
      [12, '5', 0.8]
    ]
  ];
  const BC = [
    [
      [0, 'r', 1],
      [2, 'r', 0.6],
      [4, 'o', 0.8],
      [6, '5', 0.7],
      [8, 'r', 0.9],
      [10, 'r', 0.6],
      [12, 'o', 0.8],
      [14, 'ap', 0.6]
    ],
    [
      [0, 'r', 1],
      [4, 'r', 0.7],
      [7, '5', 0.7],
      [8, 'r', 0.9],
      [12, 'o', 0.7],
      [14, '5', 0.6]
    ]
  ];
  const KF = [
    [
      [3, 0.8],
      [6, 0.6],
      [10, 0.8],
      [13, 0.5]
    ],
    [
      [0, 0.7],
      [5, 0.6],
      [7, 0.7],
      [10, 0.7],
      [14, 0.5]
    ],
    [
      [0, 0.8],
      [3, 0.5],
      [8, 0.7],
      [11, 0.6],
      [14, 0.6]
    ]
  ];
  const KX = [
    [
      [0, 0.8, 10],
      [7, 0.6, 3],
      [12, 0.7, 4]
    ],
    [
      [0, 0.8, 6],
      [6, 0.6, 3],
      [10, 0.7, 6]
    ]
  ];
  const KH = [
    [
      [0, 0.7, 6],
      [10, 0.6, 5]
    ],
    [[0, 0.7, 10]],
    [
      [0, 0.65, 4],
      [6, 0.55, 3],
      [10, 0.65, 5]
    ]
  ];
  const KN = [
    [
      [2, 0.65, 4],
      [7, 0.6, 3],
      [12, 0.65, 4]
    ],
    [
      [0, 0.6, 6],
      [8, 0.65, 3],
      [11, 0.55, 3]
    ],
    [
      [3, 0.65, 3],
      [6, 0.55, 2],
      [10, 0.65, 5]
    ]
  ];
  const KB = [
    [
      [0, 0.7, 3],
      [3, 0.6, 2],
      [6, 0.65, 3],
      [10, 0.6, 3],
      [13, 0.5, 2]
    ],
    [
      [0, 0.7, 3],
      [3, 0.55, 2],
      [6, 0.65, 3],
      [9, 0.55, 2],
      [12, 0.6, 3]
    ]
  ];
  const KC = [
    [
      [2, 0.6, 2],
      [6, 0.6, 2],
      [10, 0.6, 2],
      [14, 0.55, 2]
    ],
    [
      [3, 0.6, 2],
      [6, 0.55, 2],
      [11, 0.6, 2],
      [14, 0.55, 3]
    ]
  ];
  /* modern styles: each one is a small recipe (drums + bass + keys) on the same 16-step grid */
  function modPlan(st, x) {
    const {add, T, bassPat, keyPat, fill} = x,
      Kk = (q, v = 0.9, sw = 0) => add(T(q, sw), t => D.k(t, v)),
      Sn = (q, v = 0.85, sw = 0) => add(T(q, sw), t => D.sn(t, v)),
      Ht = (q, v, sw = 0, d = 0.04) => add(T(q, sw), t => D.hat(t, v, d)),
      Oh = (q, v, sw = 0) => add(T(q, sw), t => D.oh(t, v)),
      Rm = (q, v, sw = 0) => add(T(q, sw), t => D.rim(t, v)),
      roll = (k0, n, v) => {
        for (let i = 0; i < n && k0 + i < 48; i++) add(k0 + i, t => D.hat(t, v * (0.6 + 0.08 * i), 0.03));
      };
    if (st === 'neosoul') {
      const sw = 1;
      pick([
        [0, 7, 10],
        [0, 6, 10, 13],
        [0, 10, 14]
      ]).forEach(q => Kk(q, 0.85, sw));
      [4, 12].forEach(q => Sn(q, 0.75, sw));
      [7, 9, 15].forEach(q => R() < 0.5 && Sn(q, 0.17, sw));
      for (let q = 0; q < 16; q += 2) Ht(q, q % 4 === 0 ? 0.32 : 0.22, sw);
      for (let q = 1; q < 16; q += 2) if (R() < 0.3) Ht(q, 0.14, sw);
      bassPat(
        pick([
          [
            [0, 'r', 1],
            [3, 'r', 0.5],
            [6, '5', 0.7],
            [10, 'r', 0.8],
            [14, '7', 0.5]
          ],
          [
            [0, 'r', 1],
            [5, '3', 0.6],
            [7, '5', 0.7],
            [10, 'o', 0.8],
            [13, 'r', 0.6]
          ],
          [
            [0, 'r', 1],
            [6, 'r', 0.7],
            [8, '7', 0.6],
            [11, '5', 0.7],
            [14, 'ap', 0.6]
          ]
        ]),
        sw
      );
      keyPat(
        pick([
          [
            [0, 0.6, 6],
            [6, 0.55, 3],
            [10, 0.6, 5]
          ],
          [
            [2, 0.6, 4],
            [7, 0.55, 3],
            [11, 0.6, 5]
          ],
          [
            [0, 0.6, 3],
            [3, 0.5, 2],
            [8, 0.6, 4],
            [12, 0.55, 4]
          ]
        ]),
        sw
      );
      fill();
    } else if (st === 'rnb') {
      pick([
        [0, 7, 10],
        [0, 3, 10, 14],
        [0, 10],
        [0, 6, 10]
      ]).forEach(q => Kk(q, 0.9));
      [4, 12].forEach(q => Sn(q, 0.9));
      for (let q = 0; q < 16; q += 2) Ht(q, q % 4 === 0 ? 0.3 : 0.22);
      if (R() < 0.35) roll(40, 3, 0.3);
      if (R() < 0.2) roll(20, 3, 0.28);
      bassPat(
        pick([
          [
            [0, 'r', 1],
            [10, 'r', 0.9]
          ],
          [
            [0, 'r', 1],
            [6, 'r', 0.7],
            [10, '5', 0.8],
            [14, 'r', 0.6]
          ],
          [
            [0, 'r', 1],
            [3, 'o', 0.6],
            [10, 'r', 0.9],
            [13, '5', 0.6]
          ]
        ])
      );
      keyPat(
        pick([
          [
            [0, 0.5, 8],
            [8, 0.5, 8]
          ],
          [
            [0, 0.55, 6],
            [6, 0.5, 4],
            [10, 0.55, 6]
          ],
          [
            [2, 0.55, 4],
            [8, 0.5, 4],
            [12, 0.55, 4]
          ]
        ])
      );
      fill();
    } else if (st === 'trap') {
      const ks = pick([
        [0, 10],
        [0, 7, 10, 14],
        [0, 3, 10, 13],
        [0, 6, 11]
      ]);
      ks.forEach(q => Kk(q, 0.95));
      bassPat(ks.map((q, i) => [q, i && R() < 0.25 ? '5' : 'r', i ? 0.9 : 1]));
      Sn(8, 0.95);
      for (let q = 0; q < 16; q++)
        if (R() > 0.12) Ht(q, q % 4 === 0 ? 0.5 : q % 2 === 0 ? 0.34 : 0.2, 0, 0.03);
      if (R() < 0.5) roll(42, 6, 0.34);
      if (R() < 0.3) roll(18, 3, 0.3);
      if (R() < 0.4) Oh(7, 0.4);
      keyPat(
        pick([
          [[0, 0.5, 15]],
          [
            [0, 0.5, 6],
            [8, 0.45, 6]
          ],
          [
            [0, 0.5, 3],
            [6, 0.45, 3],
            [10, 0.5, 3]
          ]
        ])
      );
    } else if (st === 'house') {
      [0, 4, 8, 12].forEach(q => Kk(q, 0.9));
      [4, 12].forEach(q => Sn(q, 0.65));
      [2, 6, 10, 14].forEach(q => Oh(q, 0.45));
      for (let q = 1; q < 16; q += 2) if (R() < 0.6) Ht(q, 0.2, 1);
      bassPat(
        pick([
          [
            [2, 'r', 0.9],
            [6, 'o', 0.8],
            [10, 'r', 0.9],
            [14, '5', 0.7]
          ],
          [
            [0, 'r', 0.7],
            [3, 'r', 0.6],
            [6, 'o', 0.8],
            [8, 'r', 0.7],
            [11, 'r', 0.6],
            [14, 'o', 0.8]
          ]
        ])
      );
      keyPat(
        pick([
          [
            [2, 0.6, 2],
            [6, 0.55, 2],
            [9, 0.6, 2],
            [14, 0.55, 3]
          ],
          [
            [3, 0.6, 3],
            [6, 0.5, 2],
            [11, 0.6, 3],
            [14, 0.5, 2]
          ]
        ])
      );
      fill();
    } else if (st === 'garage') {
      const sw = 1;
      pick([
        [0, 10],
        [0, 6, 10],
        [0, 9, 11]
      ]).forEach(q => Kk(q, 0.9, sw));
      [4, 12].forEach(q => Sn(q, 0.85, sw));
      [7, 15].forEach(q => R() < 0.4 && Sn(q, 0.16, sw));
      for (let q = 0; q < 16; q += 2) Ht(q, q % 4 === 0 ? 0.38 : 0.3, sw);
      for (let q = 1; q < 16; q += 2) if (R() < 0.45) Ht(q, 0.18, sw);
      if (R() < 0.5) Oh(14, 0.5, sw);
      bassPat(
        pick([
          [
            [0, 'r', 1],
            [6, '5', 0.7],
            [10, 'r', 0.8],
            [13, 'o', 0.6]
          ],
          [
            [0, 'r', 1],
            [3, 'r', 0.5],
            [10, 'o', 0.8],
            [14, '5', 0.6]
          ]
        ]),
        sw
      );
      keyPat(
        pick([
          [
            [3, 0.6, 3],
            [7, 0.55, 2],
            [10, 0.6, 4]
          ],
          [
            [0, 0.55, 3],
            [6, 0.6, 3],
            [11, 0.55, 4]
          ]
        ]),
        sw
      );
      fill();
    } else if (st === 'dnb') {
      pick([
        [0, 10],
        [0, 6, 10],
        [0, 10, 11]
      ]).forEach(q => Kk(q, 0.9));
      [4, 12].forEach(q => Sn(q, 0.9));
      [7, 15].forEach(q => R() < 0.3 && Sn(q, 0.18));
      for (let q = 0; q < 16; q += 2) Ht(q, q % 4 === 0 ? 0.4 : 0.3);
      if (R() < 0.5) Oh(14, 0.4);
      bassPat(
        pick([
          [
            [0, 'r', 1],
            [6, 'o', 0.7],
            [10, 'r', 0.9]
          ],
          [
            [0, 'r', 1],
            [3, 'r', 0.5],
            [10, '5', 0.8],
            [13, 'r', 0.6]
          ],
          [
            [0, 'r', 1],
            [8, 'o', 0.8],
            [11, '7', 0.6]
          ]
        ])
      );
      keyPat(
        pick([
          [
            [0, 0.5, 8],
            [8, 0.5, 8]
          ],
          [[0, 0.5, 16]],
          [
            [0, 0.5, 6],
            [6, 0.5, 3],
            [10, 0.5, 6]
          ]
        ])
      );
      fill();
    } else if (st === 'amapiano') {
      [0, 4, 8, 12].forEach(q => Kk(q, 0.7));
      [4, 12].forEach(q => Sn(q, 0.55));
      for (let q = 0; q < 16; q++) Ht(q, q % 4 === 2 ? 0.3 : q % 2 ? 0.18 : 0.12, 0, 0.03);
      if (R() < 0.5) Rm(14, 0.4);
      bassPat(
        pick([
          [
            [0, 'r', 0.7],
            [3, 'r', 0.9],
            [6, '5', 0.8],
            [8, 'r', 0.7],
            [11, 'o', 0.9],
            [14, '5', 0.7]
          ],
          [
            [0, 'r', 0.8],
            [3, 'r', 0.9],
            [7, '3', 0.7],
            [10, 'r', 0.8],
            [13, '5', 0.8]
          ]
        ])
      );
      keyPat(
        pick([
          [
            [0, 0.6, 3],
            [3, 0.5, 2],
            [6, 0.6, 3],
            [10, 0.55, 2],
            [13, 0.5, 3]
          ],
          [
            [2, 0.6, 3],
            [6, 0.55, 3],
            [8, 0.6, 2],
            [12, 0.55, 4]
          ]
        ])
      );
    } else {
      /* afrobeats */
      pick([
        [0, 7, 10],
        [0, 6, 10],
        [0, 3, 7, 10]
      ]).forEach(q => Kk(q, 0.85));
      Sn(12, 0.8);
      [3, 6, 11, 14].forEach(q => Rm(q, 0.45));
      for (let q = 0; q < 16; q++) if (R() < 0.85) Ht(q, q % 4 === 0 ? 0.35 : q % 2 === 0 ? 0.25 : 0.15);
      bassPat(
        pick([
          [
            [0, 'r', 1],
            [3, 'r', 0.6],
            [6, '5', 0.7],
            [10, 'r', 0.9],
            [12, '7', 0.6]
          ],
          [
            [0, 'r', 1],
            [7, '5', 0.7],
            [10, 'o', 0.8],
            [14, 'r', 0.6]
          ]
        ])
      );
      keyPat(
        pick([
          [
            [0, 0.6, 3],
            [3, 0.5, 2],
            [6, 0.55, 3],
            [10, 0.55, 2],
            [14, 0.5, 2]
          ],
          [
            [2, 0.55, 3],
            [6, 0.55, 3],
            [9, 0.5, 2],
            [12, 0.55, 3]
          ]
        ])
      );
      fill();
    }
  }
  function planBar(bi, bars, st) {
    const bar = bars[bi % bars.length],
      nx = bars[(bi + 1) % bars.length],
      P = Array.from({length: 48}, () => []);
    const add = (k, f) => P[k].push(f),
      cAt = k => bar[Math.min(3, (k / 12) | 0)],
      nxt = k => {
        const b = (k / 12) | 0;
        return b < 3 ? bar[b + 1] : nx[0];
      };
    const last = bi % bars.length === bars.length - 1 && R() < 0.45,
      T = (s, sw) => s * 3 + (s % 2 ? sw : 0);
    const bassPat = (pat, sw = 0) =>
      pat.forEach(([s, d, v], i) => {
        const k = T(s, sw),
          c = cAt(s * 3),
          nc = nxt(s * 3),
          len = (i + 1 < pat.length ? pat[i + 1][0] : 16) - s;
        let n;
        if (d === 'r') n = bp(c.b);
        else if (d === 'o') {
          n = bp(c.b);
          n += n < 37 ? 12 : 0;
        } else if (d === 'ap') n = nc.name !== c.name ? bp(nc.b) - 1 : bp(c.r) + c.iv[2];
        else n = bp(c.r) + c.iv[{'3': 1, '5': 2, '7': 3}[d]];
        add(k, (t, bs) => B.n(t, n, ((len * bs) / 4) * 0.8, v));
      });
    const keyPat = (pat, sw = 0) =>
      pat.forEach(([s, v, l]) => {
        const nt = voice(cAt(s * 3), st);
        add(T(s, sw), (t, bs) => K.n(t, nt, ((l * bs) / 4) * 0.95, v));
      });
    const fill = () => {
      if (last) [36, 39, 42, 45].forEach(k => add(k, t => D.sn(t, 0.6)));
    };
    if (st === 'jazz') {
      for (let b = 0; b < 4; b++) {
        const t0 = b * 12,
          c = bar[b],
          nc = nxt(t0),
          first = b === 0 || bar[b - 1].name !== c.name;
        add(t0, t => D.ride(t, b % 2 ? 0.9 : 1));
        if (b % 2) {
          add(t0 + 8, t => D.ride(t, 0.55));
          add(t0, t => D.hat(t, 0.5, 0.05));
        }
        add(t0, t => D.k(t, 0.22));
        if (R() < 0.3) add(t0 + 8, t => D.sn(t, 0.18));
        if (R() < 0.08) add(t0, t => D.sn(t, 0.4));
        let n;
        if (first) n = near(c.b, lastBass);
        else if (nc.name !== c.name) n = near(nc.b, lastBass) + (R() < 0.5 ? 1 : -1);
        else {
          const pcs = c.iv.map(o => (c.r + o) % 12).filter(p => p !== lastBass % 12);
          n = near(pick(pcs), lastBass);
        }
        if (n < 28) n += 2;
        lastBass = n;
        add(t0, (t, bs) => B.n(t, n, bs * 0.9, 0.85));
      }
      pick([
        [0, 20],
        [8, 24],
        [20, 44],
        [0, 32],
        [8, 20, 44]
      ]).forEach(k => {
        const nt = voice(cAt(k), st);
        add(k, (t, bs) => K.n(t, nt, bs * 0.42, 0.7));
      });
      if (bi % 8 === 7 && R() < 0.5) [36, 40, 44].forEach(k => add(k, t => D.sn(t, 0.45)));
    } else if (st === 'ballad') {
      for (let b = 0; b < 4; b++) {
        add(b * 12, t => D.ride(t, b % 2 ? 0.9 : 0.65));
        add(b * 12 + 8, t => D.ride(t, 0.3));
      }
      add(0, t => D.k(t, 0.18));
      if (R() < 0.4) add(24, t => D.k(t, 0.12));
      [12, 36].forEach(k => {
        if (R() < 0.5) add(k, t => D.hat(t, 0.3, 0.05));
      });
      [0, 24].forEach((t0, i) => {
        const c = cAt(t0),
          nc = nxt(t0);
        let n;
        if (i === 0) n = near(c.b, lastBass);
        else
          n =
            nc.name !== c.name
              ? near(nc.b, lastBass) + (R() < 0.5 ? 1 : -1)
              : near((c.r + c.iv[2]) % 12, lastBass);
        if (n < 28) n += 2;
        lastBass = n;
        add(t0, (t, bs) => B.n(t, n, bs * 1.9, 0.8));
      });
      pick([
        [0, 26],
        [0, 20, 38],
        [0, 34]
      ]).forEach(k => {
        const nt = voice(cAt(k), st);
        add(k, (t, bs) => K.n(t, nt, bs * (k === 0 ? 1.9 : 1.2), 0.55));
      });
    } else if (st === 'bossa') {
      (bi % 2 ? [2, 6, 10] : [0, 3, 6, 10, 13]).forEach(s => add(s * 3, t => D.rim(t, 0.7)));
      for (let s = 0; s < 16; s += 2) add(s * 3, t => D.hat(t, s % 4 === 0 ? 0.5 : 0.3, 0.04));
      [
        [0, 0.6],
        [6, 0.5],
        [8, 0.6],
        [14, 0.5]
      ].forEach(([s, v]) => add(s * 3, t => D.k(t, v)));
      bassPat([
        [0, 'r', 1],
        [6, '5', 0.75],
        [8, 'r', 0.9],
        [14, '5', 0.7]
      ]);
      keyPat(pick(KB));
    } else if (st === 'funk') {
      pick([
        [0, 7, 10],
        [0, 3, 10, 14],
        [0, 6, 10]
      ]).forEach(s => add(s * 3, t => D.k(t, 0.95)));
      [4, 12].forEach(s => add(s * 3, t => D.sn(t, 0.9)));
      [2, 7, 9, 15].forEach(s => {
        if (R() < 0.3) add(s * 3, t => D.sn(t, 0.2));
      });
      for (let s = 0; s < 16; s++) {
        const v = s % 4 === 0 ? 0.75 : s % 2 === 0 ? 0.5 : 0.3;
        if (s === 14 && R() < 0.5) add(s * 3, t => D.oh(t, 0.7));
        else add(s * 3, t => D.hat(t, v, 0.04));
      }
      if (bv === null || R() < 0.3) bv = pick([0, 1]);
      bassPat(BF[bv]);
      pick(KF).forEach(([s, v]) => {
        const nt = voice(cAt(s * 3), st);
        add(s * 3, (t, bs) => K.n(t, nt, (bs / 4) * 1.3, v));
      });
      fill();
    } else if (st === 'funk2') {
      pick([
        [0, 10],
        [0, 7, 10],
        [0, 6, 10, 13]
      ]).forEach(s => add(T(s, 1), t => D.k(t, 0.9)));
      [4, 12].forEach(s => add(s * 3, t => D.sn(t, 0.9)));
      [3, 7, 9, 11, 15].forEach(s => {
        if (R() < 0.45) add(T(s, 1), t => D.sn(t, 0.18));
      });
      for (let s = 0; s < 16; s++)
        add(T(s, 1), t => D.hat(t, s % 4 === 0 ? 0.6 : s % 2 === 0 ? 0.4 : 0.25, 0.04));
      if (R() < 0.4) add(T(14, 1), t => D.oh(t, 0.6));
      if (bv === null || R() < 0.3) bv = pick([0, 1]);
      bassPat(BF[bv], 1);
      pick(KF).forEach(([s, v]) => {
        const nt = voice(cAt(s * 3), st);
        add(T(s, 1), (t, bs) => K.n(t, nt, (bs / 4) * 1.6, v));
      });
      fill();
    } else if (st === 'fusion') {
      for (let s = 0; s < 16; s++) {
        if (s % 2 === 0) add(s * 3, t => D.ride(t, s % 4 === 0 ? 0.8 : 0.5));
        else if (R() < 0.35) add(s * 3, t => D.ride(t, 0.25));
      }
      pick([
        [0, 6, 10, 11],
        [0, 3, 8, 10, 14],
        [0, 7, 10]
      ]).forEach(s => add(s * 3, t => D.k(t, 0.9)));
      [4, 12].forEach(s => {
        add(s * 3, t => D.sn(t, 0.85));
        add(s * 3, t => D.hat(t, 0.4, 0.05));
      });
      [7, 9, 15].forEach(s => {
        if (R() < 0.3) add(s * 3, t => D.sn(t, 0.2));
      });
      if (bv === null || R() < 0.3) bv = pick([0, 1]);
      bassPat(BX[bv]);
      pick(KX).forEach(([s, v, l]) => {
        const nt = voice(cAt(s * 3), st);
        add(s * 3, (t, bs) => K.n(t, nt, ((l * bs) / 4) * 0.95, v));
      });
      fill();
    } else if (st === 'hiphop') {
      pick([
        [0, 10],
        [0, 7, 10],
        [0, 6, 10, 14],
        [0, 3, 10]
      ]).forEach(s => add(T(s, 1), t => D.k(t, 0.95)));
      [4, 12].forEach(s => add(s * 3, t => D.sn(t, 0.95)));
      if (R() < 0.35) add(T(15, 1), t => D.sn(t, 0.18));
      for (let s = 0; s < 16; s += 2) add(T(s, 1), t => D.hat(t, s % 4 === 0 ? 0.5 : 0.35, 0.04));
      if (R() < 0.4) add(T(7, 1), t => D.hat(t, 0.22, 0.03));
      if (R() < 0.25) add(T(14, 1), t => D.oh(t, 0.5));
      bassPat(pick(BH), 1);
      keyPat(pick(KH), 1);
      fill();
    } else if (st === 'lofi') {
      pick([
        [0, 10],
        [0, 7, 10],
        [0, 5, 10]
      ]).forEach(s => add(T(s, 1), t => D.k(t, 0.8)));
      [4, 12].forEach(s => add(s * 3, t => D.sn(t, 0.6)));
      for (let s = 0; s < 16; s += 2)
        if (R() < 0.85) add(T(s, 1), t => D.hat(t, s % 4 === 0 ? 0.35 : 0.22, 0.04));
      if (R() < 0.3) add(T(7, 1), t => D.hat(t, 0.15, 0.03));
      bassPat(
        pick([
          [
            [0, 'r', 1],
            [10, 'r', 0.8]
          ],
          [
            [0, 'r', 1],
            [6, '5', 0.6],
            [10, 'r', 0.8]
          ]
        ]),
        1
      );
      pick([
        [
          [0, 0.55, 10],
          [10, 0.45, 5]
        ],
        [[0, 0.55, 12]],
        [
          [0, 0.5, 7],
          [8, 0.45, 6]
        ]
      ]).forEach(([s, v, l]) => {
        const nt = voice(cAt(s * 3), st);
        add(T(s, 1), (t, bs) => K.n(t, nt, ((l * bs) / 4) * 0.95, v));
      });
    } else if (st === 'nujazz') {
      pick([
        [0, 6, 10, 13],
        [0, 3, 7, 10],
        [0, 7, 11],
        [0, 6, 9, 14]
      ]).forEach(s => add(s * 3, t => D.k(t, 0.85)));
      [4, 12].forEach(s => {
        add(s * 3, t => D.sn(t, 0.75));
      });
      [9, 15].forEach(s => {
        if (R() < 0.5) add(s * 3, t => D.rim(t, 0.4));
      });
      for (let s = 0; s < 16; s++)
        if (R() > 0.22) add(s * 3, t => D.hat(t, s % 4 === 0 ? 0.5 : s % 2 === 0 ? 0.35 : 0.2, 0.04));
      bassPat(pick(BN));
      keyPat(pick(KN));
      fill();
    } else if (MODS.includes(st)) {
      modPlan(st, {add, T, bassPat, keyPat, fill});
    } else {
      /* club */
      [0, 4, 8, 12].forEach(s => add(s * 3, t => D.k(t, 0.9)));
      [2, 6, 10, 14].forEach(s => add(s * 3, t => D.oh(t, 0.45)));
      [4, 12].forEach(s => add(s * 3, t => D.rim(t, 0.7)));
      for (let s = 1; s < 16; s += 2) add(T(s, 1), t => D.hat(t, 0.18, 0.03));
      bassPat(pick(BC));
      keyPat(pick(KC));
      fill();
    }
    return P;
  }
  /* ---------- scheduler ---------- */
  function sched() {
    while (nextT < ctx.currentTime + 0.15) {
      if (tick === 0) {
        const p = parseProg(cfg.chords);
        if (p.bars.length) bars = p.bars;
        if (!bars.length) {
          stop();
          return;
        }
        const kn = KITS[cfg.kit] ? cfg.kit : (STY[cfg.style] || STY.jazz).kit;
        if (dKey !== kn) {
          dKey = kn;
          dKit = driven(kn, KITS[kn]);
        }
        D = dKit;
        plan = planBar(barIdx, bars, cfg.style);
      }
      if (tick % 12 === 0 && cfg.kit === 'click') tone(nextT, tick ? 1100 : 1650, tick ? 0.7 : 1, 0.05);
      if (tick % 12 === 0) uiQ.push({time: nextT, bar: barIdx % bars.length, beat: tick / 12 + 1});
      const bs = 60 / cfg.bpm,
        hm = HUM[cfg.style] || 0.008;
      plan[tick].forEach(f => f(Math.max(ctx.currentTime, nextT + (R() - 0.5) * hm), bs));
      nextT += bs / 12;
      tick++;
      if (tick === 48) {
        tick = 0;
        barIdx++;
      }
    }
  }
  let pos = null; /* bar and beat that sound now */
  function raf() {
    if (!playing) return;
    while (uiQ.length && uiQ[0].time <= ctx.currentTime) {
      const e = uiQ.shift();
      pos = e;
      uiCb && uiCb(e);
    }
    requestAnimationFrame(raf);
  }
  const notify = () => subs.forEach(f => f());
  const norm = c => {
    const s = STY[c.style] || STY.jazz;
    if (!SOUNDS.keys[c.inst]) c.inst = s.keys;
    if (!SOUNDS.bass[c.bass]) c.bass = s.bass;
    if (!SOUNDS.kit[c.kit]) c.kit = s.kit;
    const v = vols();
    c.mix = {d: v.d, b: v.b, k: v.k, ...c.mix};
    return c;
  };
  function start(c, k) {
    stop(true);
    init();
    ctx.resume();
    cfg = norm(c);
    key = k == null ? null : k;
    tick = 0;
    barIdx = 0;
    bars = [];
    lastBass = 36;
    bv = null;
    nextT = ctx.currentTime + 0.1;
    uiQ = [];
    pos = null;
    playing = true;
    const t = ctx.currentTime;
    mg.gain.cancelScheduledValues(t);
    mg.gain.setValueAtTime(master(), t);
    setMix();
    timer = setInterval(sched, 25);
    raf();
    notify();
  }
  function stop(quiet) {
    const was = playing;
    clearInterval(timer);
    timer = null;
    playing = false;
    key = null;
    mvol = null;
    uiQ = [];
    if (mg && was) {
      const t = ctx.currentTime;
      mg.gain.cancelScheduledValues(t);
      mg.gain.setValueAtTime(mg.gain.value, t);
      mg.gain.linearRampToValueAtTime(0, t + 0.06);
    }
    uiCb && uiCb(null);
    if (was && !quiet) notify();
  }
  return {
    STY,
    SOUNDS,
    parseProg,
    transpose,
    start,
    stop,
    setMix,
    vols,
    master,
    setMaster: x => {
      mvol = x;
      setMix();
    },
    norm,
    playing: () => playing,
    key: () => key,
    resetBv: () => {
      bv = null;
    },
    live: p => {
      if (cfg) Object.assign(cfg, p);
      if (p.mix) setMix();
    },
    bpm: () => (cfg ? cfg.bpm : 0),
    now: () => (playing ? pos : null),
    chords: () => (cfg ? cfg.chords : ''),
    setUi: f => {
      uiCb = f;
    },
    poke: notify,
    sub: f => {
      subs.add(f);
      return () => subs.delete(f);
    }
  };
})();
