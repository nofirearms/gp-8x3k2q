/* ui/stats-ui.js — Statistics charts and modal, deck selection dialog */

function bars(labels, series, fmt, fl = 1) {
  const W = 560,
    H = 150,
    pl = 34,
    pb = 18,
    n = labels.length,
    mx = Math.max(fl, ...series.flatMap(x => x.v)),
    bw = (W - pl) / n,
    svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.style.width = '100%';
  const el = (t, a, txt) => {
    const e = document.createElementNS(NS, t);
    for (const k in a) e.setAttribute(k, a[k]);
    if (txt != null) e.textContent = txt;
    return e;
  };
  svg.append(
    el('line', {x1: pl, y1: H - pb, x2: W, y2: H - pb, style: 'stroke:var(--s3)'}),
    el('text', {x: 0, y: 10, style: 'fill:var(--mut);font-size:10px'}, fmt(mx)),
    el('text', {x: 0, y: H - pb, style: 'fill:var(--mut);font-size:10px'}, '0')
  );
  labels.forEach((l, i) => {
    const w = (bw * 0.8) / series.length;
    series.forEach((sr, j) => {
      const v = sr.v[i],
        hh = ((H - pb - 14) * v) / mx,
        r = el('rect', {
          x: pl + i * bw + bw * 0.1 + j * w,
          y: H - pb - hh,
          width: Math.max(1, w - 1),
          height: hh,
          rx: 1,
          style: 'fill:' + sr.c
        });
      r.append(el('title', {}, l + ': ' + fmt(v)));
      svg.append(r);
    });
    if (i % Math.ceil(n / 7) == 0)
      svg.append(el('text', {x: pl + i * bw, y: H - 4, style: 'fill:var(--mut);font-size:9px'}, l.slice(5)));
  });
  return svg;
}
function statsModal(title, src, one = false, live = 0) {
  const d = $('#md');
  let N = 30;
  d.classList.add('wide');
  d.onclose = () => {
    d.classList.remove('wide');
    d.onclose = null;
  };
  const render = () => {
    d.innerHTML = '';
    const H = src.hist || {},
      all = Object.entries(H).map(([k, v]) => [
        k,
        {sec: v.sec || 0, plays: v.plays || 0, added: v.added || 0}
      ]);
    /* N = 0: all time, from the first day that has any numbers */
    const first = Object.keys(H).filter(k => /^\d{4}-/.test(k)).sort()[0] || today(),
      span = N || Math.max(1, Math.round((Date.parse(today()) - Date.parse(first)) / 864e5) + 1),
      days = [...Array(span)].map((_, i) => dkey(Date.now() - (span - 1 - i) * 864e5)),
      A = {};
    days.forEach(
      k =>
        (A[k] = {sec: (H[k] || {}).sec || 0, plays: (H[k] || {}).plays || 0, added: (H[k] || {}).added || 0})
    );
    const inPeriod = N ? days.map(k => A[k]) : all.map(([, v]) => v),
      dated = inPeriod.reduce((a, v) => a + v.sec, 0),
      trained = inPeriod.filter(v => v.sec > 0).length,
      created = inPeriod.reduce((a, v) => a + v.added, 0),
      /* all time also counts the time that has no date (kept from older versions) */
      pSec = N ? dated : one ? src.total || 0 : ((src.base && src.base.sec) || 0) + dated,
      period = N ? 'last ' + N + ' days' : 'all time',
      todaySec = (H[today()] || {}).sec || 0;
    const row = (l, v) => [h('span', {cls: 'mut'}, l), h('b', {}, v)];
    d.append(
      h('h3', {}, 'Statistics · ' + title),
      h(
        'div',
        {cls: 'row', style: 'margin:0 0 6px'},
        ...[7, 30, 90, 0].map(n =>
          h(
            'button',
            {
              cls: n == N ? 'g' : '',
              onclick: () => {
                N = n;
                render();
              }
            },
            n ? n + ' days' : 'All time'
          )
        )
      ),
      h(
        'div',
        {cls: 'stat'},
        ...row('Session training time (today)', hms(todaySec)),
        ...row('Training time (' + period + ')', hms(pSec)),
        ...row('Average training time per day (' + period + ')', trained ? hms(Math.round(dated / trained)) : '—'),
        ...(one || N ? [] : row('Cards now', live)),
        ...(one ? [] : row('Cards created (' + period + ')', created))
      ),
      h('h3', {}, 'Training time per day'),
      bars(
        days,
        [{v: days.map(k => Math.round(A[k].sec / 6) / 10), c: 'var(--pri)'}],
        v => {
          const m = Math.round(v);
          if (m < 60) return v + ' min';
          return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
        },
        0.1
      ),
      ...(one
        ? []
        : [
            h('h3', {}, 'Cards added per day'),
            bars(days, [{v: days.map(k => A[k].added), c: '#0a84ff'}], v => v)
          ])
    );
  };
  render();
  d.showModal();
}
function decks() {
  const d = $('#md');
  d.innerHTML = '';
  d.append(
    h('h3', {}, 'Decks'),
    ...S.decks.map(k =>
      h(
        'div',
        {
          cls: 'fi' + (k.id == S.deck ? ' on' : ''),
          onclick: () => {
            S.deck = k.id;
            selF = null;
            save();
            d.close();
            draw();
          }
        },
        ic('folder', 18),
        h('span', {style: 'flex:1'}, k.name),
        (() => {
          const [n, t] = dueByDeck()[k.id] || [0, 0];
          return h(
            'span',
            {cls: 'cnt', style: n ? 'color:var(--pri)' : '', title: 'Cards due today / total'},
            n + ' / ' + t
          );
        })(),
        h(
          'button',
          {
            cls: 'k',
            title: 'Rename',
            onclick: async e => {
              e.stopPropagation();
              const n = await ask('Rename deck', k.name);
              if (n) {
                k.name = n;
                save();
                decks();
                draw();
              }
            }
          },
          ic('edit', 18)
        ),
        h(
          'button',
          {
            cls: 'k d',
            title: 'Delete',
            onclick: async e => {
              e.stopPropagation();
              if (S.decks.length < 2) {
                toast('Keep at least one deck');
                return;
              }
              if (await ask('Delete deck "' + k.name + '" with all its cards?')) {
                S.folders = S.folders.filter(f => f.deck != k.id);
                S.cards = S.cards.filter(c => c.deck != k.id);
                V.tabs = V.tabs.filter(x => S.cards.some(c => c.id == x));
                S.decks = S.decks.filter(x => x.id != k.id);
                if (S.deck == k.id) {
                  S.deck = S.decks[0].id;
                  selF = null;
                }
                save();
                decks();
                tabs();
                draw();
              }
            }
          },
          ic('delete', 18)
        )
      )
    ),
    h(
      'div',
      {cls: 'row'},
      h(
        'button',
        {
          cls: 'g',
          onclick: async () => {
            const n = await ask('Deck name', '');
            if (n) {
              const k = {id: uid(), name: n};
              S.decks.push(k);
              S.deck = k.id;
              selF = null;
              save();
              decks();
              draw();
            }
          }
        },
        ic('add', 18),
        'Deck'
      ),
      h('button', {onclick: () => d.close()}, 'Close')
    )
  );
  if (!d.open) d.showModal();
}
