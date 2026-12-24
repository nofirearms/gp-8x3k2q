/* cards/dialogs.js — Dialogs for moving cards between folders and for training-part presets */

function pickFolderDlg(o) {
  const d = $('#md');
  d.innerHTML = '';
  let dk = o.deck || S.deck;
  const box = h('div', {cls: 'pks'});
  const pick = fid => {
    d.close();
    o.onPick(dk, fid);
  };
  const fill = () => {
    const fs = S.folders.filter(f => f.deck == dk && !f.trash),
      rows = [];
    (function w(p, dp) {
      fs.filter(f => (f.p || null) === p).forEach(f => {
        rows.push([f, dp]);
        w(f.id, dp + 1);
      });
    })(null, 0);
    box.replaceChildren(
      ...rows.map(([f, dp]) =>
        h(
          'div',
          {
            cls:
              'fi' +
              (fstate(f.id) == 'Archived' ? ' arch' : fstate(f.id) == 'Info' ? ' info' : '') +
              (dk == o.deck && f.id === o.folder ? ' on' : ''),
            style: 'margin-left:' + dp * 14 + 'px' + (fcol(f) ? ';color:' + fcol(f) : ''),
            onclick: () => pick(f.id)
          },
          ic(fstate(f.id) == 'Archived' ? 'archive' : fstate(f.id) == 'Info' ? 'info' : 'folder', 18),
          f.name
        )
      ),
      h(
        'div',
        {cls: 'fi mut' + (dk == o.deck && o.folder === null ? ' on' : ''), onclick: () => pick(null)},
        '(no folder)'
      )
    );
    const on = box.querySelector('.fi.on');
    if (on) on.scrollIntoView({block: 'center'});
  };
  d.append(
    h('h3', {}, o.title),
    fld(
      'Deck',
      h(
        'select',
        {
          onchange: e => {
            dk = e.target.value;
            fill();
          }
        },
        S.decks.map(k => h('option', {value: k.id, selected: k.id == dk}, k.name))
      )
    ),
    box
  );
  d.showModal();
  fill();
}
function moveDlg(ids) {
  const cs = S.cards.filter(c => ids.includes(c.id)),
    c0 = cs[0] || {},
    same = cs.every(c => c.deck == c0.deck && c.folder == c0.folder);
  pickFolderDlg({
    title: 'Move ' + ids.length + ' card(s) to…',
    deck: c0.deck || S.deck,
    folder: same ? c0.folder || null : undefined,
    onPick: (dk, fid) => {
      bulkSet(ids, c => {
        c.folder = fid;
        c.deck = dk;
      });
      archDue(S.cards.filter(c => ids.includes(c.id)));
      checked.clear();
      save(...ids);
      draw();
    }
  });
}
async function savePreset(c) {
  if (!c.parts.length) {
    toast('No parts to save');
    return;
  }
  const n = await ask('Preset name', '');
  if (!n) return;
  S.presets.push({
    id: uid(),
    name: n,
    parts: c.parts.map(p => ({
      name: p.name,
      min: p.min,
      met: p.met,
      loop: p.loop,
      link: !!p.link,
      bpm: p.bpm
    }))
  });
  save();
  toast('Preset saved');
}
function presets(c) {
  const d = $('#md');
  d.innerHTML = '';
  d.append(
    h('h3', {}, 'Presets'),
    ...(S.presets.length
      ? S.presets.map(pr =>
          h(
            'div',
            {cls: 'fi'},
            h(
              'span',
              {
                style: 'flex:1;cursor:pointer',
                onclick: () => {
                  stopRun();
                  c.parts = pr.parts.map(p => ({...p, el: 0, bpm: p.bpm || c.tempo}));
                  R.pi = -1;
                  if (c.parts[0]) M.bpm = c.parts[0].bpm;
                  save();
                  d.close();
                  draw();
                }
              },
              pr.name,
              h('span', {cls: 'mut'}, ' · ' + pr.parts.length + ' parts')
            ),
            h(
              'button',
              {
                cls: 'k d',
                title: 'Delete preset',
                onclick: async () => {
                  if (await ask('Delete preset "' + pr.name + '"?')) {
                    S.presets = S.presets.filter(x => x.id != pr.id);
                    save();
                    presets(c);
                  }
                }
              },
              ic('delete', 18)
            )
          )
        )
      : [h('p', {cls: 'mut'}, 'No presets yet — save the current parts with the bookmark button.')]),
    h('div', {cls: 'row'}, h('button', {onclick: () => d.close()}, 'Close'))
  );
  if (!d.open) d.showModal();
}
