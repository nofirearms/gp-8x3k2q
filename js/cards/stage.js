/* cards/stage.js — Card stage: images, carousel, zoom, drawing, toolbar, video links, image dialog */

/* stage + toolbar */
const rd = b =>
  new Promise(r => {
    const f = new FileReader();
    f.onload = () => r(f.result);
    f.readAsDataURL(b);
  });
async function shrink(b) {
  const m = await createImageBitmap(b),
    k = Math.min(1, 1600 / Math.max(m.width, m.height)),
    c = h('canvas');
  c.width = m.width * k;
  c.height = m.height * k;
  c.getContext('2d').drawImage(m, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
}
async function addImg(c, f) {
  const id = await mAdd(await shrink(f));
  c.imgs = c.imgs.filter(im => !(im.def && !(im.strokes || []).length));
  c.imgs.push({id, strokes: []});
  V.ci = c.imgs.length - 1;
  draw();
}
async function copyImg(c) {
  const im = c.imgs[V.ci];
  if (!im) {
    toast('No image to copy');
    return;
  }
  if (im.vid) {
    toast('This is a video — nothing to copy');
    return;
  }
  if (im.fb) {
    fbCopy(fbBuild(fbNorm(im.fb)));
    return;
  }
  try {
    const mk = (async () => {
      const bm = await createImageBitmap(await mGet(im.id)),
        cv = document.createElement('canvas');
      cv.width = bm.width;
      cv.height = bm.height;
      cv.getContext('2d').drawImage(bm, 0, 0);
      return await new Promise(r => cv.toBlob(r, 'image/png'));
    })();
    await navigator.clipboard.write([new ClipboardItem({'image/png': mk})]);
    toast('Image copied (without drawings)');
  } catch (e) {
    toast('Could not copy the image' + (e && e.name ? ' (' + e.name + ')' : ''));
  }
}
function carousel(c) {
  const n = c.imgs.length;
  if (n < 2 || c.view == 'pages') return h('div', {id: 'car', style: 'display:none'});
  V.ci = Math.min(V.ci, n - 1);
  const go = i => {
    V.ci = (i + n) % n;
    stage(c);
    $('#car').replaceWith(carousel(c));
  };
  return h(
    'div',
    {id: 'car'},
    h('button', {cls: 'ib', title: 'Previous image', onclick: () => go(V.ci - 1)}, ic('chevron_left', 22)),
    ...c.imgs.map((_, i) =>
      h(
        'button',
        {cls: 'cdot' + (i == V.ci ? ' on' : ''), title: i + 1 + ' / ' + n, onclick: () => go(i)},
        h('i')
      )
    ),
    h('button', {cls: 'ib', title: 'Next image', onclick: () => go(V.ci + 1)}, ic('chevron_right', 22))
  );
}
/* ---- drawings: pen strokes {c,w,a,p:[[x,y]..]} and text labels {tx,c,x,y,fs}; all coordinates are fractions of the image ---- */
const TXF = '"Segoe UI",Arial,sans-serif',
  TXS = [12, 16, 20, 24, 32, 40, 52, 64, 80, 100, 130, 160];
let TXC = null,
  TXE = null; /* closes the open text editor (keeps the text, drops an empty one) */
function txMeasure(s, W) {
  TXC = TXC || document.createElement('canvas').getContext('2d');
  const fs = ((s.fs || 24) * W) / 700,
    lines = String(s.tx).split('\n');
  TXC.font = '600 ' + fs + 'px ' + TXF;
  return {fs, lines, w: Math.max(...lines.map(l => TXC.measureText(l).width)), h: lines.length * fs * 1.2};
}
function txDraw(x, s, W, H) {
  const m = txMeasure(s, W),
    px = s.x * W,
    py = s.y * H,
    n = parseInt(String(s.c).slice(1), 16),
    light = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 140;
  x.globalAlpha = 1;
  x.font = '600 ' + m.fs + 'px ' + TXF;
  x.textBaseline = 'top';
  x.textAlign = 'left';
  x.lineJoin = 'round';
  m.lines.forEach((l, i) => {
    const yy = py + i * m.fs * 1.2;
    x.lineWidth = 1;
    x.strokeStyle = light ? 'rgba(0,0,0,.8)' : 'rgba(255,255,255,.8)';
    x.strokeText(l, px, yy);
    x.fillStyle = s.c;
    x.fillText(l, px, yy);
  });
}
const txHit = (s, px, py, W, H) => {
  const m = txMeasure(s, W),
    x0 = s.x * W,
    y0 = s.y * H;
  return px >= x0 - 6 && px <= x0 + m.w + 6 && py >= y0 - 6 && py <= y0 + m.h + 6;
};
function drawStrokes(x, strokes, W, H) {
  x.lineCap = x.lineJoin = 'round';
  (strokes || []).forEach(s => {
    if (s.tx != null) {
      txDraw(x, s, W, H);
      return;
    }
    x.globalAlpha = s.a || 1;
    x.strokeStyle = s.c;
    x.lineWidth = ((s.w || 3) * W) / 700;
    x.beginPath();
    s.p.forEach((q, j) => (j ? x.lineTo(q[0] * W, q[1] * H) : x.moveTo(q[0] * W, q[1] * H)));
    x.stroke();
  });
  x.globalAlpha = 1;
}
const BR = {pen: {w: 3, a: 1}, marker: {w: 8, a: 1}, hl: {w: 18, a: 0.35}};
function zoomBy(f, abs, quiet) {
  V.zoom = abs || Math.max(0.25, Math.min(5, V.zoom * f));
  const c0 = cur();
  if (c0) {
    c0.zoom = V.zoom;
    if (!quiet) save();
  }
  if ($('#stage.pages')) document.querySelectorAll('#stage .imgpg img').forEach(pgZoom);
  const img = !$('#stage.pages') && $('#stage img');
  if (img) {
    img.style.maxWidth = img.style.maxHeight = V.zoom == 1 ? '' : 'none';
    img.style.width = V.zoom == 1 ? '' : Math.round((V.fitW || img.clientWidth) * V.zoom) + 'px';
  }
  const l = $('#zl');
  if (l) l.textContent = Math.round(V.zoom * 100) + '%';
}
function pgZoom(img) {
  img.style.width = img.style.maxWidth = '';
  if (V.zoom != 1) {
    const w = img.clientWidth;
    img.style.maxWidth = 'none';
    img.style.width = Math.round(w * V.zoom) + 'px';
  }
}
/* all images one under another, like pages; the checked one is edited */
function stagePages(c, st, prev) {
  const same = st.dataset.card == c.id,
    top = same ? st.scrollTop : 0,
    hs = same ? [...st.querySelectorAll('.imgpg')].map(p => p.offsetHeight) : [],
    show = !same || st.dataset.n != c.imgs.length || st.dataset.ci != V.ci;
  V.ci = Math.max(0, Math.min(V.ci, c.imgs.length - 1));
  Object.assign(st.dataset, {card: c.id, n: c.imgs.length, ci: V.ci});
  st.classList.add('pages');
  /* a change of the checkbox rebuilds only the two pages involved, the rest stay as they are */
  const old = [...st.querySelectorAll(':scope > .imgpg')],
    swap = prev != null && same && old.length == c.imgs.length;
  if (!swap) st.innerHTML = '';
  c.imgs.forEach((im, i) => {
    if (swap && i != prev && i != V.ci) return;
    const on = i == V.ci,
      pg = h(
        'div',
        {cls: 'imgpg' + (on ? ' on' : '') + (im.vid ? ' v' : '')},
        h('input', {
          type: 'checkbox',
          cls: 'pgc',
          title: 'Edit this one',
          checked: on,
          onchange: () => {
            const was = V.ci;
            V.ci = st.dataset.ci = i;
            V.last = null;
            stage(c, was);
          }
        })
      );
    if (hs[i]) pg.style.minHeight = hs[i] + 'px';
    if (swap) old[i].replaceWith(pg);
    else st.append(pg);
    if (!on && im.vid) pg.append(h('div', {cls: 'iw vw'}, vframe(im.vid)));
    else stageOne(c, im, st, pg, on);
    const img = pg.querySelector('img'),
      was = swap && old[i].querySelector('img');
    /* the new picture takes the size, source and drawing of the one it replaces, so nothing jumps */
    if (img && was && was.src) {
      img.width = was.naturalWidth;
      img.height = was.naturalHeight;
      img.style.cssText = was.style.cssText;
      img.src = was.src;
      const cv = pg.querySelector('canvas'),
        cw = old[i].querySelector('canvas');
      if (cw.width && cw.height) {
        cv.width = cw.width;
        cv.height = cw.height;
        cv.getContext('2d').drawImage(cw, 0, 0);
      }
    }
    img?.addEventListener('load', () => {
      pg.style.minHeight = '';
      if (on && show) pg.scrollIntoView({block: 'nearest'});
    });
  });
  if (!swap) st.scrollTop = top;
}
function stage(c, prev) {
  const st = $('#stage');
  if (c.view == 'pages' && c.imgs.length) return stagePages(c, st, prev);
  st.classList.remove('pages');
  delete st.dataset.card;
  st.innerHTML = '';
  const im = c.imgs[V.ci];
  if (!im) {
    st.append(
      h('p', {cls: 'mut', style: 'margin:auto'}, 'No image — paste (Ctrl+V) or use the image button')
    );
    return;
  }
  stageOne(c, im, st, st);
}
/* the editable view of one image: `st` scrolls and takes gestures, `host` gets the content */
/* `on` = the image chosen for editing (crop, diagram editor); drawing works on every image */
function stageOne(c, im, st, host, on = true) {
  /* two-finger state is shared by all pages of `st` */
  const G = st._g || (st._g = {pin: false, n: 0, d: 0});
  if (im.vid) {
    st.onwheel = null;
    host.append(
      h(
        'div',
        {style: 'margin:auto;width:100%;display:flex;flex-direction:column;align-items:center;gap:6px'},
        h('div', {cls: 'iw vw'}, vframe(im.vid)),
        h(
          'a',
          {href: im.vid.url, target: '_blank', rel: 'noopener', cls: 'mut', style: 'font-size:12px'},
          'Video does not play? Open it in a new tab ↗'
        )
      )
    );
    return;
  }
  const img = h('img'),
    cv = h('canvas', {cls: 'on'}),
    iw = h('div', {cls: 'iw'}, img, cv);
  let cu = null;
  if (on && V.zoom != 1 && V.fitW) {
    img.style.maxWidth = img.style.maxHeight = 'none';
    img.style.width = Math.round(V.fitW * V.zoom) + 'px';
  }
  const fit = () => {
    img.style.width = img.style.maxWidth = img.style.maxHeight = '';
    V.fitW = img.clientWidth;
    if (V.zoom != 1) {
      const w = img.clientWidth;
      img.style.maxWidth = img.style.maxHeight = 'none';
      img.style.width = Math.round(w * V.zoom) + 'px';
    }
  };
  const paint = () => {
    cv.width = img.clientWidth;
    cv.height = img.clientHeight;
    const x = cv.getContext('2d');
    drawStrokes(x, im.strokes, cv.width, cv.height);
    if (on && V.sel && V.tool == 'select') {
      const q = V.sel,
        X = Math.min(q.x0, q.x1) * cv.width,
        Y = Math.min(q.y0, q.y1) * cv.height,
        W = Math.abs(q.x1 - q.x0) * cv.width,
        H = Math.abs(q.y1 - q.y0) * cv.height;
      x.globalAlpha = 1;
      x.fillStyle = 'rgba(255,255,255,.14)';
      x.fillRect(X, Y, W, H);
      x.setLineDash([6, 4]);
      x.lineWidth = 2;
      x.strokeStyle = '#fff';
      x.strokeRect(X, Y, W, H);
    }
  };
  img.onload = () => {
    if (on) fit();
    else pgZoom(img);
    paint();
  };
  new ResizeObserver(paint).observe(img);
  if (on && im.fb) img.ondblclick = () => fbDlg(c, im);
  imUrl(im).then(u => {
    if (u) img.src = u;
  });
  const pos = e => {
    const r = cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top, r];
  };
  const add = e => {
    const [x, y, r] = pos(e);
    cu.p.push([x / r.width, y / r.height]);
  };
  const erase = e => {
    const [x, y, r] = pos(e);
    im.strokes = im.strokes.filter(s =>
      s.tx != null
        ? !txHit(s, x, y, r.width, r.height)
        : !s.p.some(q => Math.hypot(q[0] * r.width - x, q[1] * r.height - y) < 14)
    );
  };
  cv.oncontextmenu = e => e.preventDefault();
  /* text labels can be dragged with the text tool, or when no tool is selected */
  const txAt = (e, [x, y, r] = pos(e)) =>
      [...(im.strokes || [])].reverse().find(s => s.tx != null && txHit(s, x, y, r.width, r.height)),
    mvStart = (s, e) => ({
      mv: s,
      x0: s.x,
      y0: s.y,
      cx: e.clientX,
      cy: e.clientY,
      slop: e.pointerType == 'mouse' ? 3 : 8,
      on: false
    }),
    mvDrag = e => {
      const dx = e.clientX - cu.cx,
        dy = e.clientY - cu.cy;
      if (!cu.on && Math.hypot(dx, dy) < cu.slop) return;
      cu.on = true;
      const r = cv.getBoundingClientRect(),
        m = txMeasure(cu.mv, r.width),
        /* stays inside the image; a label that already sticks out is not pulled back */
        lim = (v, v0, size) => Math.max(Math.min(0, v0), Math.min(v, Math.max(v0, 1 - size)));
      cu.mv.x = lim(cu.x0 + dx / r.width, cu.x0, m.w / r.width);
      cu.mv.y = lim(cu.y0 + dy / r.height, cu.y0, m.h / r.height);
      paint();
    };
  const abort = () => {
    if (cu) {
      if (cu.mv) {
        cu.mv.x = cu.x0;
        cu.mv.y = cu.y0;
      }
      if (cu.c) {
        const i = im.strokes.indexOf(cu);
        if (i >= 0) im.strokes.splice(i, 1);
      }
      cu = null;
      paint();
    }
  };
  ['pd', 'pu', 'pc', 'tstart', 'tmove'].forEach(k => {
    if (st['_' + k]) {
      const [t, f, o] = st['_' + k];
      st.removeEventListener(t, f, o);
    }
  });
  const L = (k, t, f, o) => {
      st.addEventListener(t, f, o);
      st['_' + k] = [t, f, o];
    },
    dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  L(
    'pd',
    'pointerdown',
    () => {
      G.n++;
      if (G.n == 2) {
        st._abort?.();
        G.pin = true;
      }
    },
    true
  );
  L(
    'pu',
    'pointerup',
    () => {
      G.n = Math.max(0, G.n - 1);
      if (!G.n) G.pin = false;
    },
    true
  );
  L(
    'pc',
    'pointercancel',
    () => {
      G.n = Math.max(0, G.n - 1);
      if (!G.n) G.pin = false;
    },
    true
  );
  L(
    'tstart',
    'touchstart',
    e => {
      if (e.touches.length == 2) {
        st._abort?.();
        G.pin = true;
        G.d = dist(e.touches);
      }
    },
    {capture: true, passive: true}
  );
  L(
    'tmove',
    'touchmove',
    e => {
      if (e.touches.length != 2) return;
      e.preventDefault();
      const d = dist(e.touches);
      if (!G.d) {
        G.d = d;
        return;
      }
      const f = d / G.d;
      if (Math.abs(f - 1) < 0.01) return;
      G.d = d;
      const r = st.getBoundingClientRect(),
        mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left,
        my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top,
        px = st.scrollLeft + mx,
        py = st.scrollTop + my,
        k = V.zoom;
      zoomBy(f);
      const k2 = V.zoom / k;
      st.scrollLeft = px * k2 - mx;
      st.scrollTop = py * k2 - my;
    },
    {capture: true, passive: false}
  );
  cv.onpointerdown = e => {
    if (TXE) {
      /* any click closes the open text editor; a right click only closes it */
      TXE(true);
      if (e.button == 2) {
        e.preventDefault();
        return;
      }
    }
    if (G.pin || !V.tool || (!on && V.tool == 'select')) return;
    st._abort = abort;
    if (st.classList.contains('pages')) V.last = im;
    cv.setPointerCapture(e.pointerId);
    if (e.button == 2 || V.tool == 'eraser') {
      cu = {er: 1};
      erase(e);
    } else if (V.tool == 'select') {
      const [x, y, r] = pos(e);
      V.sel = {x0: x / r.width, y0: y / r.height, x1: x / r.width, y1: y / r.height};
      cu = {sel: 1};
    } else if (V.tool == 'text') {
      const p = pos(e),
        lb = txAt(e, p);
      cu = lb ? {...mvStart(lb, e), txp: p} : {txp: p};
    } else {
      const b = BR[V.tool];
      cu = {c: V.col, w: b.w, a: b.a, p: []};
      im.strokes.push(cu);
      add(e);
    }
    paint();
  };
  cv.onpointermove = e => {
    if (!cu && V.tool == 'text') cv.style.cursor = txAt(e) ? 'move' : 'text';
    if (G.pin || !cu) return;
    if (cu.mv) {
      mvDrag(e);
      return;
    }
    if (cu.sel) {
      const [x, y, r] = pos(e);
      V.sel.x1 = Math.max(0, Math.min(1, x / r.width));
      V.sel.y1 = Math.max(0, Math.min(1, y / r.height));
    } else if (cu.txp) return;
    else cu.er ? erase(e) : add(e);
    paint();
  };
  cv.onmousedown = e => e.preventDefault();
  /* text tool: a click on the image opens an inline editor (a click on an existing label edits it) */
  const openTx = ([x, y, r]) => {
    const W = r.width,
      H = r.height,
      old = [...im.strokes].reverse().find(s => s.tx != null && txHit(s, x, y, W, H)),
      fs0 = V.tsz || 24,
      s0 = old || {tx: '', c: V.col, x: x / W, y: Math.max(0, (y - fs0 * 0.6 * (W / 700)) / H), fs: fs0};
    if (old) im.strokes.splice(im.strokes.indexOf(old), 1);
    paint();
    const px = () => (s0.fs * W) / 700,
      ta = h('textarea', {
        rows: 1,
        value: s0.tx,
        placeholder: 'Text',
        style:
          'position:absolute;z-index:5;margin:0;resize:none;overflow:hidden;box-sizing:content-box;outline:none;' +
          'padding:0 3px;background:rgba(0,0,0,.4);border:1px dashed #fff;border-radius:4px;' +
          'left:' + s0.x * 100 + '%;top:' + s0.y * 100 + '%;color:' + s0.c + ';font:600 ' + px() + 'px/1.2 ' + TXF
      });
    const size = () => {
      const m = txMeasure({tx: ta.value || 'M', fs: s0.fs}, W);
      ta.style.width = Math.ceil(m.w) + 14 + 'px';
      ta.style.height = Math.ceil(m.h) + 'px';
    };
    let done = false;
    const end = ok => {
      if (done) return;
      done = true;
      if (TXE === end) TXE = null;
      const v = ta.value.replace(/\s+$/, '');
      ta.remove();
      if (ok ? v.trim() : old) {
        if (ok) im.strokes.push({...s0, tx: v});
        else im.strokes.push(old);
      }
      paint();
    };
    ta.oninput = size;
    ta.onkeydown = e => {
      e.stopPropagation();
      if (e.key == 'Escape') {
        e.preventDefault();
        end(false);
      } else if (e.key == 'Enter' && !e.shiftKey) {
        e.preventDefault();
        end(true);
      }
    };
    ta.onblur = () => end(true);
    TXE = end;
    iw.append(ta);
    size();
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  };
  cv.onpointerup = () => {
    if (cu && cu.mv && cu.on) {
      cu = null;
      return;
    }
    if (cu && cu.txp) {
      const p = cu.txp;
      cu = null;
      openTx(p);
      return;
    }
    if (cu && cu.sel) {
      const q = V.sel;
      if (Math.abs(q.x1 - q.x0) < 0.01 || Math.abs(q.y1 - q.y0) < 0.01) V.sel = null;
      paint();
      $('#dp').replaceWith(dpanel());
    }
    cu = null;
  };
  cv.onpointercancel = () => {
    abort();
  };
  /* with no tool selected the canvas lets pointer events through to the image */
  img.draggable = false;
  img.onpointerdown = e => {
    if (V.tool || G.pin || e.button) return;
    st._abort = abort;
    V.last = im;
    const s = txAt(e);
    if (!s) return;
    e.preventDefault();
    img.setPointerCapture(e.pointerId);
    cu = mvStart(s, e);
  };
  img.onpointermove = e => {
    if (V.tool) return;
    if (cu && cu.mv) {
      if (!G.pin) mvDrag(e);
    } else img.style.cursor = txAt(e) ? 'move' : '';
  };
  img.onpointerup = () => {
    if (cu && cu.mv) cu = null;
  };
  img.onpointercancel = () => abort();
  img.addEventListener(
    'touchstart',
    e => {
      const t = e.touches[0];
      if (!V.tool && e.touches.length == 1 && txAt(t)) e.preventDefault();
    },
    {passive: false}
  );
  st.onwheel = e => {
    if (e.ctrlKey) {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    }
  };
  host.append(iw);
  curUpd();
}
async function selToCard() {
  const c = cur(),
    im = c.imgs[V.ci],
    q = V.sel;
  if (!im || !q || im.vid) return;
  const x0 = Math.min(q.x0, q.x1),
    y0 = Math.min(q.y0, q.y1),
    w = Math.abs(q.x1 - q.x0),
    hh = Math.abs(q.y1 - q.y0);
  const img = await new Promise(r => {
      const i = new Image();
      i.onload = () => r(i);
      imUrl(im).then(u => {
        i.src = u;
      });
    }),
    cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * img.naturalWidth));
  cv.height = Math.max(1, Math.round(hh * img.naturalHeight));
  cv.getContext('2d').drawImage(
    img,
    x0 * img.naturalWidth,
    y0 * img.naturalHeight,
    cv.width,
    cv.height,
    0,
    0,
    cv.width,
    cv.height
  );
  const inside = (px, py) => px >= x0 && px <= x0 + w && py >= y0 && py <= y0 + hh,
    strokes = im.strokes
      .filter(s => (s.tx != null ? inside(s.x, s.y) : s.p.some(p => inside(p[0], p[1]))))
      .map(s =>
        s.tx != null
          ? {...s, x: (s.x - x0) / w, y: (s.y - y0) / hh, fs: (s.fs || 24) / w}
          : {...s, w: (s.w || 3) / w, p: s.p.map(p => [(p[0] - x0) / w, (p[1] - y0) / hh])}
      );
  V.sel = null;
  newCard({
    imgs: [{id: await mAdd(await new Promise(r => cv.toBlob(r, 'image/png'))), strokes}],
    folder: c.folder,
    deck: c.deck
  });
}
const PEN =
  'url("data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="#fff" stroke="#000" stroke-width="1.2"/></svg>'
  ) +
  '") 3 21, crosshair';
const curUpd = () => {
  document.querySelectorAll('#stage canvas').forEach(cv => {
    cv.classList.toggle('on', !!V.tool);
    cv.style.cursor =
      V.tool == 'select' ? 'crosshair' : V.tool == 'eraser' ? 'cell' : V.tool == 'text' ? 'text' : PEN;
  });
};
function txSizeMenu(btn) {
  popMenu(
    btn,
    'Font size',
    TXS.map(n => ({
      label: n,
      on: n == (V.tsz || 24),
      pick: () => {
        V.tsz = n;
        $('#dp').replaceWith(dpanel());
      }
    }))
  );
}
/* one button for the three brushes: click toggles the chosen one, hold opens the list */
const BRUSHES = [
  ['pen', 'edit', 'Pen'],
  ['marker', 'brush', 'Marker'],
  ['hl', 'highlight', 'Highlighter']
];
function dpanel() {
  curUpd();
  const c = cur(),
    t = (n, k, ti) =>
      h(
        'button',
        {
          cls: 'tb' + (V.tool == k ? ' g' : ''),
          title: ti,
          onclick: () => {
            V.tool = V.tool == k ? null : k;
            if (V.tool != 'select' && V.sel) {
              V.sel = null;
              stage(c);
            }
            curUpd();
            $('#dp').replaceWith(dpanel());
          }
        },
        ic(n)
      );
  const sw = ['#ff3b30', '#ff9500', '#ffd60a', '#34c759', '#0a84ff', '#ffffff', '#000000'].map(x =>
    h('button', {
      cls: 'sw swq' + (V.col == x && V.tool != 'eraser' ? ' on' : ''),
      style: 'background:' + x,
      onclick: () => {
        V.col = x;
        if (V.tool == 'eraser' || !V.tool) V.tool = V.brush || 'pen';
        curUpd();
        $('#dp').replaceWith(dpanel());
      }
    })
  );
  /* undo / clear act on the picture that was drawn on last */
  const im = () => (c.view == 'pages' && c.imgs.includes(V.last) ? V.last : c.imgs[V.ci]);
  /* text tool: the size is written under the icon */
  const txBtn = () => {
    const b = t('text_fields', 'text', 'Text — click on the image and type (Enter to finish, Shift+Enter for a new line). right click / long press: font size');
    b.style.flexDirection = 'column';
    b.style.gap = '0';
    b.append(h('small', {style: 'font-size:9px;line-height:1;margin-top:-1px;opacity:.8'}, V.tsz || 24));
    return holdBtn(b, txSizeMenu);
  };
  const brushBtn = () => {
    if (BRUSHES.some(x => x[0] == V.tool)) V.brush = V.tool;
    const [k, icon, name] = BRUSHES.find(x => x[0] == V.brush) || BRUSHES[0];
    return holdBtn(t(icon, k, name + ' — right click / long press: choose the brush'), b =>
      popMenu(
        b,
        'Brush',
        BRUSHES.map(([key, i, label]) => ({
          label: [ic(i, 20), label],
          on: key == k,
          pick: () => {
            V.brush = V.tool = key;
            V.sel = null;
            stage(c);
            curUpd();
            $('#dp').replaceWith(dpanel());
          }
        }))
      )
    );
  };
  return h(
    'div',
    {id: 'dp'},
    brushBtn(),
    txBtn(),
    t('eraser', 'eraser', 'Eraser (right mouse button also erases)'),
    t('crop', 'select', 'Select area to turn into a new card'),
    V.tool == 'select' &&
      V.sel &&
      h(
        'button',
        {cls: 'tb g', title: 'Create a new card from the selection', onclick: selToCard},
        ic('add_photo', 20)
      ),
    h('span', {cls: 'sep'}),
    ...sw,
    h('span', {cls: 'sep'}),
    h(
      'button',
      {
        cls: 'tb',
        title: 'Undo last stroke',
        onclick: () => {
          if (im()) {
            im().strokes.pop();
            stage(c);
          }
        }
      },
      ic('undo')
    ),
    h(
      'button',
      {
        cls: 'tb',
        title: 'Clear drawing',
        onclick: () => {
          if (im()) {
            im().strokes = [];
            stage(c);
          }
        }
      },
      ic('delete_sweep')
    ),
    h(
      'button',
      {
        cls: 'tb cpb',
        title: 'Color palette',
        onclick: () =>
          colorDlg(x => {
            V.col = x;
            if (V.tool == 'eraser' || !V.tool) V.tool = V.brush || 'pen';
            curUpd();
            $('#dp').replaceWith(dpanel());
          })
      },
      h('span', {cls: 'sw', style: 'background:' + V.col + ';width:26px;height:26px;display:block'})
    )
  );
}
function colorDlg(cb) {
  const d = $('#md');
  d.innerHTML = '';
  d.classList.remove('wide');
  const hx = (hh, sl, l) => {
      sl /= 100;
      l /= 100;
      const a = sl * Math.min(l, 1 - l),
        f = n => {
          const k = (n + hh / 30) % 12,
            v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
          return Math.round(255 * v)
            .toString(16)
            .padStart(2, '0');
        };
      return '#' + f(0) + f(8) + f(4);
    },
    cols = ['#ffffff', '#d1d1d6', '#8e8e93', '#48484a', '#000000'];
  [75, 55, 35].forEach(l =>
    [0, 25, 45, 60, 120, 165, 195, 215, 255, 285, 320].forEach(hh => cols.push(hx(hh, l == 55 ? 100 : 85, l)))
  );
  const pick = x => {
      d.close();
      cb(x);
    },
    g = h(
      'div',
      {style: 'display:grid;grid-template-columns:repeat(8,1fr);gap:8px;margin:10px 0'},
      ...cols.map(x =>
        h('button', {
          cls: 'sw',
          style:
            'width:100%;aspect-ratio:1;height:auto;border-radius:12px;background:' +
            x +
            (x.toLowerCase() == V.col.toLowerCase()
              ? ';outline:2px solid var(--pri);outline-offset:2px'
              : ''),
          onclick: () => pick(x)
        })
      )
    );
  d.append(
    h('h3', {}, 'Color'),
    g,
    h(
      'div',
      {cls: 'row'},
      h('span', {cls: 'mut'}, 'Custom'),
      h('input', {
        type: 'color',
        value: /^#[0-9a-f]{6}$/i.test(V.col) ? V.col : '#ff3b30',
        style: 'padding:0;width:56px;height:34px',
        onchange: e => pick(e.target.value)
      })
    )
  );
  if (!d.open) d.showModal();
}
let rec = null;
let IMG = null;
function parseVideo(u) {
  u = String(u || '').trim();
  if (!/^https?:\/\//i.test(u)) return null;
  let x;
  try {
    x = new URL(u);
  } catch (e) {
    return null;
  }
  const host = x.hostname.replace(/^www\./, '').replace(/^m\./, ''),
    p = x.pathname.split('/').filter(Boolean);
  let id = '';
  const ts = v => {
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(v || '');
    return m && (m[1] || m[2] || m[3]) ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  };
  if (host == 'youtu.be') id = p[0];
  else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
    if (p[0] == 'watch') id = x.searchParams.get('v');
    else if (['embed', 'shorts', 'live', 'v'].includes(p[0])) id = p[1];
  }
  if (id && /^[\w-]{6,15}$/.test(id)) {
    const q = new URLSearchParams({rel: '0', playsinline: '1'}),
      t = ts(x.searchParams.get('t') || x.searchParams.get('start'));
    if (t) q.set('start', t);
    if (/^https?:$/.test(location.protocol)) q.set('origin', location.origin);
    return {t: 'yt', id, url: u, embed: 'https://www.youtube.com/embed/' + id + '?' + q};
  }
  if (host == 'vimeo.com' || host == 'player.vimeo.com') {
    const v = p.find(z => /^\d+$/.test(z));
    if (v) return {t: 'vimeo', id: v, url: u, embed: 'https://player.vimeo.com/video/' + v};
  }
  if (/\.(mp4|webm|ogv|mov|m4v)$/i.test(x.pathname)) return {t: 'file', url: u, embed: u};
  return null;
}
function vframe(v) {
  return v.t == 'file'
    ? h('video', {src: v.embed, controls: '', playsinline: ''})
    : h('iframe', {
        src: v.embed,
        title: 'Video',
        allow:
          'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen',
        allowfullscreen: '',
        referrerpolicy: 'strict-origin-when-cross-origin'
      });
}
function vthumb(im) {
  const v = im.vid,
    b = h('div', {cls: 'vth'});
  if (v.t == 'yt') b.style.backgroundImage = 'url(https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg)';
  else b.append(h('span', {}, v.t == 'vimeo' ? 'Vimeo video' : 'Video'));
  b.append(ic('play_arrow', 28));
  return b;
}
/* the one place where images and videos are added: preview, Apply / Cancel */
/* Image panel: shows the images of the card (flip with the numbers below). Pasting or choosing a picture / video link / diagram data
   either replaces the shown item or adds a new one, depending on the Replace / Add button. The window keeps one fixed size. */
function imageDlg(c, o = {}) {
  const d = $('#md');
  if (d.open) return;
  d.innerHTML = '';
  d.classList.add('wide', 'imw');
  const real = i => !!c.imgs[i] && !(c.imgs[i].def && !(c.imgs[i].strokes || []).length),
    fromOutside = !!(o.blob || o.link || o.fb),
    P = {replace: !fromOutside && real(V.ci)},
    ci0 = V.ci;
  let changed = false,
    rt = 0;
  const pv = h('div', {cls: 'ipv fx'}),
    err = h('div', {cls: 'mut', style: 'font-size:12px;min-height:16px;margin:2px 4px'}),
    nums = h('div', {cls: 'inums'}),
    ib = (n, ti, f) => h('button', {type: 'button', cls: 'tb', title: ti, onclick: f}, ic(n, 20)),
    modeBtn = h('button', {type: 'button', cls: 'chip on', style: 'width:112px;padding:8px 0;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none', onclick: () => {
      P.replace = !P.replace;
      paintMode();
    }}),
    copyBtn = ib('content_copy', 'Copy the image to the clipboard (without drawings)', () => copyImg(c)),
    dataBtn = ib('code', 'Copy the diagram data (paste it into another card)', () => {
      const im = c.imgs[V.ci];
      if (im && im.fb) fbCopyData(fbNorm(im.fb));
    }),
    editBtn = ib('edit', 'Edit this fretboard diagram', () => {
      const im = c.imgs[V.ci];
      if (!im || !im.fb) return;
      d.addEventListener('close', () => fbDlg(c, im), {once: true});
      d.close();
    }),
    delBtn = ib('delete', 'Delete this image', async () => {
      if (!c.imgs[V.ci]) return;
      if (!(await ask('Delete this image?'))) return;
      if (!c.imgs[V.ci]) return;
      c.imgs.splice(V.ci, 1);
      V.ci = Math.max(0, V.ci - 1);
      changed = true;
      err.textContent = '';
      refresh();
    });
  const paintMode = () => {
    modeBtn.replaceChildren(ic(P.replace ? 'swap_horiz' : 'add', 18), P.replace ? 'Replace' : 'Add');
    modeBtn.title = P.replace
      ? 'New pictures replace the image shown here (click to add them as new images instead)'
      : 'New pictures are added as new images (click to replace the image shown here instead)';
  };
  const refresh = async () => {
    const my = ++rt,
      im = c.imgs[V.ci],
      shown = real(V.ci);
    nums.replaceChildren(
      ...c.imgs.map((_, i) =>
        h(
          'button',
          {
            type: 'button',
            cls: 'chip' + (i == V.ci ? ' on' : ''),
            style: 'padding:6px 0;min-width:36px;text-align:center',
            onclick: () => {
              V.ci = i;
              err.textContent = '';
              refresh();
            }
          },
          i + 1
        )
      )
    );
    copyBtn.style.opacity = !im || im.vid ? 0.35 : '';
    delBtn.style.opacity = !im ? 0.35 : '';
    dataBtn.style.display = editBtn.style.display = im && im.fb ? '' : 'none';
    pv.replaceChildren();
    if (!im || !shown) {
      pv.append(
        h(
          'div',
          {cls: 'mut', style: 'text-align:center;padding:20px;font-size:13px'},
          'No image yet — paste (Ctrl+V), choose a file, drop it here or enter a video link'
        )
      );
      return;
    }
    if (im.vid) pv.append(vframe(im.vid));
    else {
      const u = await imUrl(im);
      if (my != rt) return;
      pv.append(h('img', {src: u}));
    }
  };
  const place = item => {
    if (!S.cards.includes(c)) {
      d.close();
      return;
    }
    if (P.replace && real(V.ci)) c.imgs[V.ci] = item;
    else {
      c.imgs = c.imgs.filter(im => !(im.def && !(im.strokes || []).length));
      c.imgs.push(item);
      V.ci = c.imgs.length - 1;
    }
    changed = true;
    err.textContent = '';
    refresh();
  };
  const setBlob = async b => {
    if (!b) return;
    try {
      place({id: await mAdd(await shrink(b)), strokes: []});
    } catch (e) {
      err.textContent = 'Could not read this image';
    }
  };
  const setLink = t => {
    const v = parseVideo(t);
    if (!v) {
      err.textContent = 'Unsupported link. Use a YouTube or Vimeo link, or a direct video file (.mp4, .webm).';
      return false;
    }
    place({vid: v, strokes: []});
    return true;
  };
  /* text from the clipboard: a video link or the data of a fretboard diagram */
  const setText = t => {
    t = (t || '').trim();
    const fb = fbParse(t);
    if (fb) {
      place({fb, strokes: []});
      return true;
    }
    if (parseVideo(t)) return setLink(t);
    return false;
  };
  const link = h('input', {
    placeholder: 'Video link (YouTube, Vimeo, .mp4 / .webm)',
    style: 'flex:1;min-width:150px',
    onkeydown: e => {
      if (e.key == 'Enter') {
        e.preventDefault();
        go();
      }
    }
  });
  const go = () => {
    const t = link.value.trim();
    if (t && setText(t)) link.value = '';
    else if (t) err.textContent = 'Unsupported link. Use a YouTube or Vimeo link, or a direct video file (.mp4, .webm).';
  };
  const fi = h('input', {
    type: 'file',
    accept: 'image/*',
    style: 'display:none',
    onchange: e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) setBlob(f);
    }
  });
  const pasteBtn = ib('content_paste', 'Paste an image, a video link or diagram data from the clipboard', async () => {
    try {
      for (const it of await navigator.clipboard.read()) {
        const t = it.types.find(x => x.startsWith('image/'));
        if (t) {
          await setBlob(await it.getType(t));
          return;
        }
        if (it.types.includes('text/plain') && setText(await (await it.getType('text/plain')).text())) return;
      }
      err.textContent = 'No image, video link or diagram data in the clipboard';
    } catch (e) {
      err.textContent = 'Could not read the clipboard — press Ctrl+V here instead';
    }
  });
  d.append(
    h('h3', {}, 'Image'),
    h(
      'div',
      {cls: 'row', style: 'margin:0 0 6px;gap:4px;align-items:center'},
      modeBtn,
      pasteBtn,
      ib('folder_open', 'Choose an image file…', () => fi.click()),
      copyBtn,
      dataBtn,
      editBtn,
      delBtn,
      h('span', {style: 'flex:1;min-width:8px'}),
      link,
      ib('check', 'Add the video link', go),
      fi
    ),
    pv,
    err,
    h('div', {cls: 'row', style: 'flex-wrap:nowrap;align-items:center'}, nums, h('button', {onclick: () => d.close()}, 'Close'))
  );
  d.onclose = () => {
    IMG = null;
    d.classList.remove('wide', 'imw');
    d.onclose = null;
    if ((changed || V.ci != ci0) && S.cards.includes(c) && cur() === c) draw();
  };
  IMG = {setBlob, setLink, setText};
  paintMode();
  refresh();
  d.showModal();
  if (o.blob) setBlob(o.blob);
  else if (o.fb) place({fb: o.fb, strokes: []});
  else if (o.link) setLink(o.link);
}
function toolbar(c) {
  const b = (t, ti, f, cls = '') => h('button', {cls: 'tb ' + cls, title: ti, onclick: f}, t);
  return h(
    'div',
    {id: 'tbar'},
    /* click: show / hide the info panel (a drawer on a phone); hold: card editing panel */
    holdBtn(
      h(
        'button',
        {
          cls: 'tb' + (S.set.lpHide && !matchMedia('(max-width: 800px)').matches ? ' g' : ''),
          title: 'Info panel — click: show / hide · right click / long press: edit the card',
          onclick: e => {
            if (matchMedia('(max-width: 800px)').matches) return setLeft(!V.lp);
            const hid = !S.set.lpHide;
            S.set.lpHide = hid;
            $('#root').classList.toggle('nolp', hid);
            e.currentTarget.classList.toggle('g', hid);
            save();
          }
        },
        ic('menu')
      ),
      () => setDrawer(true)
    ),
    b(ic('image'), 'Images — view, add, replace, copy, delete', () => imageDlg(c)),
    /* click: create a diagram, or edit the open one; hold: always a new diagram */
    holdBtn(
      h(
        'button',
        {
          cls: 'tb',
          title: 'Fretboard diagram — click: create, or edit the open one · right click / long press: add a new one',
          onclick: () => {
            const im = c.imgs[V.ci];
            im && im.fb ? fbDlg(c, im) : fbDlg(c);
          }
        },
        ic('guitar')
      ),
      () => fbDlg(c)
    ),
    /* image view: click switches, hold opens the list */
    (() => {
      const setView = v => {
          if (v) c.view = v;
          else delete c.view;
          save(c.id);
          stage(c);
          $('#car')?.replaceWith(carousel(c));
          vb.replaceChildren(ic(v ? 'view_pages' : 'view_one'));
        },
        vb = h(
          'button',
          {cls: 'tb', title: 'Image view — click: switch · right click / long press: choose', onclick: () => setView(c.view ? '' : 'pages')},
          ic(c.view ? 'view_pages' : 'view_one')
        );
      return holdBtn(vb, () =>
        popMenu(
          vb,
          'Image view',
          [['', 'view_one', 'One at a time'], ['pages', 'view_pages', 'Pages']].map(([v, i, l]) => ({
            label: [ic(i, 20), l],
            on: (c.view || '') == v,
            pick: () => setView(v)
          }))
        )
      );
    })(),
    b(ic('mic'), 'Audio recorder / editor', () => openAudioEditor({})),
    /* zoom (wide screens): drag left / right, mouse wheel, right click resets */
    (() => {
      let sx = 0,
        z0 = 1,
        drag = false;
      return h(
        'button',
        {
          cls: 'tb zm',
          title: 'Zoom — drag left / right or use the mouse wheel; right click resets to 100%',
          style: 'flex-direction:column;gap:1px;touch-action:none;cursor:ew-resize;user-select:none',
          onpointerdown: e => {
            if (e.button !== 0) return;
            drag = true;
            sx = e.clientX;
            z0 = V.zoom;
            e.currentTarget.setPointerCapture(e.pointerId);
          },
          onpointermove: e => {
            if (drag) zoomBy(0, Math.max(0.25, Math.min(5, z0 * Math.pow(1.006, e.clientX - sx))), true);
          },
          onpointerup: () => {
            if (drag) {
              drag = false;
              zoomBy(1);
            }
          },
          onpointercancel: () => (drag = false),
          oncontextmenu: e => {
            e.preventDefault();
            zoomBy(0, 1);
          },
          onwheel: e => {
            e.preventDefault();
            zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
          }
        },
        ic('search', 18),
        h('small', {id: 'zl', style: 'font-size:10px;line-height:1;opacity:.75'}, Math.round(V.zoom * 100) + '%')
      );
    })(),
    b(ic('bar_chart'), 'Card statistics', () => statsModal(c.name || 'Untitled', c, true)),
    b(ic('save'), 'Save', commit),
    b(ic('close'), 'Close card', () => closeCard(), 'd')
  );
}
