/* audio/audio-editor.js — Audio recorder / editor dialog */

async function openAudioEditor(o = {}) {
  const lib = !!o.lib,
    c = lib ? S.decks.find(k => k.id == S.deck) : cur();
  if (!c) return;
  const AL = () => (lib ? c.alib || (c.alib = []) : (S.cards.find(x => x.id == c.id) || c).auds),
    fin = () => {
      if (lib) {
        window.save();
        if (cur()) draw();
        o.after && o.after();
      } else draw();
    };
  /* a link to a library file: only the playback settings and presets can be changed */
  const linked = !lib && o.idx != null && !!(AL()[o.idx] || {}).link;
  const d = $('#ae');
  d.innerHTML = '';
  d.classList.add('wide');
  AC();
  ac.resume();
  const E = {
      buf: null,
      undo: [],
      a: 0,
      b: 0,
      loop: false,
      speed: 100,
      semi: 0,
      vol: 100,
      url: null,
      pk: null,
      pkW: 0,
      rec: null,
      raf: 0,
      eng: 'gl',
      idx: o.idx ?? null,
      presets: [],
      pid: null,
      start: null
    },
    au = new GP();
  const nameIn = h('input', {
      value: o.name || 'recording ' + (AL().length + 1),
      style: 'flex:1;min-width:0'
    }),
    cv = h('canvas', {
      style:
        'width:100%;height:150px;background:var(--s2);border-radius:12px;touch-action:none;cursor:crosshair;display:block'
    }),
    tm = h('span', {cls: 'mut'}),
    st = h('span', {cls: 'mut'});
  const dur = () => (E.buf ? E.buf.duration : 0);
  /* the start flag may stand before the loop start (a lead-in); it never goes past the loop end */
  const startPos = () => (E.start == null ? E.a : Math.max(0, Math.min(E.start, Math.max(E.a, E.b - 0.01))));
  const sameAsA = p => p == null || Math.abs(p - E.a) <= 0.005;
  const peaks = W => {
    const b = E.buf,
      n = b.length,
      ch = b.numberOfChannels,
      p = new Float32Array(W * 2),
      blk = n / W;
    for (let x = 0; x < W; x++) {
      let mn = 0,
        mx = 0;
      const s0 = Math.floor(x * blk),
        e = Math.max(s0 + 1, Math.floor((x + 1) * blk)),
        step = Math.max(1, Math.floor((e - s0) / 64));
      for (let k = 0; k < ch; k++) {
        const dt = b.getChannelData(k);
        for (let i = s0; i < e; i += step) {
          const v = dt[i];
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
      }
      p[x * 2] = mn;
      p[x * 2 + 1] = mx;
    }
    return p;
  };
  const paint = () => {
    const W = cv.clientWidth | 0,
      H = cv.clientHeight | 0;
    if (!W) return;
    if (cv.width != W) cv.width = W;
    if (cv.height != H) cv.height = H;
    const x = cv.getContext('2d');
    x.clearRect(0, 0, W, H);
    if (!E.buf) {
      x.fillStyle = '#8b929a';
      x.font = '14px sans-serif';
      x.textAlign = 'center';
      x.fillText('Record or open an audio file', W / 2, H / 2);
      return;
    }
    if (!E.pk || E.pkW != W) {
      E.pk = peaks(W);
      E.pkW = W;
    }
    const mid = H / 2,
      D = dur(),
      A = (E.a / D) * W,
      B = (E.b / D) * W,
      acc = getComputedStyle(document.documentElement).getPropertyValue('--pri').trim() || '#8ee59b';
    x.fillStyle = 'rgba(255,255,255,.12)';
    x.fillRect(A, 0, B - A, H);
    for (let i = 0; i < W; i++) {
      x.fillStyle = i >= A && i <= B ? acc : '#6b747d';
      const mn = E.pk[i * 2] * mid,
        mx = E.pk[i * 2 + 1] * mid;
      x.fillRect(i, mid - mx, 1, Math.max(1, mx - mn));
    }
    x.fillStyle = '#fff';
    x.fillRect(A - 1, 0, 3, H);
    x.fillRect(B - 2, 0, 3, H);
    x.fillStyle = '#ff5252';
    x.fillRect((au.currentTime / D) * W, 0, 2, H);
    if (E.start != null) {
      const S0 = (startPos() / D) * W;
      x.fillStyle = '#4aa3ff';
      x.fillRect(S0 - 1, 0, 2, H);
      x.beginPath();
      x.moveTo(S0, 0);
      x.lineTo(S0 + 13, 6);
      x.lineTo(S0, 12);
      x.closePath();
      x.fill();
    }
  };
  const info = () => {
    if (E.rec) return;
    tm.textContent = E.buf ? (au.currentTime || 0).toFixed(2) + ' / ' + dur().toFixed(2) + ' s' : '—';
    st.textContent = E.buf
      ? 'selection ' + E.a.toFixed(2) + '–' + E.b.toFixed(2) + ' s (' + (E.b - E.a).toFixed(2) + ' s)'
      : '';
  };
  const playB = h('button', {cls: 'tb', title: 'Play (Space)'}, ic('play_arrow', 24)),
    pauseB = h('button', {cls: 'tb', title: 'Pause'}, ic('pause', 24)),
    stopB = h('button', {cls: 'tb', title: 'Stop (Space)'}, ic('stop', 24));
  const icon = () => {
    const pl = !au.paused;
    playB.classList.toggle('g', pl);
    if (pl) pauseB.removeAttribute('disabled');
    else pauseB.setAttribute('disabled', '');
  };
  const syncCfg = () => {
    au.native = E.eng == 'native';
    au.config(E.a, E.b, E.loop, E.speed / 100, Math.min(E.a, startPos()), E.semi);
  };
  const toStart = () => {
    syncCfg();
    au.currentTime = startPos();
  };
  const frame = () => {
    syncCfg();
    paint();
    info();
    icon();
    if (!au.paused) E.raf = requestAnimationFrame(frame);
  };
  au.onended = () => {
    cancelAnimationFrame(E.raf);
    if (E.buf) toStart();
    paint();
    info();
    icon();
  };
  au.onprog = p => {
    if (!E.rec) st.textContent = p < 1 ? 'Preparing slowed-down playback… ' + Math.round(p * 100) + '%' : '';
  };
  const play = () => {
    if (!E.buf) return;
    lapStop();
    syncCfg();
    au.play()
      .then(() => {
        cancelAnimationFrame(E.raf);
        frame();
      })
      .catch(() => {});
  };
  const pauseIt = () => {
    au.pause();
    cancelAnimationFrame(E.raf);
    icon();
    paint();
    info();
  };
  const stopIt = () => {
    if (E.rec) {
      E.rec.stop();
      return;
    }
    au.pause();
    cancelAnimationFrame(E.raf);
    if (E.buf) toStart();
    icon();
    paint();
    info();
  };
  const nudge = dir => {
    if (!E.buf) return;
    E.start = Math.max(0, Math.min(startPos() + dir * 0.04, Math.max(E.a, E.b - 0.01)));
    if (au.paused) toStart();
    paint();
    st.textContent = 'start flag ' + startPos().toFixed(3) + ' s';
  };
  const nb = (icn, dir, t) => {
    let tmr, iv;
    const stp = () => {
      clearTimeout(tmr);
      clearInterval(iv);
    };
    const b = h(
      'button',
      {
        cls: 'tb',
        title: t,
        onpointerdown: e => {
          e.preventDefault();
          nudge(dir);
          stp();
          tmr = setTimeout(() => {
            iv = setInterval(() => nudge(dir), 70);
          }, 400);
        }
      },
      ic(icn, 24)
    );
    b.onpointerup = b.onpointerleave = b.onpointercancel = stp;
    return b;
  };
  const backB = nb('chevron_left', -1, 'Move the start flag back by 40 ms (hold to repeat)'),
    fwdB = nb('chevron_right', 1, 'Move the start flag forward by 40 ms (hold to repeat)');
  const homeB = h(
    'button',
    {
      cls: 'tb',
      title: 'Return: put the start flag at the beginning of the loop',
      onclick: () => {
        E.start = null;
        syncCfg();
        if (E.buf && au.paused) au.currentTime = E.a;
        paint();
        info();
      }
    },
    ic('skip_previous', 24)
  );
  playB.onclick = () => {
    if (!E.rec) play();
  };
  pauseB.onclick = pauseIt;
  stopB.onclick = stopIt;
  const setBuf = (b, reset = true) => {
    E.buf = b;
    E.pk = null;
    if (reset) {
      E.a = 0;
      E.b = b.duration;
      E.start = null;
    }
    if (E.url) {
      URL.revokeObjectURL(E.url);
      E.url = null;
    }
    au.setBuffer(b);
    au.mkUrl = () => E.url || (E.url = URL.createObjectURL(wavBlob(E.buf)));
    au.pos = E.a;
    paint();
    info();
    icon();
  };
  const push = () => {
    if (E.buf) E.undo.push([E.buf, E.a, E.b]);
    E.dirty = true;
    E.edited = true;
  };
  const spin = h('span', {cls: 'spin', style: 'display:none'});
  const load = async ab => {
    spin.style.display = 'inline-block';
    st.textContent = 'Loading…';
    try {
      const b = await ac.decodeAudioData(ab);
      push();
      setBuf(b);
    } catch (e) {
      st.textContent = 'Could not read this audio';
    } finally {
      spin.style.display = 'none';
    }
  };
  let drag = null,
    s0 = 0,
    s0x = 0,
    moved = false,
    pa = 0,
    pbb = 0;
  const tOf = e => {
    const r = cv.getBoundingClientRect();
    return Math.max(0, Math.min(dur(), ((e.clientX - r.left) / r.width) * dur()));
  };
  /* context menu of the waveform: right click, or a long press on a touch screen */
  const loopMenu = (x, y) => {
    if (!E.buf) return;
    ctxMenu(x, y, [
      [
        'skip_next',
        'Move the loop start to the start flag',
        () => {
          const p = startPos();
          if (E.start == null || p >= E.b - 0.01) return;
          E.a = p;
          E.start = null;
          toStart();
          paint();
          info();
        }
      ],
      [
        'select_all',
        'Reset the loop (select all)',
        () => {
          E.a = 0;
          E.b = dur();
          toStart();
          paint();
          info();
        }
      ]
    ]);
  };
  let lpT = 0,
    lpDone = false;
  const lpStop = () => clearTimeout(lpT);
  cv.oncontextmenu = e => {
    e.preventDefault();
    lpStop();
    if (drag) {
      drag = null;
      lpDone = true;
    }
    loopMenu(e.clientX, e.clientY);
  };
  cv.onpointerdown = e => {
    if (!E.buf || e.button) return;
    lpDone = false;
    lpStop();
    cv.setPointerCapture(e.pointerId);
    const t = tOf(e),
      px = (dur() / cv.clientWidth) * 10;
    pa = E.a;
    pbb = E.b;
    if (Math.abs(t - E.a) < px) drag = 'a';
    else if (Math.abs(t - E.b) < px) drag = 'b';
    else {
      drag = 'new';
      s0 = t;
      s0x = e.clientX;
      moved = false;
      if (e.pointerType == 'touch') {
        const x = e.clientX,
          y = e.clientY;
        lpT = setTimeout(() => {
          if (moved || drag != 'new') return;
          lpDone = true;
          drag = null;
          loopMenu(x, y);
        }, 550);
      }
    }
  };
  cv.onpointermove = e => {
    if (!drag) return;
    if (lpT && drag == 'new' && Math.abs(e.clientX - s0x) > 8) lpStop();
    const t = tOf(e);
    if (drag == 'a') E.a = Math.min(t, E.b - 0.01);
    else if (drag == 'b') E.b = Math.max(t, E.a + 0.01);
    else {
      if (!moved) {
        if (Math.abs(e.clientX - s0x) < (e.pointerType == 'touch' ? 10 : 5)) return;
        moved = true;
      }
      E.a = Math.min(s0, t);
      E.b = Math.max(s0, t);
    }
    paint();
    info();
  };
  cv.onpointerup = e => {
    lpStop();
    if (lpDone) {
      lpDone = false;
      drag = null;
      return;
    }
    if (drag == 'new' && !moved) {
      E.a = pa;
      E.b = pbb;
      E.start = s0;
      toStart();
    }
    drag = null;
    paint();
    info();
  };
  const recBtn = h(
    'button',
    {cls: 'tb', title: 'Record (R)', style: 'color:var(--err)'},
    ic('fiber_manual_record', 26)
  );
  const capIn = h('input', {
    type: 'file',
    accept: 'audio/*',
    capture: '',
    style: 'display:none',
    onchange: async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) await load(await f.arrayBuffer());
    }
  });
  const capBtn = h(
    'button',
    {
      cls: 'tb',
      style: 'display:none',
      title: 'Record with the phone or system recorder app',
      onclick: () => capIn.click()
    },
    ic('smartphone', 22)
  );
  const micFail = err => {
    const n = (err && err.name) || 'Error',
      framed = window.top !== window;
    st.textContent =
      'Microphone unavailable (' +
      n +
      (err && err.message ? ': ' + err.message : '') +
      ')' +
      (framed && /NotAllowed|Security/.test(n)
        ? '. This page runs inside a frame that blocks the microphone — open it in its own tab, or use the device recorder.'
        : '. You can use the device recorder instead.');
    capBtn.style.display = 'flex';
  };
  recBtn.onclick = async () => {
    if (linked) return;
    if (E.rec) {
      E.rec.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      micFail({name: 'Unsupported', message: 'needs HTTPS or a newer browser'});
      return;
    }
    let s;
    try {
      s = await getMic();
    } catch (err) {
      micFail(err);
      return;
    }
    try {
      const ch = [],
        r = new MediaRecorder(s);
      E.rec = r;
      E.stream = s;
      au.pause();
      icon();
      r.ondataavailable = x => ch.push(x.data);
      r.onstop = async () => {
        micRelease();
        clearInterval(E.ri);
        E.rec = null;
        recBtn.classList.remove('g');
        recBtn.style.animation = '';
        await load(await new Blob(ch).arrayBuffer());
      };
      r.start();
      E.t0 = Date.now();
      recBtn.classList.add('g');
      recBtn.style.animation = 'syp 1.2s infinite';
      E.ri = setInterval(() => {
        tm.textContent = '● recording ' + ((Date.now() - E.t0) / 1000).toFixed(1) + ' s';
      }, 100);
    } catch (err) {
      E.rec = null;
      micRelease();
      micFail(err);
    }
  };
  const sp = scr(100, {
    label: 'Playback speed, %',
    min: 25,
    max: 200,
    step: 5,
    px: 28,
    fmt: v => v + '%',
    on: v => {
      E.speed = v;
    },
    menu: b =>
      popMenu(
        b,
        'Speed',
        [50, 60, 70, 80, 90, 100].map(v => ({
          label: v + '%',
          on: v == E.speed,
          pick: () => {
            sp.setv(v);
            E.speed = v;
            if (E.buf) syncCfg();
          }
        }))
      )
  });
  sp.classList.add('hold');
  sp.title = 'Click: type a value · drag: change · right click / long press: quick choice';
  const pt = scr(0, {
    label: 'Pitch, semitones',
    min: -12,
    max: 12,
    px: 20,
    fmt: v => (v > 0 ? '+' : '') + v,
    on: v => {
      E.semi = v;
      if (E.buf) syncCfg();
    }
  });
  const volR = h('input', {
      type: 'range',
      min: '0',
      max: '100',
      step: '5',
      value: '100',
      title: 'Volume',
      style: 'width:110px',
      oninput: e => {
        E.vol = +e.target.value;
        au.volume = E.vol / 100;
      }
    }),
    vol = {
      setv: v => {
        volR.value = v;
      }
    };
  const engBtn = h('button', {
      style: 'flex:none;align-self:stretch;padding:0 14px;font-size:13px;border-radius:12px',
      title:
        "Player used for this audio. Gapless: loops without a pause (recommended). Built-in: the browser's own playback.",
      onclick: () => {
        au.pause();
        cancelAnimationFrame(E.raf);
        E.eng = E.eng == 'native' ? 'gl' : 'native';
        engUpd();
        icon();
        paint();
        info();
      }
    }),
    engUpd = () => {
      engBtn.textContent = E.eng == 'native' ? 'Built-in' : 'Gapless';
      engBtn.classList.toggle('g', E.eng != 'native');
    };
  engUpd();
  const loopBtn = h(
    'button',
    {
      cls: 'tb',
      title: 'Loop the selection',
      onclick: e => {
        E.loop = !E.loop;
        e.currentTarget.classList.toggle('g', E.loop);
      }
    },
    ic('repeat', 22)
  );
  /* presets: start position, loop (frame + on/off), speed and volume bound to this audio; saving one also makes that state the audio's default */
  const presRow = h('div', {style: 'display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px'});
  const applyP = p => {
    if (!E.buf) return;
    au.pause();
    cancelAnimationFrame(E.raf);
    E.pid = p.id;
    const D = dur();
    E.a = Math.max(0, Math.min(p.a, D - 0.01));
    E.b = Math.max(E.a + 0.01, Math.min(p.b > p.a ? p.b : D, D));
    E.loop = !!p.loop;
    loopBtn.classList.toggle('g', E.loop);
    E.speed = p.speed || 100;
    sp.setv(E.speed);
    au.playbackRate = E.speed / 100;
    E.semi = p.semi || 0;
    pt.setv(E.semi);
    E.vol = p.vol ?? 100;
    volR.value = E.vol;
    au.volume = E.vol / 100;
    E.start = sameAsA(p.pos) ? null : p.pos;
    toStart();
    icon();
    paint();
    info();
    pres();
  };
  const pres = () =>
    presRow.replaceChildren(
      ...E.presets.map(p =>
        h(
          'span',
          {
            style:
              'display:inline-flex;align-items:center;border-radius:999px;background:var(--s2);' +
              (E.pid == p.id ? 'box-shadow:inset 0 0 0 1px var(--pri);' : '')
          },
          h(
            'button',
            {
              style: 'border-radius:999px;padding:4px 6px 4px 12px;font-size:12px;background:none',
              title:
                'Load: start ' +
                p.a.toFixed(1) +
                ' s' +
                (p.b > p.a ? ', end ' + p.b.toFixed(1) + ' s' : '') +
                (p.loop ? ', loop' : '') +
                ', speed ' +
                (p.speed || 100) +
                (p.semi ? ', pitch ' + (p.semi > 0 ? '+' : '') + p.semi : '') +
                '%, volume ' +
                (p.vol ?? 100) +
                '%',
              onclick: () => applyP(p)
            },
            p.name
          ),
          h(
            'button',
            {
              style: 'border-radius:999px;padding:2px 6px;font-size:12px;background:none',
              title: 'Delete this preset',
              onclick: async () => {
                if (!(await ask('Delete the preset “' + p.name + '”?'))) return;
                E.presets = E.presets.filter(x => x !== p);
                if (E.pid == p.id) E.pid = null;
                pres();
              }
            },
            ic('close', 14)
          )
        )
      )
    );
  const presB = h(
    'button',
    {
      cls: 'tb',
      title:
        'Add a preset: start flag, loop selection, speed and volume. Nothing is stored until you press Save',
      onclick: async () => {
        if (!E.buf) {
          st.textContent = 'Nothing to save yet';
          return;
        }
        const nm = await ask('Preset name', 'Preset ' + (E.presets.length + 1));
        if (!nm) return;
        const p = {
          id: uid(),
          name: nm,
          a: E.a,
          b: E.b,
          loop: E.loop,
          speed: E.speed,
          semi: E.semi,
          vol: E.vol,
          pos: startPos()
        };
        E.presets.push(p);
        E.pid = p.id;
        pres();
      }
    },
    ic('bookmark_add', 22)
  );
  const fileIn = h('input', {
    type: 'file',
    accept: 'audio/*',
    style: 'display:none',
    onchange: async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) await load(await f.arrayBuffer());
    }
  });
  const act = (i, fn, ti) =>
    h(
      'button',
      {
        cls: 'tb',
        title: ti,
        onclick: () => {
          if (!E.buf) return;
          fn();
        }
      },
      ic(i, 22)
    );
  const pbar = h('div', {cls: 'pbar'}, h('i')),
    setProg = (f, t) => {
      pbar.style.display = 'block';
      pbar.classList.toggle('ind', f < 0);
      if (f >= 0) pbar.firstChild.style.width = Math.round(f * 100) + '%';
      st.textContent = t + (f >= 0 ? ' ' + Math.round(f * 100) + '%' : '');
    };
  const save = async () => {
    if (!E.buf) {
      st.textContent = 'Nothing to save yet';
      return;
    }
    const name = nameIn.value.trim() || 'audio',
      fm = (S.set.audio || 'mp3:192').split(':'),
      meta = {
        name,
        speed: E.speed,
        semi: E.semi,
        vol: E.vol,
        loop: E.loop,
        eng: E.eng,
        a: E.a,
        b: E.b,
        pos: startPos(),
        presets: E.presets
      };
    if ((!E.edited || linked) && E.idx != null && AL()[E.idx]) {
      Object.assign(AL()[E.idx], meta);
      E.saved = true;
      d.close();
      fin();
      return;
    }
    let blob,
      note = '';
    saveBtn.setAttribute('disabled', '');
    if (!E.edited && E.srcBlob) blob = E.srcBlob;
    else {
      try {
        if (fm[0] == 'mp3') blob = await mp3Blob(E.buf, +fm[1] || 192, setProg);
        else blob = wavBlob(E.buf);
      } catch (e) {
        blob = wavBlob(E.buf);
        note = 'MP3 encoder could not be loaded — saved as WAV';
      }
    }
    const mid = await mAdd(blob),
      it = {...meta, id: mid};
    if (lib && !(E.idx != null && AL()[E.idx])) {
      it.comment = '';
      it.created = Date.now();
    }
    E.saved = true;
    if (E.idx != null && AL()[E.idx]) Object.assign(AL()[E.idx], it);
    else (lib && c.asel && (it.fid = c.asel), AL().push(it));
    d.close();
    fin();
    if (note) toast(note);
  };
  const saveBtn = h(
    'button',
    {cls: 'tb g', title: lib ? 'Save to the audio library' : 'Save to card', onclick: save},
    ic('save', 22)
  );
  const exportBtn = h('button', {cls: 'tb', title: 'Export to your device'}, ic('download', 22));
  exportBtn.onclick = async () => {
    if (!E.buf) {
      st.textContent = 'Nothing to export yet';
      return;
    }
    st.textContent = 'Preparing file…';
    const fm = (S.set.audio || 'mp3:192').split(':'),
      nm = (nameIn.value.trim() || 'audio').replace(/[\\/:*?"<>|]+/g, '_');
    let blob,
      ext = 'wav';
    try {
      if (fm[0] == 'mp3') {
        blob = await mp3Blob(E.buf, +fm[1] || 192);
        ext = 'mp3';
      } else blob = wavBlob(E.buf);
    } catch (e) {
      blob = wavBlob(E.buf);
    }
    await saveFile(nm + '.' + ext, blob, m => (st.textContent = m));
  };
  /* backing track on/off: the card's selected track, or its first one */
  const bc = cur(),
    bts = ((bc && bc.auds) || []).filter(x => x.kind == 'bt'),
    btk = bts.find(x => x.id == ((V.audSel || {})[bc.id])) || bts[0];
  let btB = null,
    btOff = null;
  if (btk || BT.playing()) {
    btB = h('button', {
      cls: 'tb',
      style: 'margin-left:10px',
      onclick: () => {
        if (BT.playing()) BT.stop();
        else if (btk) BT.start({...btCfg(bc, btk)}, btk.id);
      }
    });
    const btUpd = () => {
      const on = BT.playing();
      btB.classList.toggle('g', on);
      btB.title = on ? 'Backing track off' : 'Backing track on' + (btk && btk.name ? ': ' + btk.name : '');
      btB.replaceChildren(ic('piano_keys', 22));
      btB.style.display = on || btk ? '' : 'none';
    };
    btOff = BT.sub(btUpd);
    btUpd();
  }
  const openB = h(
      'button',
      {cls: 'tb', title: 'Open audio file…', onclick: () => fileIn.click()},
      ic('folder_open', 22)
    ),
    trimB = act(
      'content_cut',
      () => {
        push();
        setBuf(cutBuf(E.buf, E.a, E.b));
        if (E.presets.length) {
          E.presets = [];
          E.pid = null;
          pres();
          st.textContent = 'Presets cleared: trimming moves the selection';
        }
      },
      'Trim to selection (clears the presets)'
    ),
    normB = act(
      'unfold_more',
      () => {
        push();
        setBuf(normBuf(E.buf), false);
      },
      'Normalize (raise the peak level to 98%)'
    ),
    undoB = act(
      'undo',
      () => {
        const u = E.undo.pop();
        if (u) {
          setBuf(u[0], false);
          E.a = u[1];
          E.b = u[2];
          paint();
          info();
        }
      },
      'Undo'
    ),
    sepE = h('span', {cls: 'sep', style: 'margin:0 6px'});
  if (linked) {
    nameIn.readOnly = true;
    [recBtn, capBtn, openB, trimB, normB, undoB].forEach(b => b.remove());
  }
  d.append(
    h('h3', {}, linked ? 'Audio editor · library link' : 'Audio editor'),
    linked
      ? h(
          'div',
          {cls: 'mut', style: 'font-size:12px;margin:-4px 0 8px'},
          'The file belongs to the audio library. Save keeps only the playback settings and presets in this card.'
        )
      : '',
    h('div', {style: 'display:flex;gap:8px;align-items:stretch;margin-bottom:8px'}, nameIn, engBtn),
    presRow,
    cv,
    h(
      'div',
      {cls: 'row', style: 'justify-content:space-between;margin:4px 0'},
      tm,
      h('span', {style: 'display:inline-flex;align-items:center;gap:6px'}, spin, st)
    ),
    h(
      'div',
      {cls: 'row', style: 'justify-content:center;gap:2px'},
      linked ? null : recBtn,
      linked ? null : capBtn,
      capIn,
      playB,
      pauseB,
      stopB,
      homeB,
      backB,
      fwdB,
      loopBtn,
      btB,
      h('span', {cls: 'vl', style: 'margin-left:10px'}, ic('volume_up', 20), volR)
    ),
    h(
      'div',
      {cls: 'row', style: 'justify-content:center;gap:2px'},
      h('span', {cls: 'vl', title: 'Playback speed — drag up/down'}, ic('speed', 22), sp),
      h('span', {cls: 'vl', title: 'Pitch in semitones — drag up/down'}, ic('music_note', 22), pt),
      sepE,
      linked ? null : trimB,
      linked ? null : normB,
      linked ? null : undoB,
      linked ? null : openB,
      fileIn,
      presB,
      exportBtn,
      saveBtn
    ),
    pbar
  );
  const kd = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !d.open) return;
    const t = e.target,
      typing =
        t &&
        (t.isContentEditable ||
          /^(TEXTAREA|SELECT)$/.test(t.tagName) ||
          (t.tagName == 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(t.type)));
    if (typing) return;
    if (e.code == 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (E.rec) E.rec.stop();
      else if (au.paused) play();
      else stopIt();
    } else if (e.code == 'KeyR') {
      e.preventDefault();
      if (!e.repeat) recBtn.click();
    }
  };
  const kdU = e => {
    if (
      e.code == 'Space' &&
      d.open &&
      !(e.target.tagName == 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(e.target.type)) &&
      !/^(TEXTAREA|SELECT)$/.test(e.target.tagName)
    )
      e.preventDefault();
  };
  document.addEventListener('keydown', kd, true);
  document.addEventListener('keyup', kdU, true);
  d.onclose = () => {
    btOff && btOff();
    document.removeEventListener('keydown', kd, true);
    document.removeEventListener('keyup', kdU, true);
    d.classList.remove('wide');
    au.pause();
    cancelAnimationFrame(E.raf);
    clearInterval(E.ri);
    if (E.rec) {
      E.rec.onstop = null;
      try {
        E.rec.stop();
      } catch (e) {}
    }
    if (MIC) micRelease();
    if (E.url) URL.revokeObjectURL(E.url);
    d.onclose = null;
  };
  d.showModal();
  nameIn.blur();
  icon();
  requestAnimationFrame(() => {
    nameIn.blur();
    paint();
    info();
  });
  if (o.file) {
    await load(await o.file.arrayBuffer());
    E.edited = false;
    E.srcBlob = o.file;
  } else if (o.id) {
    try {
      spin.style.display = 'inline-block';
      st.textContent = 'Loading…';
      await load(await (await mGet(o.id)).arrayBuffer());
      E.undo = [];
      E.dirty = false;
      E.edited = false;
      const it = AL()[E.idx];
      if (it) {
        E.presets = (it.presets || []).map(x => ({...x}));
        pres();
        E.speed = it.speed || 100;
        sp.setv(E.speed);
        E.semi = it.semi || 0;
        pt.setv(E.semi);
        E.vol = it.vol ?? 100;
        vol.setv(E.vol);
        au.volume = E.vol / 100;
        E.loop = !!it.loop;
        loopBtn.classList.toggle('g', E.loop);
        E.eng = it.eng || 'gl';
        engUpd();
        if (it.b > it.a) {
          E.a = Math.max(0, it.a);
          E.b = Math.min(dur(), it.b);
        }
        E.start = sameAsA(it.pos) ? null : it.pos;
        toStart();
        paint();
        info();
      }
    } catch (e) {
      st.textContent = 'Could not load audio';
    }
  } else if (o.record) recBtn.click();
}
