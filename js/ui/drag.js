/* ui/drag.js — Drag-to-reorder (folders, cards, training parts) and drag-number inputs */

/* drag to reorder */
let dragEnd = 0,
  lpAt = 0;
const REVEAL = new Set(),
  revF = fid => {
    let g = FMAP().get(fid),
      n = 0;
    while (g && n++ < 50) {
      g = FMAP().get(g.p);
      if (g && REVEAL.has(g.id)) return true;
    }
    return false;
  };
function dragSort(grip, row, o) {
  let sx,
    sy,
    pid,
    timer,
    on = false,
    tg = null,
    aft = false,
    inn = false,
    moved = false,
    tch = false;
  const clear = () => o.items().forEach(x => x.el.classList.remove('dropa', 'dropb', 'dropin')),
    block = e => e.preventDefault();
  const begin = () => {
    on = true;
    row.classList.add('dragging');
    document.body.classList.add('drg');
    document.addEventListener('touchmove', block, {passive: false});
    try {
      grip.setPointerCapture(pid);
    } catch (e) {}
  };
  const end = () => {
    clearTimeout(timer);
    document.removeEventListener('touchmove', block);
    grip.removeEventListener('pointermove', mv);
    grip.removeEventListener('pointerup', up);
    grip.removeEventListener('pointercancel', up);
    row.classList.remove('dragging');
    document.body.classList.remove('drg');
    clear();
  };
  const mv = e => {
    if (!on) {
      const d = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (e.pointerType == 'mouse') {
        if (d > 6) begin();
      } else if (d > 10) {
        end();
        return;
      }
      if (!on) return;
    }
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 12) moved = true;
    e.preventDefault();
    clear();
    const el = document.elementFromPoint(e.clientX, e.clientY),
      it = el && o.items().find(x => x.el.contains(el));
    tg = null;
    inn = false;
    if (it && it.el !== row) {
      const r = it.el.getBoundingClientRect(),
        yy = (e.clientY - r.top) / r.height;
      inn = !!o.into && yy > 0.3 && yy < 0.7;
      aft = yy > 0.5;
      it.el.classList.add(inn ? 'dropin' : aft ? 'dropa' : 'dropb');
      tg = it;
    }
  };
  const up = () => {
    const was = on,
      t = tg,
      a = aft,
      i = inn;
    end();
    on = false;
    tg = null;
    if (was) {
      dragEnd = Date.now();
      if (t) o.drop(o.key, t.key, a, i);
      else if (!moved && tch && o.press && Date.now() - lpAt > 800) o.press(sx, sy);
    }
  };
  grip.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('button,input,.num,select,textarea')) return;
    sx = e.clientX;
    sy = e.clientY;
    pid = e.pointerId;
    on = false;
    tg = null;
    moved = false;
    tch = e.pointerType != 'mouse';
    if (e.pointerType != 'mouse') timer = setTimeout(begin, o.hold ?? 350);
    grip.addEventListener('pointermove', mv);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });
}
function dragCard(tile, getIds, drop, press) {
  let sx,
    sy,
    pid,
    timer,
    on = false,
    tg = null,
    moved = false,
    tch = false;
  const rows = () => [...document.querySelectorAll('#tree .fi')].filter(x => x._fid),
    clear = () => rows().forEach(x => x.classList.remove('dropin')),
    block = e => e.preventDefault();
  const begin = () => {
    on = true;
    tile.classList.add('dragging');
    document.body.classList.add('drg');
    document.addEventListener('touchmove', block, {passive: false});
    try {
      tile.setPointerCapture(pid);
    } catch (e) {}
  };
  const end = () => {
    clearTimeout(timer);
    document.removeEventListener('touchmove', block);
    tile.removeEventListener('pointermove', mv);
    tile.removeEventListener('pointerup', up);
    tile.removeEventListener('pointercancel', up);
    tile.classList.remove('dragging');
    document.body.classList.remove('drg');
    clear();
  };
  const mv = e => {
    if (!on) {
      const d = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (e.pointerType == 'mouse') {
        if (d > 6) begin();
      } else if (d > 10) {
        end();
        return;
      }
      if (!on) return;
    }
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 12) moved = true;
    e.preventDefault();
    clear();
    const el = document.elementFromPoint(e.clientX, e.clientY),
      t = el && rows().find(x => x.contains(el));
    tg = t || null;
    if (t) t.classList.add('dropin');
  };
  const up = () => {
    const was = on,
      t = tg;
    end();
    on = false;
    tg = null;
    if (was) {
      dragEnd = Date.now();
      if (t) drop(getIds(), t._fid);
      else if (!moved && tch && press && Date.now() - lpAt > 800) press(sx, sy);
    }
  };
  tile.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('button,input,.num,select,textarea,.tag')) return;
    sx = e.clientX;
    sy = e.clientY;
    pid = e.pointerId;
    on = false;
    tg = null;
    moved = false;
    tch = e.pointerType != 'mouse';
    if (e.pointerType != 'mouse') timer = setTimeout(begin, 350);
    tile.addEventListener('pointermove', mv);
    tile.addEventListener('pointerup', up);
    tile.addEventListener('pointercancel', up);
  });
}
function dropCards(ids, fid) {
  const f = S.folders.find(x => x.id == fid);
  if (!f) return;
  bulkSet(ids, c => {
    c.folder = fid;
    c.deck = f.deck;
  });
  archDue(S.cards.filter(c => ids.includes(c.id)));
  checked.clear();
  save(...ids);
  toast('Moved ' + ids.length + ' card(s) to “' + f.name + '”');
  draw();
}
function moveFolder(fromId, toId, after, into) {
  const f = S.folders.find(x => x.id == fromId),
    t = S.folders.find(x => x.id == toId);
  if (!f || !t || f === t || f.trash || t.trash || sub(f.id).includes(t.id)) return;
  if (into) {
    S.folders = S.folders.filter(x => x !== f);
    f.p = t.id;
    f.deck = t.deck;
    S.folders.push(f);
    t.collapsed = false;
    archDue(S.cards.filter(c => sub(f.id).includes(c.folder)));
    save();
    draw();
    return;
  }
  S.folders = S.folders.filter(x => x !== f);
  f.p = t.p || null;
  const j = S.folders.indexOf(t);
  S.folders.splice(after ? j + 1 : j, 0, f);
  archDue(S.cards.filter(c => sub(f.id).includes(c.folder)));
  save();
  draw();
}
function moveParts(c, from, to, after) {
  const run = c.parts[R.pi],
    [m] = c.parts.splice(from, 1);
  let j = to > from ? to - 1 : to;
  if (after) j++;
  c.parts.splice(j, 0, m);
  if (R.pi >= 0) R.pi = c.parts.indexOf(run);
  save();
  draw();
}
const pgrip = (c, i, row) => {
  const g = h('div', {cls: 'pgrip', title: 'Drag to reorder'}, ic('drag_indicator', 16));
  row.prepend(g);
  dragSort(g, row, {
    key: i,
    hold: 0,
    items: () => [...document.querySelectorAll('#pl .pr')].map((el, k) => ({el, key: k})),
    drop: (a, b, x) => moveParts(c, a, b, x)
  });
  return row;
};
/* audio list of a card: backing tracks always come first, the order inside each group is set by the user */
const isBt = a => a.kind == 'bt';
function sortAuds(c) {
  const l = c.auds || [];
  if (l.some((a, i) => i && isBt(a) && !isBt(l[i - 1])))
    bulkSet([c.id], x => (x.auds = [...x.auds].sort((a, b) => isBt(b) - isBt(a))));
}
function moveAud(c, from, to, after) {
  bulkSet([c.id], x => {
    const l = [...x.auds];
    l.splice(l.indexOf(from), 1);
    l.splice(l.indexOf(to) + (after ? 1 : 0), 0, from);
    x.auds = l;
  });
  save(c.id);
  draw();
}
const agrip = (c, a, row) => {
  row._au = a;
  if (c.auds.filter(x => isBt(x) == isBt(a)).length < 2) return row;
  const g = h(
    'div',
    {cls: 'pgrip', title: 'Drag to reorder', onclick: e => e.stopPropagation()},
    ic('drag_indicator', 16)
  );
  row.classList.add('sortable');
  row.prepend(g);
  dragSort(g, row, {
    key: a,
    hold: 0,
    items: () =>
      [...row.parentNode.children]
        .filter(el => el._au && isBt(el._au) == isBt(a))
        .map(el => ({el, key: el._au})),
    drop: (from, to, after) => moveAud(c, from, to, after)
  });
  return row;
};
/* modal number entry for drag-numbers: Enter saves and closes, Esc cancels */
function numDlg({title, value, min, max, ok}) {
  if (document.querySelector('dialog.numdlg')) return;
  const i = h('input', {
      type: 'number',
      inputmode: 'numeric',
      value,
      style: 'width:100%;font-size:22px;text-align:center'
    }),
    done = () => {
      const v = i.value.trim();
      d.close();
      if (v !== '' && isFinite(+v)) ok(Math.max(min, Math.min(max, Math.round(+v))));
    },
    d = h(
      'dialog',
      {cls: 'numdlg', style: 'width:min(300px,90vw)'},
      h('h3', {}, title),
      i,
      h('div', {cls: 'mut', style: 'font-size:12px;margin:6px 4px 0'}, min + ' – ' + max),
      h(
        'div',
        {cls: 'row', style: 'justify-content:flex-end;margin-bottom:0'},
        h('button', {onclick: () => d.close()}, 'Cancel'),
        h('button', {cls: 'g', onclick: done}, 'OK')
      )
    );
  i.onkeydown = k => {
    if (k.key == 'Enter') {
      k.preventDefault();
      k.stopPropagation();
      done();
    }
  };
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
  i.focus();
  i.select();
}
/* drag-number */
function scr(v, o = {}) {
  const mn = o.min ?? 0,
    mx = o.max ?? 9999,
    st = o.step || 1,
    fm = o.fmt || (x => x);
  let val = v,
    y0 = null,
    v0 = 0,
    mv = false;
  const e = h('span', {cls: 'num', title: 'Drag up/down, scroll the wheel, or click to type a number'}, fm(val));
  e.setv = x => {
    val = x;
    e.textContent = fm(x);
  };
  const set = n => {
      val = n;
      e.textContent = fm(n);
      o.on && o.on(n);
      o.done && o.done();
    },
    /* click without dragging, right click or long press */
    edit = () => {
      if (o.cyc) set((val + 1) % o.cyc);
      else numDlg({title: o.label || 'Value', value: val, min: mn, max: mx, ok: set});
    };
  e.oncontextmenu = ev => {
    ev.preventDefault();
    ev.stopPropagation();
    if (mv && y0 != null) return;
    y0 = null;
    if (o.menu) o.menu(e);
    else edit();
  };
  e.onpointerdown = ev => {
    if (ev.button > 0) return;
    ev.preventDefault();
    e.setPointerCapture(ev.pointerId);
    y0 = ev.clientY;
    v0 = val;
    mv = false;
  };
  e.onpointermove = ev => {
    if (y0 == null) return;
    const dy = y0 - ev.clientY;
    if (Math.abs(dy) > 3 && !mv) {
      mv = true;
      document.body.classList.add('nsr');
    }
    if (!mv) return;
    let n = v0 + Math.trunc(dy / (o.px || 28)) * st;
    if (o.snap) n = Math.round(n / st) * st;
    n = Math.max(mn, Math.min(mx, n));
    if (n != val) {
      val = n;
      e.textContent = fm(n);
      o.on && o.on(n);
    }
  };
  e.onpointerup = () => {
    document.body.classList.remove('nsr');
    if (y0 == null) return;
    y0 = null;
    if (mv) {
      o.done && o.done();
      return;
    }
    edit();
  };
  e.addEventListener(
    'wheel',
    ev => {
      ev.preventDefault();
      let n = val + (ev.deltaY < 0 ? 1 : -1) * (o.wheel || st);
      if (o.snap) n = Math.round(n / st) * st;
      n = Math.max(mn, Math.min(mx, n));
      if (n != val) {
        val = n;
        e.textContent = fm(n);
        o.on && o.on(n);
        clearTimeout(e._wt);
        e._wt = setTimeout(() => {
          o.done && o.done();
        }, 400);
      }
    },
    {passive: false}
  );
  return e;
}
