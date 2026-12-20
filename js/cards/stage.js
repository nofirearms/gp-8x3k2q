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
  if (n < 2) return h('div', {id: 'car', style: 'display:none'});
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
const BR = {pen: {w: 3, a: 1}, marker: {w: 8, a: 1}, hl: {w: 18, a: 0.35}};
function zoomBy(f, abs) {
  V.zoom = abs || Math.max(0.25, Math.min(5, V.zoom * f));
  const c0 = cur();
  if (c0) {
    c0.zoom = V.zoom;
    save();
  }
  const img = $('#stage img');
  if (img) {
    img.style.maxWidth = img.style.maxHeight = V.zoom == 1 ? '' : 'none';
    img.style.width = V.zoom == 1 ? '' : Math.round((V.fitW || img.clientWidth) * V.zoom) + 'px';
  }
  const l = $('#zl');
  if (l) l.textContent = Math.round(V.zoom * 100) + '%';
}
function stage(c) {
  const st = $('#stage');
  st.innerHTML = '';
  const im = c.imgs[V.ci];
  if (!im) {
    st.append(
      h('p', {cls: 'mut', style: 'margin:auto'}, 'No image — paste (Ctrl+V) or use the image button')
    );
    return;
  }
  if (im.vid) {
    st.onwheel = null;
    st.append(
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
    cv = h('canvas', {cls: 'on'});
  let cu = null;
  if (V.zoom != 1 && V.fitW) {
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
    x.lineCap = x.lineJoin = 'round';
    im.strokes.forEach(s => {
      x.globalAlpha = s.a || 1;
      x.strokeStyle = s.c;
      x.lineWidth = ((s.w || 3) * cv.width) / 700;
      x.beginPath();
      s.p.forEach((q, j) =>
        j ? x.lineTo(q[0] * cv.width, q[1] * cv.height) : x.moveTo(q[0] * cv.width, q[1] * cv.height)
      );
      x.stroke();
    });
    if (V.sel && V.tool == 'select') {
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
    fit();
    paint();
  };
  new ResizeObserver(paint).observe(img);
  if (im.fb) img.ondblclick = () => fbDlg(c, im);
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
    im.strokes = im.strokes.filter(
      s => !s.p.some(q => Math.hypot(q[0] * r.width - x, q[1] * r.height - y) < 14)
    );
  };
  cv.oncontextmenu = e => e.preventDefault();
  let pin = false,
    pn = 0,
    pd = 0;
  const abort = () => {
    if (cu) {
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
      pn++;
      if (pn == 2) {
        abort();
        pin = true;
      }
    },
    true
  );
  L(
    'pu',
    'pointerup',
    () => {
      pn = Math.max(0, pn - 1);
      if (!pn) pin = false;
    },
    true
  );
  L(
    'pc',
    'pointercancel',
    () => {
      pn = Math.max(0, pn - 1);
      if (!pn) pin = false;
    },
    true
  );
  L(
    'tstart',
    'touchstart',
    e => {
      if (e.touches.length == 2) {
        abort();
        pin = true;
        pd = dist(e.touches);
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
      if (!pd) {
        pd = d;
        return;
      }
      const f = d / pd;
      if (Math.abs(f - 1) < 0.01) return;
      pd = d;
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
    if (pin || !V.tool) return;
    cv.setPointerCapture(e.pointerId);
    if (e.button == 2 || V.tool == 'eraser') {
      cu = {er: 1};
      erase(e);
    } else if (V.tool == 'select') {
      const [x, y, r] = pos(e);
      V.sel = {x0: x / r.width, y0: y / r.height, x1: x / r.width, y1: y / r.height};
      cu = {sel: 1};
    } else {
      const b = BR[V.tool];
      cu = {c: V.col, w: b.w, a: b.a, p: []};
      im.strokes.push(cu);
      add(e);
    }
    paint();
  };
  cv.onpointermove = e => {
    if (pin || !cu) return;
    if (cu.sel) {
      const [x, y, r] = pos(e);
      V.sel.x1 = Math.max(0, Math.min(1, x / r.width));
      V.sel.y1 = Math.max(0, Math.min(1, y / r.height));
    } else cu.er ? erase(e) : add(e);
    paint();
  };
  cv.onpointerup = () => {
    if (cu && cu.sel) {
      const q = V.sel;
      if (Math.abs(q.x1 - q.x0) < 0.01 || Math.abs(q.y1 - q.y0) < 0.01) V.sel = null;
      paint();
      $('#dp').replaceWith(dpanel());
    }
    cu = null;
  };
  st.onwheel = e => {
    if (e.ctrlKey) {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    }
  };
  st.append(h('div', {cls: 'iw'}, img, cv));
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
  const strokes = im.strokes
    .filter(s => s.p.some(p => p[0] >= x0 && p[0] <= x0 + w && p[1] >= y0 && p[1] <= y0 + hh))
    .map(s => ({...s, w: (s.w || 3) / w, p: s.p.map(p => [(p[0] - x0) / w, (p[1] - y0) / hh])}));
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
  const cv = $('#stage canvas');
  if (cv) {
    cv.classList.toggle('on', !!V.tool);
    cv.style.cursor = V.tool == 'select' ? 'crosshair' : V.tool == 'eraser' ? 'cell' : PEN;
  }
};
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
        if (V.tool == 'eraser' || !V.tool) V.tool = 'pen';
        curUpd();
        $('#dp').replaceWith(dpanel());
      }
    })
  );
  const im = () => c.imgs[V.ci];
  return h(
    'div',
    {id: 'dp'},
    t('edit', 'pen', 'Pen'),
    t('brush', 'marker', 'Marker'),
    t('highlight', 'hl', 'Highlighter'),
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
            if (V.tool == 'eraser' || !V.tool) V.tool = 'pen';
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
function imageDlg(c, o = {}) {
  const d = $('#md');
  if (d.open) return;
  d.innerHTML = '';
  d.classList.add('wide');
  const cu = c.imgs[V.ci],
    hasCur = !!cu && !(cu.def && !(cu.strokes || []).length),
    P = {blob: null, vid: null, url: '', mode: hasCur ? 'replace' : 'add'};
  const pv = h('div', {cls: 'ipv'}),
    err = h('div', {cls: 'mut', style: 'font-size:12px;min-height:16px'}),
    ok = h('button', {cls: 'g', disabled: '', onclick: () => apply()}, ic('check', 18), 'Apply');
  const clearUrl = () => {
    if (P.url) {
      URL.revokeObjectURL(P.url);
      P.url = '';
    }
  };
  const show = () => {
    pv.replaceChildren();
    if (P.blob) pv.append(h('img', {src: P.url}));
    else if (P.vid) pv.append(vframe(P.vid));
    else
      pv.append(
        h(
          'div',
          {cls: 'mut', style: 'text-align:center;padding:30px 10px'},
          'Press Ctrl+V to paste an image, drop a file here, choose a file or enter a video link'
        )
      );
    if (P.blob || P.vid) ok.removeAttribute('disabled');
    else ok.setAttribute('disabled', '');
  };
  const setBlob = b => {
    if (!b) return;
    clearUrl();
    P.blob = b;
    P.vid = null;
    P.url = URL.createObjectURL(b);
    link.value = '';
    err.textContent = '';
    show();
  };
  const setLink = t => {
    const v = parseVideo(t);
    if (!v) {
      err.textContent =
        'Unsupported link. Use a YouTube or Vimeo link, or a direct video file (.mp4, .webm).';
      return false;
    }
    clearUrl();
    P.vid = v;
    P.blob = null;
    err.textContent = '';
    show();
    return true;
  };
  const link = h('input', {
    placeholder: 'Video link: YouTube, Vimeo or a direct .mp4 / .webm',
    style: 'flex:1;min-width:0',
    oninput: () => {
      const t = link.value.trim();
      if (t && parseVideo(t)) setLink(t);
    },
    onchange: () => {
      const t = link.value.trim();
      if (t && !parseVideo(t)) setLink(t);
    },
    onkeydown: e => {
      if (e.key == 'Enter') {
        e.preventDefault();
        const t = link.value.trim();
        if (t && !P.vid) setLink(t);
        else if (P.vid || P.blob) apply();
      }
    }
  });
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
  const pasteBtn = h(
    'button',
    {
      title: 'Paste an image or a video link from the clipboard',
      onclick: async () => {
        try {
          for (const it of await navigator.clipboard.read()) {
            const t = it.types.find(x => x.startsWith('image/'));
            if (t) {
              setBlob(await it.getType(t));
              return;
            }
            if (it.types.includes('text/plain')) {
              const tx = (await (await it.getType('text/plain')).text()).trim();
              if (parseVideo(tx)) {
                link.value = tx;
                setLink(tx);
                return;
              }
            }
          }
          err.textContent = 'No image or video link in the clipboard';
        } catch (e) {
          err.textContent = 'Could not read the clipboard — press Ctrl+V here instead';
        }
      }
    },
    ic('content_paste', 18),
    'Paste'
  );
  const mb = (m, l) => {
    const b = h(
      'button',
      {
        cls: 'chip' + (P.mode == m ? ' on' : ''),
        onclick: () => {
          P.mode = m;
          [...b.parentNode.children].forEach(x => x.classList.toggle('on', x === b));
        }
      },
      l
    );
    return b;
  };
  async function apply() {
    if (!(P.blob || P.vid)) return;
    ok.setAttribute('disabled', '');
    let item;
    if (P.vid) item = {vid: P.vid, strokes: []};
    else {
      try {
        item = {id: await mAdd(await shrink(P.blob)), strokes: []};
      } catch (e) {
        err.textContent = 'Could not read this image';
        ok.removeAttribute('disabled');
        return;
      }
    }
    if (!S.cards.includes(c)) {
      d.close();
      return;
    }
    if (P.mode == 'replace' && c.imgs[V.ci]) c.imgs[V.ci] = item;
    else {
      c.imgs = c.imgs.filter(im => !(im.def && !(im.strokes || []).length));
      c.imgs.push(item);
      V.ci = c.imgs.length - 1;
    }
    d.close();
    draw();
  }
  d.append(
    ...[
      h('h3', {}, 'Image'),
      hasCur
        ? h(
            'div',
            {cls: 'row', style: 'margin:0 0 6px'},
            mb('replace', 'Replace current image'),
            mb('add', 'Add as new image')
          )
        : null,
      h(
        'div',
        {cls: 'row', style: 'margin:0 0 6px'},
        pasteBtn,
        h('button', {onclick: () => fi.click()}, ic('image', 18), 'Choose file…'),
        fi
      ),
      h('div', {cls: 'row', style: 'margin:0 0 6px;flex-wrap:nowrap'}, ic('link', 18), link),
      pv,
      err,
      h('div', {cls: 'row'}, ok, h('button', {onclick: () => d.close()}, 'Cancel'))
    ].filter(Boolean)
  );
  d.onclose = () => {
    IMG = null;
    clearUrl();
    d.classList.remove('wide');
    d.onclose = null;
  };
  IMG = {setBlob, setLink};
  show();
  d.showModal();
  if (o.blob) setBlob(o.blob);
  else if (o.link) {
    link.value = o.link;
    setLink(o.link);
  }
}
function toolbar(c) {
  const b = (t, ti, f, cls = '') => h('button', {cls: 'tb ' + cls, title: ti, onclick: f}, t);
  return h(
    'div',
    {id: 'tbar'},
    b(ic('menu'), 'Training panel', () => setLeft(!V.lp), 'lpb'),
    b(ic('tune'), 'Card settings', () => setDrawer(true)),
    b(ic('image'), 'Add or replace image — paste, file or video link', () => imageDlg(c)),
    (() => {
      /* click: create a diagram, or edit the current one if it is a diagram; hold: always a new diagram */
      let t = 0,
        long = false;
      const stop = () => clearTimeout(t);
      return h(
        'button',
        {
          cls: 'tb',
          title: 'Fretboard diagram — click: create, or edit the open one · hold: add a new one',
          style: 'touch-action:manipulation;-webkit-touch-callout:none;user-select:none',
          onpointerdown: () => {
            long = false;
            stop();
            t = setTimeout(() => {
              long = true;
              fbDlg(c);
            }, 500);
          },
          onpointerup: stop,
          onpointerleave: stop,
          onpointercancel: stop,
          oncontextmenu: e => e.preventDefault(),
          onclick: () => {
            if (long) {
              long = false;
              return;
            }
            const im = c.imgs[V.ci];
            im && im.fb ? fbDlg(c, im) : fbDlg(c);
          }
        },
        ic('fretboard')
      );
    })(),
    b(ic('content_copy'), 'Copy image to the clipboard (without drawings)', () => copyImg(c)),
    b(
      ic('delete'),
      'Remove image',
      async () => {
        if (!c.imgs[V.ci]) return;
        if (!(await ask('Delete this image?'))) return;
        if (!c.imgs[V.ci]) return;
        c.imgs.splice(V.ci, 1);
        V.ci = Math.max(0, V.ci - 1);
        draw();
      },
      'd'
    ),
    b(ic('zoom_out'), 'Zoom out', () => zoomBy(1 / 1.25), 'zm'),
    h(
      'button',
      {
        cls: 'tb zm',
        id: 'zl',
        style: 'width:auto;font-size:12px;padding:0 4px',
        title: 'Reset zoom',
        onclick: () => zoomBy(0, 1)
      },
      Math.round(V.zoom * 100) + '%'
    ),
    b(ic('zoom_in'), 'Zoom in', () => zoomBy(1.25), 'zm'),

    b(ic('mic'), 'Audio recorder / editor', () => openAudioEditor({})),
    b(ic('bar_chart'), 'Card statistics', () => statsModal(c.name || 'Untitled', c, true)),
    b(ic('save'), 'Save', commit),
    b(ic('close'), 'Close card', () => closeCard(), 'd')
  );
}
