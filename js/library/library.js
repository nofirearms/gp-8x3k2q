/* library/library.js — Library view: folder tree, card list, right-hand info panel, thumbnails */

/* library */
function lib() {
  if (!V.cur) return;
  leave();
  V.cur = null;
  tabs();
  draw();
}
function openCard(id, edit) {
  V.mode[id] = edit ? 'edit' : V.mode[id] || 'train';
  if (V.tabs.includes(id)) {
    showTab(id);
    return;
  }
  V.tabs.push(id);
  V.snap[id] = snapOf(S.cards.find(c => c.id == id));
  switchTo(id, edit);
}
let qf = '',
  qc = '',
  hideEmpty = true;
const NEWF = new Set();
const CARD_SORTS = [
  ['next', 'Next training'],
  ['last', 'Last training'],
  ['created', 'Date created'],
  ['name', 'Name']
];
const sortName = () => (CARD_SORTS.find(x => x[0] == (S.set.sort || 'next')) || CARD_SORTS[0])[1];
/* default direction: name A→Z, last trained / created newest first, next training soonest first */
function cardCmp(a, b) {
  const k = S.set.sort || 'next',
    byName = () => (a.name || 'Untitled').localeCompare(b.name || 'Untitled', undefined, {numeric: true});
  if (k == 'name') return byName();
  if (k == 'last') return (b.last || 0) - (a.last || 0) || byName();
  if (k == 'created') return (b.created || 0) - (a.created || 0) || byName();
  return String(a.due).localeCompare(String(b.due)) || byName();
}
let showAF = false,
  showND = false,
  showArC = false,
  selCard = null;
const checked = new Set();
let MLIST = false;
function libView(r) {
  r.className = 'lib' + (MLIST ? ' mlist' : '');
  r.style.display = '';
  let lim = 300,
    curCs = [],
    rpStamp = '';
  let subM = new Map(),
    chAll = new Map(),
    DC = null;
  const sub = id => {
    let r = subM.get(id);
    if (!r) {
      r = [id];
      (chAll.get(id) || []).forEach(f => r.push(...sub(f.id)));
      subM.set(id, r);
    }
    return r;
  };
  const FS = new Map(S.folders.map(f => [f.id, fstate(f.id)])),
    TRS = {
      has: id => {
        const f = FMAP().get(id);
        return !!f && !!f.trash;
      }
    },
    fvis = c =>
      TRS.has(c.folder)
        ? selF === c.folder
        : showAF || (FS.get(c.folder) || 'Active') != 'Archived' || revF(c.folder),
    okc = c => (c.state || 'Active') == 'Active' && fvis(c),
    okv = c => (c.state || 'Active') != 'Archived' && fvis(c);
  const ptime = h('div', {cls: 'flt'}),
    dk = S.decks.find(k => k.id == S.deck),
    tree = h('div', {id: 'tree'}),
    cl = h('div', {id: 'cl'}),
    title = h('h2', {cls: 'lt'}),
    cnt = h('span', {cls: 'mut'}),
    ftg = h('div', {cls: 'tags', style: 'margin:0 0 6px'}),
    pinm = h('div', {cls: 'mut pinm'}),
    rp = h('div', {id: 'rp'}),
    rsc = h('div', {id: 'rsc', onclick: () => closeRp()}),
    bulk = h('div', {cls: 'row bulk', style: 'display:none'});
  const est = ids => {
    const td = today(),
      is = ids && new Set(ids);
    let t = 0;
    S.cards.forEach(c => {
      if (
        c.deck == S.deck &&
        okc(c) &&
        (!is || is.has(c.folder)) &&
        (FS.get(c.folder) || 'Active') == 'Active' &&
        c.due <= td
      )
        t += c.parts.reduce((a, p) => a + dur(p), 0);
    });
    const m = Math.round(t / 60);
    return m
      ? ' · ≈ ' + (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min') + ' left'
      : '';
  };
  const stat = ids => {
    let n = 0,
      t = 0;
    if (!DC) return [0, 0];
    if (!ids)
      DC.forEach(v => {
        n += v[0];
        t += v[1];
      });
    else
      ids.forEach(i => {
        const v = DC.get(i);
        if (v) {
          n += v[0];
          t += v[1];
        }
      });
    return [n, t];
  };
  const bulkFill = () => {
    const n = checked.size;
    bulk.style.display = n ? 'flex' : 'none';
    bulk.replaceChildren(
      h('b', {}, n + ' selected'),
      h('button', {onclick: () => moveDlg([...checked])}, ic('folder', 18), 'Move to folder…'),
      h(
        'select',
        {
          title: 'Set state of the selected cards',
          onchange: e => {
            const v = e.target.value;
            if (!v) return;
            const ids = [...checked];
            bulkSet(ids, c => {
              c.state = v;
              if (v == 'Archived') c.due = today();
            });
            checked.clear();
            save(...ids);
            toast(ids.length + ' card(s) → ' + v);
            draw();
          }
        },
        h('option', {value: ''}, 'State…'),
        ...ST.map(x => h('option', {value: x}, x))
      ),
      h('button', {onclick: () => delCards([...checked])}, ic('delete', 18), 'Delete'),
      h(
        'button',
        {
          onclick: () => {
            checked.clear();
            fill();
          }
        },
        'Clear selection'
      )
    );
  };
  const closeRp = () => {
      rp.classList.remove('open');
      rsc.classList.remove('open');
    },
    openRp = () => {
      rp.classList.add('open');
      rsc.classList.add('open');
    },
    rpx = () => h('button', {cls: 'ib rpx', title: 'Close', onclick: closeRp}, ic('close', 20));
  const rpFill = async () => {
    const c = S.cards.find(x => x.id == selCard);
    if (!c) {
      rpStamp = '';
      rp.replaceChildren(rpx(), h('p', {cls: 'mut'}, 'Select a card to see its details.'));
      return;
    }
    try {
      const im0 = c.imgs && c.imgs[0],
        stamp = JSON.stringify([
          c.id,
          c.name,
          c.state,
          c.due,
          c.last,
          today(),
          c.created,
          c.algo,
          c.freq,
          c.count,
          c.total,
          c.tags,
          (c.parts || []).length,
          c.rootSel,
          c.scaleSel,
          c.modeSel,
          c.comment,
          c.message,
          im0 && (im0.id || (im0.vid && im0.vid.url) || (im0.fb && JSON.stringify(im0.fb))),
          ccol(c),
          c.folder,
          (c.auds || []).length,
          im0 && (im0.strokes || []).length
        ]);
      if (stamp == rpStamp) return;
      const els = cardInfo(c),
        ths = els.filter(e => e && e._ready);
      await Promise.race([Promise.all(ths.map(t => t._ready)), new Promise(r => setTimeout(r, 250))]);
      if (selCard !== c.id || !rp.isConnected) return;
      rpStamp = stamp;
      rp.replaceChildren(rpx(), ...els);
    } catch (e) {
      rpStamp = '';
      rp.replaceChildren(rpx(), h('p', {cls: 'mut'}, 'Could not show this card: ' + ((e && e.message) || e)));
    }
  };
  const fill = () => {
    _fm = null;
    trashOf(S.deck);
    _fm = null;
    subM = new Map();
    chAll = new Map();
    S.folders.forEach(f => {
      (chAll.get(f.p) || chAll.set(f.p, []).get(f.p)).push(f);
    });
    const td0 = today();
    DC = new Map();
    S.cards.forEach(c => {
      if (c.deck == S.deck && okc(c) && FS.get(c.folder) != 'Info') {
        const k = c.folder || null;
        let v = DC.get(k);
        if (!v) DC.set(k, (v = [0, 0]));
        v[1]++;
        if (c.due <= td0) v[0]++;
      }
    });
    const okm = new Map(),
      fs = S.folders.filter(f => f.deck == S.deck),
      q = qf.toLowerCase(),
      chm = new Map();
    fs.forEach(f => {
      const k = f.p || null;
      (chm.get(k) || chm.set(k, []).get(k)).push(f);
    });
    const kids = id => chm.get(id) || [],
      mt = f =>
        f.name.toLowerCase().includes(q) ||
        (f.tags || []).some(t => t.toLowerCase().includes(q)) ||
        kids(f.id).some(mt),
      showF = f =>
        f.trash
          ? !hideEmpty || f.id === selF
          : showAF || fstate(f.id) != 'Archived' || sub(f.id).includes(selF),
      okf0 = f =>
        revF(f.id) ||
        (showF(f) &&
          (!q || mt(f)) &&
          (!hideEmpty ||
            stat(sub(f.id))[0] > 0 ||
            f.id === selF ||
            fstate(f.id) == 'Info' ||
            f.pin ||
            remDue(f) ||
            sub(f.id).includes(selF) ||
            sub(f.id).some(i => (FMAP().get(i) || {}).state == 'Info' || (FMAP().get(i) || {}).pin || remDue(FMAP().get(i)))));
    const okf = f => {
      let v = okm.get(f.id);
      if (v === undefined) {
        v = !!okf0(f);
        okm.set(f.id, v);
      }
      return v;
    };
    const row = (f, d) => {
      const [n, t] = stat(f ? sub(f.id) : null),
        inf = !!f && fstate(f.id) == 'Info',
        tot = inf
          ? S.cards.filter(c => c.deck == S.deck && okv(c) && sub(f.id).includes(c.folder)).length
          : 0,
        hk = !!f && kids(f.id).some(okf),
        col = !!f && !!f.collapsed && !q,
        dts = (() => {
          if (!f || REVEAL.has(f.id)) return null;
          const ds = sub(f.id)
              .slice(1)
              .map(i => FMAP().get(i))
              .filter(Boolean),
            ar = ds.some(g => fstate(g.id) == 'Archived' && !showF(g)),
            gr = hideEmpty && ds.some(g => showF(g) && !okf(g));
          if (!ar && !gr) return null;
          return h(
            'span',
            {cls: 'dots'},
            ar ? h('i', {style: 'background:var(--arch)'}) : null,
            gr ? h('i', {style: 'background:var(--mut)'}) : null
          );
        })();
      const el = h(
        'div',
        {
          cls:
            'fi' +
            (selF === (f ? f.id : null) ? ' on' : '') +
            (n || inf || (f && f.pin) || remDue(f) ? '' : ' dim') +
            (f && fstate(f.id) == 'Archived' ? ' arch' : '') +
            (inf ? ' info' : '') +
            (f && f.trash ? ' trash' : ''),
          style: 'margin-left:' + d * 14 + 'px' + (f && fcol(f) ? ';color:' + fcol(f) : ''),
          oncontextmenu: e => {
            e.preventDefault();
            lpAt = Date.now();
            folderMenu(f, e.clientX, e.clientY);
          },
          onclick: () => {
            if (Date.now() - dragEnd < 250) return;
            selF = f ? f.id : null;
            MLIST = true;
            $('#root').classList.add('mlist');
            fill();
            if (remDue(f)) remPopup(f);
          }
        },
        hk
          ? h(
              'button',
              {
                cls: 'k',
                style: 'width:22px;height:22px;margin-left:-4px',
                title: col ? 'Expand' : 'Collapse',
                onclick: e => {
                  e.stopPropagation();
                  f.collapsed = !f.collapsed;
                  if (f.collapsed && sub(f.id).includes(selF)) selF = f.id;
                  save();
                  fill();
                }
              },
              ic(col ? 'chevron_right' : 'expand_more', 18)
            )
          : h('span', {style: 'width:18px;flex:none'}),
        h(
          'span',
          {cls: 'fico', title: (f && f.pin && f.pinMsg) || ''},
        ic(
          f
            ? f.trash
              ? 'delete'
              : fstate(f.id) == 'Archived'
                ? 'archive'
                : fstate(f.id) == 'Info'
                  ? 'info'
                  : 'folder'
            : 'apps',
          18
        ),
          f && f.pin ? h('span', {cls: 'fpin'}, ic('push_pin', 13)) : null,
          remDue(f) ? h('span', {cls: 'frem'}, '!') : null
        ),
        dts,
        h('span', {cls: 'fname', title: f ? f.name : ''}, f ? f.name : 'All'),
        h('span', {cls: 'cnt'}, inf ? String(tot) : n + ' / ' + t)
      );
      if (f) {
        el._fid = f.id;
        dragSort(el, el, {
          key: f.id,
          items: () => [...tree.children].filter(x => x._fid).map(x => ({el: x, key: x._fid})),
          drop: moveFolder,
          into: true,
          press: (x, y) => folderMenu(f, x, y)
        });
      }
      return el;
    };
    const rows = [row(null, 0)];
    (function w(p, d) {
      [...kids(p)].sort((a, b) => !!a.trash - !!b.trash).forEach(f => {
        if (okf(f)) {
          rows.push(row(f, d));
          if (!f.collapsed || q) w(f.id, d + 1);
        }
      });
    })(null, 0);
    {
      const sc = tree.scrollTop;
      tree.replaceChildren(...rows);
      tree.scrollTop = sc;
    }
    const fo = S.folders.find(f => f.id == selF),
      ids = selF ? sub(selF) : null,
      is2 = ids && new Set(ids),
      td = today(),
      st = stat(ids),
      qq = qc.toLowerCase();
    title.textContent = fo ? fo.name : 'All';
    if (fo && fo.pin)
      title.prepend(
        h('span', {style: 'display:inline-flex;vertical-align:-3px;margin-right:4px;color:#ff4d4d'}, ic('push_pin', 20))
      );
    pinm.textContent = (fo && fo.pin && fo.pinMsg) || '';
    pinm.style.display = pinm.textContent ? '' : 'none';
    title.style.color = fo
      ? fstate(fo.id) == 'Info'
        ? 'var(--info)'
        : fstate(fo.id) == 'Archived'
          ? 'var(--arch)'
          : fcol(fo)
      : '';
    {
      const cc = {i: 0, t: 0, n: 0, a: 0};
      S.cards.forEach(c => {
        if (c.deck != S.deck || (is2 && !is2.has(c.folder))) return;
        if (inArch(c)) cc.a++;
        else if (isInfoCard(c)) cc.i++;
        else if (c.due <= td) cc.t++;
        else cc.n++;
      });
      const sp = (n, col) => (n ? h('span', {style: 'color:' + col + ';margin-right:8px'}, String(n)) : null),
        es = fo && fstate(fo.id) == 'Info' ? '' : est(ids).replace(/^ · /, '');
      cnt.replaceChildren(
        ...[
          sp(cc.i, 'var(--info)'),
          sp(cc.t, 'var(--fg)'),
          sp(cc.n, 'var(--mut)'),
          sp(cc.a, 'var(--arch)'),
          es ? h('span', {cls: 'mut'}, es) : null
        ].filter(Boolean)
      );
    }
    ftg.replaceChildren(...((fo && fo.tags) || []).map(t => h('span', {cls: 'tag'}, t)));
    const vis = c =>
        TRS.has(c.folder)
          ? true
          : (c.state || 'Active') == 'Archived'
            ? showArC
            : inArch(c) /* archived by its folder: listed like the folder's other cards, whatever the date */
              ? true
              : isInfoCard(c)
              ? showND || !!selF
              : showND || c.due <= td,
      cs = S.cards
        .filter(
          c =>
            c.deck == S.deck &&
            fvis(c) &&
            (!is2 || is2.has(c.folder)) &&
            vis(c) &&
            (!qq ||
              (c.name || 'Untitled').toLowerCase().includes(qq) ||
              (c.tags || []).some(t => t.toLowerCase().includes(qq)))
        )
        .sort(
          (a, b) =>
            (isInfoCard(b) && (b.state || 'Active') != 'Archived') -
              (isInfoCard(a) && (a.state || 'Active') != 'Archived') || cardCmp(a, b) * (S.set.sortRev ? -1 : 1)
        );
    curCs = cs;
    cl.replaceChildren(
      ...(cs.length
        ? cs.slice(0, lim).map(c =>
            h(
              'div',
              {
                cls: 'tile' + (c.id == selCard ? ' sel' : '') + (tone(c) ? ' ' + tone(c) : ''),
                style: 'cursor:pointer',
                oncontextmenu: e => {
                  e.preventDefault();
                  lpAt = Date.now();
                  cardMenu(c, e.clientX, e.clientY);
                },
                onclick: e => {
                  if (Date.now() - dragEnd < 250 || e.target.closest('button,input')) return;
                  selCard = c.id;
                  cl.querySelectorAll('.tile.sel').forEach(x => x.classList.remove('sel'));
                  e.currentTarget.classList.add('sel');
                  rpFill();
                  openRp();
                }
              },
              h('input', {
                type: 'checkbox',
                checked: checked.has(c.id),
                onchange: e => {
                  e.target.checked ? checked.add(c.id) : checked.delete(c.id);
                  bulkFill();
                }
              }),
              h(
                'div',
                {},
                h('b', {style: ccol(c) ? 'color:' + ccol(c) : ''}, c.name || 'Untitled'),
                h(
                  'div',
                  {cls: 'mut'},
                  [
                    c.state == 'Info' ? 'info' : c.due > today() ? inDays(c.due) : '',
                    (() => {
                      const f = FMAP().get(c.folder);
                      return f ? fpath(f.id) : '';
                    })()
                  ]
                    .filter(Boolean)
                    .join(' · ')
                ),
                c.tags && c.tags.length
                  ? h(
                      'div',
                      {cls: 'tags', style: 'margin-top:3px'},
                      ...c.tags.map(t =>
                        h(
                          'span',
                          {
                            cls: 'tag',
                            style: 'cursor:pointer;padding:1px 8px',
                            onclick: e => {
                              e.stopPropagation();
                              qc = t;
                              draw();
                            }
                          },
                          t
                        )
                      )
                    )
                  : null
              ),
              h('button', {cls: 'ib g', title: 'Train', onclick: () => openCard(c.id)}, ic('play_arrow', 22)),
              h('button', {cls: 'ib', title: 'Edit', onclick: () => openCard(c.id, true)}, ic('edit', 18))
            )
          )
        : [h('p', {cls: 'mut'}, 'No cards.')]),
      ...(cs.length > lim
        ? [
            h(
              'button',
              {
                onclick: () => {
                  lim += 300;
                  fill();
                }
              },
              'Show more (' + (cs.length - lim) + ' left)'
            )
          ]
        : [])
    );
    [...cl.children].forEach((el, i) => {
      const c = cs[i];
      if (c && el.classList && el.classList.contains('tile'))
        dragCard(
          el,
          () => (checked.has(c.id) ? [...checked] : [c.id]),
          dropCards,
          (x, y) => cardMenu(c, x, y)
        );
    });
    {
      const est = lim => {
        let t = 0;
        S.cards.forEach(c => {
          if (
            c.deck == S.deck &&
            (c.state || 'Active') == 'Active' &&
            (FS.get(c.folder) || 'Active') == 'Active' &&
            c.due <= lim
          )
            t += c.parts.reduce((a, p) => a + dur(p), 0);
        });
        return Math.round(t / 60);
      };
      let m = est(today()),
        tm = false;
      if (!m) {
        m = est(addDays(1));
        tm = !!m;
      }
      ptime.textContent = '≈ ' + (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min');
      ptime.style.display = m ? '' : 'none';
      ptime.classList.toggle('tmr', tm);
      ptime.title = tm ? 'Estimated training time for tomorrow' : 'Estimated training time for today';
    }
    bulkFill();
    rpFill();
  };
  const left = h(
    'div',
    {id: 'left'},
    h(
      'div',
      {style: 'position:relative'},
      h(
        'button',
        {cls: 'chip', style: 'justify-content:space-between;width:100%', title: 'Decks', onclick: decks},
        h(
          'span',
          {style: 'display:inline-flex;align-items:center'},
          dk.name,
          (() => {
            const m = dueByDeck(),
              n = S.decks.filter(k => k.id != S.deck && m[k.id][0] > 0).length;
            return n ? h('span', {cls: 'bdg', title: n + ' other deck(s) have cards due today'}, n) : null;
          })()
        ),
        ic('expand_more', 20)
      )
    ),
    h('input', {
      placeholder: 'Search folders',
      value: qf,
      oninput: e => {
        qf = e.target.value;
        fill();
      }
    }),
    tree,
    h(
      'div',
      {cls: 'row', style: 'margin:0'},
      h(
        'button',
        {
          cls: 'ib',
          title: 'New folder',
          onclick: () =>
            folderDlg({id: uid(), name: '', p: null, deck: S.deck, algo: 'constant', startFreq: 1}, true)
        },
        ic('create_new_folder', 20)
      ),

      h(
        'button',
        {
          cls: 'ib' + (hideEmpty ? '' : ' g'),
          title: hideEmpty
            ? 'Show all folders'
            : 'Showing all folders — click to hide folders with no cards today',
          onclick: () => {
            hideEmpty = !hideEmpty;
            NEWF.clear();
            draw();
          }
        },
        ic(hideEmpty ? 'visibility_off' : 'visibility', 20)
      ),
      h(
        'button',
        {
          cls: 'ib' + (showAF ? ' g' : ''),
          title: showAF ? 'Hide archived folders' : 'Show archived folders',
          onclick: () => {
            showAF = !showAF;
            draw();
          }
        },
        ic('archive', 20)
      ),
      ptime
    )
  );
  const main = h(
    'div',
    {id: 'lm'},
    (() => {
      const all = [...new Set(S.cards.filter(c => c.deck == S.deck).flatMap(c => c.tags || []))].sort((a, b) => a.localeCompare(b));
      return all.length
        ? h(
            'div',
            {cls: 'tags tagbar'},
            ...all.map(t =>
              h(
                'span',
                {
                  cls: 'tag' + (qc === t ? ' on' : ''),
                  onclick: () => {
                    qc = qc === t ? '' : t;
                    draw();
                  }
                },
                t
              )
            )
          )
        : null;
    })(),
    h(
      'div',
      {cls: 'row', style: 'margin:0 0 6px'},
      h('input', {
        placeholder: 'Search cards',
        value: qc,
        style: 'flex:1;min-width:100px',
        oninput: e => {
          qc = e.target.value;
          fill();
        }
      }),
      h(
        'button',
        {
          cls: 'ib' + (showND ? ' g' : ''),
          title: showND ? 'Hide cards not due today' : 'Show cards not due today',
          onclick: () => {
            showND = !showND;
            draw();
          }
        },
        ic(showND ? 'visibility' : 'visibility_off', 20)
      ),
      h(
        'button',
        {
          cls: 'ib' + (showArC ? ' g' : ''),
          title: showArC ? 'Hide archived cards' : 'Show archived cards',
          onclick: () => {
            showArC = !showArC;
            draw();
          }
        },
        ic('archive', 20)
      ),
      h(
        'button',
        {
          cls: 'ib',
          title: 'Select all shown cards',
          onclick: () => {
            curCs.forEach(c => checked.add(c.id));
            fill();
          }
        },
        ic('select_all', 20)
      ),

      holdBtn(
        h(
          'button',
          {
            cls: 'ib',
            title: 'Sort: ' + sortName() + (S.set.sortRev ? ', reversed' : '') + ' — click: reverse order · right click / long press: sort by',
            style: 'border-radius:50%',
            onclick: () => {
              S.set.sortRev = !S.set.sortRev;
              save();
              draw();
              toast(sortName() + (S.set.sortRev ? ' · reversed' : ''));
            }
          },
          h('span', {style: 'display:inline-flex' + (S.set.sortRev ? ';transform:scaleY(-1)' : '')}, ic('sort', 20))
        ),
        b =>
            popMenu(
              b,
              'Sort by',
              CARD_SORTS.map(([k, label]) => ({
                label,
                on: k == (S.set.sort || 'next'),
                pick: () => {
                  S.set.sort = k;
                  save();
                  draw();
                }
              }))
            )
      ),
      h('button', {cls: 'g', onclick: () => newCard()}, ic('add', 18), 'Card')
    ),
    h(
      'div',
      {cls: 'row', style: 'margin:0 0 6px;align-items:center;gap:8px'},
      h(
        'button',
        {
          cls: 'ib mback',
          title: 'Back to folders',
          onclick: () => {
            MLIST = false;
            $('#root').classList.remove('mlist');
            closeRp();
          }
        },
        ic('arrow_back', 20)
      ),
      title,
      cnt
    ),
    pinm,
    ftg,
    cl,
    bulk
  );
  r.append(left, main, rp, rsc);
  fill();
}
const THC = new Map();
function thumb(im) {
  if (im.fb) return fbThumb(im);
  const cv = h('canvas', {style: 'width:100%;border-radius:12px;display:block'});
  cv._ready = new Promise(res => {
    const paint = i => {
        const W = 340,
          H = Math.round((W * i.naturalHeight) / i.naturalWidth);
        cv.width = W;
        cv.height = H;
        const x = cv.getContext('2d');
        x.drawImage(i, 0, 0, W, H);
        drawStrokes(x, im.strokes, W, H);
        res();
      },
      hit = THC.get(im.id);
    if (hit && hit.complete && hit.naturalWidth) {
      paint(hit);
      return;
    }
    const i = new Image();
    i.onload = () => {
      THC.set(im.id, i);
      if (THC.size > 80) THC.delete(THC.keys().next().value);
      paint(i);
    };
    i.onerror = () => res();
    mUrl(im.id).then(u => {
      if (u) i.src = u;
      else res();
    });
  });
  return cv;
}
