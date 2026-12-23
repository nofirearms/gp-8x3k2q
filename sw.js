const V='gp-1.40.0',
CORE=[
  './',
  'index.html',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'css/base.css',
  'css/components.css',
  'css/extras.css',
  'js/app/boot.js',
  'js/app/global-input.js',
  'js/app/layout.js',
  'js/audio/audio-editor.js',
  'js/audio/audio-utils.js',
  'js/audio/backing-track-ui.js',
  'js/audio/backing-track.js',
  'js/audio/gapless-engine.js',
  'js/audio/metronome.js',
  'js/audio/mini-player.js',
  'js/cards/audio-library.js',
  'js/cards/dialogs.js',
  'js/cards/fretboard.js',
  'js/cards/panels.js',
  'js/cards/stage.js',
  'js/cards/tabs.js',
  'js/core/constants.js',
  'js/core/dom.js',
  'js/core/icons.js',
  'js/core/state.js',
  'js/core/utils.js',
  'js/library/library.js',
  'js/model/algorithms.js',
  'js/model/dirty.js',
  'js/model/folders.js',
  'js/stats/stats-data.js',
  'js/storage/backup.js',
  'js/storage/media.js',
  'js/storage/persist.js',
  'js/sync/onedrive-auth.js',
  'js/sync/onedrive-engine.js',
  'js/sync/onedrive-ui.js',
  'js/training/runtime.js',
  'js/ui/dialogs.js',
  'js/ui/drag.js',
  'js/ui/history.js',
  'js/ui/settings.js',
  'js/ui/stats-ui.js'
];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!='GET')return;
  const same=u.origin==location.origin;if(!same&&!['cdnjs.cloudflare.com','fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname))return;
  const nav=r.mode=='navigate';
  e.respondWith(caches.open(V).then(async c=>{
    const m=await c.match(nav?'index.html':r,{ignoreSearch:nav});
    const net=fetch(r).then(x=>{if(x.ok||x.type=='opaque')c.put(nav?'index.html':r,x.clone());return x}).catch(()=>m||Response.error());
    return m||net}))});
