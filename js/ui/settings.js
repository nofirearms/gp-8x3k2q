/* ui/settings.js — Settings dialog, date picker, database wipe and message boxes */

function datePick(val, cb) {
  const d = $('#md');
  let [y, m] = val.split('-').map(Number);
  m--;
  d.innerHTML = '';
  const body = h('div', {cls: 'cal'}),
    title = h('b', {style: 'flex:1;text-align:center'});
  const render = () => {
    title.textContent = new Date(y, m, 1).toLocaleString('en', {month: 'long', year: 'numeric'});
    const first = (new Date(y, m, 1).getDay() + 6) % 7,
      n = new Date(y, m + 1, 0).getDate(),
      cells = [];
    ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].forEach(x => cells.push(h('span', {cls: 'mut dw'}, x)));
    for (let i = 0; i < first; i++) cells.push(h('span'));
    for (let k = 1; k <= n; k++) {
      const key = y + '-' + p2(m + 1) + '-' + p2(k);
      cells.push(
        h(
          'button',
          {
            cls: 'dd' + (key == val ? ' on' : '') + (key == today() ? ' td' : ''),
            onclick: () => {
              d.close();
              cb(key);
            }
          },
          k
        )
      );
    }
    body.replaceChildren(...cells);
  };
  d.append(
    h('h3', {}, 'Next review date'),
    h(
      'div',
      {cls: 'row', style: 'margin:0 0 6px'},
      h(
        'button',
        {
          cls: 'ib',
          onclick: () => {
            m--;
            if (m < 0) {
              m = 11;
              y--;
            }
            render();
          }
        },
        ic('chevron_left', 20)
      ),
      title,
      h(
        'button',
        {
          cls: 'ib',
          onclick: () => {
            m++;
            if (m > 11) {
              m = 0;
              y++;
            }
            render();
          }
        },
        ic('chevron_right', 20)
      )
    ),
    body,
    h(
      'div',
      {cls: 'row'},
      h(
        'button',
        {
          onclick: () => {
            d.close();
            cb(today());
          }
        },
        'Today'
      ),
      h(
        'button',
        {
          onclick: () => {
            d.close();
            cb(addDays(1));
          }
        },
        'Tomorrow'
      )
    )
  );
  render();
  if (!d.open) d.showModal();
}
function wipeDlg() {
  const d = $('#md');
  d.innerHTML = '';
  const inp = h('input', {placeholder: 'type: delete', style: 'width:100%;margin-bottom:8px'}),
    go = h('button', {cls: 'g', disabled: '', onclick: wipeAll}, ic('delete', 18), 'Delete everything');
  inp.oninput = () => {
    if (inp.value.trim().toLowerCase() == 'delete') go.removeAttribute('disabled');
    else go.setAttribute('disabled', '');
  };
  d.append(
    h('h3', {}, 'Clear database'),
    h(
      'p',
      {},
      'This permanently deletes ALL cards, folders, decks, presets, algorithms, images, audio and settings stored in this browser. It cannot be undone. Export a backup first if you may need the data.'
    ),
    h('p', {cls: 'mut'}, 'To confirm, type the word “delete” below.'),
    inp,
    h('div', {cls: 'row'}, go, h('button', {onclick: () => d.close()}, 'Cancel'))
  );
  if (!d.open) d.showModal();
}
async function wipeAll() {
  $('#md').close();
  const d = await idb;
  V.tabs.forEach(id => {
    if (RS[id]) RS[id].run = false;
  });
  metStop();
  if (d)
    await new Promise(res => {
      try {
        const t = d.transaction(['k', 'c', 'm'], 'readwrite');
        ['k', 'c', 'm'].forEach(n => t.objectStore(n).clear());
        t.oncomplete = () => res();
        t.onerror = t.onabort = () => res();
      } catch (e) {
        res();
      }
    });
  URLS.forEach(u => URL.revokeObjectURL(u));
  URLS.clear();
  MEM.clear();
  lastCards = new Map();
  lastMeta = '';
  perCard = false;
  S = {folders: [], cards: []};
  V.tabs = [];
  V.cur = null;
  V.snap = {};
  V.mode = {};
  V.newIds = new Set();
  V.paused = null;
  V.drawer = false;
  RS = {};
  selF = null;
  selCard = null;
  checked.clear();
  normalize();
  await flush();
  tabs();
  draw();
  toast('Database cleared');
}
function alertBox(t, cb) {
  const d = $('#md');
  d.innerHTML = '';
  d.append(
    h('h3', {}, 'Message'),
    h('p', {style: 'white-space:pre-wrap'}, t),
    h('div', {cls: 'row'}, h('button', {cls: 'g', onclick: () => d.close()}, 'OK'))
  );
  d.onclose = () => {
    d.onclose = null;
    cb && cb();
  };
  d.showModal();
}
function settings() {
  const d = $('#md');
  d.innerHTML = '';
  const st = S.set,
    impIn = h('input', {
      type: 'file',
      accept: '.zip,.json,application/zip,application/json',
      style: 'display:none',
      onchange: e => {
        const f = e.target.files[0];
        e.target.value = '';
        if (f) importAll(f);
      }
    }),
    stIn = h('input', {
      type: 'file',
      accept: '.zip,.json,application/zip,application/json',
      style: 'display:none',
      onchange: e => {
        const f = e.target.files[0];
        e.target.value = '';
        if (f) statsRestore(f);
      }
    });
  const TABS = [
    ['appearance', 'Appearance'],
    ['audio', 'Audio'],
    ['training', 'Training'],
    ['hotkeys', 'Hotkeys'],
    ['data', 'Data & sync']
  ];
  const key = k =>
    h(
      'kbd',
      {
        style:
          'background:var(--s3);border-radius:6px;padding:1px 8px;font:12px ui-monospace,Consolas,monospace'
      },
      k
    );
  const hk = (keys, t) =>
    h(
      'div',
      {style: 'display:flex;gap:10px;align-items:baseline;padding:4px 0'},
      h('span', {style: 'min-width:74px'}, ...keys),
      h('span', {cls: 'mut'}, t)
    );
  const pages = {
    appearance: () => [
      fld(
        'Accent color',
        h(
          'div',
          {cls: 'row', style: 'margin:0'},
          h('input', {
            type: 'color',
            value: st.accent,
            style: 'padding:0;width:56px;height:34px',
            oninput: e => {
              st.accent = e.target.value;
              applySettings();
            },
            onchange: save
          }),
          h(
            'button',
            {
              onclick: () => {
                st.accent = '#8ee59b';
                applySettings();
                save();
                settings();
              }
            },
            'Reset'
          )
        )
      ),
      fld(
        'Archived folders color',
        h(
          'div',
          {cls: 'row', style: 'margin:0'},
          h('input', {
            type: 'color',
            value: st.archCol,
            style: 'padding:0;width:56px;height:34px',
            oninput: e => {
              st.archCol = e.target.value;
              applySettings();
            },
            onchange: save
          }),
          h(
            'button',
            {
              onclick: () => {
                st.archCol = '#d9a441';
                applySettings();
                save();
                settings();
              }
            },
            'Reset'
          )
        )
      ),
      fld(
        'Info folders color',
        h(
          'div',
          {cls: 'row', style: 'margin:0'},
          h('input', {
            type: 'color',
            value: st.infoCol,
            style: 'padding:0;width:56px;height:34px',
            oninput: e => {
              st.infoCol = e.target.value;
              applySettings();
            },
            onchange: save
          }),
          h(
            'button',
            {
              onclick: () => {
                st.infoCol = '#4aa3ff';
                applySettings();
                save();
                settings();
              }
            },
            'Reset'
          )
        )
      )
    ],
    audio: () => [
      fld(
        'Part change sound',
        h(
          'div',
          {cls: 'row', style: 'margin:0'},
          h(
            'select',
            {
              style: 'flex:1',
              onchange: e => {
                st.chimeSnd = e.target.value;
                save();
                chime('part');
              }
            },
            [
              ['chime', 'Chime'],
              ['bell', 'Bell'],
              ['blip', 'Blip'],
              ['gong', 'Soft gong'],
              ['off', 'Off']
            ].map(([v, l]) => h('option', {value: v, selected: v == (st.chimeSnd || 'chime')}, l))
          ),
          h('button', {onclick: () => chime('part')}, ic('play_arrow', 18), 'Test')
        )
      ),
      fld(
        'Part change volume',
        scr(Math.round((st.chimeVol ?? 0.6) * 100), {
          label: 'Signal volume, %',
          min: 0,
          max: 100,
          step: 5,
          px: 28,
          fmt: x => x + '%',
          on: v => {
            st.chimeVol = v / 100;
          },
          done: () => {
            save();
            chime('part');
          }
        })
      ),
      fld(
        'Metronome sound',
        h(
          'div',
          {cls: 'row', style: 'margin:0'},
          h(
            'select',
            {
              style: 'flex:1',
              onchange: e => {
                st.sound = e.target.value;
                save();
                testSound();
              }
            },
            [
              ['click', 'Classic click'],
              ['wood', 'Wood block'],
              ['beep', 'Beep'],
              ['hat', 'Hi-hat']
            ].map(([v, l]) => h('option', {value: v, selected: v == st.sound}, l))
          ),
          h('button', {onclick: testSound}, ic('play_arrow', 18), 'Test')
        )
      ),
      fld(
        'Saved audio format',
        h(
          'select',
          {
            onchange: e => {
              st.audio = e.target.value;
              save();
            }
          },
          [
            ['mp3:96', 'MP3 96 kbps'],
            ['mp3:128', 'MP3 128 kbps'],
            ['mp3:160', 'MP3 160 kbps'],
            ['mp3:192', 'MP3 192 kbps'],
            ['mp3:256', 'MP3 256 kbps'],
            ['mp3:320', 'MP3 320 kbps'],
            ['wav', 'WAV (lossless, large)']
          ].map(([v, l]) => h('option', {value: v, selected: v == st.audio}, l))
        )
      )
    ],
    training: () => [
      fld(
        'New day starts at',
        h('input', {
          type: 'time',
          value: st.dayStart,
          onchange: e => {
            st.dayStart = e.target.value || '00:00';
            save();
            toast('Day starts at ' + st.dayStart);
          }
        })
      ),
      fld('Repeat algorithms', h('button', {onclick: algosDlg}, 'Edit algorithms…'))
    ],
    hotkeys: () => [
      h('div', {cls: 'mut', style: 'font-size:12px;margin:0 0 4px 4px'}, 'Training card'),
      hk([key('Space')], 'Start / stop the selected audio track'),
      h('div', {cls: 'mut', style: 'font-size:12px;margin:10px 0 4px 4px'}, 'Audio recorder'),
      hk([key('Space')], 'Play / stop (stops the recording while recording)'),
      hk([key('R')], 'Start / stop recording'),
      h(
        'div',
        {cls: 'mut', style: 'font-size:12px;margin:10px 0 0 4px'},
        'Hotkeys are ignored while you type in a text field.'
      )
    ],
    data: () => [
      fld('OneDrive sync', syCtl()),
      fld(
        'Backup / transfer',
        h(
          'div',
          {cls: 'row', style: 'margin:0'},
          h('button', {onclick: exportAll}, ic('download', 18), 'Export data'),
          h('button', {onclick: () => impIn.click()}, 'Import…'),
          impIn,
          h(
            'button',
            {title: 'Merge only the training history from an older backup', onclick: () => stIn.click()},
            'Restore statistics…'
          ),
          stIn,
          h(
            'button',
            {title: 'Rebuild all statistics from the current cards only', onclick: statsRecalc},
            'Recalculate statistics…'
          )
        )
      ),
      fld('Clear database', h('button', {onclick: wipeDlg}, ic('delete', 18), 'Delete all data…'))
    ]
  };
  if (!pages[window.setTab]) window.setTab = 'appearance';
  const tabsEl = h(
    'div',
    {style: 'display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px'},
    ...TABS.map(([id, l]) =>
      h(
        'button',
        {
          cls: 'chip' + (id == window.setTab ? ' on' : ''),
          style: 'padding:6px 14px',
          onclick: () => {
            window.setTab = id;
            settings();
          }
        },
        l
      )
    )
  );
  d.append(
    h('h3', {}, 'Settings'),
    tabsEl,
    h('div', {style: 'min-height:280px'}, ...pages[window.setTab]()),
    h(
      'div',
      {cls: 'mut', style: 'font-size:12px;margin:2px 0 0'},
      'Guitar practice · version ' + VERSION + ' · build ' + BUILD
    ),
    h('div', {cls: 'row'}, h('button', {cls: 'g', onclick: () => d.close()}, 'Done'))
  );
  if (!d.open) d.showModal();
}
