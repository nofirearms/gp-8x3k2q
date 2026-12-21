/* app/layout.js — Main layout: side drawer, draw() renderer and clipboard paste */

function setLeft(b) {
  V.lp = b;
  const l = $('#left'),
    x = $('#lsc');
  l && l.classList.toggle('open', b);
  x && x.classList.toggle('open', b);
}
function setDrawer(b, quiet) {
  if (b && V.lp) setLeft(false);
  V.drawer = b;
  if (!b && !quiet) {
    const c = cur(),
      l = $('#left');
    if (c && l) l.replaceChildren(...trainPanel(c).filter(Boolean));
  }
  const d = $('#dr'),
    x = $('#sc');
  d && d.classList.toggle('open', b);
  x && x.classList.toggle('open', b);
}
function draw() {
  const c = cur(),
    r = $('#root'),
    dsc0 = ($('#dr') || {}).scrollTop || 0,
    keep = ['#tree', '#cl', '#rp'].map(q => [q, ($(q) || {}).scrollTop || 0]);
  r.innerHTML = '';
  if (!c) {
    libView(r);
    keep.forEach(([q, v]) => {
      const e = $(q);
      if (e) e.scrollTop = v;
    });
    return;
  }
  r.className = S.set.lpHide ? 'nolp' : '';
  r.style.display = '';
  const left = h('div', {id: 'left', cls: V.lp ? 'open' : ''});
  left.append(...trainPanel(c).filter(Boolean));
  const dsc = dsc0;
  r.append(
    left,
    h('div', {id: 'mainc'}, dpanel(), h('div', {id: 'stage'}), carousel(c), cmtBox(c), toolbar(c)),
    h('div', {id: 'sc', cls: V.drawer ? 'open' : '', onclick: () => setDrawer(false)}),
    h('div', {id: 'lsc', cls: V.lp ? 'open' : '', onclick: () => setLeft(false)}),
    h('div', {id: 'dr', cls: V.drawer ? 'open' : ''}, ...editPanel(c))
  );
  if (V.drawer && dsc) $('#dr').scrollTop = dsc;
  stage(c);
}
document.addEventListener('paste', e => {
  const c = cur();
  if (!c) return;
  const cd = e.clipboardData,
    it = cd && [...cd.items].find(x => x.type.startsWith('image/'));
  if (IMG) {
    if (it) {
      e.preventDefault();
      IMG.setBlob(it.getAsFile());
    } else if (!/INPUT|TEXTAREA/.test(document.activeElement.tagName) && IMG.setText(cd ? cd.getData('text/plain') : '')) e.preventDefault();
    return;
  }
  if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (it) {
    e.preventDefault();
    imageDlg(c, {blob: it.getAsFile()});
    return;
  }
  const tx = cd ? cd.getData('text/plain').trim() : '',
    fb = tx ? fbParse(tx) : null;
  if (fb) {
    e.preventDefault();
    imageDlg(c, {fb});
  } else if (tx && parseVideo(tx)) {
    e.preventDefault();
    imageDlg(c, {link: tx});
  }
});
(() => {
  const x = () =>
    h(
      'button',
      {cls: 'xb', title: 'Close', type: 'button', onclick: e => e.currentTarget.closest('dialog').close()},
      ic('close', 18)
    );
  ['#md', '#ae'].forEach(q => {
    const m = $(q);
    new MutationObserver(() => {
      if (!m.querySelector(':scope>.xb')) m.prepend(x());
    }).observe(m, {childList: true});
  });
  $('#dlg form').prepend(h('button', {cls: 'xb', value: 'cancel', title: 'Cancel'}, ic('close', 18)));
})();
$('#psc').onclick = closePv;
