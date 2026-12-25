/* cards/panels.js — Card side panels: training panel and edit panel */

/* panels */
function trainPanel(c) {
  M.sub = c.sub || 1;
  const fo = S.folders.find(f => f.id == c.folder);
  const info = h(
    'div',
    {cls: 'box'},
    h(
      'div',
      {style: 'display:flex;justify-content:space-between'},
      h('h2', {cls: tone(c), style: ccol(c) ? 'color:' + ccol(c) : ''}, c.name || 'Untitled'),
      h('button', {cls: 'ib', title: 'Card settings', onclick: () => setDrawer(true)}, ic('edit', 18))
    ),
    fo && h('div', {}, fpath(fo.id)),
    h('div', {}, algoOf(c).name + ' · ', h('b', {}, c.freq)),
    h('div', {}, 'Count · ', h('b', {}, c.count)),
    h('div', {}, 'Last training · ', h('b', {}, rel(c.last))),
    h('div', {}, 'Created · ', h('b', {}, new Date(c.created).toLocaleString())),
    h('div', {}, 'Training time · ', h('b', {id: 'ti'}, hms(c.time))),
    h('div', {}, 'Total training time · ', h('b', {id: 'to'}, hms(c.total)))
  );
  const partDlg = (p, i) =>
    itemDlg(
      'Part',
      p,
      [['Name', 'name']],
      () => {
        c.parts.splice(i, 1);
        stopRun();
        R.pi = -1;
        save();
        draw();
      },
      [
        fld(
          'Tempo',
          scr(p.bpm, {
            label: 'Tempo, BPM',
            min: 30,
            max: 300,
            step: 5,
            snap: true,
            px: 28,
            on: v => setBpm(c, p, v),
            done: save
          })
        ),
        fld(
          'Duration',
          scr(dur(p), {
            label: 'Duration, seconds',
            min: 5,
            max: 3600,
            step: 5,
            fmt: mmss,
            on: v => {
              p.min = v / 60;
              const e = $('#pd' + i);
              e && e.setv(v);
              upd();
            },
            done: save
          })
        ),
        h(
          'button',
          {
            style: 'margin:6px 0',
            onclick: () => {
              $('#md').close();
              const n = JSON.parse(JSON.stringify(p));
              if ('id' in n) n.id = uid();
              c.parts.push(n);
              save();
              draw();
            }
          },
          ic('content_copy', 18),
          'Duplicate'
        )
      ]
    );
  const parts = c.parts.map((p, i) =>
    pgrip(
      c,
      i,
      h(
        'div',
        {cls: 'pr' + (R.run && R.pi == i ? ' on' : '')},
        h(
          'div',
          {cls: 'pn'},
          h('span', {}, p.name),
          h('button', {cls: 'k', onclick: () => partDlg(p, i)}, ic('more_vert', 18))
        ),
        h(
          'div',
          {cls: 'pc'},
          h(
            'button',
            {
              cls: 'ib' + (p.loop ? ' g' : ''),
              title: 'Loop',
              onclick: () => {
                p.loop = !p.loop;
                save();
                draw();
              }
            },
            ic('repeat', 18)
          ),
          h(
            'button',
            {
              cls: 'ib' + (p.link ? ' g' : ''),
              title: 'Link tempo: linked parts always share one tempo',
              onclick: () => {
                p.link = !p.link;
                if (p.link) {
                  const o = c.parts.find(q => q !== p && q.link);
                  if (o) setBpm(c, p, o.bpm);
                }
                save();
                draw();
              }
            },
            ic('link', 18)
          ),
          holdBtn(
            h(
              'button',
              {
                cls: 'ib' + (p.met ? ' g' : ''),
                style: 'border-radius:50%',
                title:
                  (partTrack(c, p) ? 'Backing track: ' + partTrack(c, p).name : 'Metronome') +
                  ' — click: on / off · right click / long press: choose',
                onclick: () => {
                  p.met = !p.met;
                  save();
                  if (R.run && R.pi == i) partSound(c, p);
                  draw();
                }
              },
              ic(partTrack(c, p) ? 'piano_keys' : 'metronome', 18)
            ),
            () => partSoundDlg(c, p, i)
          ),
          Object.assign(
            scr(p.bpm, {
              label: 'Tempo, BPM',
              min: 30,
              max: 300,
              step: 5,
              snap: true,
              px: 28,
              on: v => setBpm(c, p, v),
              done: save
            }),
            {id: 'pt' + i}
          ),
          h('span', {id: 'pe' + i, cls: 'rem'}, mmss(Math.max(0, dur(p) - p.el)) + ' · '),
          Object.assign(
            scr(dur(p), {
              label: 'Duration, seconds',
              min: 5,
              max: 3600,
              step: 5,
              fmt: mmss,
              on: v => {
                const rem = dur(p) - p.el;
                p.min = v / 60;
                if (p.el > 0) p.el = Math.max(0, dur(p) - rem);
                upd();
              },
              done: save
            }),
            {id: 'pd' + i}
          ),
          h(
            'button',
            {
              cls: 'ib',
              id: 'pb' + i,
              'data-st': R.run && R.pi == i ? 'stop' : 'play_arrow',
              onclick: () => {
                if (R.run && R.pi == i) {
                  p.el = 0;
                  stopRun();
                } else playPart(i);
              }
            },
            ic(R.run && R.pi == i ? 'stop' : 'play_arrow', 20)
          )
        )
      )
    )
  );
  MINI && MINI.mp && MINI.mp.stop();
  const mp = miniPlayer(),
    selA = (V.audSel || (V.audSel = {}))[c.id],
    auds = (sortAuds(c), syncLinks(c), c.auds).map((a, i) =>
      agrip(c, a, a.kind == 'bt'
        ? btRow(c, a, i, mp)
        : h(
            'div',
            {
              cls: 'ar' + (selA === a.id ? ' on' : ''),
              onclick: e => {
                V.audSel[c.id] = a.id;
                BT.stop();
                lapStop();
                mp.start(a);
                [...e.currentTarget.parentNode.children].forEach(x => x.classList.remove('on'));
                e.currentTarget.classList.add('on');
              }
            },
            h(
              'span',
              {},
              a.link
                ? h(
                    'span',
                    {title: 'Link to the audio library', style: 'display:inline-block;vertical-align:-3px;margin-right:4px;color:var(--pri)'},
                    ic('link', 15)
                  )
                : null,
              a.name,
              h(
                'span',
                {cls: 'mut', style: 'font-size:11px;margin-left:6px'},
                [
                  a.speed && a.speed != 100 ? a.speed + '%' : '',
                  a.vol != null && a.vol != 100 ? 'vol ' + a.vol + '%' : '',
                  a.semi ? (a.semi > 0 ? '+' : '') + a.semi + ' st' : '',
                  a.loop ? 'loop' : '',
                  a.b > a.a ? a.a.toFixed(1) + '–' + a.b.toFixed(1) + 's' : ''
                ]
                  .filter(Boolean)
                  .join(' · ')
              )
            ),
            h('span', {id: 'ad' + i, cls: 'mut'}, ''),
            h(
              'button',
              {
                cls: 'k',
                title: 'Audio editor',
                onclick: e => {
                  e.stopPropagation();
                  openAudioEditor({id: a.id, name: a.name, idx: i});
                }
              },
              ic('graphic_eq', 18)
            ),
            h(
              'button',
              {
                cls: 'k',
                onclick: e => {
                  e.stopPropagation();
                  itemDlg('Audio', a, [['Name', 'name']], () => {
                    c.auds.splice(i, 1);
                    save();
                    draw();
                  });
                }
              },
              ic('more_vert', 18)
            )
          )
      )
    );
  /* a track of the card takes over from the minimized library */
  mp.bar.addEventListener('click', e => e.target.closest('button') && lapStop());
  mp.bar.addEventListener('play', lapStop, true);
  MINI = {
    c: c.id,
    mp,
    bar: mp.bar,
    stop: mp.stop,
    toggle: async () => {
      if (mp.playing() || BT.playing() || libOn()) {
        mp.stop();
        BT.stop();
        lapStop();
        return true;
      }
      const a = c.auds.find(x => x.id == V.audSel[c.id]) || c.auds[0];
      if (!a) return false;
      V.audSel[c.id] = a.id;
      if (a.kind == 'bt') {
        document
          .querySelectorAll('#left .ar')
          .forEach((x, i) => x.classList.toggle('on', c.auds[i] && c.auds[i].id == a.id));
        BT.start({...btCfg(c, a)}, a.id);
        return true;
      }
      document
        .querySelectorAll('#left .ar')
        .forEach((x, i) => x.classList.toggle('on', c.auds[i] && c.auds[i].id == a.id));
      await mp.start(a);
      return true;
    }
  };
  c.auds.forEach((a, i) => {
    if (a.kind == 'bt') return;
    mUrl(a.id).then(u => {
      const x = new Audio(u);
      x.onloadedmetadata = () => {
        const e = $('#ad' + i);
        if (e && isFinite(x.duration)) e.textContent = mmss(Math.round(x.duration));
      };
    });
  });
  const ctl = h(
    'div',
    {cls: 'box'},
    h(
      'div',
      {cls: 'row mp1', style: 'margin:0 0 4px;flex-wrap:nowrap'},
      h('span', {cls: 'mi', title: 'Metronome'}, ic('metronome', 18)),
      h('input', {
        id: 'ts',
        type: 'range',
        min: '30',
        max: '300',
        step: '5',
        value: M.bpm,
        style: 'flex:1;min-width:0',
        oninput: e => setM(+e.target.value)
      }),
      Object.assign(scr(M.bpm, {label: 'Metronome tempo, BPM', min: 30, max: 300, on: v => setM(v)}), {id: 'tv'})
    ),
    h(
      'div',
      {cls: 'row mp2', style: 'justify-content:space-between;margin:0;flex-wrap:nowrap;gap:0'},
      h(
        'button',
        {cls: 'ib', title: 'Tempo −5', onclick: () => setM(Math.round(M.bpm / 5) * 5 - 5)},
        ic('chevron_left', 22)
      ),
      h(
        'button',
        {cls: 'ib', title: 'Tempo +5', onclick: () => setM(Math.round(M.bpm / 5) * 5 + 5)},
        ic('chevron_right', 22)
      ),
      h(
        'button',
        {cls: 'ib g', id: 'mp', title: 'Metronome on/off', onclick: () => (mt ? metStop() : metStart(M.bpm))},
        ic(mt ? 'stop' : 'play_arrow', 22)
      ),
      h(
        'span',
        {cls: 'vl', title: 'Volume — drag up/down'},
        ic('volume_up', 18),
        Object.assign(
          scr(Math.round(M.vol * 100), {
            label: 'Metronome volume, %',
            min: 0,
            max: 100,
            step: 5,
            px: 28,
            wheel: 5,
            fmt: x => x + '%',
            on: v => {
              M.vol = v / 100;
            },
            done: () => {
              S.set.vol = M.vol;
              save();
            }
          }),
          {id: 'vol'}
        )
      ),
      h(
        'span',
        {cls: 'vl', title: 'Note value — drag up/down or click'},
        ic('music_note', 18),
        Object.assign(
          scr(
            Math.max(
              0,
              SUBS.findIndex(x => x[0] == M.sub)
            ),
            {
              min: 0,
              max: 3,
              px: 28,
              cyc: 4,
              fmt: i => SUBS[i][1],
              on: i => {
                M.sub = SUBS[i][0];
                c.sub = M.sub;
                bt = 0;
              },
              done: save
            }
          ),
          {id: 'sl'}
        )
      ),
      h(
        'span',
        {
          id: 'bd',
          cls: 'bd' + (M.anim ? '' : ' off'),
          title: M.flat
            ? 'Equal beats (no accent) — click: accent on the first beat, right-click: animation on/off'
            : 'Accent on the first beat — click: equal beats, right-click: animation on/off',
          onclick: () => {
            M.flat = !M.flat;
            S.set.flat = M.flat;
            save();
            const b = $('#bd');
            b.title = M.flat
              ? 'Equal beats (no accent) — click: accent on the first beat, right-click: animation on/off'
              : 'Accent on the first beat — click: equal beats, right-click: animation on/off';
            b.replaceChildren(ic(M.flat ? 'radio_button_checked' : 'radio_button_unchecked', 22));
          },
          oncontextmenu: e => {
            e.preventDefault();
            M.anim = !M.anim;
            $('#bd').classList.toggle('off', !M.anim);
          }
        },
        ic(M.flat ? 'radio_button_checked' : 'radio_button_unchecked', 22)
      )
    )
  );
  const fin2 = h(
    'div',
    {cls: 'row', style: 'margin:0'},
    h('button', {cls: 'g', style: 'flex:1', onclick: () => finish(true)}, ic('check', 20), 'Done'),
    h('button', {cls: 'd', style: 'flex:1', onclick: () => finish(false)}, ic('replay', 20), 'Again')
  );
  return [
    info,
    dicePanel(c),
    h(
      'div',
      {id: 'pl'},
      ...parts,
      h(
        'div',
        {cls: 'row', style: 'justify-content:center;margin:2px 0'},
        h(
          'button',
          {
            cls: 'tb',
            title: 'Add part',
            onclick: () => {
              c.parts.push({
                name: '',
                min: 1,
                met: true,
                loop: false,
                el: 0,
                bpm: (c.parts.at(-1) || {}).bpm || c.tempo
              });
              save();
              draw();
            }
          },
          ic('add', 22)
        ),
        h(
          'button',
          {cls: 'tb', title: 'Save parts as preset', onclick: () => savePreset(c)},
          ic('bookmark_add', 22)
        ),
        h('button', {cls: 'tb', title: 'Load preset', onclick: () => presets(c)}, ic('list', 22))
      )
    ),
    ...auds,
    c.auds.some(x => x.kind != 'bt') && mp.bar,
    c.auds.some(x => x.kind == 'bt') && btBar(c, ctl),
    ctl,
    ...(V.mode[c.id] == 'edit' ? [] : [fin2])
  ];
}
function editPanel(c) {
  const mb = (k, t) => {
    const I = pkInfo(c, k),
      sel = c[I.sel],
      n = I.get().length;
    return h(
      'button',
      {cls: 'mb', onclick: () => pickDlg(c, k, draw)},
      h(
        'span',
        {cls: sel ? '' : 'mut'},
        sel ? t + ': ' : t,
        sel ? h('b', {style: 'color:var(--pri);font-weight:400'}, sel) : null
      ),
      h('span', {cls: 'mut', style: 'margin-left:auto;font-size:12px;padding-right:6px'}, n ? n + ' ✓' : ''),
      ic('more_vert', 18)
    );
  };
  const nxt = () => {
      const a = algoOf(c),
        nd = nfreq(a.add, c.freq);
      return (
        'Done → next review in ' +
        ivl(a, c.freq) +
        ' day(s), then step ' +
        nd +
        ' · Again → tomorrow, step ' +
        nfreq(a.sub, c.freq)
      );
    },
    hint = h('div', {cls: 'mut', style: 'font-size:12px;margin:-2px 4px 6px'}, nxt());
  const num = (l, k, mn, mx) =>
    fld(
      l,
      scr(c[k], {
        label: l,
        min: mn,
        max: mx,
        on: v => {
          c[k] = v;
          hint.textContent = nxt();
        }
      })
    );
  c.tags = c.tags || [];
  return [
    fld(
      'Name',
      h('input', {
        value: c.name,
        oninput: e => {
          c.name = e.target.value;
          save();
          tabs();
        }
      })
    ),
    num('Default tempo', 'tempo', 30, 300),
    mb('root', 'Roots'),
    mb('scale', 'Scales'),
    mb('mode', 'Modes'),
    fld(
      'State',
      h(
        'select',
        {
          onchange: e => {
            c.state = e.target.value;
            if (c.state == 'Archived') c.due = today();
            save();
            draw();
          }
        },
        ST.map(s => h('option', {selected: s == c.state}, s))
      )
    ),
    fld(
      'Tags',
      tagsEd(c.tags, () => save())
    ),
    fld(
      'Deck / Folder',
      h(
        'button',
        {
          cls: 'mb',
          onclick: () =>
            pickFolderDlg({
              title: 'Deck and folder',
              deck: c.deck,
              folder: c.folder || null,
              onPick: (dk, fid) => {
                c.deck = dk;
                c.folder = fid;
                archDue([c]);
                save();
                draw();
              }
            })
        },
        (() => {
          const k = S.decks.find(x => x.id == c.deck),
            f = S.folders.find(x => x.id == c.folder),
            t = tone(c);
          return h(
            'span',
            {style: t ? 'color:var(' + (t == 'info' ? '--info' : '--arch') + ')' : ''},
            (k ? k.name : '') + ' / ' + (f ? fpath(f.id) : '—')
          );
        })(),
        ic('folder', 18)
      )
    ),
    fld(
      'Algorithm',
      h(
        'select',
        {
          onchange: e => {
            c.algo = e.target.value;
            save();
            draw();
          }
        },
        S.algos.map(a => h('option', {value: a.id, selected: a.id == c.algo}, a.name))
      )
    ),
    num('Step (frequency)', 'freq', 0, 999),
    hint,
    fld(
      'Next review date',
      h(
        'button',
        {
          cls: 'mb',
          onclick: () =>
            datePick(c.due, v => {
              c.due = v;
              save();
              draw();
            })
        },
        h('span', {}, c.due),
        ic('today', 18)
      )
    ),
    fld(
      'Comment',
      h('textarea', {
        rows: 3,
        value: c.comment,
        oninput: e => {
          c.comment = e.target.value;
          save();
          cmtUpd(c);
        }
      })
    ),
    fld(
      'Message',
      h('textarea', {
        rows: 3,
        value: c.message,
        oninput: e => {
          c.message = e.target.value;
          save();
          cmtUpd(c);
        }
      })
    ),
    (() => {
      const BS = 'display:inline-flex;align-items:center;gap:6px',
        inTr = (FMAP().get(c.folder) || {}).trash,
        T = V.trashAfter || (V.trashAfter = new Set());
      return h(
        'div',
        {style: 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;flex-wrap:nowrap'},
        h(
          'button',
          {
            style: BS + ';flex:1 1 0;min-width:0;padding:8px 10px;justify-content:center;white-space:nowrap',
            title: 'Duplicate card',
            onclick: () => dupCard(c.id)
          },
          ic('content_copy', 18),
          'Duplicate'
        ),
        h(
          'button',
          {
            style: BS + ';flex:1 1 0;min-width:0;padding:8px 10px;justify-content:center;white-space:nowrap',
            title: 'Move the card to Trash (inside Trash: delete it permanently)',
            onclick: async () => {
              const tr = (FMAP().get(c.folder) || {}).trash;
              if (tr || V.newIds.has(c.id)) {
                if (
                  !(await ask(
                    'Permanently delete this card together with all its files? This cannot be undone.'
                  ))
                )
                  return;
                archiveHist([c]);
                S.cards = S.cards.filter(x => x.id != c.id);
              } else {
                c.folder = trashOf(c.deck).id;
                archDue([c]);
                V.snap[c.id] = snapOf(c);
                save(c.id);
                toast('Moved to Trash');
              }
              closeTab();
            }
          },
          ic('delete', 18),
          (FMAP().get(c.folder) || {}).trash ? 'Delete' : 'To Trash'
        ),
        inTr
          ? null
          : (() => {
              const tb = h(
                'button',
                {
                  type: 'button',
                  cls: 'tt' + (T.has(c.id) ? ' on' : ''),
                  title:
                    'Send the card to Trash after Apply (Done / Again / Save). The session statistics are applied first.',
                  onclick: () => {
                    T.has(c.id) ? T.delete(c.id) : T.add(c.id);
                    tb.classList.toggle('on', T.has(c.id));
                  }
                },
                ic('delete', 20),
                h('span', {cls: 'bd'}, ic('check', 12))
              );
              return tb;
            })()
      );
    })()
  ];
}

function partSoundDlg(c, p, i) {
  const d = $('#md'),
    cur0 = partTrack(c, p),
    item = (a, icon, name) =>
      h(
        'div',
        {
          cls: 'fi' + ((a ? a.id : null) === (cur0 ? cur0.id : null) ? ' on' : ''),
          onclick: () => {
            if (a) p.bt = a.id;
            else delete p.bt;
            p.met = true;
            save();
            if (R.run && R.pi == i) partSound(c, p);
            d.close();
            draw();
          }
        },
        ic(icon, 18),
        h('span', {style: 'flex:1'}, name)
      );
  d.innerHTML = '';
  d.classList.remove('wide');
  d.append(
    h('h3', {}, 'Sound of the part'),
    item(null, 'metronome', 'Metronome'),
    ...(c.auds || []).filter(a => a.kind == 'bt').map(a => item(a, 'piano_keys', a.name || 'Backing track')),
    h('div', {cls: 'row'}, h('button', {onclick: () => d.close()}, 'Cancel'))
  );
  d.showModal();
}
