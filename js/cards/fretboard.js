/* cards/fretboard.js — Fretboard diagrams ("аппликатуры"): model, drawing, stage view, editor dialog.
   A diagram is stored inside the card as an item of card.imgs:  {fb: {...model}, strokes: []}
   model = {ns, nf, fw, bg, mk, op, hn, tun, acc, show: {fb, tab, staff},
            dots: [{s, f, shape, color, fill: 'f'|'o', info, dur, ch}]}
   show = which of the three views (fretboard / tab / notes) is visible in the card; tab and notes are built from the marks,
   marks without a number (info) are shown on the fretboard only. ch = the mark shares the number of the previous one
   (a chord): it stands in the same column of the tab and notes.
   Everything is plain JSON, so a diagram stays fully editable (and syncs / exports with the card).
   s = string index (0 = top / highest string), f = fret (0 = open string), info = mark without a number. */

const FB_SH = ['circle', 'square', 'triangle', 'tridown', 'diamond', 'star', 'next'],
  FB_COLS = ['#ffffff', '#ff5a5a', '#ffb020', '#ffe14d', '#5ee07a', '#4db8ff', '#c77dff'],
  FB_PATH = {
    circle: '<circle cx="12" cy="12" r="8"/>',
    square: '<rect x="4" y="4" width="16" height="16"/>',
    triangle: '<path d="M12 4 L21 20 H3 Z"/>',
    tridown: '<path d="M12 20 L21 4 H3 Z"/>',
    diamond: '<path d="M12 2 L22 12 L12 22 L2 12 Z"/>',
    star: '<path d="M12 2 L14.8 8.6 L22 9.3 L16.6 14 L18.2 21 L12 17.3 L5.8 21 L7.4 14 L2 9.3 L9.2 8.6 Z"/>'
  },
  FB_TUN = [
    {n: 'Guitar 6 (E A D G B E)', s: 6, m: [64, 59, 55, 50, 45, 40]},
    {n: 'Guitar 7 (+ low B)', s: 7, m: [64, 59, 55, 50, 45, 40, 35]},
    {n: 'Bass 4 (E A D G)', s: 4, m: [43, 38, 33, 28]},
    {n: 'Bass 5 (B E A D G)', s: 5, m: [43, 38, 33, 28, 23]},
    {n: 'Ukulele (G C E A)', s: 4, m: [69, 64, 60, 67]}
  ],
  FB_SN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  FB_FN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
  FB_LI = {C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6},
  FB_DUR = [
    ['w', '1'],
    ['h', '1/2'],
    ['q', '1/4'],
    ['e', '1/8'],
    ['s', '1/16']
  ],
  FB_CF = '"Noto Music","Segoe UI Symbol","Apple Symbols",serif',
  FB_S = 32,
  FB_R = 11,
  FB_HEX = /^#[0-9a-f]{6}$/i;
/* marker settings that stay between openings of the editor */
let FBK = null;

function fbIcon(s, size = 20) {
  const next = '<path d="M21 12L5 20V4z"/>';
  const e = document.createElementNS(NS, 'svg');
  e.setAttribute('viewBox', '0 0 24 24');
  e.setAttribute('width', size);
  e.setAttribute('height', size);
  e.setAttribute('fill', 'none');
  e.setAttribute('stroke', 'currentColor');
  e.setAttribute('stroke-width', '2');
  e.innerHTML = s === 'next' ? next : FB_PATH[s] || FB_PATH.circle;
  return e;
}

/* note signs for the length buttons: whole, half, quarter, eighth, sixteenth */
function fbDurIcon(k) {
  const e = document.createElementNS(NS, 'svg');
  e.setAttribute('viewBox', '0 0 24 24');
  e.setAttribute('width', 22);
  e.setAttribute('height', 22);
  e.setAttribute('fill', 'none');
  e.setAttribute('stroke', 'currentColor');
  e.setAttribute('stroke-width', '1.8');
  const head = (x, y, full) =>
      `<ellipse cx="${x}" cy="${y}" rx="4.4" ry="3.2" transform="rotate(-20 ${x} ${y})"${full ? ' fill="currentColor"' : ''}/>`,
    flag = y => `<path d="M13.2 ${y}c1 3 6 3.5 4.3 8"/>`;
  e.innerHTML =
    k == 'w'
      ? head(12, 12)
      : head(9, 18, k != 'h') +
        '<path d="M13.2 17V3"/>' +
        (k == 'e' || k == 's' ? flag(3) : '') +
        (k == 's' ? flag(8) : '');
  return e;
}

/* ---------- diagram data as text (copy it here, paste it into another card) ---------- */
const FB_TYPE = 'guitar-practice-fretboard';
const fbDataText = m => JSON.stringify({type: FB_TYPE, v: 1, fb: m});
function fbParse(t) {
  try {
    const j = JSON.parse(t);
    if (j && j.type === FB_TYPE && j.fb && Array.isArray(j.fb.dots)) return fbNorm(j.fb);
  } catch (e) {}
  return null;
}
async function fbCopyData(m) {
  try {
    await navigator.clipboard.writeText(fbDataText(m));
    toast('Diagram data copied');
  } catch (e) {
    toast('Could not copy' + (e && e.name ? ' (' + e.name + ')' : ''));
  }
}

/* ---------- model ---------- */
function fbNorm(m) {
  m = m || {};
  const n = (v, a, b, d) => {
    v = Math.round(+v);
    return isFinite(v) && v ? Math.max(a, Math.min(b, v)) : d;
  };
  const ns0 = n(m.ns, 4, 7, 6),
    tun = FB_TUN[m.tun] ? m.tun | 0 : FB_TUN.findIndex(t => t.s == ns0),
    sh = m.show || {};
  const o = {
    tun,
    ns: FB_TUN[tun].s,
    acc: m.acc == 'f' ? 'f' : 's',
    show: {fb: sh.fb !== false, tab: !!sh.tab, staff: !!sh.staff},
    nf: n(m.nf, 5, 24, 15),
    fw: n(m.fw, 50, 130, 80),
    bg: FB_HEX.test(m.bg) ? m.bg : '#000000',
    mk: m.mk !== false,
    op: m.op !== false,
    hn: !!m.hn,
    dots: []
  };
  if (!o.show.fb && !o.show.tab && !o.show.staff) o.show.fb = true;
  (m.dots || []).forEach(d => {
    if (!d || !(d.s >= 0 && d.s < o.ns) || !(d.f >= (o.op ? 0 : 1) && d.f <= o.nf)) return;
    o.dots.push({
      s: d.s | 0,
      f: d.f | 0,
      shape: FB_SH.includes(d.shape) ? d.shape : 'circle',
      color: FB_HEX.test(d.color) ? d.color : '#ffffff',
      fill: d.fill == 'f' ? 'f' : 'o',
      info: !!d.info,
      dur: FB_DUR.some(x => x[0] == d.dur) ? d.dur : 'q',
      ch: !!d.ch && !d.info
    });
  });
  return o;
}
function fbNew() {
  const p = (S.set && S.set.fb) || {};
  return fbNorm({
    ns: p.ns,
    nf: p.nf,
    fw: p.fw,
    bg: p.bg,
    mk: p.mk,
    op: p.op,
    hn: p.hn,
    tun: p.tun,
    acc: p.acc,
    show: p.show,
    dots: []
  });
}
function fbG(m) {
  const NUT = m.op ? 40 : 0,
    H = m.ns * FB_S,
    TOP = FB_S / 2,
    BOT = H - FB_S / 2;
  return {
    NUT,
    FW: m.fw,
    H,
    TOP,
    BOT,
    R: FB_R,
    W: NUT + m.nf * m.fw + 2,
    sy: i => TOP + (i * (BOT - TOP)) / (m.ns - 1),
    cx: f => (f === 0 ? NUT / 2 + 2 : NUT + (f - 0.5) * m.fw)
  };
}
/* positions of the marks; several marks on one fret stand in columns. A mark never stands to the left of a mark
   with a smaller number on the same fret (marks of one chord share a number and may stand in one column). */
function fbPos(m, g) {
  const next = {} /* first free column of a cell */,
    fr = {} /* per fret: number of the last mark, its rightmost column, the lowest column allowed, columns used */,
    col = [];
  let cnt = 0;
  m.dots.forEach((d, i) => {
    const num = d.info ? 0 : d.ch && cnt ? cnt : ++cnt,
      F = fr[d.f] || (fr[d.f] = {num: 0, max: 0, min: 0, n: 1}),
      key = d.s + '_' + d.f;
    if (num && num !== F.num) {
      F.min = F.max;
      F.num = num;
    }
    const c = Math.max(next[key] || 0, num ? F.min : 0);
    col[i] = c;
    next[key] = c + 1;
    if (num) F.max = Math.max(F.max, c);
    F.n = Math.max(F.n, c + 1);
  });
  return m.dots.map((d, i) => {
    const n = fr[d.f].n,
      dw = d.f === 0 ? g.NUT - 8 : g.FW - 6,
      step = n > 1 ? Math.min(2 * g.R + 2, (dw - 2 * g.R) / (n - 1)) : 0;
    return {x: g.cx(d.f) + (col[i] - (n - 1) / 2) * step, y: g.sy(d.s)};
  });
}
const fbLum = hx => {
  const n = parseInt(hx.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
};
/* 'next' mark: an arrowhead aimed at the next note; a square if that note repeats this one; a circle for the last one.
   Returns the angle, 'same' or null. `at` gives the point of a dot on the current picture. */
function fbAim(m, d, at) {
  if (d.shape !== 'next' || d.info) return null;
  const cols = fbCols(m),
    nx = cols[cols.findIndex(col => col.includes(d)) + 1];
  if (!nx) return null;
  if (nx.some(n => n.s === d.s && n.f === d.f)) return 'same';
  const a = at(d),
    b = at(nx[0]);
  return Math.atan2(b.y - a.y, b.x - a.x);
}
function fbShape(c, s, x, y, r, aim = 0) {
  c.beginPath();
  if (s === 'next' && aim === 'same') s = 'square';
  if (s === 'next') {
    if (aim === null) c.arc(x, y, r, 0, 7);
    else {
      [[1.7, 0], [-0.9, 1.15], [-0.9, -1.15]].forEach(([u, v]) =>
        c.lineTo(x + r * (u * Math.cos(aim) - v * Math.sin(aim)), y + r * (u * Math.sin(aim) + v * Math.cos(aim)))
      );
      c.closePath();
    }
  } else if (s === 'circle') c.arc(x, y, r, 0, 7);
  else if (s === 'square') c.rect(x - r, y - r, 2 * r, 2 * r);
  else if (s === 'triangle') {
    const hh = r * 1.25;
    c.moveTo(x, y - hh);
    c.lineTo(x + hh * 1.05, y + hh * 0.8);
    c.lineTo(x - hh * 1.05, y + hh * 0.8);
    c.closePath();
  } else if (s === 'tridown') {
    const gg = r * 1.25;
    c.moveTo(x, y + gg);
    c.lineTo(x + gg * 1.05, y - gg * 0.8);
    c.lineTo(x - gg * 1.05, y - gg * 0.8);
    c.closePath();
  } else if (s === 'diamond') {
    const q = r * 1.3;
    c.moveTo(x, y - q);
    c.lineTo(x + q, y);
    c.lineTo(x, y + q);
    c.lineTo(x - q, y);
    c.closePath();
  } else {
    const o = r * 1.45,
      i = o * 0.5;
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 ? i : o,
        a = -Math.PI / 2 + (k * Math.PI) / 5;
      c.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
    }
    c.closePath();
  }
}

/* ---------- drawing ---------- */
function fbDraw(c, sc, m) {
  const g = fbG(m),
    w = g.W,
    bg = m.bg,
    fg = fbLum(bg) > 130 ? '#222' : '#d9d9d9';
  c.setTransform(sc, 0, 0, sc, 0, 0);
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, g.H);
  c.fillStyle = bg;
  c.fillRect(g.NUT, 0, w - g.NUT, g.H);
  c.strokeStyle = fg;
  c.lineWidth = 1.3;
  for (let i = 0; i < m.ns; i++) {
    c.beginPath();
    c.moveTo(g.NUT, g.sy(i));
    c.lineTo(w, g.sy(i));
    c.stroke();
  }
  for (let f = 1; f <= m.nf; f++) {
    const x = g.NUT + f * g.FW;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x, g.H);
    c.stroke();
  }
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(g.NUT, 0);
  c.lineTo(g.NUT, g.H);
  c.stroke();
  c.lineWidth = 1.3;
  c.strokeStyle = fg;
  if (m.mk)
    [3, 5, 7, 9, 12, 15, 17, 19, 21, 24].forEach(f => {
      if (f > m.nf) return;
      const x = g.cx(f);
      (f % 12 === 0 ? [0.33, 0.67] : [0.5]).forEach(t => {
        const y = g.sy(0) + t * (g.sy(m.ns - 1) - g.sy(0));
        c.beginPath();
        c.ellipse(x, y, 4.5, 7, Math.PI / 2, 0, 7);
        c.stroke();
      });
    });
  const pos = fbPos(m, g),
    nums = [];
  let cnt = 0;
  m.dots.forEach((d, i) => {
    if (d.info) nums[i] = 0;
    else {
      if (!(d.ch && cnt)) cnt++;
      nums[i] = cnt;
    }
  });
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  m.dots
    .map((_, i) => i)
    .reverse()
    .forEach(i => {
      const d = m.dots[i],
        p = pos[i];
      fbShape(c, d.shape, p.x, p.y, g.R, fbAim(m, d, n => pos[m.dots.indexOf(n)]));
      if (d.fill === 'f') {
        c.fillStyle = d.color;
        c.fill();
        c.lineWidth = 1.5;
        c.strokeStyle = d.f === 0 ? '#000' : bg;
        c.stroke();
      } else {
        c.fillStyle = d.f === 0 ? '#000' : bg;
        c.fill();
        c.lineWidth = 1.8;
        c.strokeStyle = d.color;
        c.stroke();
      }
      const t = String(nums[i]);
      c.font = '600 ' + (t.length > 2 ? 9 : t.length > 1 ? 11 : 13) + 'px "Segoe UI",Arial,sans-serif';
      c.fillStyle = d.fill === 'f' ? (fbLum(d.color) > 130 ? '#000' : '#fff') : d.color;
      if (!m.hn && nums[i]) c.fillText(t, p.x, p.y + (d.shape === 'triangle' ? 3 : d.shape === 'tridown' ? -3 : 0.5));
    });
}
function fbFull(m, sc = 2) {
  const g = fbG(m),
    cv = document.createElement('canvas');
  cv.width = Math.round(g.W * sc);
  cv.height = Math.round(g.H * sc);
  fbDraw(cv.getContext('2d'), sc, m);
  return cv;
}
/* only the part of the board that holds marks (full height) */
function fbCrop(m, sc = 2) {
  if (!m.dots.length) return null;
  const g = fbG(m),
    full = fbFull(m, sc),
    e = g.R * 1.5;
  let x0 = 1e9,
    x1 = -1e9;
  fbPos(m, g).forEach(p => {
    x0 = Math.min(x0, p.x - e);
    x1 = Math.max(x1, p.x + e);
  });
  x0 = Math.max(0, Math.floor(x0 - g.FW / 2));
  x1 = Math.min(g.W, Math.ceil(x1 + g.FW / 2));
  const o = document.createElement('canvas');
  o.width = Math.round((x1 - x0) * sc);
  o.height = full.height;
  o.getContext('2d').drawImage(full, x0 * sc, 0, o.width, full.height, 0, 0, o.width, o.height);
  return o;
}
async function fbCopy(cv) {
  if (!cv) {
    toast('No marks yet');
    return;
  }
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'image/png': new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej()), 'image/png'))
      })
    ]);
    toast('Copied');
  } catch (e) {
    toast('Copy failed' + (e && e.name ? ' (' + e.name + ')' : ''));
  }
}
function fbSave(cv, name) {
  cv.toBlob(b => {
    if (!b) return;
    const a = h('a', {href: URL.createObjectURL(b), download: name || 'fretboard.png'});
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}
/* ---------- tab and notes (both built from the marks that have a number) ---------- */
const fbNoteOf = (mid, acc) => {
  const n = (acc == 's' ? FB_SN : FB_FN)[mid % 12];
  return {pos: (Math.floor(mid / 12) - 1) * 7 + FB_LI[n[0]], acc: n.length > 1 ? n[1] : ''};
};
function fbAcc(c, x, y, a) {
  c.lineWidth = 1.3;
  c.beginPath();
  if (a === '#') {
    c.moveTo(x - 2.5, y - 9);
    c.lineTo(x - 2.5, y + 9);
    c.moveTo(x + 2.5, y - 10);
    c.lineTo(x + 2.5, y + 8);
    c.stroke();
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(x - 6, y - 2);
    c.lineTo(x + 6, y - 5);
    c.moveTo(x - 6, y + 4);
    c.lineTo(x + 6, y + 1);
    c.stroke();
  } else {
    c.moveTo(x - 3, y - 12);
    c.lineTo(x - 3, y + 4);
    c.stroke();
    c.beginPath();
    c.moveTo(x - 3, y + 4);
    c.bezierCurveTo(x + 8, y - 1, x + 7, y - 9, x - 3, y - 4);
    c.stroke();
  }
}
function fbClef(c, ch, top, hgt, x) {
  c.font = '100px ' + FB_CF;
  const mm = c.measureText(ch),
    a = mm.actualBoundingBoxAscent,
    hh = a + mm.actualBoundingBoxDescent;
  if (!hh) return;
  const k = hgt / hh;
  c.font = 100 * k + 'px ' + FB_CF;
  c.fillText(ch, x, top + a * k);
}
const fbCanvasOf = (w, h, sc) => {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * sc);
  cv.height = Math.round(h * sc);
  const c = cv.getContext('2d');
  c.setTransform(sc, 0, 0, sc, 0, 0);
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);
  return [cv, c];
};
/* the clef glyphs come from the Noto Music font (linked in index.html); wait for it, but not for long */
const fbFont = () =>
  Promise.race([
    document.fonts && document.fonts.load
      ? document.fonts.load('40px "Noto Music"', '\u{1D11E}\u{1D122}').catch(() => {})
      : Promise.resolve(),
    new Promise(r => setTimeout(r, 1500))
  ]);
const FB_X0 = 78,
  FB_SP = 44;
/* columns of the tab / notes: one per number; marks of a chord share a column; info marks are left out */
function fbCols(m) {
  const cols = [];
  m.dots.forEach(d => {
    if (d.info) return;
    if (d.ch && cols.length) cols[cols.length - 1].push(d);
    else cols.push([d]);
  });
  return cols;
}
function fbTab(m, sc, minW) {
  const cols = fbCols(m),
    LS = 18,
    PAD = 14,
    R = 8,
    w = Math.max(minW, FB_X0 + cols.length * FB_SP + 30),
    h = PAD * 2 + (m.ns - 1) * LS,
    [cv, c] = fbCanvasOf(w, h, sc),
    fg = '#d9d9d9';
  c.strokeStyle = fg;
  c.lineWidth = 1.2;
  for (let i = 0; i < m.ns; i++) {
    c.beginPath();
    c.moveTo(8, PAD + i * LS);
    c.lineTo(w - 8, PAD + i * LS);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(8, PAD);
  c.lineTo(8, h - PAD);
  c.stroke();
  const fs = Math.min(15, Math.floor(((m.ns - 1) * LS) / 3.3));
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '700 ' + fs + 'px "Segoe UI",Arial,sans-serif';
  ['T', 'A', 'B'].forEach((t, k) => c.fillText(t, 36, PAD + (((m.ns - 1) * LS) / 3) * (k + 0.5)));
  /* every fret number sits inside the mark's own shape, like on the fretboard */
  cols.forEach((col, i) =>
    col.forEach(d => {
      const x = FB_X0 + (i + 0.5) * FB_SP,
        y = PAD + d.s * LS,
        t = String(d.f);
      fbShape(c, d.shape === 'next' ? 'circle' : d.shape, x, y, R); /* arrows are drawn on the neck only */
      if (d.fill === 'f') {
        c.fillStyle = d.color;
        c.fill();
        c.lineWidth = 1;
        c.strokeStyle = '#000';
        c.stroke();
      } else {
        c.fillStyle = '#000';
        c.fill();
        c.lineWidth = 1.6;
        c.strokeStyle = d.color;
        c.stroke();
      }
      c.font = '600 ' + (t.length > 1 ? 10 : 11) + 'px "Segoe UI",Arial,sans-serif';
      c.fillStyle = d.fill === 'f' ? (fbLum(d.color) > 130 ? '#000' : '#fff') : d.color;
      c.fillText(t, x, y + (d.shape === 'triangle' ? 2 : d.shape === 'tridown' ? -2 : 0.5));
    })
  );
  return cv;
}
function fbStaff(m, sc, minW) {
  const T = FB_TUN[m.tun].m,
    cols = fbCols(m),
    fg = '#d9d9d9',
    G = 5,
    lo = fbNoteOf(Math.min(...T), m.acc).pos,
    hi = fbNoteOf(Math.max(...T) + m.nf, m.acc).pos,
    maxP = Math.max(40, hi + 2),
    minP = Math.min(16, lo - 2),
    w = Math.max(minW, FB_X0 + cols.length * FB_SP + 30),
    h = 24 + (maxP - minP) * G,
    [cv, c] = fbCanvasOf(w, h, sc),
    Y = p => 12 + (maxP - p) * G;
  c.strokeStyle = fg;
  c.lineWidth = 1.2;
  [30, 32, 34, 36, 38, 18, 20, 22, 24, 26].forEach(p => {
    c.beginPath();
    c.moveTo(8, Y(p));
    c.lineTo(w - 8, Y(p));
    c.stroke();
  });
  c.beginPath();
  c.moveTo(8, Y(38));
  c.lineTo(8, Y(18));
  c.stroke();
  c.fillStyle = fg;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  fbClef(c, '\u{1D11E}', Y(32) - 4.39 * 2 * G, 7.02 * 2 * G, 16);
  fbClef(c, '\u{1D122}', Y(26) - 0.1 * 2 * G, 3.5 * 2 * G, 16);
  const mid = p => (p >= 28 ? 34 : 22),
    nts = [];
  cols.forEach((col, i) => {
    const x = FB_X0 + (i + 0.5) * FB_SP,
      L = v => {
        c.beginPath();
        c.moveTo(x - 11, Y(v));
        c.lineTo(x + 11, Y(v));
        c.stroke();
      },
      notes = col
        .map(d => ({d, ni: fbNoteOf(T[d.s] + d.f, m.acc)}))
        .sort((a, b) => a.ni.pos - b.ni.pos),
      accs = [];
    notes.forEach(({d, ni}) => {
      const p = ni.pos,
        y = Y(p);
      c.strokeStyle = fg;
      c.lineWidth = 1.3;
      for (let q = 40; q <= p; q += 2) L(q);
      for (let q = 16; q >= p; q -= 2) L(q);
      if (p === 28) L(28);
      c.strokeStyle = d.color;
      c.fillStyle = d.color;
      if (ni.acc) {
        const k = accs.filter(pp => Math.abs(pp - p) < 5).length;
        accs.push(p);
        fbAcc(c, x - 18 - k * 9, y, ni.acc);
      }
      c.save();
      c.translate(x, y);
      c.rotate(-0.35);
      c.beginPath();
      c.ellipse(0, 0, 6.6, 4.7, 0, 0, 7);
      const du = col[0].dur || 'q';
      if (du === 'w' || du === 'h') {
        c.fillStyle = '#000';
        c.fill();
        c.lineWidth = du === 'w' ? 2.4 : 1.8;
        c.stroke();
      } else c.fill();
      c.restore();
    });
    const ps = notes.map(n => n.ni.pos),
      far = ps.reduce((a, p) => (Math.abs(p - mid(p)) > Math.abs(a - mid(a)) ? p : a), ps[0]);
    nts.push({x, p: far, pmin: ps[0], pmax: ps[ps.length - 1], du: col[0].dur || 'q', col: col[0].color});
  });
  const tipY = (o, up) => Y(up ? Math.max(o.pmax + 7, mid(o.p)) : Math.min(o.pmin - 7, mid(o.p))),
    stem = (o, up, ty) => {
      const sx = up ? o.x + 6 : o.x - 6;
      c.strokeStyle = o.col;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(sx, up ? Y(o.pmin) - 1 : Y(o.pmax) + 1);
      c.lineTo(sx, ty);
      c.stroke();
      return sx;
    };
  /* beams: eighths in pairs, sixteenths in groups of four (a shorter rest of the run is beamed too) */
  let j = 0;
  while (j < nts.length) {
    const a = nts[j];
    if (a.du === 'w') {
      j++;
      continue;
    }
    const gs = a.du === 'e' ? 2 : a.du === 's' ? 4 : 1;
    let k = 1;
    while (gs > 1 && k < gs && nts[j + k] && nts[j + k].du === a.du) k++;
    if (k >= 2) {
      const grp = nts.slice(j, j + k),
        up = grp.reduce((t, o) => t + (o.p - mid(o.p)), 0) < 0,
        dv = up ? 1 : -1,
        tips = grp.map(o => tipY(o, up)),
        ty = up ? Math.min(...tips) : Math.max(...tips),
        sxs = grp.map(o => stem(o, up, ty));
      c.strokeStyle = a.col;
      c.lineWidth = 4;
      for (let b = 0; b < (a.du === 'e' ? 1 : 2); b++) {
        const yy = ty + dv * (2 + b * 7);
        c.beginPath();
        c.moveTo(sxs[0] - 0.8, yy);
        c.lineTo(sxs[k - 1] + 0.8, yy);
        c.stroke();
      }
      j += k;
      continue;
    }
    const up = a.p < mid(a.p),
      dv = up ? 1 : -1,
      ty = tipY(a, up),
      sx = stem(a, up, ty),
      fl = a.du === 'e' ? 1 : a.du === 's' ? 2 : 0;
    c.strokeStyle = a.col;
    for (let b = 0; b < fl; b++) {
      const o2 = ty + b * 8 * dv;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(sx, o2);
      c.bezierCurveTo(sx + 2, o2 + 10 * dv, sx + 13, o2 + 14 * dv, sx + 10, o2 + 26 * dv);
      c.stroke();
    }
    j++;
  }
  return cv;
}
function fbStack(parts, gap) {
  if (parts.length == 1) return parts[0];
  const o = document.createElement('canvas');
  o.width = Math.max(...parts.map(p => p.width));
  o.height = parts.reduce((a, p) => a + p.height, 0) + gap * (parts.length - 1);
  const g = o.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, o.width, o.height);
  let y = 0;
  parts.forEach(p => {
    g.drawImage(p, 0, y);
    y += p.height + gap;
  });
  return o;
}
/* tab + notes only (the editor shows them under the board) */
function fbLower(m, sc, minW) {
  const parts = [];
  if (m.show.tab) parts.push(fbTab(m, sc, minW));
  if (m.show.staff) parts.push(fbStaff(m, sc, minW));
  return parts.length ? fbStack(parts, 12 * sc) : null;
}
/* everything that is switched on, stacked in one image; crop = only the area with marks */
function fbBuild(m, sc = 2, crop = false) {
  const parts = [];
  let minW = 0;
  if (m.show.fb) {
    const cr = crop ? fbCrop(m, sc) : null;
    parts.push(cr || fbFull(m, sc));
    if (!cr) minW = fbG(m).W;
  }
  if (m.show.tab) parts.push(fbTab(m, sc, minW));
  if (m.show.staff) parts.push(fbStaff(m, sc, minW));
  return fbStack(parts, 12 * sc);
}

/* ---------- card stage: the diagram is shown as an image, so drawing, zoom and selection work on it ---------- */
const FBU = new Map();
async function fbUrl(im) {
  const m = fbNorm(im.fb),
    key = JSON.stringify(m);
  if (FBU.has(key)) return FBU.get(key);
  if (m.show.staff) await fbFont();
  const b = await new Promise(r => fbBuild(m, 2).toBlob(r, 'image/png')),
    u = URL.createObjectURL(b);
  FBU.set(key, u);
  if (FBU.size > 24) {
    const k = FBU.keys().next().value;
    URL.revokeObjectURL(FBU.get(k));
    FBU.delete(k);
  }
  return u;
}
const imUrl = im => (im.fb ? fbUrl(im) : mUrl(im.id));
/* thumbnail for the library side panel and statistics (same interface as thumb()) */
function fbThumb(im) {
  const m = fbNorm(im.fb),
    cv = h('canvas', {style: 'width:100%;border-radius:12px;display:block'});
  cv._ready = (async () => {
    if (m.show.staff) await fbFont();
    const src = fbBuild(m, 1),
      W = 340,
      H = Math.max(1, Math.round((W * src.height) / src.width));
    cv.width = W;
    cv.height = H;
    const x = cv.getContext('2d');
    x.drawImage(src, 0, 0, W, H);
    drawStrokes(x, im.strokes, W, H);
  })();
  return cv;
}
/* ---------- editor dialog ---------- */
function fbDlg(c, im, init) {
  const d = $('#md');
  if (d.open) return;
  const isNew = !im,
    m = init ? fbNorm(init) : im ? fbNorm(JSON.parse(JSON.stringify(im.fb))) : fbNew(),
    pf = (S.set && S.set.fb) || {};
  if (!FBK) {
    const k = pf.mkr || {};
    FBK = {
      shape: FB_SH.includes(k.shape) ? k.shape : 'circle',
      color: FB_HEX.test(k.color) ? k.color : '#ffffff',
      fill: k.fill === true,
      info: false,
      dur: 'q',
      inc: true,
      mb: pf.mb === true
    };
  }
  FBK.info = false;
  FBK.inc = true;
  let erase = false;
  d.innerHTML = '';
  d.classList.add('wide', 'fbw');
  const wrap = h('div', {cls: 'fbwrap'}),
    wrap2 = h('div', {cls: 'fbwrap', style: 'margin-top:8px'}),
    cv = h('canvas'),
    cv2 = h('canvas'),
    hint = h(
      'div',
      {cls: 'mut', style: 'font-size:12px;margin:6px 4px 0'},
      'Click a string and fret to place a numbered mark, click again to stack another on the same spot. Right-click, long-press or Erase mode removes a mark; the numbers follow the order of placing.'
    );
  wrap.append(cv);
  wrap2.append(cv2);
  const hit = e => {
    const g = fbG(m),
      r = cv.getBoundingClientRect(),
      x = ((e.clientX - r.left) * g.W) / r.width,
      y = ((e.clientY - r.top) * g.H) / r.height,
      f = x < g.NUT ? 0 : Math.floor((x - g.NUT) / g.FW) + 1;
    if (f > m.nf || (g.NUT > 0 && x < 4)) return null;
    let best = -1,
      bd = 1e9;
    for (let i = 0; i < m.ns; i++) {
      const dd = Math.abs(y - g.sy(i));
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
    if (bd > (g.BOT - g.TOP) / (m.ns - 1) / 2 + 2) return null;
    return {x, y, f, s: best};
  };
  const render = () => {
    const g = fbG(m),
      sc = Math.max(2, window.devicePixelRatio || 1),
      avail = wrap.clientWidth || g.W,
      k = Math.max(0.6, Math.min(1, avail / g.W));
    cv.width = Math.round(g.W * sc);
    cv.height = Math.round(g.H * sc);
    cv.style.width = Math.round(g.W * k) + 'px';
    cv.style.height = Math.round(g.H * k) + 'px';
    fbDraw(cv.getContext('2d'), sc, m);
    const low = fbLower(m, sc, g.W);
    wrap2.style.display = low ? '' : 'none';
    if (low) {
      cv2.width = low.width;
      cv2.height = low.height;
      cv2.style.width = Math.round((low.width / sc) * k) + 'px';
      cv2.style.height = Math.round((low.height / sc) * k) + 'px';
      cv2.getContext('2d').drawImage(low, 0, 0);
    }
  };
  const add = (p, fl) =>
    m.dots.push({
      s: p.s,
      f: p.f,
      shape: FBK.shape,
      color: FBK.color,
      fill: fl || (FBK.fill ? 'f' : 'o'),
      info: FBK.info,
      dur: FBK.dur,
      ch: !FBK.inc && !FBK.info && m.dots.some(x => !x.info)
    });
  const remove = p => {
    const pos = fbPos(m, fbG(m));
    let idx = -1,
      bd = 1e9;
    m.dots.forEach((dd, i) => {
      if (dd.s !== p.s || dd.f !== p.f) return;
      const q = Math.hypot(pos[i].x - p.x, pos[i].y - p.y);
      if (q < bd) {
        bd = q;
        idx = i;
      }
    });
    if (idx >= 0) {
      const gone = m.dots.splice(idx, 1)[0];
      /* the next mark of a removed chord start becomes the new start of that chord */
      if (!gone.info && !gone.ch) {
        const nx = m.dots.slice(idx).find(x => !x.info);
        if (nx && nx.ch) nx.ch = false;
      }
    }
  };
  cv.addEventListener('click', e => {
    const p = hit(e);
    if (!p) return;
    if (erase) remove(p);
    else add(p, FBK.mb ? 'f' : null);
    render();
  });
  cv.addEventListener('mousedown', e => {
    if (e.button === 1) e.preventDefault();
  });
  cv.addEventListener('auxclick', e => {
    if (e.button !== 1) return;
    e.preventDefault();
    if (!FBK.mb || erase) return;
    const p = hit(e);
    if (!p) return;
    add(p, 'o');
    render();
  });
  cv.addEventListener('contextmenu', e => {
    e.preventDefault();
    const p = hit(e);
    if (p) {
      remove(p);
      render();
    }
  });

  /* marker controls */
  /* shape: click picks a filled mark, right click / long press an outline one */
  const pickShape = (s, fill) => {
    FBK.shape = s;
    FBK.fill = fill;
    paintMk();
  };
  const shapeBtns = FB_SH.map(s =>
    holdBtn(
      h(
        'button',
        {
          type: 'button',
          cls: 'tb',
          title:
            (s === 'next' ? 'Points to the next note (square: it repeats)' : s) +
            ' — click: filled · right click / long press: outline',
          onclick: () => pickShape(s, true)
        },
        fbIcon(s)
      ),
      () => pickShape(s, false)
    )
  );
  const swBtns = FB_COLS.map(x =>
    h('button', {
      type: 'button',
      cls: 'sw',
      title: x,
      style: 'background:' + x,
      onclick: () => {
        FBK.color = x;
        paintMk();
      }
    })
  );
  const custom = h('input', {
    type: 'color',
    value: FBK.color,
    title: 'Custom color',
    style: 'padding:0;width:34px;height:28px',
    oninput: e => {
      FBK.color = e.target.value;
      paintMk();
    }
  });
  const tg = (label, title, get, set) => {
    const b = h(
      'button',
      {
        type: 'button',
        cls: 'chip',
        title,
        style: 'padding:6px 12px',
        onclick: () => {
          set(!get());
          b.classList.toggle('on', get());
        }
      },
      label
    );
    b.classList.toggle('on', get());
    return b;
  };
  const icoTg = (icon, title, get, set) => {
    const b = tg(ic(icon), title, get, set);
    b.className = 'tb';
    b.removeAttribute('style');
    const paint = () => b.classList.toggle('g', !!get());
    b.onclick = () => {
      set(!get());
      paint();
    };
    paint();
    return b;
  };
  /* kind of the next marks: exactly one of the three is chosen */
  const KINDS = [
    ['info', 'No number (info mark): it does not take a place in the numbering', true, false],
    ['dots_row', 'New number: every mark gets the next number', false, true],
    ['dots_col', 'Same number: the mark shares the previous number (a chord)', false, false]
  ];
  const kindBtns = KINDS.map(([icon, title, info, inc]) =>
    h(
      'button',
      {
        type: 'button',
        cls: 'tb',
        title,
        onclick: () => {
          FBK.info = info;
          if (!info) FBK.inc = inc;
          paintKind();
        }
      },
      ic(icon)
    )
  );
  const paintKind = () =>
    kindBtns.forEach((b, i) => {
      const [, , info, inc] = KINDS[i],
        on = info ? !!FBK.info : !FBK.info && !!FBK.inc === inc;
      b.classList.toggle('g', on);
      b.setAttribute('aria-pressed', on);
    });
  paintKind();
  const eraseBtn = icoTg(
    'eraser',
    'Erase mode: a click removes a mark',
    () => erase,
    v => (erase = v)
  );
  const paintMk = () => {
    shapeBtns.forEach((b, i) => {
      const on = FB_SH[i] == FBK.shape;
      b.classList.toggle('g', on);
      b.firstChild.setAttribute('fill', on && FBK.fill ? 'currentColor' : 'none');
    });
    swBtns.forEach((b, i) => b.classList.toggle('on', FB_COLS[i].toLowerCase() == FBK.color.toLowerCase()));
    custom.value = FBK.color;
    shapeBtns.forEach(b => (b.style.color = FBK.color));
  };
  const shw = (k, label, title) => {
    const b = h(
      'button',
      {
        type: 'button',
        cls: 'chip',
        title,
        style: 'padding:6px 12px',
        onclick: () => {
          m.show[k] = !m.show[k];
          if (!m.show.fb && !m.show.tab && !m.show.staff) m.show[k] = true;
          paintShow();
          render();
          if (m.show.staff) fbFont().then(render);
        }
      },
      label
    );
    b._k = k;
    return b;
  };
  const showBtns = [
    shw('fb', 'Fretboard', 'Show the fretboard in the card (it always stays visible here for editing)'),
    shw('tab', 'Tab', 'Show the tab built from the numbered marks'),
    shw('staff', 'Notes', 'Show the notes built from the numbered marks')
  ];
  const durBtns = FB_DUR.map(([k, l]) =>
    h(
      'button',
      {
        type: 'button',
        cls: 'chip',
        title: 'Note length of the next marks: ' + l,
        style: 'padding:4px 9px;display:inline-flex',
        onclick: () => {
          FBK.dur = k;
          paintShow();
        }
      },
      fbDurIcon(k)
    )
  );
  const paintShow = () => {
    showBtns.forEach(b => b.classList.toggle('on', !!m.show[b._k]));
    durBtns.forEach((b, i) => b.classList.toggle('on', FB_DUR[i][0] == FBK.dur));
  };
  const showRow = h(
    'div',
    {cls: 'fbtool'},
    h('span', {cls: 'mut', style: 'font-size:12px'}, 'Show in card'),
    ...showBtns,
    h('span', {cls: 'sep'}),
    h('span', {cls: 'mut', style: 'font-size:12px'}, 'Note length'),
    ...durBtns
  );
  const toolRow = h(
    'div',
    {cls: 'fbtool'},
    ...shapeBtns,
    h('span', {cls: 'sep'}),
    ...swBtns,
    custom,
    h('span', {cls: 'sep'}),
    ...kindBtns,
    eraseBtn,
    h(
      'button',
      {
        type: 'button',
        cls: 'tb',
        title: 'Undo the last mark',
        onclick: () => {
          m.dots.pop();
          render();
        }
      },
      ic('undo')
    ),
    h(
      'button',
      {
        type: 'button',
        cls: 'tb',
        title: 'Clear all marks',
        onclick: () => {
          m.dots = [];
          render();
        }
      },
      ic('delete_sweep')
    )
  );

  /* board settings */
  const chk = (l, get, set, title) =>
    h(
      'label',
      {cls: 'ck2', title: title || ''},
      h('input', {
        type: 'checkbox',
        checked: get(),
        onchange: e => {
          set(e.target.checked);
          render();
        }
      }),
      l
    );
  const nsSel = h(
      'select',
      {
        style: 'padding:6px 10px',
        onchange: e => {
          m.ns = +e.target.value;
          if (FB_TUN[m.tun].s != m.ns) m.tun = FB_TUN.findIndex(t => t.s == m.ns);
          tunSel.value = m.tun;
          m.dots = m.dots.filter(x => x.s < m.ns);
          render();
        }
      },
      [4, 5, 6, 7].map(n => h('option', {value: n, selected: n == m.ns}, n))
    ),
    tunSel = h(
      'select',
      {
        style: 'padding:6px 10px;max-width:210px',
        onchange: e => {
          m.tun = +e.target.value;
          m.ns = FB_TUN[m.tun].s;
          nsSel.value = m.ns;
          m.dots = m.dots.filter(x => x.s < m.ns);
          render();
        }
      },
      FB_TUN.map((t, i) => h('option', {value: i, selected: i == m.tun}, t.n))
    );
  const board = h(
    'details',
    {},
    h('summary', {}, 'Fretboard settings'),
    h(
      'div',
      {cls: 'fbg'},
      h(
        'label',
        {cls: 'ck2'},
        'Strings ',
        nsSel
      ),
      h('label', {cls: 'ck2', title: 'Used by the notes'}, 'Tuning ', tunSel),
      h(
        'label',
        {cls: 'ck2', title: 'Used by the notes'},
        'Accidentals ',
        h(
          'select',
          {
            style: 'padding:6px 10px',
            onchange: e => {
              m.acc = e.target.value;
              render();
            }
          },
          h('option', {value: 's', selected: m.acc == 's'}, 'Sharps ♯'),
          h('option', {value: 'f', selected: m.acc == 'f'}, 'Flats ♭')
        )
      ),
      h(
        'label',
        {cls: 'ck2'},
        'Frets ',
        scr(m.nf, {
          label: 'Number of frets',
          min: 5,
          max: 24,
          on: v => {
            m.nf = v;
            m.dots = m.dots.filter(x => x.f <= m.nf);
            render();
          }
        })
      ),
      h(
        'label',
        {cls: 'ck2'},
        'Fret width ',
        h('input', {
          type: 'range',
          min: 50,
          max: 130,
          value: m.fw,
          style: 'width:120px',
          oninput: e => {
            m.fw = +e.target.value;
            render();
          }
        })
      ),
      h(
        'label',
        {cls: 'ck2'},
        'Board color ',
        h('input', {
          type: 'color',
          value: m.bg,
          style: 'padding:0;width:40px;height:28px',
          oninput: e => {
            m.bg = e.target.value;
            render();
          }
        })
      )
    ),
    h(
      'div',
      {cls: 'fbg'},
      chk(
        'Fret markers',
        () => m.mk,
        v => (m.mk = v)
      ),
      chk(
        'Open strings',
        () => m.op,
        v => {
          m.op = v;
          if (!v) m.dots = m.dots.filter(x => x.f > 0);
        }
      ),
      chk(
        'Hide numbers',
        () => m.hn,
        v => (m.hn = v)
      ),
      chk(
        'Left filled / middle outline',
        () => FBK.mb,
        v => (FBK.mb = v),
        'Left click adds a filled mark, middle click adds an outline mark'
      )
    )
  );

  /* marker presets (shape, color, fill, no-number) — stored in the app settings */
  const plist = h('div'),
    pname = h('input', {placeholder: 'Preset name', style: 'flex:1;min-width:0'});
  const fillPre = () => {
    const L = (S.set.fbPresets = S.set.fbPresets || []);
    plist.replaceChildren(
      ...L.map((p, i) => {
        const sv = fbIcon(p.shape, 18);
        sv.style.color = p.color;
        if (p.fill) sv.setAttribute('fill', 'currentColor');
        return h(
          'div',
          {
            cls: 'fi',
            onclick: () => {
              FBK.shape = p.shape;
              FBK.color = p.color;
              FBK.fill = !!p.fill;
              FBK.info = !!p.info;
              paintKind();
              paintMk();
            }
          },
          sv,
          h('span', {style: 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'}, p.name),
          p.info ? h('span', {cls: 'mut', style: 'font-size:11px'}, 'no number') : null,
          h(
            'button',
            {
              type: 'button',
              cls: 'k',
              title: 'Delete preset',
              onclick: e => {
                e.stopPropagation();
                L.splice(i, 1);
                save();
                fillPre();
              }
            },
            ic('close', 16)
          )
        );
      })
    );
  };
  const presetsBox = h(
    'details',
    {},
    h('summary', {}, 'Marker presets'),
    h(
      'div',
      {cls: 'row', style: 'margin:6px 0;flex-wrap:nowrap'},
      pname,
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            const n = pname.value.trim();
            if (!n) {
              pname.focus();
              return;
            }
            const L = (S.set.fbPresets = S.set.fbPresets || []),
              p = {name: n, shape: FBK.shape, color: FBK.color, fill: FBK.fill, info: FBK.info},
              i = L.findIndex(x => x.name === n);
            if (i < 0) L.push(p);
            else L[i] = p;
            pname.value = '';
            save();
            fillPre();
          }
        },
        'Save'
      )
    ),
    plist
  );

  /* apply / cancel / export */
  const finish = asNew => {
    if (!S.cards.includes(c)) {
      d.close();
      return;
    }
    S.set.fb = {
      ns: m.ns,
      nf: m.nf,
      fw: m.fw,
      bg: m.bg,
      mk: m.mk,
      op: m.op,
      hn: m.hn,
      mb: FBK.mb,
      tun: m.tun,
      acc: m.acc,
      show: m.show,
      mkr: {shape: FBK.shape, color: FBK.color, fill: FBK.fill}
    };
    const data = JSON.parse(JSON.stringify(m));
    if (isNew || asNew) {
      c.imgs = c.imgs.filter(x => !(x.def && !(x.strokes || []).length));
      c.imgs.push({fb: data, strokes: []});
      V.ci = c.imgs.length - 1;
    } else im.fb = data;
    d.close();
    save();
    draw();
  };
  const sm = 'padding:6px 12px;font-size:13px';
  d.append(
    h('h3', {}, isNew ? 'New fretboard diagram' : 'Fretboard diagram'),
    h('div', {cls: 'fbe'}, showRow, toolRow, board, presetsBox, wrap, wrap2, hint),
    h(
      'div',
      {cls: 'row'},
      h('button', {cls: 'g', onclick: () => finish(false)}, ic('check', 18), 'Apply'),
      !isNew ? h('button', {title: 'Keep the original and add this as another diagram', onclick: () => finish(true)}, 'Save as new') : null,
      h('button', {onclick: () => d.close()}, 'Cancel'),
      !isNew
        ? h(
            'button',
            {
              title: 'Delete this diagram from the card',
              onclick: async () => {
                if (!(await ask('Delete this diagram?'))) return;
                const i = c.imgs.indexOf(im);
                if (i < 0 || !S.cards.includes(c)) return;
                c.imgs.splice(i, 1);
                V.ci = Math.max(0, Math.min(V.ci, c.imgs.length - 1));
                d.close();
                save();
                draw();
              }
            },
            ic('delete', 16),
            'Delete'
          )
        : null,
      h('span', {style: 'flex:1'}),
      h('button', {style: sm, title: 'Copy the diagram data as text — paste it into another card', onclick: () => fbCopyData(m)}, ic('code', 16), 'Copy data'),
      h(
        'button',
        {
          style: sm,
          title: 'Paste diagram data from the clipboard (replaces what is in this window)',
          onclick: async () => {
            let t = '';
            try {
              t = await navigator.clipboard.readText();
            } catch (e) {
              toast('Could not read the clipboard');
              return;
            }
            const p = fbParse(t);
            if (!p) {
              toast('No diagram data in the clipboard');
              return;
            }
            d.addEventListener('close', () => fbDlg(c, im, p), {once: true});
            d.close();
          }
        },
        ic('content_paste', 16),
        'Paste data'
      ),
      h('button', {style: sm, title: 'Copy everything that is shown as an image', onclick: () => fbCopy(fbBuild(m))}, ic('content_copy', 16), 'Copy'),
      h('button', {style: sm, title: 'Copy only the part of the board with marks', onclick: () => fbCopy(fbBuild(m, 2, true))}, 'Copy area'),
      h('button', {style: sm, title: 'Download as PNG', onclick: () => fbSave(fbBuild(m), 'fretboard.png')}, ic('download', 16), 'PNG')
    )
  );
  d.onclose = () => {
    d.onclose = null;
    d.classList.remove('wide', 'fbw');
  };
  fillPre();
  paintMk();
  paintShow();
  d.showModal();
  render();
  fbFont().then(() => d.open && render());
}
