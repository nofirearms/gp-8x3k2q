/* ui/dialogs.js — Shared dialogs: pickers, dice, tags, context menus, folder / algorithm dialogs */

/* dialogs */
const fld = (l, e) => h('label', {cls: 'f'}, h('span', {}, l), e);
function pkInfo(c, k) {
  if (k == 'root')
    return {
      title: 'Roots',
      list: ROOTS,
      get: () => c.rootsC,
      set: a => {
        c.rootsC = a;
      },
      sel: 'rootSel'
    };
  if (k == 'scale')
    return {
      title: 'Scales',
      list: SCALES,
      get: () => c.scalesC,
      set: a => {
        c.scalesC = a;
      },
      sel: 'scaleSel'
    };
  return {
    title: 'Modes',
    list: MODES[c.scaleSel] || [],
    get: () => c.modesC[c.scaleSel] || [],
    set: a => {
      c.modesC[c.scaleSel] = a;
    },
    sel: 'modeSel'
  };
}
function pickDlg(c, k, after) {
  const I = pkInfo(c, k);
  if (k == 'mode' && !I.list.length) {
    toast(c.scaleSel ? 'This scale has no modes' : 'Select a scale first');
    return;
  }
  const d = $('#md'),
    box = h('div', {cls: 'pks'});
  d.innerHTML = '';
  const fill = () =>
    box.replaceChildren(
      ...I.list.map(n =>
        h(
          'div',
          {cls: 'pk'},
          h('input', {
            type: 'checkbox',
            checked: I.get().includes(n),
            onchange: e => {
              const a = new Set(I.get());
              e.target.checked ? a.add(n) : a.delete(n);
              I.set([...a]);
              save();
            }
          }),
          h(
            'span',
            {
              cls: c[I.sel] == n ? 'sel' : '',
              style: 'flex:1;cursor:pointer',
              onclick: () => {
                c[I.sel] = c[I.sel] == n ? '' : n;
                if (k == 'scale' && !(MODES[c.scaleSel] || []).includes(c.modeSel)) c.modeSel = '';
                save();
                fill();
              }
            },
            n
          )
        )
      ),
      h(
        'div',
        {
          cls: 'pk',
          style: 'cursor:pointer;font-weight:600',
          onclick: () => {
            I.set([...I.list]);
            save();
            fill();
          }
        },
        h('span', {style: 'width:18px'}),
        'Tick all'
      ),
      h(
        'div',
        {
          cls: 'pk',
          style: 'cursor:pointer;font-weight:600',
          onclick: () => {
            I.set([]);
            save();
            fill();
          }
        },
        h('span', {style: 'width:18px'}),
        'Reset (untick all)'
      )
    );
  fill();
  d.append(
    h('h3', {}, I.title),
    box,
    h(
      'div',
      {cls: 'mut', style: 'font-size:12px;margin-top:6px'},
      'Tick = included in the dice roll (white). No ticks = the selected value stays fixed (green). Click a name to select it, click again to deselect.'
    )
  );
  d.onclose = () => {
    d.onclose = null;
    after && after();
  };
  d.showModal();
}
const pickRnd = a => a[Math.floor(Math.random() * a.length)];
function roll(c, which) {
  if (!which || which == 'root') {
    if (c.rootsC.length) c.rootSel = pickRnd(c.rootsC);
  }
  if (!which || which == 'scale') {
    if (c.scalesC.length) {
      c.scaleSel = pickRnd(c.scalesC);
      if (!(MODES[c.scaleSel] || []).includes(c.modeSel)) c.modeSel = '';
    }
  }
  if (!which || which == 'mode') {
    const l = MODES[c.scaleSel] || [],
      ck = (c.modesC[c.scaleSel] || []).filter(x => l.includes(x));
    if (!l.length) c.modeSel = '';
    else if (ck.length) c.modeSel = pickRnd(ck);
  }
  save();
  btLive(c);
  const d = $('#dice');
  if (d) d.replaceWith(dicePanel(c));
}
function dicePanel(c) {
  const stat = {
    root: !c.rootsC.length,
    scale: !c.scalesC.length,
    mode: !(c.modesC[c.scaleSel] || []).filter(x => (MODES[c.scaleSel] || []).includes(x)).length
  };
  const row = (k, v, cls) =>
    h(
      'div',
      {
        cls: 'dv ' + cls + (stat[k] ? ' st' : ''),
        title: stat[k] ? 'Fixed — nothing ticked in the list' : 'Click to roll only this',
        onclick: () => roll(c, k)
      },
      v || ''
    );
  return h(
    'div',
    {id: 'dice', cls: 'box', style: 'display:flex;align-items:center;justify-content:space-between;gap:8px'},
    h(
      'div',
      {style: 'min-width:0'},
      row('root', c.rootSel, 'r'),
      row('scale', c.scaleSel, 's'),
      row('mode', c.modeSel, 'm')
    ),
    h(
      'button',
      {cls: 'tb g', title: 'Roll root / scale / mode (only ticked items change)', onclick: () => roll(c)},
      ic('casino', 26)
    )
  );
}
function tagsEd(arr, onChange) {
  const box = h('div', {cls: 'tags'});
  const add = () => {
    const v = inp.value.trim().replace(/,/g, '');
    inp.value = '';
    if (v && !arr.some(x => x.toLowerCase() == v.toLowerCase())) {
      arr.push(v);
      render();
      onChange();
    }
  };
  const inp = h('input', {
    placeholder: 'Add tag…',
    style: 'flex:1;min-width:90px;padding:4px 8px',
    onkeydown: e => {
      if (e.key == 'Enter' || e.key == ',') {
        e.preventDefault();
        add();
      }
    },
    onblur: add
  });
  const render = () =>
    box.replaceChildren(
      ...arr.map((t, i) =>
        h(
          'span',
          {cls: 'tag'},
          t,
          h(
            'button',
            {
              cls: 'k',
              title: 'Remove',
              onclick: () => {
                arr.splice(i, 1);
                render();
                onChange();
              }
            },
            ic('close', 12)
          )
        )
      ),
      inp
    );
  render();
  return box;
}
function ctxMenu(x, y, items) {
  const old = $('#cm');
  if (old) old.remove();
  const cl = () => {
      document.removeEventListener('pointerdown', off, true);
      document.removeEventListener('keydown', kd, true);
    },
    off = e => {
      if (m.contains(e.target)) return;
      m.remove();
      cl();
    },
    kd = e => {
      if (e.key == 'Escape') {
        m.remove();
        cl();
      }
    };
  const m = h(
    'div',
    {id: 'cm'},
    ...items.map(([ico, l, fn]) =>
      h(
        'button',
        {
          onclick: () => {
            m.remove();
            cl();
            fn();
          }
        },
        ic(ico, 18),
        l
      )
    )
  );
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px';
  m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
  setTimeout(() => {
    document.addEventListener('pointerdown', off, true);
    document.addEventListener('keydown', kd, true);
  }, 0);
}
async function delFolder(id) {
  const f0 = FMAP().get(id);
  if (!f0 || f0.trash) return;
  if (!(await ask('Delete the folder? Its cards will be moved to Trash.'))) return;
  const i = sub(id),
    cs = S.cards.filter(c => i.includes(c.folder));
  cs.forEach(c => {
    c.folder = trashOf(c.deck).id;
  });
  archDue(cs);
  S.folders = S.folders.filter(x => !i.includes(x.id));
  if (cs.some(c => c.id == V.cur)) V.cur = null;
  V.tabs = V.tabs.filter(x => !cs.some(c => c.id == x));
  V.tabs = V.tabs.filter(x => S.cards.some(c => c.id == x));
  [...checked].forEach(x => {
    if (!S.cards.some(c => c.id == x)) checked.delete(x);
  });
  if (selCard && !S.cards.some(c => c.id == selCard)) selCard = null;
  if (i.includes(selF)) selF = null;
  save('all');
  tabs();
  draw();
}
function folderMenu(f, x, y) {
  if (f && f.trash) {
    ctxMenu(x, y, [
      [
        'delete_forever',
        'Empty trash…',
        () => {
          const ids = S.cards.filter(c => c.folder == f.id).map(c => c.id);
          ids.length ? delCards(ids) : toast('Trash is empty');
        }
      ]
    ]);
    return;
  }
  const items = [
    [
      'create_new_folder',
      f ? 'New folder inside' : 'New folder',
      () => {
        if (f) f.collapsed = false;
        folderDlg(
          {id: uid(), name: '', p: f ? f.id : null, deck: S.deck, algo: 'constant', startFreq: 1},
          true
        );
      }
    ]
  ];
  if (f && sub(f.id).length > 1)
    items.push([
      REVEAL.has(f.id) ? 'visibility_off' : 'visibility',
      REVEAL.has(f.id) ? 'Hide hidden subfolders' : 'Show hidden subfolders',
      () => {
        REVEAL.has(f.id) ? REVEAL.delete(f.id) : REVEAL.add(f.id);
        f.collapsed = false;
        draw();
      }
    ]);
  if (f)
    items.push(
      f.pin
        ? ['push_pin', 'Unpin', () => {
            delete f.pin;
            delete f.pinMsg;
            save();
            draw();
          }]
        : ['push_pin', 'Pin…', () => pinDlg(f)],
      ...(f.pin ? [['edit', 'Pin message…', () => pinDlg(f)]] : []),
      ['bar_chart', 'Statistics…', () => statsFolder(f)],
      ['edit', 'Edit folder…', () => folderDlg(f)],
      ['delete', 'Delete folder…', () => delFolder(f.id)]
    );
  ctxMenu(x, y, items);
}
/* a pinned folder is always visible in the tree, marked with a red pin; the message shows on hover */
function pinDlg(f) {
  const d = $('#md');
  if (d.open) return;
  d.innerHTML = '';
  const msg = h('input', {value: f.pinMsg || '', placeholder: 'Message (optional, shown when you hover over the pin)'}),
    ok = () => {
      f.pin = true;
      const v = msg.value.trim();
      if (v) f.pinMsg = v;
      else delete f.pinMsg;
      d.close();
      save();
      draw();
    };
  msg.onkeydown = e => {
    if (e.key == 'Enter') {
      e.preventDefault();
      ok();
    }
  };
  d.append(
    h('h3', {}, f.pin ? 'Pin message' : 'Pin folder'),
    h('div', {cls: 'mut', style: 'font-size:12px;margin:0 4px 8px'}, '“' + f.name + '” stays visible even when it has no cards for today.'),
    msg,
    h('div', {cls: 'row'}, h('button', {cls: 'g', onclick: ok}, 'OK'), h('button', {onclick: () => d.close()}, 'Cancel'))
  );
  d.showModal();
  msg.focus();
}
function moveFolderDeck(f, deckId) {
  if (!f || f.deck == deckId) return;
  const ids = sub(f.id);
  S.folders.forEach(x => {
    if (ids.includes(x.id)) x.deck = deckId;
  });
  S.cards.forEach(c => {
    if (ids.includes(c.folder)) c.deck = deckId;
  });
  f.p = null;
  save('all');
}
function folderDlg(f, isNew) {
  const d = $('#md');
  d.innerHTML = '';
  f.tags = f.tags || [];
  if (!f.cardTags) {
    f.cardTags = f.cardTag
      ? f.cardTag
          .split(',')
          .map(x => x.trim())
          .filter(Boolean)
      : [];
    delete f.cardTag;
  }
  let nd = f.deck;
  const st0 = f.state || 'Active';
  const rem = {on: false, mode: 'date', date: today(), days: 7, msg: '', ...(f.rem || {})},
    remKey = () => [rem.on, rem.mode, rem.date, rem.days].join(),
    rem0 = remKey();
  const ok = () => {
    /* the next date is counted again only when the schedule was changed */
    if (remKey() != rem0) rem.next = rem.mode == 'date' ? rem.date : inDaysKey(rem.days);
    if (rem.on || f.rem) f.rem = rem;
    const n = nm.value.trim();
    if (isNew) {
      if (!n) {
        toast('Enter a folder name');
        nm.focus();
        return;
      }
      f.name = n;
      if (nd != f.deck) {
        f.deck = nd;
        f.p = null;
      }
      NEWF.add(f.id);
      S.folders.push(f);
      if (f.deck != S.deck) S.deck = f.deck;
      selF = f.id;
      {
        let g = S.folders.find(x => x.id == f.p),
          n = 0;
        while (g && n++ < 50) {
          g.collapsed = false;
          g = S.folders.find(x => x.id == g.p);
        }
      }
      save();
      d.close();
      draw();
      return;
    }
    if (n) f.name = n;
    if ((f.state || 'Active') == 'Archived' && st0 != 'Archived')
      archDue(S.cards.filter(c => sub(f.id).includes(c.folder)));
    if (nd != f.deck) {
      const k = S.decks.find(x => x.id == nd);
      moveFolderDeck(f, nd);
      selF = null;
      toast('Moved to deck “' + (k ? k.name : '') + '”');
    }
    save();
    d.close();
    draw();
  };
  const nm = h('input', {
    value: f.name,
    onkeydown: e => {
      if (e.key == 'Enter') {
        e.preventDefault();
        ok();
      }
    }
  });
  /* the Message field is as tall as the other fields and only grows when the text needs more lines */
  const grow = t => {
    t.style.height = 'auto';
    const x = Math.min(t.scrollHeight, 150);
    t.style.height = x + 'px';
    t.style.overflowY = t.scrollHeight > 150 ? 'auto' : 'hidden';
  };
  const msg = h('textarea', {
    rows: 1,
    value: f.message || '',
    style: 'resize:none;overflow:hidden;display:block',
    oninput: e => {
      f.message = e.target.value;
      grow(e.target);
    }
  });
  const pageMain = h(
    'div',
    {},
    fld('Name', nm),
    fld(
      'Color (subfolders inherit it unless they have their own)',
      h(
        'div',
        {cls: 'row', style: 'margin:0'},
        (() => {
          const inh = fcol(FMAP().get(f.p), 1) || '#8ee59b',
            ci = h('input', {
              type: 'color',
              value: f.color || inh,
              style: 'padding:0;width:56px;height:34px',
              oninput: e => {
                f.color = e.target.value;
              }
            });
          return [
            ci,
            h(
              'button',
              {
                type: 'button',
                onclick: () => {
                  delete f.color;
                  ci.value = inh;
                }
              },
              'Reset'
            )
          ];
        })()
      )
    ),
    fld(
      'Tags',
      tagsEd(f.tags, () => save())
    ),
    fld('Message (shown when training starts on any card in this folder)', msg),
    fld(
      'State',
      h(
        'select',
        {
          onchange: e => {
            f.state = e.target.value;
          }
        },
        STF.map(x => h('option', {selected: x == (f.state || 'Active')}, x))
      )
    ),
    fld(
      'Deck (moves the folder with subfolders and all cards)',
      h(
        'select',
        {
          onchange: e => {
            nd = e.target.value;
          }
        },
        S.decks.map(k => h('option', {value: k.id, selected: k.id == f.deck}, k.name))
      )
    )
  );
  const pageDef = h(
    'div',
    {style: 'display:none'},
    h('div', {cls: 'mut', style: 'font-size:12px;margin:0 4px 10px'}, 'Defaults for new cards created in this folder.'),
    fld(
      'Default card name',
      h('input', {
        value: f.cardName || '',
        placeholder: 'Name for new cards in this folder',
        oninput: e => {
          f.cardName = e.target.value;
        }
      })
    ),
    fld(
      'Default training preset for new cards',
      h(
        'select',
        {
          onchange: e => {
            f.preset = e.target.value || null;
          }
        },
        h('option', {value: ''}, '— none (no parts) —'),
        S.presets.map(pr => h('option', {value: pr.id, selected: pr.id == f.preset}, pr.name))
      )
    ),
    fld(
      'Default algorithm for new cards',
      h(
        'select',
        {
          onchange: e => {
            f.algo = e.target.value;
          }
        },
        S.algos.map(a => h('option', {value: a.id, selected: a.id == (f.algo || 'fibonacci')}, a.name))
      )
    ),
    fld(
      'Default start step',
      scr(f.startFreq ?? 2, {
        label: 'Start step (frequency)',
        min: 0,
        max: 999,
        on: v => {
          f.startFreq = v;
        }
      })
    ),
    fld(
      'Default tags for new cards',
      tagsEd(f.cardTags, () => save())
    )
  );
  const check = (label, on, set) =>
      h(
        'label',
        {style: 'display:flex;gap:8px;align-items:center;margin:8px 4px'},
        h('input', {type: 'checkbox', checked: on, style: 'width:auto', onchange: e => set(e.target.checked)}),
        label
      ),
    dateF = fld('Date', h('input', {type: 'date', value: rem.date, onchange: e => (rem.date = e.target.value || today())})),
    daysF = fld(
      'Repeat every, days',
      scr(rem.days, {label: 'Period, days', min: 1, max: 999, on: v => (rem.days = v)})
    ),
    remMode = () => {
      dateF.style.display = rem.mode == 'date' ? '' : 'none';
      daysF.style.display = rem.mode == 'period' ? '' : 'none';
    };
  const pageRem = h(
    'div',
    {style: 'display:none'},
    check('Pinned (always visible in the tree)', !!f.pin, v => {
      if (v) f.pin = true;
      else delete f.pin;
    }),
    fld(
      'Pin message (shown on hover)',
      h('input', {value: f.pinMsg || '', oninput: e => (f.pinMsg = e.target.value.trim())})
    ),
    check('Reminder on', rem.on, v => (rem.on = v)),
    fld(
      'Remind',
      h(
        'select',
        {
          onchange: e => {
            rem.mode = e.target.value;
            remMode();
          }
        },
        h('option', {value: 'date', selected: rem.mode == 'date'}, 'On a date'),
        h('option', {value: 'period', selected: rem.mode == 'period'}, 'After a period')
      )
    ),
    dateF,
    daysF,
    fld('Reminder message', h('textarea', {rows: 2, value: rem.msg, oninput: e => (rem.msg = e.target.value)}))
  );
  remMode();
  const pages = [
    ['main', 'Folder', pageMain],
    ['rem', 'Pin & reminder', pageRem],
    ['def', 'Card defaults', pageDef]
  ];
  const tabBtns = pages.map(([id, l, pg]) =>
    h(
      'button',
      {
        type: 'button',
        cls: 'chip' + (id == 'main' ? ' on' : ''),
        style: 'padding:6px 14px',
        onclick: e => {
          tabBtns.forEach(b => b.classList.toggle('on', b === e.currentTarget));
          pages.forEach(([i2, , p2]) => (p2.style.display = i2 == id ? '' : 'none'));
          if (id == 'main') grow(msg);
        }
      },
      l
    )
  );
  d.append(
    h('h3', {}, isNew ? 'New folder' : 'Folder'),
    h('div', {style: 'display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px'}, ...tabBtns),
    pageMain,
    pageRem,
    pageDef,
    h('div', {cls: 'row'}, h('button', {cls: 'g', onclick: ok}, 'OK'))
  );
  d.showModal();
  grow(msg);
  if (isNew) nm.focus();
}
/* shown on a click on a folder whose reminder is due; Cancel keeps the "!" on the folder */
function remPopup(f) {
  const d = $('#md'),
    r = f.rem,
    date = h('input', {type: 'date', value: inDaysKey(r.days || 1), min: inDaysKey(1)}),
    done = () => {
      save();
      d.close();
      draw();
    };
  d.innerHTML = '';
  d.classList.remove('wide');
  d.append(
    h('h3', {}, 'Reminder · ' + f.name),
    h('div', {style: 'white-space:pre-wrap;margin:0 0 12px'}, r.msg || 'Reminder'),
    r.mode == 'date' ? fld('Remind again on', date) : '',
    h(
      'div',
      {cls: 'row'},
      h(
        'button',
        {
          cls: 'g',
          onclick: () => {
            if (r.mode == 'date') {
              if (date.value <= today()) return toast('Choose a later date');
              r.date = r.next = date.value;
            } else r.next = inDaysKey(r.days);
            done();
          }
        },
        r.mode == 'date' ? 'Remind then' : 'Remind in ' + r.days + (r.days == 1 ? ' day' : ' days')
      ),
      h('button', {onclick: () => d.close()}, 'Cancel'),
      h(
        'button',
        {
          onclick: () => {
            r.on = false;
            done();
          }
        },
        'Turn off'
      )
    )
  );
  d.showModal();
}
function algosDlg() {
  const d = $('#md');
  d.innerHTML = '';
  d.append(
    h('h3', {}, 'Repeat algorithms'),
    h(
      'div',
      {cls: 'mut', style: 'font-size:12px;margin-bottom:6px'},
      'Next review = today + Formula(step) days. Done: the review is in Formula(current step) days, then the step becomes the “Done” formula. Again: review tomorrow, step becomes the “Again” formula. Use [Frequency], + − * / ^, Pow(), Sqrt(), Min(), Max(), Round().'
    ),
    ...S.algos.map(a =>
      h(
        'div',
        {cls: 'tile'},
        h('div', {}, h('b', {}, a.name), h('div', {cls: 'mut', style: 'font-size:12px'}, a.formula)),
        h('button', {cls: 'ib', title: 'Edit', onclick: () => algoEdit(a)}, ic('edit', 18))
      )
    ),
    h(
      'div',
      {cls: 'row'},
      h('button', {cls: 'g', onclick: () => algoEdit(null)}, ic('add', 18), 'Algorithm'),
      h('button', {onclick: () => settings()}, 'Back')
    )
  );
  if (!d.open) d.showModal();
}
function algoEdit(a) {
  const d = $('#md');
  d.innerHTML = '';
  const o = a
      ? {...a}
      : {
          id: 'a' + uid(),
          name: 'New algorithm',
          formula: '[Frequency]',
          add: '[Frequency] + 1',
          sub: '[Frequency] - 1'
        },
    ti = k => h('input', {value: o[k], oninput: e => (o[k] = e.target.value)});
  const chk = () => [1, 2, 3, 8].every(n => [o.formula, o.add, o.sub].every(x => isFinite(fx(x, n))));
  d.append(
    h('h3', {}, a ? 'Edit algorithm' : 'New algorithm'),
    fld('Name', ti('name')),
    fld('Next review in … days', ti('formula')),
    fld('Done: new step', ti('add')),
    fld('Again: new step', ti('sub')),
    h('div', {id: 'aerr', cls: 'mut'}, ''),
    h(
      'div',
      {cls: 'row'},
      h(
        'button',
        {
          cls: 'g',
          onclick: () => {
            if (!chk()) {
              $('#aerr').textContent = 'Formula error — check the expressions';
              return;
            }
            if (a) Object.assign(a, o);
            else S.algos.push(o);
            save();
            algosDlg();
          }
        },
        'Save'
      ),
      a && S.algos.length > 1
        ? h(
            'button',
            {
              onclick: async () => {
                if (await ask('Delete this algorithm? Cards using it fall back to the first algorithm.')) {
                  S.algos = S.algos.filter(x => x !== a);
                  save();
                  algosDlg();
                }
              }
            },
            'Delete'
          )
        : null,
      h('button', {onclick: algosDlg}, 'Cancel')
    )
  );
  if (!d.open) d.showModal();
}
function itemDlg(title, o, fields, onDel, extra = []) {
  const d = $('#md');
  d.innerHTML = '';
  d.append(
    h('h3', {}, title),
    ...fields.map(([l, k]) => fld(l, h('input', {value: o[k], oninput: e => (o[k] = e.target.value)}))),
    ...extra,
    h(
      'div',
      {cls: 'row'},
      h(
        'button',
        {
          cls: 'd',
          onclick: () => {
            d.close();
            onDel();
          }
        },
        'Delete'
      ),
      h(
        'button',
        {
          cls: 'g',
          onclick: () => {
            d.close();
            save();
            draw();
          }
        },
        'OK'
      )
    )
  );
  d.showModal();
}
function multi(k, c) {
  const d = $('#md'),
    sel = new Set(c[k]);
  d.innerHTML = '';
  const box = h('div'),
    add = h('input', {placeholder: 'Add custom…', style: 'width:100%'});
  const mk = o =>
    h(
      'label',
      {cls: 'ck'},
      h('input', {
        type: 'checkbox',
        checked: sel.has(o),
        onchange: e => (e.target.checked ? sel.add(o) : sel.delete(o))
      }),
      ' ' + o
    );
  [...new Set([...OPT[k], ...c[k]])].forEach(o => box.append(mk(o)));
  d.append(
    h('h3', {}, LBL[k]),
    box,
    add,
    h(
      'div',
      {cls: 'row'},
      h(
        'button',
        {
          onclick: () => {
            const v = add.value.trim();
            if (v) {
              sel.add(v);
              box.append(mk(v));
              add.value = '';
            }
          }
        },
        'Add'
      ),
      h(
        'button',
        {
          cls: 'g',
          onclick: () => {
            c[k] = [...sel];
            save();
            d.close();
            draw();
          }
        },
        'OK'
      )
    )
  );
  d.showModal();
}
