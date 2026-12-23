/* ui/history.js — Today's training history dialog and deck statistics entry point */

let hDay = 0,
  hAll = false;
/* statistics of all decks together */
function statsAll() {
  const src = {hist: {}, base: {}},
    add = (to, from) => {
      for (const k in from) if (typeof from[k] == 'number') to[k] = (to[k] || 0) + from[k];
    };
  S.decks.forEach(d => {
    add(src.base, d.base);
    for (const k in d.hist) add(src.hist[k] || (src.hist[k] = {}), d.hist[k]);
  });
  statsModal('All decks', src, false, S.cards.filter(c => !isInfoCard(c)).length);
}
function statsDeck() {
  const dk = S.decks.find(k => k.id == S.deck);
  if (dk) statsModal(dk.name, dk, false, S.cards.filter(c => c.deck == S.deck && !isInfoCard(c)).length);
}
function historyModal() {
  const d = $('#md');
  d.innerHTML = '';
  const key = dkey(Date.now() - hDay * 864e5),
    dk0 = S.decks.find(k => k.id == S.deck);
  const rows = S.cards
      .filter(c => hAll || c.deck == S.deck)
      .map(c => ({c, x: (c.hist || {})[key]}))
      .filter(r => r.x && (r.x.sec > 0 || r.x.plays > 0))
      .sort((a, b) => (b.x.at || 0) - (a.x.at || 0) || b.x.sec - a.x.sec),
    tot = rows.reduce((a, r) => a + r.x.sec, 0);
  d.append(
    h('h3', {}, 'History' + (hAll ? ' · All decks' : dk0 ? ' · ' + dk0.name : '')),
    h(
      'div',
      {cls: 'row', style: 'justify-content:space-between;margin:0 0 6px'},
      h(
        'button',
        {
          cls: 'ib',
          title: 'Previous day',
          onclick: () => {
            hDay++;
            historyModal();
          }
        },
        ic('chevron_left', 22)
      ),
      h('b', {}, hDay ? key : 'Today · ' + key),
      h(
        'button',
        {
          cls: 'ib',
          title: 'Next day',
          style: hDay ? '' : 'visibility:hidden',
          onclick: () => {
            hDay = Math.max(0, hDay - 1);
            historyModal();
          }
        },
        ic('chevron_right', 22)
      )
    ),
    h('div', {cls: 'mut', style: 'margin-bottom:6px'}, rows.length + ' cards · ' + hms(tot)),
    ...(rows.length
      ? rows.map(r => {
          const dk = S.decks.find(k => k.id == r.c.deck);
          const tile = h(
            'div',
            {
              cls: 'tile',
              onclick: e => {
                [...tile.parentNode.querySelectorAll('.tile.sel')].forEach(x => x.classList.remove('sel'));
                tile.classList.add('sel');
              },
              style: 'cursor:pointer'
            },
            h(
              'div',
              {},
              h('b', {}, r.c.name || 'Untitled'),
              h(
                'div',
                {cls: 'mut'},
                (() => {
                  const p = [];
                  let f = S.folders.find(x => x.id == r.c.folder),
                    n = 0;
                  while (f && n++ < 50) {
                    p.unshift(f.name);
                    f = S.folders.find(x => x.id == f.p);
                  }
                  return [dk && dk.name, ...p].filter(Boolean).join(' / ');
                })()
              )
            ),
            h('span', {}, mmss(r.x.sec)),
            h(
              'button',
              {
                cls: 'tb g',
                title: 'Train',
                onclick: e => {
                  e.stopPropagation();
                  d.close();
                  openCard(r.c.id);
                }
              },
              ic('play_arrow', 22)
            ),
            h(
              'button',
              {
                cls: 'tb',
                title: 'Edit',
                onclick: e => {
                  e.stopPropagation();
                  d.close();
                  openCard(r.c.id, true);
                }
              },
              ic('edit', 22)
            )
          );
          return tile;
        })
      : [h('p', {cls: 'mut'}, 'Nothing practiced on this day.')])
  );
  d.showModal();
}
