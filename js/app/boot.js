/* app/boot.js — Boot: service worker, loading the database, single-tab lock */

if ('serviceWorker' in navigator && location.protocol == 'https:')
  navigator.serviceWorker.register('sw.js').catch(() => {});

load().then(async () => {
  if (perCard) lastCards = new Map(S.cards.map(c => [c.id, JSON.stringify(c)]));
  normalize();
  await migrateMedia();
  await syBoot();
  await syInit();
  scanAll = true;
  await flush();
  tabs();
  draw();
});

/* only one tab may work with the data (and sync) at a time */
(() => {
  window.ACTIVE = true;
  if (!navigator.locks) return;
  let bc = null;
  try {
    bc = new BroadcastChannel('gp-single');
  } catch (e) {}
  const stopAll = () => {
    try {
      BT.stop();
      MINI && MINI.mp && MINI.mp.stop();
      metStop();
    } catch (e) {}
  };
  const show = (title, btn) => {
    const old = document.getElementById('single');
    if (old) old.remove();
    document.body.append(
      h(
        'div',
        {
          id: 'single',
          style:
            'position:fixed;inset:0;z-index:99999;background:var(--s1,#1c1b1f);color:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center'
        },
        h('div', {style: 'font-size:18px'}, title),
        h(
          'div',
          {cls: 'mut', style: 'max-width:340px'},
          'Only one tab can work with the data at a time, so tabs do not overwrite each other or sync in turns.'
        ),
        h('button', {cls: 'g', onclick: take}, btn)
      )
    );
  };
  const hold = steal =>
    new Promise(res => {
      let got = false;
      try {
        navigator.locks
          .request('gp-main', steal ? {steal: true} : {ifAvailable: true}, lock => {
            if (!lock) {
              res(false);
              return;
            }
            got = true;
            res(true);
            return new Promise(() => {});
          })
          .catch(async () => {
            if (!got) return;
            try {
              await flush();
            } catch (e) {}
            window.ACTIVE = false;
            stopAll();
            bc && bc.postMessage('released');
            show('This tab was taken over by another tab', 'Use this tab again');
          });
      } catch (e) {
        res(true);
      }
    });
  async function take() {
    let held = false;
    try {
      held = (await navigator.locks.query()).held.some(l => l.name == 'gp-main');
    } catch (e) {}
    const wait = new Promise(r => {
      if (!held || !bc) return r();
      const f = e => {
        if (e.data === 'released') {
          bc.removeEventListener('message', f);
          r();
        }
      };
      bc.addEventListener('message', f);
      setTimeout(r, 2000);
    });
    await hold(true);
    await wait;
    location.reload();
  }
  hold(false).then(ok => {
    if (!ok) {
      window.ACTIVE = false;
      stopAll();
      show('Guitar practice is already open in another tab', 'Use this tab here');
    }
  });
})();
