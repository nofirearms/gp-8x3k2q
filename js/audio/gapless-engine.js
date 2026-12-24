/* audio/gapless-engine.js — Gapless loop engine: Web Audio source looping + WSOLA time stretch */

/* audio editor */
/* gapless loop engine: Web Audio source looping + WSOLA time stretch (pitch preserved) */
let GID = 0;
const GIDS = new WeakMap(),
  GCACHE = new Map();
const gid = b => {
  let i = GIDS.get(b);
  if (!i) GIDS.set(b, (i = ++GID));
  return i;
};
async function wsola(chs, sr, rate, prog, tok) {
  const nc = chs.length,
    L = chs[0].length,
    win = 2 * Math.round(sr * 0.02),
    Ho = win / 2,
    tol = Math.round(sr * 0.012),
    K = 2 * win + 2 * tol,
    N = Ho * Math.max(2, Math.round(L / rate / Ho)),
    rr = L / N,
    Hi = Ho * rr;
  const ext = chs.map(c => {
    const e = new Float32Array(L + K);
    e.set(c);
    for (let i = 0; i < K; i++) e[L + i] = c[i % L];
    return e;
  });
  const dec = Math.max(1, Math.round(sr / 5500)),
    DL = Math.floor((L + K) / dec),
    dm = new Float32Array(DL);
  for (let i = 0; i < DL; i++) {
    let v = 0;
    for (let k = 0; k < nc; k++) {
      const e = ext[k];
      for (let j = 0; j < dec; j++) v += e[i * dec + j];
    }
    dm[i] = v;
  }
  const out = chs.map(() => new Float32Array(N + win)),
    w = new Float32Array(win);
  for (let i = 0; i < win; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win);
  const nf = N / Ho,
    cl = Math.floor(win / dec);
  let prev = 0,
    t0 = performance.now();
  for (let k = 0; k < nf; k++) {
    let p = 0;
    if (k > 0) {
      const tg = Math.round(k * Hi),
        nd = Math.floor((prev + Ho) / dec),
        lo = Math.max(0, Math.floor((tg - tol) / dec)),
        hi = Math.min(DL - cl - 1, Math.floor((tg + tol) / dec));
      let best = -1e30,
        bi = Math.min(hi, Math.max(lo, Math.floor(tg / dec))),
        en = 0;
      for (let j = 0; j < cl; j++) {
        const v = dm[lo + j];
        en += v * v;
      }
      for (let c = lo; c <= hi; c++) {
        let dot = 0;
        for (let j = 0; j < cl; j++) dot += dm[c + j] * dm[nd + j];
        const sc = dot / Math.sqrt(en + 1e-9);
        if (sc > best) {
          best = sc;
          bi = c;
        }
        en += dm[c + cl] * dm[c + cl] - dm[c] * dm[c];
        if (en < 0) en = 0;
      }
      p = bi * dec;
    }
    const base = k * Ho;
    for (let ch = 0; ch < nc; ch++) {
      const e = ext[ch],
        o = out[ch];
      for (let i = 0; i < win; i++) o[base + i] += e[p + i] * w[i];
    }
    prev = p;
    if (k % 16 == 15 && performance.now() - t0 > 30) {
      prog && prog(k / nf);
      await new Promise(r => setTimeout(r));
      t0 = performance.now();
      if (tok && tok.cancel) return null;
    }
  }
  for (let ch = 0; ch < nc; ch++) {
    const o = out[ch];
    for (let i = 0; i < Ho; i++) o[i] += o[N + i];
  }
  const ab = ac.createBuffer(nc, N, sr);
  for (let ch = 0; ch < nc; ch++) ab.getChannelData(ch).set(out[ch].subarray(0, N));
  return {ab, rr};
}
class GP {
  constructor() {
    this.buf = null;
    this.url = '';
    this.mkUrl = null;
    this.a = 0;
    this.b = 0;
    this.lo = 0; /* lowest position playback may start from (start flag before the loop start) */
    this.rbLo = 0; /* where the slowed-down buffer starts */
    this.loop = false;
    this.rate = 1;
    this.semi = 0; /* pitch shift, semitones */
    this.paused = true;
    this.pos = 0;
    this.node = null;
    this.rb = null;
    this.rr = 1;
    this.mode = '';
    this.S = null;
    this.t0 = 0;
    this.o0 = 0;
    this.vol = 1;
    this.ver = 0;
    this.gain = null;
    this.el = null;
    this.tm = 0;
    this.dt = 0;
    this.native = false;
    this.tok = null;
    this.onended = null;
    this.onprog = null;
  }
  get volume() {
    return this.vol;
  }
  set volume(v) {
    this.vol = v;
    if (this.gain) this.gain.gain.value = v;
    if (this.el) this.el.volume = v;
  }
  get duration() {
    return this.buf ? this.buf.duration : 0;
  }
  setBuffer(b, url) {
    this.ver++;
    this._kill();
    if (this.el) {
      this.el = null;
    }
    this.buf = b;
    this.url = url || '';
    this.rb = null;
    this.paused = true;
    this.pos = 0;
    this.a = 0;
    this.lo = 0;
    this.rbLo = 0;
    this.b = b ? b.duration : 0;
    this.S = null;
  }
  /* pitch ratio, and the time stretch needed so that tempo stays `rate` after resampling by that ratio */
  get pr() {
    return Math.pow(2, this.semi / 12);
  }
  get k() {
    return this.semi ? this.rate / this.pr : this.rate;
  }
  _mode() {
    return this.native && !this.semi ? 'el' : this.k == 1 || this.b - this.a > 0.1 ? 'wa' : 'el';
  }
  get currentTime() {
    if (this.paused || !this.S) return this.pos;
    if (this.mode == 'el') return this.el ? this.el.currentTime : this.pos;
    const S = this.S,
      x = this.o0 + (ac.currentTime - this.t0) * (S.p || 1);
    if (S.rb) {
      const ls = S.ls || 0,
        u = S.loop ? (x < S.d ? x : ls + ((x - ls) % (S.d - ls))) : Math.min(x, S.d);
      return S.lo + u * S.rr;
    }
    if (S.loop && x < S.a) return x;
    return S.loop ? S.a + ((((x - S.a) % (S.b - S.a)) + (S.b - S.a)) % (S.b - S.a)) : Math.min(x, S.b);
  }
  set currentTime(t) {
    const p = Math.min(Math.max(t, this.lo), Math.max(this.a, this.b - 0.01));
    if (this.paused) this.pos = p;
    else {
      const v = ++this.ver;
      if (this._mode() == 'wa' && this.k != 1 && p < this.rbLo - 1e-6) {
        clearTimeout(this.dt);
        this._prep().then(() => {
          if (v == this.ver && !this.paused) this._go(p);
        });
      } else this._go(p);
    }
  }
  config(a, b, loop, rate, lo = a, semi = this.semi) {
    lo = Math.max(0, Math.min(lo, a));
    if (a == this.a && b == this.b && loop == this.loop && rate == this.rate && semi == this.semi) {
      if (lo != this.lo) {
        this.lo = lo;
        if (this.paused) this.pos = Math.min(Math.max(this.pos, lo), b);
      }
      return;
    }
    this.lo = lo;
    const pl = !this.paused,
      pos = pl ? this.currentTime : this.pos;
    this.a = a;
    this.b = b;
    this.loop = loop;
    this.rate = rate;
    this.semi = semi;
    this.rb = null;
    if (!pl) {
      this.pos = Math.min(Math.max(this.pos, lo), b);
      return;
    }
    const v = ++this.ver;
    clearTimeout(this.dt);
    this.dt = setTimeout(
      async () => {
        if (this._mode() == 'wa') await this._prep();
        else this.rb = null;
        if (v != this.ver || this.paused) return;
        if (this._mode() == 'wa' && this.k != 1 && !this.rb) return;
        this._go(Math.min(Math.max(pos, this.lo), Math.max(this.a, this.b - 0.01)));
      },
      this.k == 1 ? 0 : 200
    );
  }
  async _prep() {
    if (this.k == 1 || this._mode() != 'wa') {
      this.rb = null;
      this.rr = 1;
      return;
    }
    const sr = this.buf.sampleRate,
      lo = this.lo,
      s0 = Math.floor(lo * sr),
      s1 = Math.min(this.buf.length, Math.floor(this.b * sr)),
      key = gid(this.buf) + '|' + s0 + '|' + s1 + '|' + this.k.toFixed(4);
    let hit = GCACHE.get(key);
    if (!hit) {
      if (this.tok) this.tok.cancel = true;
      const tok = (this.tok = {cancel: false}),
        chs = [];
      for (let k = 0; k < this.buf.numberOfChannels; k++)
        chs.push(this.buf.getChannelData(k).subarray(s0, s1));
      hit = await wsola(chs, sr, this.k, p => this.onprog && this.onprog(p), tok);
      if (!hit) return;
      GCACHE.set(key, hit);
      if (GCACHE.size > 4) GCACHE.delete(GCACHE.keys().next().value);
    }
    this.onprog && this.onprog(1);
    this.rb = hit.ab;
    this.rr = hit.rr;
    this.rbLo = lo;
  }
  async play() {
    if (!this.buf) return;
    AC();
    ac.resume();
    const v = ++this.ver;
    let p = this.pos;
    if (p < this.lo || p >= this.b - 0.01) p = this.lo;
    if (this._mode() == 'wa') {
      await this._prep();
      if (v != this.ver) return;
      if (this.k != 1 && !this.rb) return;
    } else this.rb = null;
    this._go(p);
  }
  pause() {
    this.ver++;
    clearTimeout(this.dt);
    if (!this.paused) this.pos = this.currentTime;
    this._kill();
    this.paused = true;
  }
  _kill() {
    const n = this.node;
    this.node = null;
    if (n) {
      try {
        n.stop();
      } catch (e) {}
      try {
        n.disconnect();
      } catch (e) {}
    }
    clearInterval(this.tm);
    if (this.el) this.el.pause();
  }
  _go(pos) {
    this._kill();
    AC();
    if (!this.gain) {
      this.gain = ac.createGain();
      this.gain.connect(ac.destination);
    }
    this.gain.gain.value = this.vol;
    const m = this._mode();
    this.mode = m;
    if (m == 'el') return this._goEl(pos);
    const src = ac.createBufferSource(),
      rb = this.rb,
      a = this.a,
      b = this.b,
      loop = this.loop;
    let off;
    if (rb) {
      const rl = this.rbLo,
        ls = (a - rl) / this.rr;
      src.buffer = rb;
      off = (Math.max(pos, rl) - rl) / this.rr;
      this.S = {a, b, loop, rr: this.rr, d: rb.duration, rb: 1, lo: rl, ls};
      if (loop) {
        src.loop = true;
        if (a > rl + 1e-6) src.loopStart = ls;
      }
    } else {
      src.buffer = this.buf;
      off = pos;
      this.S = {a, b, loop, rr: 1, d: this.buf.duration, rb: 0};
      if (loop && b > a) {
        src.loop = true;
        src.loopStart = a;
        src.loopEnd = b;
      }
    }
    this.S.p = this.pr;
    src.playbackRate.value = this.S.p;
    src.connect(this.gain);
    src.onended = () => {
      if (this.node !== src) return;
      this.node = null;
      this.paused = true;
      this.pos = this.lo;
      this.onended && this.onended();
    };
    if (src.loop) src.start(0, off);
    else src.start(0, off, Math.max(0.01, (rb ? rb.duration : b) - off));
    this.t0 = ac.currentTime;
    this.o0 = off;
    this.node = src;
    this.paused = false;
  }
  _goEl(pos) {
    if (!this.el) {
      this.el = new Audio();
      this.el.preservesPitch = true;
      this.el.webkitPreservesPitch = true;
      this.el.src = this.url || (this.mkUrl && this.mkUrl()) || '';
    }
    const e = this.el,
      a = this.a,
      b = this.b,
      loop = this.loop;
    e.volume = this.vol;
    e.playbackRate = this.rate;
    e.currentTime = pos;
    this.S = {};
    this.paused = false;
    e.play().catch(() => {});
    clearInterval(this.tm);
    this.tm = setInterval(() => {
      if (e.currentTime >= b - 0.01 || e.ended) {
        if (loop) {
          e.currentTime = a;
          if (e.paused) e.play().catch(() => {});
        } else {
          clearInterval(this.tm);
          e.pause();
          this.paused = true;
          this.pos = this.lo;
          this.onended && this.onended();
        }
      }
    }, 25);
  }
}
const MBUF = new Map();
async function mBuf(id) {
  if (MBUF.has(id)) return MBUF.get(id);
  const u = await mUrl(id);
  if (!u) return null;
  AC();
  const b = await ac.decodeAudioData(await (await fetch(u)).arrayBuffer());
  MBUF.set(id, b);
  if (MBUF.size > 3) MBUF.delete(MBUF.keys().next().value);
  return b;
}
