const V='gp-1.16.2',CORE=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!='GET')return;
  const same=u.origin==location.origin;if(!same&&u.hostname!='cdnjs.cloudflare.com')return;
  if(r.mode=='navigate'){
    // online: always take the fresh page; offline or slow (>4 s): use the saved copy
    e.respondWith(caches.open(V).then(async c=>{
      try{const x=await Promise.race([fetch(r),new Promise((_,j)=>setTimeout(j,4000))]);if(x.ok)c.put('index.html',x.clone());return x}
      catch(err){return (await c.match('index.html'))||Response.error()}}));return}
  e.respondWith(caches.open(V).then(async c=>{
    const m=await c.match(r);
    const net=fetch(r).then(x=>{if(x.ok||x.type=='opaque')c.put(r,x.clone());return x}).catch(()=>m||Response.error());
    return m||net}))});
