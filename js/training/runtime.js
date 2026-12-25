/* training/runtime.js — Training runtime: parts, timers, pause, statistics counters, finishing a card */

/* training runtime */
/* the backing track chosen for a part; a deleted track means the metronome again */
const partTrack = (c, p) => (p.bt && (c.auds || []).find(a => a.kind == 'bt' && a.id === p.bt)) || null;
/* stops the backing track that a part has started */
function partQuiet() {
  if (V.partBt && BT.playing() && BT.key() === V.partBt) BT.stop();
  V.partBt = null;
}
/* starts what the running part asks for: its backing track (at the tempo of the part), the metronome or silence */
function partSound(c, p) {
  const a = p.met ? partTrack(c, p) : null;
  if (a) {
    metStop();
    MINI && MINI.mp && MINI.mp.stop();
    V.partBt = a.id;
    if (BT.playing() && BT.key() === a.id) BT.live({bpm: M.bpm});
    else BT.start({...btCfg(c, a), bpm: M.bpm}, a.id);
    return;
  }
  partQuiet();
  if (p.met) {
    if (btOwn()) BT.stop();
    if (!mt) metStart(M.bpm);
  } else metStop();
}
function playPart(i) {
  const c = cur(),
    p = c && c.parts[i];
  if (!p) return;
  p.el = 0;
  R.pi = i;
  R.run = true;
  M.bpm = p.bpm || c.tempo;
  V.paused = null;
  rs(V.cur).over = false;
  partSound(c, p);
  paintPanel();
  upd();
}
function paintPanel() {
  const t = $('#tv'),
    r = $('#ts');
  if (t && t.setv) t.setv(M.bpm);
  if (r) r.value = M.bpm;
}
function setM(v) {
  M.bpm = Math.max(30, Math.min(300, Math.round(v)));
  paintPanel();
}
function setBpm(c, p, v) {
  v = Math.max(30, Math.min(300, Math.round(v)));
  const group = p.link ? c.parts.filter(q => q.link) : [p];
  group.forEach(q => {
    q.bpm = v;
    const e = $('#pt' + c.parts.indexOf(q));
    if (e && e.setv) e.setv(v);
  });
  const rp = c.parts[R.pi];
  if (R.run && rp && rp.met && group.includes(rp)) {
    M.bpm = v;
    paintPanel();
    if (V.partBt && BT.playing() && BT.key() === V.partBt) BT.live({bpm: v});
  }
}
function pauseAll() {
  if (V.paused) {
    const ids = V.paused;
    V.paused = null;
    ids.forEach(id => {
      if (RS[id]) RS[id].run = true;
    });
    enter();
  } else {
    const ids = V.tabs.filter(id => RS[id] && RS[id].run);
    ids.forEach(id => (RS[id].run = false));
    V.paused = ids;
    metStop();
    partQuiet();
  }
  upd();
}
function stopRun() {
  R.run = false;
  rs(V.cur).over = false;
  metStop();
  partQuiet();
  upd();
}
function leave() {
  metStop();
  MINI && MINI.mp && MINI.mp.stop();
  BT.stop();
}
function enter() {
  const c = cur();
  if (!c) return;
  M.sub = c.sub || 1;
  if (R.run) {
    const p = c.parts[R.pi];
    if (p) {
      M.bpm = p.bpm;
      partSound(c, p);
    }
  } else if (c.parts[0]) M.bpm = c.parts[0].bpm || c.tempo || 120;
}
const dayDiff = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(today() + 'T00:00:00Z')) / 864e5),
  inDays = d => {
    const n = dayDiff(d);
    return n <= 0 ? 'today' : 'in ' + n + (n == 1 ? ' day' : ' days');
  };
const rel = ts => {
  if (!ts) return 'never';
  const a = dkey(ts),
    n = Math.round((Date.parse(today() + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  return (n <= 0 ? 'today' : n == 1 ? 'yesterday' : n + ' days ago') + ' (' + a + ')';
};
/* Statistics live on three independent levels: the card (c.hist), the folder (f.hist, every folder up the tree gets it) and the deck (dk.hist).
   Moving or deleting a card/folder never changes the numbers of the other levels. */
function statAdd(c, sec, plays, added) {
  const k = today(),
    bump = o => {
      const hh = o.hist || (o.hist = {}),
        x = hh[k] || (hh[k] = {sec: 0, plays: 0, added: 0});
      x.sec += sec || 0;
      x.plays += plays || 0;
      x.added = (x.added || 0) + (added || 0);
      if (plays) x.at = Date.now();
    };
  const dk = (S.decks || []).find(d => d.id == c.deck);
  if (dk) bump(dk);
  let f = S.folders.find(x => x.id == c.folder);
  const seen = new Set();
  while (f && !seen.has(f.id)) {
    seen.add(f.id);
    bump(f);
    f = S.folders.find(x => x.id == f.p);
  }
}
function hist(c) {
  c.hist = c.hist || {};
  const k = today();
  return c.hist[k] || (c.hist[k] = {sec: 0, plays: 0});
}
function pzUpd() {
  const pz = $('#pz');
  if (!pz) return;
  const any = !!(V.paused || V.tabs.some(id => RS[id] && RS[id].run) || (V.cur && V.mode[V.cur] != 'edit'));
  pz.style.display = any ? '' : 'none';
  const k = V.paused ? 'play_arrow' : 'pause';
  if (pz.dataset.st != k) {
    pz.dataset.st = k;
    pz.replaceChildren(ic(k, 18));
  }
  pz.classList.toggle('g', !!V.paused);
  pz.title = V.paused ? 'Resume all timers' : 'Pause all timers';
}
/* keep the phone screen on while a training is active: a part is running or a training card is on screen */
let WL = null,
  wlBusy = false;
async function wakeUpd() {
  if (!navigator.wakeLock || wlBusy) return;
  const want =
    !document.hidden &&
    matchMedia('(pointer: coarse)').matches &&
    !V.paused &&
    (V.tabs.some(id => RS[id] && RS[id].run) || !!(V.cur && V.mode[V.cur] != 'edit'));
  if (want == !!WL) return;
  wlBusy = true;
  try {
    if (want) {
      const l = await navigator.wakeLock.request('screen');
      WL = l;
      l.addEventListener('release', () => {
        if (WL === l) WL = null;
      });
    } else {
      const l = WL;
      WL = null;
      await l.release();
    }
  } catch (e) {} /* refused, e.g. in battery saver mode: tried again on the next tick */
  wlBusy = false;
}
document.addEventListener('visibilitychange', wakeUpd);
function upd() {
  wakeUpd();
  const c = cur();
  pzUpd();
  if (!c) return;
  c.parts.forEach((p, i) => {
    const e = $('#pe' + i);
    if (e) {
      e.textContent = mmss(Math.max(0, dur(p) - p.el)) + ' · ';
      e.closest('.pr').classList.toggle('on', R.run && R.pi == i);
    }
    const pb = $('#pb' + i);
    if (pb) {
      const st0 = R.run && R.pi == i ? 'stop' : 'play_arrow';
      if (pb.dataset.st != st0) {
        pb.dataset.st = st0;
        pb.replaceChildren(ic(st0, 20));
      }
    }
  });
  $('#ti') && ($('#ti').textContent = hms(c.time));
  $('#to') && ($('#to').textContent = hms(c.total));
}
const TK = (() => {
  let w = null,
    n = 0;
  const subs = new Map();
  try {
    w = new Worker(
      URL.createObjectURL(
        new Blob(
          [
            'const t={};onmessage=e=>{const d=e.data;if(d.s){t[d.id]=setInterval(()=>postMessage(d.id),d.s)}else{clearInterval(t[d.id]);delete t[d.id]}}'
          ],
          {type: 'text/javascript'}
        )
      )
    );
    w.onmessage = e => {
      const o = subs.get(e.data);
      if (o) o.fn();
    };
    w.onerror = () => {
      w = null;
      subs.forEach(o => {
        if (!o.h) o.h = setInterval(o.fn, o.ms);
      });
    };
  } catch (e) {
    w = null;
  }
  return {
    start(fn, ms) {
      const id = ++n,
        o = {fn, ms, h: 0};
      subs.set(id, o);
      if (w) w.postMessage({s: ms, id});
      else o.h = setInterval(fn, ms);
      return id;
    },
    stop(id) {
      const o = subs.get(id);
      if (!o) return;
      if (o.h) clearInterval(o.h);
      else if (w) w.postMessage({id});
      subs.delete(id);
    }
  };
})();
let tc = 0,
  lastT = Date.now();
TK.start(() => {
  const now = Date.now();
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 120) dt = 1;
  V.tabs.forEach(id => {
    const c = S.cards.find(x => x.id == id);
    if (!c) return;
    const st = rs(id);
    st.acc = (st.acc || 0) + dt;
    const n = Math.floor(st.acc);
    if (n < 1) return;
    st.acc -= n;
    const p = st.run ? c.parts[st.pi] : null;
    let count = false;
    if (p) {
      count = true;
      p.el += n;
      if (p.el >= dur(p)) {
        if (p.loop) {
          p.el = 0;
          chime('part');
        } else if (st.pi + 1 < c.parts.length) {
          chime('part');
          if (id == V.cur) playPart(st.pi + 1);
          else {
            st.pi++;
            c.parts[st.pi].el = 0;
          }
        } else {
          st.run = false;
          st.pi = -1;
          chime('end');
          if (id == V.cur) metStop();
        }
      }
    } else if (!V.paused && V.mode[id] != 'edit') count = true; /* open tabs keep counting even when minimised to the library */
    if (count) {
      c.time += n;
      c.total += n;
      hist(c).sec += n;
      statAdd(c, n, 0, 0);
    }
  });
  tabTimes();
  upd();
  if (++tc % 30 == 0) save();
}, 1000);
/* "send to Trash after Apply" flag: set in the card edit panel, consumed by Done / Again / Save */
function trashFlag(c) {
  const T = V.trashAfter;
  if (!T || !T.has(c.id)) return;
  T.delete(c.id);
  if (!c.id || (FMAP().get(c.folder) || {}).trash) return;
  c.folder = trashOf(c.deck).id;
  archDue([c]);
  V.snap[c.id] = snapOf(c);
  save(c.id);
}
function finish(ok) {
  const c = cur();
  stopRun();
  btStopCard();
  if (isInfoCard(c)) {
    V.snap[c.id] = snapOf(c);
    V.newIds.delete(c.id);
    trashFlag(c);
    closeTab();
    return;
  }
  c.count++;
  hist(c).plays++;
  hist(c).at = c.last = Date.now();
  statAdd(c, 0, 1, 0);
  const a = algoOf(c);
  if (!ok) {
    c.freq = nfreq(a.sub, c.freq);
    c.due = addDays(1);
  } else {
    c.due = addDays(ivl(a, c.freq));
    c.freq = nfreq(a.add, c.freq);
  }
  archDue([c]);
  V.snap[c.id] = snapOf(c);
  if (V.newIds.has(c.id)) statAdd(c, 0, 0, 1);
  V.newIds.delete(c.id);
  trashFlag(c);
  toast('Next review: ' + c.due);
  closeTab();
}
