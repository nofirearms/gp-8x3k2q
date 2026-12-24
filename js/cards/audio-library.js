/* cards/audio-library.js — Card menu, folder stats, comment box and the deck audio library */

/* ===== v1.19: card menu, folder stats, comment box, deck audio library ===== */
function cardMenu(c, x, y) {
  ctxMenu(x, y, [
    ['edit', 'Edit', () => openCard(c.id, true)],
    ['content_copy', 'Duplicate', () => dupCard(c.id)],
    ['delete', 'Delete', () => delCards([c.id])]
  ]);
}
function statsFolder(f) {
  const ids = new Set(sub(f.id));
  statsModal(f.name, f, false, S.cards.filter(c => ids.has(c.folder) && !isInfoCard(c)).length);
}
function cmtParts(c) {
  const fm = ((FMAP().get(c.folder) || {}).message || '').trim(),
    cm = (c.message || '').trim();
  return [
    c.comment ? h('div', {}, c.comment) : null,
    fm ? h('div', {cls: 'cmsg'}, fm) : null,
    cm ? h('div', {cls: 'cmsg'}, cm) : null
  ].filter(Boolean);
}
function cmtBox(c) {
  const p = cmtParts(c);
  return p.length ? h('div', {id: 'cmt'}, ...p) : null;
}
function cmtUpd(c) {
  let e = $('#cmt');
  const p = cmtParts(c);
  if (!p.length) {
    if (e) e.remove();
    return;
  }
  if (!e) {
    const t = $('#tbar');
    if (!t) return;
    e = h('div', {id: 'cmt'});
    t.before(e);
  }
  e.replaceChildren(...p);
}
let LAP = null,
  LIBSEL = null;
const lapStop = () => {
  if (LAP) {
    LAP.pause();
    cancelAnimationFrame(LAP._r);
  }
};
/* the library can be minimized: its track goes on playing and the top bar button is highlighted */
const libOn = () => !!LAP && LAP.playing();
setInterval(() => {
  const b = $('#libB');
  if (b) b.classList.toggle('g', libOn());
}, 300);
/* the player's bar stays in the document while minimized: a detached <audio> element would pause */
const libPark = () => $('#labg') || document.body.appendChild(h('div', {id: 'labg', style: 'display:none'}));
let btWas = false;
BT.sub(() => {
  if (BT.playing() && !btWas) lapStop();
  btWas = BT.playing();
});
/* links from a card to a library file: the card keeps its own playback settings */
const isLinked = (c, a) => c.auds.some(x => x.link && (x.id == a.id || (a.lid && x.lid == a.lid)));
function linkAud(c, a) {
  if (!a.lid) {
    a.lid = uid();
    save();
  }
  c.auds.push({
    id: a.id,
    lid: a.lid,
    link: true,
    name: a.name || 'audio',
    speed: a.speed,
    semi: a.semi,
    vol: a.vol,
    loop: a.loop,
    eng: a.eng,
    a: a.a,
    b: a.b,
    pos: a.pos,
    presets: (a.presets || []).map(x => ({...x}))
  });
}
/* the library file was edited and got a new id: the links follow it */
function syncLinks(c) {
  const all = S.decks.flatMap(k => k.alib || []),
    moved = new Map();
  for (const x of c.auds || []) {
    if (!x.link) continue;
    const l = all.filter(y => y.lid == x.lid);
    if (l.length && !l.some(y => y.id == x.id)) moved.set(x.lid, l[0].id);
  }
  if (moved.size)
    bulkSet([c.id], y =>
      y.auds.forEach(a => {
        if (a.link && moved.has(a.lid)) a.id = moved.get(a.lid);
      })
    );
}
function audioLibDlg() {
  const d = $('#md'),
    k = S.decks.find(x => x.id == S.deck);
  if (!k) return;
  k.alib = k.alib || [];
  const keep = libOn() && LAP.deck == k.id;
  if (!keep) {
    lapStop();
    libPark().replaceChildren();
  }
  d.innerHTML = '';
  d.classList.add('wide', 'alib');
  const mp = keep ? LAP : miniPlayer(),
    list = h('div', {cls: 'pks'});
  mp.deck = k.id;
  LAP = mp;
  const fa = h('input', {
    type: 'file',
    accept: 'audio/*',
    style: 'display:none',
    onchange: e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) {
        lapStop();
        openAudioEditor({lib: 1, file: f, name: f.name.replace(/\.[^.]+$/, ''), after: audioLibDlg});
      }
    }
  });
  k.afold = k.afold || [];
  const pickA = (a, row, play) => {
    LIBSEL = a.id;
    list.querySelectorAll('.tile.asel').forEach(x => x.classList.remove('asel'));
    row.classList.add('asel');
    if (play) mp.start(a);
    else mp.set(a);
  };
  const mkRow = a => {
    const i = k.alib.indexOf(a);
    SY.fail.delete(a.id);
    const sm = [
        a.speed && a.speed != 100 ? a.speed + '%' : '',
        a.vol != null && a.vol != 100 ? 'vol ' + a.vol + '%' : '',
        a.semi ? (a.semi > 0 ? '+' : '') + a.semi + ' st' : '',
        a.loop ? 'loop' : '',
        a.b > a.a ? a.a.toFixed(1) + '–' + a.b.toFixed(1) + 's' : ''
      ]
        .filter(Boolean)
        .join(' · '),
      du = h('span', {}, '');
    mUrl(a.id).then(u => {
      if (!u) return;
      const x = new Audio(u);
      x.onloadedmetadata = () => {
        if (isFinite(x.duration)) du.textContent = mmss(Math.round(x.duration));
      };
    });
    const row = h(
      'div',
      {
        cls: 'tile' + (LIBSEL == a.id ? ' asel' : ''),
        style:
          'margin-top:6px;cursor:pointer' +
          (a.fid && k.afold.some(f => f.id == a.fid) ? ';margin-left:18px' : ''),
        title: 'Click to select (then Play below). Drag onto a folder to move it there',
        onclick: e => {
          if (e.target.closest('button') || Date.now() - dragEnd < 300) return;
          pickA(a, row);
        }
      },
      h(
        'div',
        {},
        h('b', {}, a.name || 'Untitled'),
        a.comment ? h('div', {cls: 'mut', style: 'white-space:pre-wrap;font-size:12px'}, a.comment) : null,
        h('div', {cls: 'mut', style: 'font-size:11px'}, du, sm ? ' · ' + sm : '')
      ),
      h(
        'button',
        {
          cls: 'ib g',
          title: 'Play with the saved settings',
          onclick: () => {
            pickA(a, row, true);
          }
        },
        ic('play_arrow', 22)
      ),
      h(
        'button',
        {
          cls: 'ib',
          title: 'Open in the audio editor',
          onclick: () => {
            lapStop();
            openAudioEditor({lib: 1, id: a.id, name: a.name, idx: i, after: audioLibDlg});
          }
        },
        ic('graphic_eq', 18)
      ),
      cur()
        ? h(
            'button',
            {
              cls: 'ib' + (isLinked(cur(), a) ? ' g' : ''),
              title: isLinked(cur(), a) ? 'Already linked to this card' : 'Add a link to this card',
              onclick: () => {
                const c = cur();
                if (isLinked(c, a)) {
                  toast('Already in the card');
                  return;
                }
                linkAud(c, a);
                draw();
                build();
                toast('Link added to the card');
              }
            },
            ic('link', 18)
          )
        : null,
      h('button', {cls: 'ib', title: 'Name and comment', onclick: () => audItemDlg(k, a)}, ic('edit', 18))
    );
    return row;
  };
  const build = () => {
    const els = [],
      items = [],
      has = k.afold.length > 0,
      inF = id => k.alib.filter(a => (a.fid && k.afold.some(f => f.id == a.fid) ? a.fid : null) == id);
    const reg = (el, key) => {
      items.push({el, key});
    };
    const head = f => {
      const id = f ? f.id : '',
        n = inF(f ? f.id : null).length,
        sel = (k.asel || null) == (f ? f.id : null);
      const hd = h(
        'div',
        {
          cls: 'tile' + (sel ? ' sel' : ''),
          style: 'cursor:pointer;margin-top:8px',
          title: 'Open / close. New audio goes into the open folder you opened last.',
          onclick: () => {
            if (Date.now() - dragEnd < 300) return;
            if (f) {
              f.open = !f.open;
              if (f.open) k.asel = f.id;
              else if (k.asel == f.id) k.asel = null;
            }
            save();
            build();
          }
        },
        h(
          'span',
          {style: 'display:inline-flex;flex:none'},
          ic(f ? (f.open ? 'expand_more' : 'chevron_right') : 'folder_open', 20)
        ),
        h('b', {style: 'flex:1'}, f ? f.name : 'No folder'),
        h('span', {cls: 'mut', style: 'flex:none'}, n),
        f
          ? h(
              'button',
              {
                cls: 'ib',
                title: 'Rename / delete the folder',
                onclick: e => {
                  e.stopPropagation();
                  ctxMenu(e.clientX, e.clientY, [
                    [
                      'edit',
                      'Rename',
                      async () => {
                        const nm = await ask('Folder name', f.name);
                        if (nm) {
                          f.name = nm;
                          save();
                          build();
                        }
                      }
                    ],
                    [
                      'delete',
                      'Delete folder (audio stays in the library)',
                      () => {
                        k.alib.forEach(a => {
                          if (a.fid == f.id) delete a.fid;
                        });
                        k.afold = k.afold.filter(x => x !== f);
                        if (k.asel == f.id) k.asel = null;
                        save();
                        build();
                      }
                    ]
                  ]);
                }
              },
              ic('more_vert', 18)
            )
          : null
      );
      els.push(hd);
      reg(hd, 'f:' + id);
    };
    const addRows = arr =>
      arr.forEach(a => {
        const r = mkRow(a);
        els.push(r);
        reg(r, a.id);
        dragSort(r, r, {key: a.id, hold: 350, into: true, items: () => items, drop});
      });
    const drop = (from, to, after) => {
      const a = k.alib.find(x => x.id == from);
      if (!a) return;
      if (String(to).startsWith('f:')) {
        const fid = to.slice(2) || null;
        if (fid) a.fid = fid;
        else delete a.fid;
        const f = k.afold.find(x => x.id == fid);
        if (f) f.open = true;
      } else {
        const t = k.alib.find(x => x.id == to);
        if (!t || t === a) return;
        if (t.fid && k.afold.some(f => f.id == t.fid)) a.fid = t.fid;
        else delete a.fid;
        k.alib.splice(k.alib.indexOf(a), 1);
        const j = k.alib.indexOf(t);
        k.alib.splice(after ? j + 1 : j, 0, a);
      }
      save();
      build();
    };
    if (has)
      k.afold.forEach(f => {
        head(f);
        if (f.open) addRows(inF(f.id));
      });
    addRows(inF(null));
    if (has && !inF(null).length) {
      const z = h(
        'div',
        {
          cls: 'mut',
          style:
            'text-align:center;font-size:11px;padding:8px;margin-top:8px;border:1px dashed var(--s3);border-radius:10px'
        },
        'Drop here to take audio out of a folder'
      );
      els.push(z);
      reg(z, 'f:');
    }
    if (!k.alib.length)
      els.push(h('p', {cls: 'mut'}, 'No audio files yet. Add one from a file or record it.'));
    list.replaceChildren(...els);
  };
  build();
  if (d._lk) {
    d.removeEventListener('keydown', d._lk, true);
    d.removeEventListener('keyup', d._lu, true);
  }
  const typing = t =>
    t &&
    (t.isContentEditable ||
      /^(TEXTAREA|SELECT)$/.test(t.tagName) ||
      (t.tagName == 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(t.type)));
  d._lk = e => {
    if (e.code != 'Space' || !d.contains(list) || typing(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (mp.playing()) mp.stop();
    else mp.play();
  };
  d._lu = e => {
    if (e.code == 'Space' && d.contains(list) && !typing(e.target)) e.preventDefault();
  };
  d.addEventListener('keydown', d._lk, true);
  d.addEventListener('keyup', d._lu, true);
  if (!keep) {
    const sa = k.alib.find(x => x.id == LIBSEL);
    if (sa) mp.set(sa);
  }
  d.append(
    h('h3', {}, 'Audio library · ' + k.name),
    h('div', {cls: 'mut', style: 'font-size:12px;margin:0 0 6px'}, 'Shared by all cards in this deck.'),
    h(
      'div',
      {cls: 'row', style: 'margin:0 0 6px'},
      h('button', {cls: 'g', onclick: () => fa.click()}, ic('add', 18), 'Add from file…'),
      fa,
      h(
        'button',
        {
          onclick: () => {
            lapStop();
            openAudioEditor({lib: 1, record: 1, after: audioLibDlg});
          }
        },
        ic('mic', 18),
        'Record'
      ),
      h(
        'button',
        {
          title: 'New folder (spoiler)',
          onclick: async () => {
            const nm = await ask('Folder name', '');
            if (nm) {
              const f = {id: uid(), name: nm, open: true};
              k.afold.push(f);
              k.asel = f.id;
              save();
              build();
            }
          }
        },
        ic('create_new_folder', 18),
        'Folder'
      )
    ),
    list,
    mp.bar,
    h(
      'div',
      {cls: 'row'},
      h('button', {onclick: () => d.close()}, 'Close'),
      h('span', {style: 'flex:1'}),
      h(
        'button',
        {
          cls: 'ib',
          id: 'libMin',
          title: 'Minimize — the track keeps playing',
          onclick: () => {
            d.onclose = null;
            libPark().replaceChildren(mp.bar);
            d.close();
            d.classList.remove('wide', 'alib');
          }
        },
        ic('expand_more', 22)
      )
    )
  );
  d.onclose = () => {
    d.classList.remove('wide', 'alib');
    d.onclose = null;
    lapStop();
  };
  if (!d.open) d.showModal();
}
function audItemDlg(k, a) {
  lapStop();
  const d = $('#md');
  d.innerHTML = '';
  d.classList.remove('wide', 'alib');
  const nm2 = h('input', {value: a.name || '', style: 'width:100%'}),
    cm = h('textarea', {rows: 4, value: a.comment || '', style: 'width:100%'});
  d.append(
    h('h3', {}, 'Audio'),
    fld('Name', nm2),
    fld('Comment', cm),
    h(
      'div',
      {cls: 'row'},
      h(
        'button',
        {
          cls: 'g',
          onclick: () => {
            a.name = nm2.value.trim() || a.name || 'audio';
            a.comment = cm.value;
            save();
            audioLibDlg();
          }
        },
        'OK'
      ),
      h('button', {onclick: audioLibDlg}, 'Cancel'),
      h(
        'button',
        {
          onclick: async () => {
            if (await ask('Delete this audio from the library?')) {
              k.alib.splice(k.alib.indexOf(a), 1);
              save();
              audioLibDlg();
            }
          }
        },
        ic('delete', 18),
        'Delete'
      )
    )
  );
}
