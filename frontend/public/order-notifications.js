const SHELL_CACHE='localfind-dashboard-shell-v2';
const ASSET_CACHE='localfind-dashboard-assets-v2';
async function cacheApp(){
  try{
    const response=await fetch('/pwa-assets.json',{cache:'no-store'});
    if(!response.ok)return;
    const assets=await response.json();
    const cache=await caches.open(ASSET_CACHE);
    await Promise.all(assets.map(async path=>{if(!await cache.match(path))await cache.add(path);}));
    const shell=await caches.open(SHELL_CACHE);
    const dashboard=await fetch('/dashboard',{cache:'no-store'});
    if(!dashboard.ok)return;
    await shell.put('/dashboard',dashboard);
    const manifest=await fetch('/manifest-v2.webmanifest',{cache:'no-store'});
    if(manifest.ok)await shell.put('/manifest-v2.webmanifest',manifest.clone());
    await shell.add('/favicon-localfind-v2.svg').catch(()=>{});
    const valid=new Set(assets.map(path=>new URL(path,self.location.origin).href));
    for(const request of await cache.keys())if(request.url.includes('/assets/')&&!valid.has(request.url))await cache.delete(request);
  }catch{/* Keep the previous complete offline copy if any asset fails. */}
}
self.addEventListener('install',event=>{event.waitUntil(cacheApp());self.skipWaiting();});
self.addEventListener('message',event=>{if(event.data?.type==='CACHE_DASHBOARD')event.waitUntil(cacheApp());});
self.addEventListener('activate',event=>{event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('localfind-dashboard-')&&![SHELL_CACHE,ASSET_CACHE].includes(key)).map(key=>caches.delete(key)))),self.clients.claim()]));});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  if(request.mode==='navigate'&&url.pathname==='/dashboard'){
    event.respondWith(fetch(request).catch(async()=>await caches.match('/dashboard')||Response.error()));
    return;
  }
  if(url.pathname==='/manifest-v2.webmanifest'||url.pathname.startsWith('/icons/')||url.pathname==='/favicon-localfind-v2.svg'){
    event.respondWith(fetch(new Request(request,{cache:'no-cache'})).then(response=>{if(response.ok)caches.open(ASSET_CACHE).then(cache=>cache.put(request,response.clone()));return response;}).catch(async()=>await caches.match(request)||Response.error()));
    return;
  }
  if(url.pathname.startsWith('/assets/')){
    event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok)caches.open(ASSET_CACHE).then(cache=>cache.put(request,response.clone()));return response;})));
  }
});
self.addEventListener('push',event=>{let data={};try{data=event.data.json();}catch{/* Use a generic order notification. */}event.waitUntil(self.registration.showNotification(data.title||'New Local Find order',{body:data.body||'Open your shop dashboard to review a new request.',tag:'localfind-order-'+(data.orderId||'new'),renotify:true,icon:'/favicon-localfind-v2.svg',data:{url:'/dashboard?tab=orders'}}));});
self.addEventListener('notificationclick',event=>{event.notification.close();const url=new URL('/dashboard?tab=orders',self.location.origin).href;event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async windows=>{const existing=windows.find(w=>new URL(w.url).origin===self.location.origin);if(existing){await existing.navigate(url);return existing.focus();}return self.clients.openWindow(url);}));});
