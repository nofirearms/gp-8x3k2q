/* cards/tabs.js — Open-card tabs, creating, duplicating and closing cards */

/* tabs */
function closePv() {
  $('#pv').classList.remove('open');
  $('#psc').classList.remove('open');
}
function switchTo(id, noplay) {
  V.lp = false;
  closePv();
  leave();
  V.cur = id;
  V.ci = 0;
  V.zoom = (cur() || {}).zoom || 1;
  V.sel = null;
  V.drawer = false;
  RS[id] = {pi: -1, run: false};
  const c = cur();
  if (c) {
    c.time = 0;
    c.parts.forEach(p => (p.el = 0));
    M.bpm = (c.parts[0] && c.parts[0].bpm) || c.tempo || 120;
    M.sub = c.sub || 1;
  }
  tabs();
  draw();
  if (c && !noplay && c.parts.length) {
    const go = () => playPart(0),
      fm = ((FMAP().get(c.folder) || {}).message || '').trim(),
      cm = (c.message || '').trim(),
      step2 = () => (cm ? alertBox(cm, go) : go());
    fm ? alertBox(fm, step2) : step2();
  }
}
function showTab(id) {
  V.lp = false;
  closePv();
  if (V.cur == id) {
    draw();
    return;
  }
  leave();
  V.cur = id;
  V.ci = 0;
  V.zoom = (cur() || {}).zoom || 1;
  V.sel = null;
  V.drawer = false;
  enter();
  tabs();
  draw();
}
function commit() {
  const c = cur();
  V.snap[c.id] = snapOf(c);
  if (V.newIds.has(c.id) && !isInfoCard(c)) statAdd(c, 0, 0, 1);
  V.newIds.delete(c.id);
  trashFlag(c);
  toast('Saved');
  closeTab();
}
async function closeCard(id = V.cur) {
  if (dirty(id) && !(await ask('Discard unsaved changes?'))) return;
  if (V.newIds.has(id)) S.cards = S.cards.filter(c => c.id != id);
  else if (dirty(id)) revert(id);
  closeTab(id);
}
function tabs() {
  const t = $('#top');
  t.innerHTML = '';
  t.append(h('button', {cls: 'chip' + (V.cur ? '' : ' on'), onclick: lib}, ic('menu', 18), 'Library'));
  V.tabs.forEach(id => {
    const c = S.cards.find(x => x.id == id);
    if (c)
      t.append(
        h(
          'button',
          {cls: 'chip' + (id == V.cur ? ' on' : ''), 'data-tid': id, onclick: () => showTab(id)},
          h('span', {cls: 'tnm'}, h('span', {}, c.name || 'Untitled'), h('small', {cls: 'ttm', style: 'display:none'})),
          h(
            'span',
            {
              cls: 'tx',
              title: 'Close card',
              onclick: e => {
                e.stopPropagation();
                closeCard(id);
              }
            },
            ic('close', 14)
          )
        )
      );
  });
  t.append(
    h('span', {style: 'flex:1'}),
    h(
      'button',
      {cls: 'ib', id: 'pz', title: 'Pause all timers', style: 'display:none', onclick: pauseAll},
      ic('pause', 18)
    ),
    h(
      'button',
      {
        cls: 'ib' + (libOn() ? ' g' : ''),
        id: 'libB',
        title: 'Audio library (shared by the whole deck)',
        onclick: audioLibDlg
      },
      ic('library_music', 20)
    ),
    btTopBtn(),
    holdBtn(
      h('button', {cls: 'ib', title: 'History — cards practiced today · right click / long press: all decks', onclick: () => ((hDay = 0), (hAll = false), historyModal())}, ic('history', 20)),
      () => ((hDay = 0), (hAll = true), historyModal())
    ),
    holdBtn(h('button', {cls: 'ib', title: 'Statistics · right click / long press: all decks', onclick: statsDeck}, ic('bar_chart', 20)), statsAll),
    holdBtn(
    h(
      'button',
      {
        cls: 'ib',
        id: 'sy',
        title: 'OneDrive sync (hold: sync log)',
        style: 'display:none',
        onclick: syClick
      },
      ic('cloud', 20)
    ),
      syLogDlg
    ),
    h('button', {cls: 'ib', title: 'Settings', onclick: settings}, ic('settings', 20))
  );
  pzUpd();
  syUi();
  tabTimes();
}
/* a card that is open as a training but is not the visible one shows its training time under its name */
function tabTimes() {
  V.tabs.forEach(id => {
    const el = $('#top [data-tid="' + id + '"] .ttm'),
      c = S.cards.find(x => x.id == id);
    if (!el || !c) return;
    const on = id != V.cur && V.mode[id] != 'edit';
    el.style.display = on ? '' : 'none';
    if (on) el.textContent = hms(c.time || 0);
  });
}
function closeTab(id = V.cur) {
  btStopCard();
  if (V.trashAfter) V.trashAfter.delete(id);
  const was = id == V.cur;
  if (was) stopRun();
  else if (RS[id]) RS[id].run = false;
  delete RS[id];
  delete V.snap[id];
  delete V.mode[id];
  V.newIds.delete(id);
  V.tabs = V.tabs.filter(x => x != id);
  if (was) {
    V.cur = V.tabs.at(-1) || null;
    V.zoom = (cur() || {}).zoom || 1;
    V.sel = null;
    V.drawer = false;
  }
  save(id);
  if (was) enter();
  tabs();
  draw();
}
function defImgBlob() {
  const c = document.createElement('canvas');
  c.width = 1000;
  c.height = 520;
  const x = c.getContext('2d');
  x.fillStyle = '#1c2024';
  x.fillRect(0, 0, 1000, 520);
  const L = 50,
    Rr = 960,
    T = 70,
    B = 450,
    nf = 15,
    fx = f => L + (f * (Rr - L)) / nf;
  x.strokeStyle = '#6b747d';
  for (let i = 0; i < 6; i++) {
    const y = T + (i * (B - T)) / 5;
    x.lineWidth = 1 + i * 0.45;
    x.beginPath();
    x.moveTo(L, y);
    x.lineTo(Rr, y);
    x.stroke();
  }
  for (let f = 0; f <= nf; f++) {
    x.lineWidth = f ? 2 : 6;
    x.beginPath();
    x.moveTo(fx(f), T);
    x.lineTo(fx(f), B);
    x.stroke();
  }
  x.fillStyle = '#39424a';
  [3, 5, 7, 9, 15].forEach(f => {
    x.beginPath();
    x.arc((fx(f - 1) + fx(f)) / 2, (T + B) / 2, 11, 0, 7);
    x.fill();
  });
  [0.3, 0.7].forEach(k => {
    x.beginPath();
    x.arc((fx(11) + fx(12)) / 2, T + (B - T) * k, 11, 0, 7);
    x.fill();
  });
  x.fillStyle = '#8b929a';
  x.font = '16px sans-serif';
  x.textAlign = 'center';
  for (let f = 1; f <= nf; f++) x.fillText(f, (fx(f - 1) + fx(f)) / 2, B + 34);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function newCard(o = {}) {
  if (o instanceof Event) o = {};
  const fo0 = S.folders.find(f => f.id == (o.folder !== undefined ? o.folder : selF));
  const c = Object.assign(
    {
      id: uid(),
      name: (fo0 && fo0.cardName) || '',
      tags: [
        ...((fo0 && fo0.cardTags) ||
          (fo0 && fo0.cardTag
            ? fo0.cardTag
                .split(',')
                .map(x => x.trim())
                .filter(Boolean)
            : []))
      ],
      folder: (FMAP().get(selF) || {}).trash ? null : selF,
      deck: S.deck,
      tempo: 120,
      sub: 1,
      roots: [],
      scales: [],
      modes: [],
      rootsC: [],
      scalesC: [],
      modesC: {},
      rootSel: '',
      scaleSel: '',
      modeSel: '',
      degrees: [],
      strings: [],
      strokes: [],
      state: 'Active',
      algo: (fo0 && fo0.algo) || 'fibonacci',
      freq: fo0 && fo0.startFreq != null ? fo0.startFreq : 2,
      score: 0,
      comment: '',
      message: '',
      imgs: o.imgs || [{id: await mAdd(await defImgBlob()), strokes: [], def: true}],
      auds: [],
      parts: (() => {
        const pr = fo0 && S.presets.find(x => x.id == fo0.preset);
        return pr ? pr.parts.map(p => ({...p, el: 0, bpm: p.bpm || 120})) : [];
      })(),
      due: today(),
      count: 0,
      last: null,
      created: Date.now(),
      time: 0,
      total: 0,
      hist: {}
    },
    o
  );
  S.cards.push(c);
  V.tabs.push(c.id);
  V.mode[c.id] = 'edit';
  V.newIds.add(c.id);
  V.snap[c.id] = snapOf(c);
  switchTo(c.id, true);
}
function dupCard(id) {
  const s0 = S.cards.find(c => c.id == id);
  if (!s0) return;
  const c = JSON.parse(JSON.stringify(s0));
  Object.assign(c, {
    id: uid(),
    name: (s0.name || 'Untitled') + ' (copy)',
    created: Date.now(),
    due: today(),
    count: 0,
    last: null,
    time: 0,
    total: 0,
    hist: {}
  });
  {
    const fo = S.folders.find(f => f.id == c.folder);
    c.algo = (fo && fo.algo) || 'fibonacci';
    c.freq = fo && fo.startFreq != null ? fo.startFreq : 2;
  }
  c.parts.forEach(p => (p.el = 0));
  S.cards.push(c);
  if (!isInfoCard(c)) statAdd(c, 0, 0, 1);
  save();
  toast('Card duplicated');
  if (!V.cur) draw();
}
