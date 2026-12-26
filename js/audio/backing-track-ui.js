/* audio/backing-track-ui.js — Backing track UI: mini player, big player dialog, chord guide */

function btStopCard() {
  if (BT.playing() && BT.key() !== 'dlg') BT.stop();
  MINI && MINI.mp && MINI.mp.stop();
}
let BTMIN = null;
const BTROWS = new Set();
const btCfg = (c, a) => {
  const i = ROOTS.indexOf(c && c.rootSel),
    j = ROOTS.indexOf(a.root || '');
  if (i < 0 || j < 0) return a;
  const n = (((i - j) % 12) + 12) % 12;
  return n ? {...a, chords: BT.transpose(a.chords, n)} : a;
};
const btChords = (c, a) =>
  btCfg(c, a)
    .chords.replace(/\s*\n\s*/g, ' | ')
    .replace(/\s*\|\s*/g, ' | ')
    .replace(/\s+/g, ' ')
    .trim();
function btLive(c) {
  BTROWS.forEach(e => {
    if (!e.row.isConnected) {
      BTROWS.delete(e);
      return;
    }
    if (e.c.id === c.id) e.sm.textContent = ' ' + btChords(e.c, e.a);
  });
  if (!BT.playing()) return;
  const a = (c.auds || []).find(x => x.kind == 'bt' && x.id === BT.key());
  if (a) BT.live({chords: btCfg(c, a).chords});
}
function btTopBtn() {
  const b = h(
    'button',
    {cls: 'ib' + (BT.playing() ? ' g' : ''), title: 'Backing track generator', onclick: () => btOpen()},
    ic('piano_keys', 20)
  );
  const un = BT.sub(() => {
    if (!b.isConnected) {
      un();
      return;
    }
    b.classList.toggle('g', BT.playing());
  });
  return b;
}
function btOpen() {
  const m = BTMIN;
  if (m) {
    btDlg({card: m.o.preset ? m.o.card : cur(), preset: m.o.preset, keep: m});
    return;
  }
  const k = BT.playing() ? BT.key() : null;
  if (k && k !== 'dlg')
    for (const x of S.cards) {
      const a = (x.auds || []).find(y => y.kind == 'bt' && y.id === k);
      if (a) {
        btDlg({card: x, preset: a});
        return;
      }
    }
  btDlg({card: cur()});
}
/* the backing track of the card on screen that is playing now (the generator dialog does not count) */
const btOwn = () => {
  const c = cur(),
    k = BT.playing() && BT.key();
  return (k && c && (c.auds || []).find(x => x.kind == 'bt' && x.id === k)) || null;
};
/* it takes the metronome's place */
BT.sub(() => {
  if (mt && btOwn()) metStop();
});
/* keeps tempo and volume in the card and in the settings; the card does not need to be saved for this */
function btKeep(c) {
  const a = btOwn();
  if (!a) return;
  const bpm = BT.bpm();
  a.bpm = bpm;
  if (V.snap[c.id] !== undefined) {
    const snap = JSON.parse(V.snap[c.id]),
      old = (snap[REV.indexOf('auds')] || []).find(x => x.id === a.id);
    if (old) old.bpm = bpm;
    V.snap[c.id] = JSON.stringify(snap);
  }
  BT.vols().master = BT.master();
  BT.setMaster(null);
  save(c.id);
  BT.poke();
  toast('Saved');
}
/* mini panel of the playing backing track, shown instead of the metronome panel `met` */
function btBar(c, met) {
  const setBpm = v => {
      BT.live({bpm: Math.max(50, Math.min(220, Math.round(v)))});
      BT.poke();
    },
    step = d => setBpm(Math.round(BT.bpm() / 5) * 5 + d),
    val = scr(BT.bpm() || 120, {label: 'Backing track tempo, BPM', min: 50, max: 220, on: setBpm}),
    vol = scr(Math.round(BT.master() * 100), {
      label: 'Master volume, %',
      min: 0,
      max: 100,
      step: 5,
      px: 28,
      wheel: 5,
      fmt: x => x + '%',
      on: v => {
        BT.setMaster(v / 100);
        BT.poke();
      }
    }),
    keepB = h('button', {cls: 'ib', title: 'Save: tempo to the card, volume to the settings', onclick: () => btKeep(c)}, ic('save', 20)),
    plates = h('div', {cls: 'btg btg-s', style: 'flex:1;min-width:0'}),
    bar = h(
      'div',
      {cls: 'box', id: 'btp'},
      h('div', {cls: 'row mp1', style: 'margin:0 0 4px;flex-wrap:nowrap'}, h('span', {cls: 'mi', title: 'Backing track'}, ic('piano_keys', 18)), plates),
      h(
        'div',
        {cls: 'row mp2', style: 'justify-content:space-between;margin:0;flex-wrap:nowrap;gap:0'},
        h('button', {cls: 'ib', title: 'Tempo −5', onclick: () => step(-5)}, ic('chevron_left', 22)),
        h('button', {cls: 'ib', title: 'Tempo +5', onclick: () => step(5)}, ic('chevron_right', 22)),
        val,
        h('button', {cls: 'ib g', title: 'Stop the backing track', onclick: () => BT.stop()}, ic('stop', 22)),
        h('span', {cls: 'vl mcol', title: 'Master volume (shared by all backing tracks) — drag up/down'}, ic('volume_up', 18), vol),
        keepB
      )
    );
  /* two plates: the bar that sounds now and the next one; one plate if the chord never changes */
  let txt = null,
    names = [],
    raf = 0;
  const chords = () => {
      if (BT.chords() !== txt) {
        txt = BT.chords();
        names = BT.parseProg(txt).bars.map(b => [...new Set(b.map(x => x.name))].join(' '));
        plates.dataset.k = '';
      }
      if (!names.length) return;
      const i = (BT.now()?.bar || 0) % names.length,
        many = new Set(names).size > 1,
        list = many ? [names[i], names[(i + 1) % names.length]] : [names[0], names[0]],
        k = list.join('|') + many;
      if (plates.dataset.k === k) return;
      plates.dataset.k = k;
      plates.style.gridTemplateColumns = 'repeat(2,minmax(0,1fr))';
      plates.replaceChildren(
        ...list.map((n, j) => h('div', {cls: 'btb' + (j ? (many ? '' : ' off') : ' on')}, h('span', {}, n)))
      );
    },
    /* the sounding plate fills up by quarters of the 4/4 bar */
    beats = () => {
      const el = plates.firstChild,
        p = (((BT.now()?.beat || 1) - 1) * 100) / 3;
      if (el) el.style.setProperty('--fill', p + '%');
    },
    loop = () => {
      if (!bar.isConnected || !btOwn()) return;
      chords();
      beats();
      raf = requestAnimationFrame(loop);
    };
  const upd = () => {
    const a = btOwn();
    bar.style.display = a ? '' : 'none';
    met.style.display = a ? 'none' : '';
    if (!a) return;
    chords();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    val.setv(BT.bpm());
    vol.setv(Math.round(BT.master() * 100));
    keepB.disabled = BT.bpm() == a.bpm && Math.abs(BT.master() - BT.vols().master) < 0.001;
  };
  const un = BT.sub(() => {
    if (!bar.isConnected) {
      un();
      return;
    }
    upd();
  });
  upd();
  return bar;
}
function btRow(c, a, i, mp) {
  const sel = () => V.audSel || (V.audSel = {});
  const on0 = BT.playing() && BT.key() === a.id,
    icn = h(
      'span',
      {style: 'display:inline-flex;vertical-align:middle;margin-right:4px'},
      ic(on0 ? 'stop' : 'piano_keys', 18)
    ),
    sm = h('span', {cls: 'mut', style: 'font-size:12px'}, ' ' + btChords(c, a)),
    row = h(
      'div',
      {
        cls: 'ar' + (sel()[c.id] === a.id ? ' on' : ''),
        onclick: () => {
          sel()[c.id] = a.id;
          [...row.parentNode.children].forEach(x => x.classList.remove('on'));
          row.classList.add('on');
          mp.stop();
          if (BT.playing() && BT.key() === a.id) BT.stop();
          else BT.start({...btCfg(c, a)}, a.id);
        }
      },
      h(
        'span',
        {style: 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'},
        icn,
        a.name,
        sm
      ),
      h('span', {id: 'ad' + i, cls: 'mut'}, ''),
      h(
        'button',
        {
          cls: 'k',
          title: 'Edit backing track',
          onclick: e => {
            e.stopPropagation();
            btDlg({card: c, preset: a});
          }
        },
        ic('edit', 18)
      ),
      h(
        'button',
        {
          cls: 'k',
          onclick: e => {
            e.stopPropagation();
            const dup = h(
              'button',
              {
                style: 'margin:6px 0',
                onclick: () => {
                  $('#md').close();
                  const t = S.cards.find(x => x.id == c.id) || c,
                    k = t.auds.indexOf(a);
                  t.auds.splice(k + 1, 0, {...a, id: uid()});
                  save();
                  draw();
                }
              },
              ic('content_copy', 18),
              'Duplicate'
            );
            itemDlg(
              'Backing track',
              a,
              [['Name', 'name']],
              () => {
                if (BT.key() === a.id) BT.stop();
                c.auds.splice(c.auds.indexOf(a), 1);
                /* parts that used this track go back to the metronome */
                const card = S.cards.find(x => x.id == c.id) || c;
                card.parts.forEach((p, i) => {
                  if (p.bt !== a.id) return;
                  delete p.bt;
                  if (R.run && R.pi == i && V.cur == c.id) partSound(card, p);
                });
                save();
                draw();
              },
              [dup]
            );
          }
        },
        ic('more_vert', 18)
      )
    );
  if (on0) row.style.color = 'var(--pri)';
  BTROWS.add({row, a, c, sm});
  const un = BT.sub(() => {
    if (!row.isConnected) {
      un();
      return;
    }
    const on = BT.playing() && BT.key() === a.id;
    icn.replaceChildren(ic(on ? 'stop' : 'piano_keys', 18));
    row.style.color = on ? 'var(--pri)' : '';
  });
  return row;
}
function btDlg(o = {}) {
  const d = $('#md');
  d.innerHTML = '';
  d.classList.remove('wide');
  const c = o.card || null,
    P = o.preset || null,
    SY = BT.STY,
    st = S.set,
    K = o.keep || null;
  let keep = false,
    saved = false;
  const adopted = !K && !!P && BT.playing() && BT.key() === P.id,
    playKey = K ? K.playKey : adopted ? P.id : 'dlg',
    origB = K ? K.origB : adopted ? BT.bpm() : 0;
  const base = P || st.btLast || {style: 'jazz', bpm: SY.jazz.bpm, chords: SY.jazz.t};
  const cfg = K
    ? K.cfg
    : BT.norm({
        style: base.style,
        bpm: adopted ? BT.bpm() : base.bpm,
        inst: base.inst || '',
        bass: base.bass || '',
        kit: base.kit || '',
        chords: base.chords,
        root: base.root || '',
        mix: {...base.mix}
      });
  const sel = (map, key) => {
    const s = h(
      'select',
      {
        style: 'width:100%;min-width:0;padding-left:6px;padding-right:2px',
        onchange: e => {
          cfg[key] = e.target.value;
          push();
        }
      },
      ...Object.entries(map).map(([k, v]) => h('option', {value: k}, v))
    );
    s.value = cfg[key];
    return s;
  };
  const nameIn = h('input', {
      value: K ? K.name : P ? P.name : (st.btLast && st.btLast.name) || '',
      placeholder: 'Name of the backing track',
      style: 'width:100%'
    }),
    bpmV = h(
      'span',
      {
        cls: 'mut',
        style: 'min-width:28px;text-align:right;font-size:13px',
        title: 'Tempo (BPM) — can be changed while playing'
      },
      cfg.bpm
    ),
    bpmR = h('input', {
      type: 'range',
      min: '50',
      max: '220',
      value: String(cfg.bpm),
      title: 'Tempo',
      style: 'flex:1;min-width:0',
      oninput: e => {
        cfg.bpm = +e.target.value;
        bpmV.textContent = cfg.bpm;
        push();
      }
    }),
    ta = h('textarea', {
      spellcheck: 'false',
      style: 'width:100%;box-sizing:border-box;min-height:62px;font-family:ui-monospace,Consolas,monospace'
    }),
    err = h('div', {style: 'color:var(--err);font-size:12px'}),
    grid = h('div', {cls: 'btg btg-s'}),
    beat = h('div', {cls: 'mut', style: 'font-size:12px;min-height:16px;margin:4px 0'}),
    trV = h(
      'span',
      {
        cls: 'mut',
        style: 'min-width:24px;text-align:center;font-size:13px',
        title: 'Transposition — works only here and now. A card root counts as a transposition too.'
      },
      '0'
    );
  const styleSel = h(
    'select',
    {
      style: 'width:100%;min-width:0',
      onchange: e => {
        cfg.style = e.target.value;
        BT.resetBv();
        push();
      }
    },
    ...Object.entries(SY).map(([k, v]) => h('option', {value: k}, v.label))
  );
  styleSel.value = cfg.style;
  const rootSel = h(
    'select',
    {
      style: 'width:100%',
      title:
        'The key the chords are written in. When the card has a rolled root, the chords are transposed to it. No root = never transposed.',
      onchange: e => {
        cfg.root = e.target.value;
        render();
      }
    },
    h('option', {value: ''}, '—'),
    ...BT_ROOTS.map(r => h('option', {value: r}, r))
  );
  rootSel.value = cfg.root || '';
  const keysSel = sel(BT.SOUNDS.keys, 'inst'),
    bassSel = sel(BT.SOUNDS.bass, 'bass'),
    kitSel = sel(BT.SOUNDS.kit, 'kit');
  ta.value = cfg.chords;
  let tm = K ? K.tm : 0;
  /* transposition = the card root (relative to the root the chords are written in) + manual shift; never saved unless applied */
  const cc = () => c && (S.cards.find(x => x.id == c.id) || c);
  const co = () => {
    if (!P) return 0;
    const x = cc(),
      i = ROOTS.indexOf(x && x.rootSel),
      j = ROOTS.indexOf(cfg.root || '');
    return i < 0 || j < 0 ? 0 : (((i - j) % 12) + 12) % 12;
  };
  const total = () => (((co() + tm) % 12) + 12) % 12,
    tx = () => (total() ? BT.transpose(ta.value, total()) : ta.value);
  const eng = () => ({
    style: cfg.style,
    bpm: cfg.bpm,
    inst: cfg.inst,
    bass: cfg.bass,
    kit: cfg.kit,
    chords: tx(),
    mix: {...cfg.mix}
  });
  const push = () => {
    if (mine()) {
      BT.live(eng());
      BT.poke();
    }
  };
  const trUpd = () => {
    let t = total();
    if (t > 6) t -= 12;
    trV.textContent = (t > 0 ? '+' : '') + t;
    applyB.disabled = !total();
  };
  const render = () => {
    cfg.chords = ta.value;
    const {bars, bad} = BT.parseProg(tx());
    err.textContent = bad.length ? 'Not understood: ' + bad.join(', ') : '';
    grid.replaceChildren(
      ...bars.map((b, i) => h('div', {cls: 'btb', id: 'btb' + i}, [...new Set(b.map(x => x.name))].join(' ')))
    );
    trUpd();
    push();
  };
  ta.oninput = render;
  const snap = () => ({
    style: cfg.style,
    bpm: cfg.bpm,
    inst: cfg.inst,
    bass: cfg.bass,
    kit: cfg.kit,
    chords: ta.value,
    root: cfg.root || '',
    mix: {...cfg.mix}
  });
  const apply = p => {
    Object.assign(
      cfg,
      BT.norm({
        style: p.style,
        bpm: p.bpm,
        inst: p.inst,
        bass: p.bass,
        kit: p.kit,
        chords: p.chords,
        root: p.root || '',
        mix: {...p.mix}
      })
    );
    Object.entries(mixIn).forEach(([k, el]) => k != 'master' && (el.value = String(cfg.mix[k])));
    styleSel.value = cfg.style;
    rootSel.value = cfg.root || '';
    keysSel.value = cfg.inst;
    bassSel.value = cfg.bass;
    kitSel.value = cfg.kit;
    ta.value = cfg.chords;
    bpmR.value = cfg.bpm;
    bpmV.textContent = cfg.bpm;
    tm = 0;
    BT.resetBv();
    render();
  };
  /* shared presets */
  const genSel = h('select', {
    style: 'flex:1;min-width:0',
    title: 'Presets of the generator',
    onchange: e => {
      const p = (st.btp || []).find(x => x.id === e.target.value);
      if (p) {
        apply(p);
        if (!P) nameIn.value = p.name;
      }
    }
  });
  const fillGen = id => {
    genSel.replaceChildren(
      h('option', {value: ''}, 'Presets…'),
      ...(st.btp || []).map(x => h('option', {value: x.id}, x.name))
    );
    genSel.value = id || '';
  };
  fillGen();
  const ib = (i, t, f) =>
    h('button', {cls: 'tb', style: 'width:34px;height:34px', title: t, onclick: f}, ic(i, 20));
  const saveGenB = ib('save', 'Save these settings as a preset (same name = overwrite)', () => {
      const nm = nameIn.value.trim() || SY[cfg.style].label + ' ' + cfg.bpm,
        list = st.btp || (st.btp = []),
        it = {id: uid(), name: nm, ...snap()},
        k = list.findIndex(x => x.name === nm);
      if (k >= 0) {
        it.id = list[k].id;
        list[k] = it;
      } else list.push(it);
      save();
      fillGen(it.id);
    }),
    delGenB = ib('delete', 'Delete the selected preset', () => {
      const id = genSel.value;
      if (!id) return;
      st.btp = (st.btp || []).filter(x => x.id !== id);
      save();
      fillGen();
    }),
    minB = ib('expand_more', 'Minimize — the backing track keeps playing', () => {
      keep = true;
      BTMIN = {o: {card: c, preset: P}, cfg, name: nameIn.value, tm, playKey, origB};
      d.close();
    });
  const shift = n => {
    tm += n;
    render();
  };
  const applyB = h(
    'button',
    {
      style: 'padding:6px 9px;flex:none;margin-left:6px',
      title:
        'Apply the transposition: the chords and the root are rewritten with it and saved with the track (otherwise the transposition is not saved)',
      onclick: () => {
        const t = total();
        if (!t) return;
        ta.value = BT.transpose(ta.value, t);
        const i = ROOTS.indexOf(cfg.root || '');
        if (i >= 0) {
          cfg.root = ROOTS[(i + t) % 12];
          rootSel.value = cfg.root;
        }
        tm = 0;
        render();
      }
    },
    ic('check', 18),
    ' Apply'
  );
  const tbtn = (t, dv) =>
    h(
      'button',
      {
        style: 'padding:6px 8px;flex:none',
        title: 'Tempo ' + t + ' BPM',
        onclick: () => {
          cfg.bpm = Math.max(50, Math.min(220, cfg.bpm + dv));
          bpmR.value = cfg.bpm;
          bpmV.textContent = cfg.bpm;
          push();
        }
      },
      t
    );
  const mine = () => BT.playing() && BT.key() === playKey;
  const playB = h(
    'button',
    {cls: 'tb g', style: 'width:38px;height:38px;flex:none', title: 'Play / stop (Space)'},
    ic(mine() ? 'stop' : 'play_arrow', 24)
  );
  const upd = () => playB.replaceChildren(ic(mine() ? 'stop' : 'play_arrow', 24)),
    un = BT.sub(upd);
  playB.onclick = () => {
    if (mine()) BT.stop();
    else BT.start(eng(), playKey);
  };
  BT.setUi(e => {
    grid.querySelectorAll('.btb.on').forEach(x => x.classList.remove('on'));
    if (!e) {
      beat.textContent = '';
      return;
    }
    const el = grid.querySelector('#btb' + e.bar);
    if (el) el.classList.add('on');
    beat.textContent = 'bar ' + (e.bar + 1) + ' · beat ' + e.beat;
  });
  const vs = BT.vols(),
    mixIn = {} /* drum, bass and keys sliders */,
    slider = (l, k) =>
      h(
        'div',
        {style: 'flex:1 1 0;min-width:0'},
        h('div', {cls: k == 'master' ? 'mcol' : 'mut', style: 'font-size:11px'}, l),
        (mixIn[k] = h('input', {
          type: 'range',
          min: '0',
          max: '1',
          step: '.01',
          value: String(k == 'master' ? BT.master() : cfg.mix[k]),
          style: 'width:100%' + (k == 'master' ? ';accent-color:var(--master)' : ''),
          oninput: e => {
            if (k == 'master') {
              vs.master = +e.target.value;
              BT.setMaster(null);
            } else {
              cfg.mix[k] = +e.target.value;
              push();
            }
          },
          onchange: () => k == 'master' && save()
        }))
      );
  const kd = e => {
    if (!d.open || e.ctrlKey || e.metaKey || e.altKey || e.code != 'Space') return;
    const t = e.target;
    if (
      t &&
      (t.isContentEditable ||
        /^(TEXTAREA|SELECT)$/.test(t.tagName) ||
        (t.tagName == 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(t.type)))
    )
      return;
    e.preventDefault();
    if (!e.repeat) playB.click();
  };
  document.addEventListener('keydown', kd, true);
  const saveIt = () => {
    const item = {name: nameIn.value.trim(), ...snap()};
    saved = true;
    if (P) Object.assign(P, item);
    else {
      const t = S.cards.find(x => x.id == c.id) || c;
      const it = {id: uid(), kind: 'bt', ...item};
      t.auds.push(it);
      (V.audSel || (V.audSel = {}))[c.id] = it.id;
    }
    save();
    d.close();
    draw();
  };
  const saveB = h(
    'button',
    {cls: 'g', onclick: saveIt, title: c ? '' : 'Open a card first to save the backing track into it'},
    ic('save', 18),
    P ? 'Save' : 'Save to card'
  );
  if (!c && !P) saveB.setAttribute('disabled', '');
  const GQ = [
    '',
    'm',
    '7',
    'maj7',
    'm7',
    'm7b5',
    'dim7',
    '9',
    'm9',
    'maj9',
    '13',
    '7alt',
    'sus4',
    '7sus4',
    '6',
    'm6',
    '7#9',
    '7b9',
    'm11',
    'maj7#11'
  ];
  const genChords = n => {
    const out = [];
    let prev = '';
    for (let i = 0; i < n; i++) {
      let c;
      do c = ROOTS[Math.floor(Math.random() * 12)] + GQ[Math.floor(Math.random() * GQ.length)];
      while (c === prev);
      prev = c;
      out.push(c);
    }
    return out.map((x, i) => x + (i == n - 1 ? '' : i % 4 == 3 ? '\n' : ' | ')).join('');
  };
  const genN = scr(S.set.btGenN || 4, {
    label: 'Number of bars',
    min: 1,
    max: 32,
    step: 1,
    px: 22,
    fmt: v => v,
    on: v => {
      S.set.btGenN = v;
    },
    done: () => save()
  });
  const genRow = h(
    'div',
    {style: 'display:flex;flex-direction:column;gap:6px;align-items:center;justify-content:center;flex:none'},
    genN,
    h(
      'button',
      {
        style: 'padding:6px 9px;flex:none',
        title:
          'Generate a random progression with this number of chords (drag the number up/down to change it)',
        onclick: () => {
          ta.value = genChords(S.set.btGenN || 4);
          tm = 0;
          render();
        }
      },
      ic('casino', 22)
    )
  );
  const lab = (t, el, sty) =>
    h('div', {style: sty || 'min-width:0'}, h('div', {cls: 'mut', style: 'font-size:11px'}, t), el);
  d.append(
    h(
      'div',
      {style: 'display:flex;gap:2px;align-items:center;margin:30px 0 8px'},
      genSel,
      saveGenB,
      delGenB,
      minB
    ),
    nameIn,
    h(
      'div',
      {style: 'display:flex;gap:8px;align-items:flex-end;margin:8px 0 6px'},
      lab('Style', styleSel, 'flex:1 1 auto;min-width:0'),
      lab('Root', rootSel, 'flex:0 0 70px')
    ),
    h(
      'div',
      {style: 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:0 0 8px'},
      lab('Keys', keysSel),
      lab('Bass', bassSel),
      lab('Drums', kitSel)
    ),
    h(
      'div',
      {style: 'display:flex;gap:8px;align-items:stretch'},
      h('div', {style: 'flex:1 1 auto;min-width:0'}, ta),
      genRow
    ),
    err,
    h(
      'div',
      {style: 'display:flex;flex-wrap:nowrap;gap:6px;align-items:center;margin:4px 0 6px'},
      playB,
      tbtn('−5', -5),
      bpmR,
      tbtn('+5', 5),
      bpmV
    ),
    h(
      'div',
      {style: 'display:flex;flex-wrap:nowrap;gap:6px;align-items:center;margin:0 0 8px'},
      h(
        'span',
        {style: 'display:inline-flex;color:var(--mut)', title: 'Transpose all chords'},
        ic('music_note', 20)
      ),
      h(
        'button',
        {
          style: 'padding:6px 9px;flex:none',
          title: 'Transpose all chords down a semitone',
          onclick: () => shift(-1)
        },
        '−1'
      ),
      trV,
      h(
        'button',
        {
          style: 'padding:6px 9px;flex:none',
          title: 'Transpose all chords up a semitone',
          onclick: () => shift(1)
        },
        '+1'
      ),
      h(
        'button',
        {
          style: 'padding:6px 9px;flex:none;display:inline-flex',
          title: 'Random transposition (works only here and now, like −1 / +1)',
          onclick: () => shift(1 + Math.floor(Math.random() * 11))
        },
        ic('casino', 18)
      ),
      applyB
    ),
    grid,
    beat,
    h(
      'div',
      {style: 'display:flex;gap:8px;margin:2px 0 0', title: 'Master is shared by all backing tracks; drums, bass and keys are saved with the track or preset'},
      slider('Master', 'master'),
      slider('Drums', 'd'),
      slider('Bass', 'b'),
      slider('Keys', 'k')
    ),
    h(
      'div',
      {cls: 'row', style: 'margin-top:10px;align-items:center'},
      saveB,
      h('button', {onclick: () => d.close()}, 'Close'),
      h('span', {style: 'flex:1'}),
      h('button', {cls: 'tb', title: 'Chord guide', onclick: btGuide}, ic('help_outline', 22))
    )
  );
  d.onclose = () => {
    document.removeEventListener('keydown', kd, true);
    un();
    BT.setUi(null);
    d.onclose = null;
    if (!P) {
      st.btLast = {...snap(), name: nameIn.value};
      save();
    }
    if (!keep) {
      if (playKey !== 'dlg' && BT.playing() && BT.key() === playKey) {
        const e = btCfg(cc(), P);
        BT.live(
          BT.norm({
            style: e.style,
            bpm: saved ? e.bpm : cfg.bpm,
            inst: e.inst || '',
            bass: e.bass || '',
            kit: e.kit || '',
            chords: e.chords,
            mix: {...(saved ? cfg.mix : e.mix)}
          })
        );
        BT.poke();
      } else BT.stop();
      BTMIN = null;
    }
  };
  render();
  d.showModal();
}
const BT_ROOTS = ROOTS;
function btGuide() {
  const g = h('dialog', {style: 'max-width:min(560px,94vw)'}),
    code = t =>
      h(
        'span',
        {
          style:
            'font-family:ui-monospace,Consolas,monospace;background:var(--s3);border-radius:6px;padding:1px 6px;white-space:nowrap'
        },
        t
      ),
    sec = t => h('div', {style: 'font-weight:600;margin:14px 0 4px'}, t),
    p = (...a) => h('div', {cls: 'mut', style: 'font-size:13px;margin:3px 0'}, ...a),
    row = (sym, desc) =>
      h(
        'div',
        {style: 'display:flex;gap:10px;align-items:baseline;padding:3px 0;font-size:13px'},
        h('div', {style: 'flex:0 0 150px'}, ...sym.map(x => [code(x), ' '])),
        h('div', {cls: 'mut', style: 'flex:1;min-width:0'}, desc)
      );
  g.append(
    h('button', {cls: 'xb', type: 'button', title: 'Close', onclick: () => g.close()}, ic('close', 18)),
    h('h3', {style: 'margin-top:30px'}, 'Chord guide'),
    sec('Writing a progression'),
    p(
      'Bars are separated by ',
      code('|'),
      ' or a new line. Several chords in one bar are separated by spaces: ',
      code('Dm7 G7 | Cmaj7'),
      '. Up to 4 chords per bar.'
    ),
    p(
      'Roots: C D E F G A B, with ',
      code('b'),
      ' (flat) or ',
      code('#'),
      ' (sharp): ',
      code('Bb'),
      ', ',
      code('F#m7'),
      '. A bass note after a slash: ',
      code('C/E'),
      ', ',
      code('Dm7/G'),
      '.'
    ),
    sec('Chord types (what is played)'),
    row(['C', 'C6', 'Cadd9'], 'major: 1 3 5 6'),
    row(['Cmaj7', 'CM7', 'CΔ'], 'major 7: 1 3 5 7'),
    row(['Cm7', 'C-7', 'Cm9'], 'minor 7: 1 b3 5 b7 (9 / 11 / 13 add that upper note)'),
    row(['Cm6'], 'minor 6: 1 b3 5 6'),
    row(['Cm7b5', 'Cø'], 'half-diminished: 1 b3 b5 b7'),
    row(['Cdim', 'Co', 'C°'], 'diminished: 1 b3 b5 bb7'),
    row(['Csus', 'Csus4'], 'suspended: 1 4 5 b7'),
    row(['C7', 'C9', 'C13'], 'dominant: 1 3 5 b7; the upper note is 9 (13 for “13”)'),
    row(['C7b9'], 'dominant with b9'),
    row(['C7#9'], 'dominant with #9'),
    row(['C7alt'], 'altered: 1 3 #5 b7 with b9'),
    sec('Your own voicing'),
    p(
      'Put the notes you want in parentheses right after the root. Only those notes are played (the root is not added automatically).'
    ),
    row(['C(b3b79)', 'C(b3 b7 9)'], 'degrees: b3, b7 and 9 — a Cm9 without the root and fifth'),
    row(
      ['C(Eb Bb D)', 'C(EbBbD)'],
      'the same with note names (flats and sharps allowed); each next note goes above the previous one'
    ),
    row(['G(3 b7 13)'], 'degrees can be mixed with ♭ / ♯: b3 #5 b9 #9 #11 b13'),
    row(
      ['F(317)', 'F(357)'],
      'voices sound in the written order, each one is the nearest above the previous: F(317) = A, then the F above it, then the E above that. Write 10–13 as separate words (3 5 7 11), otherwise digits are read one by one'
    ),
    row(
      ['C(b3 b7 9)/Eb'],
      'slash after the parentheses sets the bass note; otherwise the bass plays the root'
    ),
    p(
      'Degrees → semitones above the root: 1=0 · b2/b9=1 · 2=2 · b3=3 · 3=4 · 4=5 · b5/#4=6 · 5=7 · #5/b6=8 · 6=9 · b7=10 · 7=11 · 9=14 · #9=15 · 11=17 · #11=18 · b13=20 · 13=21.'
    ),
    p(
      'Notes written inside parentheses are transposed together with the rest of the chords (the −1 / +1 buttons and the root of a card).'
    ),
    sec('Examples'),
    row(['Dm7 G7 | Cmaj7'], 'ii–V–I in C'),
    row(['A7alt'], 'altered dominant'),
    row(['E(b3 b7 9 11)'], 'Em11 without root and fifth')
  );
  g.onclose = () => g.remove();
  document.body.append(g);
  g.showModal();
}
