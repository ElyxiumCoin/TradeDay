const PREFIX='tradeday:'+self.registration.scope+':';
const KEY=PREFIX+'v11.0.0';
const assets=['./','./index.html','./avatar.jpg?v=11.0.0','./style.css?v=11.0.0','./model.js?v=11.0.0','./telegram.js?v=11.0.0','./ui.js?v=11.0.0','./app.js?v=11.0.0','./ledger.js?v=11.0.0','./portfolio.js?v=11.0.0','./portfolio.css?v=11.0.0','./sessions.js?v=11.0.0','./sessions.css?v=11.0.0','./reports.css?v=11.0.0','./exchange.js?v=11.0.0','./report.js?v=11.0.0','./cards.js?v=11.0.0','./transfer.js?v=11.0.0','./planner.js?v=11.0.0','./schedule.js?v=11.0.0','./insights.js?v=11.0.0','./desk.css?v=11.0.0','./reviews.css?v=11.0.0','./reflections.js?v=11.0.0','./reviews.js?v=11.0.0','./performance.css?v=11.0.0','./performance.js?v=11.0.0','./account-view.js?v=11.0.0','./routines.js?v=11.0.0','./day.js?v=11.0.0','./templates.js?v=11.0.0','./day.css?v=11.0.0','./week.js?v=11.0.0','./week-view.js?v=11.0.0','./week.css?v=11.0.0','./selections.js?v=11.0.0','./selection-view.js?v=11.0.0','./selection.css?v=11.0.0','./app.webmanifest?v=11.0.0','./icon180.png?v=11.0.0','./icon192.png?v=11.0.0','./icon512.png?v=11.0.0'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(KEY);
 for(const path of assets){
  const r=await fetch(path,{cache:'reload'});
  if(!r.ok||r.redirected||(!path.endsWith('.html')&&path!=='./'&&r.headers.get('content-type')?.includes('text/html')))throw Error('Offline asset unavailable');
  await cache.put(path,r);
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==KEY)await caches.delete(k);
 return self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!assets.some(path=>new URL(path,self.registration.scope).href===req.url))return;
 event.respondWith(fetch(req).catch(()=>caches.match(req)));
});
