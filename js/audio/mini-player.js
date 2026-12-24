/* audio/mini-player.js — Mini player of the card's audio tracks (gapless or native) */

function glMini() {
  const gp = new GP();
  let cur = null,
    raf = 0,
    drag = false,
    ic0 = '';
  const stopB = h('button', {cls: 'ib', title: 'Stop (Space)'}, ic('stop', 20)),
    playB = h('button', {cls: 'ib g', title: 'Play / pause'}, ic('play_arrow', 22)),
    spin = h('span', {cls: 'spin', style: 'display:none'}),
    rng = h('input', {type: 'range', min: '0', max: '1000', value: '0', style: 'flex:1;min-width:0'}),
    tt = h(
      'span',
      {cls: 'mut', style: 'font-size:11px;white-space:nowrap;min-width:70px;text-align:right'},
      '0:00 / 0:00'
    ),
    bar = h(
      'div',
      {style: 'display:flex;gap:4px;align-items:center;margin:6px 0'},
      stopB,
      playB,
      spin,
      rng,
      tt
    );
  let tok = 0;
  const busy = (on, msg) => {
    spin.style.display = on ? 'inline-block' : 'none';
    playB.disabled = on;
    if (on) tt.textContent = msg || 'Loading…';
  };
  const lim = () => (cur && gp.buf ? (cur.b > cur.a ? [cur.a, cur.b] : [0, gp.buf.duration]) : [0, 0]);
  const ui = () => {
    const [a, b] = lim(),
      t = Math.min(Math.max(gp.currentTime, a), b),
      k = gp.paused ? 'play_arrow' : 'pause';
    if (k != ic0) {
      ic0 = k;
      playB.replaceChildren(ic(k, 22));
    }
    if (!drag) {
      rng.value = b > a ? Math.round(((t - a) / (b - a)) * 1000) : 0;
      tt.textContent = mmss(Math.round(t - a)) + ' / ' + mmss(Math.round(b - a));
    }
  };
  const tick = () => {
    cancelAnimationFrame(raf);
    const f = () => {
      ui();
      if (!gp.paused) raf = requestAnimationFrame(f);
    };
    f();
  };
  gp.onended = () => ui();
  gp.onprog = p => {
    if (p < 1) busy(true, 'Preparing ' + Math.round(p * 100) + '%');
    else busy(false);
  };
  const set = async a => {
    const my = ++tok;
    gp.pause();
    cur = a;
    busy(true);
    const buf = await mBuf(a.id);
    if (my !== tok) return false;
    if (!buf) {
      busy(false);
      return false;
    }
    const reg = a.b > a.a && a.a < buf.duration - 0.02 /* a linked file may have been trimmed since */,
      url = await mUrl(a.id);
    if (my !== tok) return false;
    busy(false);
    gp.setBuffer(buf, url);
    gp.volume = (a.vol ?? 100) / 100;
    const lo0 = reg ? a.a : 0,
      lead = reg && a.pos != null && a.pos >= 0 && a.pos < lo0 - 0.005 ? a.pos : lo0;
    gp.config(lo0, reg ? Math.min(a.b, buf.duration) : buf.duration, !!a.loop, (a.speed || 100) / 100, lead, a.semi || 0);
    gp.pos = gp.lo;
    if (a.pos != null && a.pos >= gp.lo && a.pos < gp.b - 0.02) gp.pos = a.pos;
    ui();
    return true;
  };
  const play = async () => {
    if (!cur) return;
    await gp.play();
    tick();
  };
  const mp = {
    bar,
    set,
    play,
    playing: () => !gp.paused,
    gp,
    start: async a => {
      if (await set(a)) await play();
    },
    stop: () => {
      gp.pause();
      gp.pos = cur && cur.pos != null && cur.pos >= gp.lo && cur.pos < gp.b - 0.02 ? cur.pos : gp.lo;
      ui();
    },
    pause: () => {
      gp.pause();
      ui();
    }
  };
  stopB.onclick = mp.stop;
  playB.onclick = () => {
    if (gp.paused) play();
    else mp.pause();
  };
  rng.oninput = () => {
    drag = true;
    const [a, b] = lim();
    tt.textContent = mmss(Math.round((rng.value / 1000) * (b - a))) + ' / ' + mmss(Math.round(b - a));
  };
  rng.onchange = () => {
    const [a, b] = lim();
    drag = false;
    if (cur) gp.currentTime = a + (rng.value / 1000) * (b - a);
    ui();
  };
  return mp;
}
function nativeMini() {
  const ap = h('audio', {controls: '', style: 'flex:1;min-width:0'}),
    stopB = h('button', {cls: 'ib', title: 'Stop (Space)'}, ic('stop', 20)),
    bar = h('div', {style: 'display:none;gap:4px;align-items:center;margin:6px 0'}, stopB, ap);
  let cur = null;
  const set = async a => {
    cancelAnimationFrame(ap._r);
    cur = a;
    const rate = (a.speed || 100) / 100,
      reg = a.b > a.a,
      u0 = await mUrl(a.id);
    ap.src = u0;
    ap.preservesPitch = true;
    ap.volume = (a.vol ?? 100) / 100;
    ap.defaultPlaybackRate = rate;
    ap.playbackRate = rate;
    ap.onloadedmetadata = () => {
      ap.playbackRate = rate;
      const lo = reg ? Math.min(a.a, a.pos != null && a.pos >= 0 ? a.pos : a.a) : 0;
      if (a.pos != null && a.pos >= lo && (!reg || a.pos < a.b - 0.02)) ap.currentTime = a.pos;
      else if (reg) ap.currentTime = a.a;
    };
    ap.onplay = () => {
      if (reg && (ap.currentTime < Math.min(a.a, a.pos ?? a.a) || ap.currentTime >= a.b - 0.02))
        ap.currentTime = a.pos != null && a.pos < a.a ? a.pos : a.a;
      const f = () => {
        if (ap.paused) return;
        if (reg && ap.currentTime >= a.b - 0.01) {
          if (a.loop) ap.currentTime = a.a;
          else {
            ap.pause();
            ap.currentTime = a.a;
            return;
          }
        }
        ap._r = requestAnimationFrame(f);
      };
      f();
    };
    ap.onended = () => {
      if (a.loop) {
        ap.currentTime = reg ? a.a : 0;
        ap.play();
      }
    };
  };
  const stop = () => {
    ap.pause();
    cancelAnimationFrame(ap._r);
    if (cur)
      try {
        const lo = cur.b > cur.a ? Math.min(cur.a, cur.pos != null && cur.pos >= 0 ? cur.pos : cur.a) : 0;
        ap.currentTime =
          cur.pos != null && cur.pos >= lo && (cur.b <= cur.a || cur.pos < cur.b - 0.02) ? cur.pos : lo;
      } catch (e) {}
  };
  stopB.onclick = stop;
  return {
    bar,
    stop,
    set,
    play: () => ap.play().catch(() => {}),
    pause: () => ap.pause(),
    playing: () => !!ap.src && !ap.paused,
    start: async a => {
      await set(a);
      ap.play().catch(() => {});
    }
  };
}
function miniPlayer() {
  const g = glMini(),
    n = nativeMini(),
    bar = h('div', {}, g.bar, n.bar);
  let cur = g;
  const pick = a => {
    const x = a && a.eng == 'native' && !a.semi ? n : g;
    if (x !== cur) {
      cur.stop();
      cur = x;
    }
    g.bar.style.display = cur === g ? 'flex' : 'none';
    n.bar.style.display = cur === n ? 'flex' : 'none';
    return cur;
  };
  return {
    bar,
    start: a => pick(a).start(a),
    set: a => pick(a).set(a),
    play: () => cur.play(),
    stop: () => {
      g.stop();
      n.stop();
    },
    pause: () => {
      g.pause();
      n.pause();
    },
    playing: () => g.playing() || n.playing()
  };
}
