/* app/global-input.js — Global input: drag-and-drop of files, Space key, microphone access */

document.addEventListener('dragover', e => {
  e.preventDefault();
  if (cur()) document.body.classList.add('drag');
});
document.addEventListener('dragleave', e => {
  if (!e.relatedTarget) document.body.classList.remove('drag');
});
document.addEventListener('drop', async e => {
  e.preventDefault();
  document.body.classList.remove('drag');
  const c = cur();
  if (!c) return;
  if (IMG) {
    const f0 = [...e.dataTransfer.files].find(x => x.type.startsWith('image/'));
    if (f0) IMG.setBlob(f0);
    return;
  }
  let au = null;
  for (const f of [...e.dataTransfer.files]) {
    if (f.type.startsWith('image/')) await addImg(c, f);
    else if (f.type.startsWith('audio/') && !au) au = f;
  }
  if (au) openAudioEditor({file: au, name: au.name.replace(/\.[^.]+$/, '')});
});
let MIC = null,
  micT = 0,
  MINI = null;
document.addEventListener('keydown', e => {
  if (e.code != 'Space' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const t = e.target;
  if (
    t &&
    (t.isContentEditable ||
      /^(TEXTAREA|SELECT)$/.test(t.tagName) ||
      (t.tagName == 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(t.type)))
  )
    return;
  if (document.querySelector('dialog[open]')) return;
  const c = cur();
  if (!c || !MINI || MINI.c != c.id || !c.auds.length || !document.body.contains(MINI.bar)) return;
  e.preventDefault();
  if (e.repeat) return;
  MINI.toggle();
});
document.addEventListener('keyup', e => {
  if (
    e.code == 'Space' &&
    MINI &&
    !document.querySelector('dialog[open]') &&
    document.body.contains(MINI.bar) &&
    e.target.tagName != 'INPUT' &&
    e.target.tagName != 'TEXTAREA' &&
    e.target.tagName != 'SELECT'
  )
    e.preventDefault();
});
async function getMic() {
  clearTimeout(micT);
  if (MIC && MIC.getTracks().some(t => t.readyState == 'live')) return MIC;
  MIC = await navigator.mediaDevices.getUserMedia({
    audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}
  });
  return MIC;
}
const micRelease = () => {
  clearTimeout(micT);
  return;
  micT = setTimeout(() => {
    if (MIC) MIC.getTracks().forEach(t => t.stop());
    MIC = null;
  }, 300000);
};

/* no browser context menu, except in text fields and over selected text (copy / paste) */
document.addEventListener(
  'contextmenu',
  e => {
    const field = e.target.closest?.(
        'textarea, [contenteditable]:not([contenteditable=false]), input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button])'
      ),
      sel = getSelection(),
      onSel =
        sel &&
        !sel.isCollapsed &&
        [...sel.getRangeAt(0).getClientRects()].some(
          r => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
        );
    if (!field && !onSel) e.preventDefault();
  },
  true
);
