const V='gp-1.16.0',CORE=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!='GET')return;
  const same=u.origin==location.origin;if(!same&&u.hostname!='cdnjs.cloudflare.com')return;
  const nav=r.mode=='navigate';
  e.respondWith(caches.open(V).then(async c=>{
    const m=await c.match(nav?'index.html':r,{ignoreSearch:nav});
    const net=fetch(r).then(x=>{if(x.ok||x.type=='opaque')c.put(nav?'index.html':r,x.clone());return x}).catch(()=>m||Response.error());
    return m||net}))});
