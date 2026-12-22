/* audio/metronome.js — Metronome and sound effects (click, chime) on top of the Web Audio API */

/* metronome */
let CHIME_AT = 0,
  ac,
  mt = null,
  nT = 0,
  bt = 0,
  M = {vol: 0.7, sub: 1, anim: true, flat: false, bpm: 120};
const SUBS = [
  [1, '1/4'],
  [2, '1/8'],
  [3, '1/8T'],
  [4, '1/16']
];
function click(strong, beat, t) {
  const snd = (S.set || {}).sound || 'click',
    g = ac.createGain(),
    vol = Math.max(0.0006, M.vol * (beat ? 0.6 : 0.3));
  if (snd == 'hat') {
    const b = ac.createBuffer(1, Math.round(ac.sampleRate * 0.05), ac.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const x = ac.createBufferSource(),
      f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = strong ? 6000 : 4500;
    x.buffer = b;
    g.gain.setValueAtTime(vol * 1.5, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);
    x.connect(f);
    f.connect(g);
    g.connect(ac.destination);
    x.start(t);
    return;
  }
  const o = ac.createOscillator(),
    base = snd == 'wood' ? [1100, 800, 600] : snd == 'beep' ? [1000, 800, 600] : [1200, 850, 600],
    len = snd == 'wood' ? 0.03 : 0.05;
  o.type = snd == 'wood' ? 'triangle' : snd == 'beep' ? 'square' : 'sine';
  o.frequency.value = strong ? base[0] : beat ? base[1] : base[2];
  g.gain.setValueAtTime(snd == 'beep' ? vol * 0.4 : vol, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + len);
  o.connect(g);
  g.connect(ac.destination);
  o.start(t);
  o.stop(t + len + 0.01);
}
function chime(k, test) {
  const st = S.set || {},
    snd = st.chimeSnd || 'chime';
  if (snd == 'off') return;
  AC();
  ac.resume();
  const t0 = (CHIME_AT = ac.currentTime + 0.02),
    vol = (st.chimeVol ?? 0.6) * 0.5;
  const tone = (fq, t, len, type, v, parts) => {
      (parts || [[1, 1]]).forEach(([m, a]) => {
        const o = ac.createOscillator(),
          g = ac.createGain();
        o.type = type;
        o.frequency.value = fq * m;
        g.gain.setValueAtTime(Math.max(0.0006, vol * v * a), t);
        g.gain.exponentialRampToValueAtTime(0.0005, t + len);
        o.connect(g);
        g.connect(ac.destination);
        o.start(t);
        o.stop(t + len + 0.02);
      });
    },
    end = k == 'end';
  if (snd == 'chime')
    (end ? [784, 988, 1319] : [880, 1175]).forEach((f, i) => tone(f, t0 + i * 0.15, 0.4, 'sine', 0.7));
  else if (snd == 'bell')
    (end ? [1047, 1319] : [1047]).forEach((f, i) =>
      tone(f, t0 + i * 0.25, 1.1, 'sine', 0.7, [
        [1, 1],
        [2.76, 0.35],
        [5.4, 0.15]
      ])
    );
  else if (snd == 'blip')
    [...Array(end ? 3 : 1)].forEach((_, i) => tone(1200, t0 + i * 0.11, 0.07, 'square', 0.25));
  else if (snd == 'gong')
    (end ? [196, 262] : [196]).forEach((f, i) =>
      tone(f, t0 + i * 0.35, 1.8, 'sine', 0.9, [
        [1, 1],
        [1.5, 0.4],
        [2.01, 0.25]
      ])
    );
}
const AC = () => (ac = ac || new (window.AudioContext || window.webkitAudioContext)());
function testSound() {
  AC();
  ac.resume();
  click(true, true, ac.currentTime + 0.02);
  click(false, true, ac.currentTime + 0.4);
  click(false, false, ac.currentTime + 0.8);
}
function metStart(bpm) {
  if (btOwn()) return; /* a backing track of the card is playing */
  if (mt) TK.stop(mt);
  AC();
  ac.resume();
  if (bpm) M.bpm = bpm;
  nT = CHIME_AT > ac.currentTime && CHIME_AT < ac.currentTime + 0.2 ? CHIME_AT : ac.currentTime + 0.05;
  bt = 0;
  mt = TK.start(() => {
    while (nT < ac.currentTime + 0.2) {
      const sub = M.sub,
        beat = bt % sub == 0,
        strong = !M.flat && bt % (sub * 4) == 0;
      click(strong, beat, nT);
      if (beat && M.anim)
        setTimeout(
          () => {
            const e = $('#bd');
            if (e) {
              e.classList.add('beat');
              setTimeout(() => e.classList.remove('beat'), 90);
            }
          },
          Math.max(0, (nT - ac.currentTime) * 1000)
        );
      nT += 60 / M.bpm / sub;
      bt++;
    }
  }, 25);
  mupd();
}
const metStop = () => {
  if (mt) TK.stop(mt);
  mt = null;
  mupd();
};
const mupd = () => {
  const b = $('#mp');
  if (b) b.replaceChildren(ic(mt ? 'stop' : 'play_arrow', 22));
};
