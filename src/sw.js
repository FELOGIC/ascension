// Keeps Ascension working offline. The build fills in the version, so each release gets its own
// complete set of files and the old set is removed. Logs live in localStorage and are not touched here.
const C='ascension-__VERSION__',FONTS='ascension-fonts',VALLEY='ascension-valley-__VALLEY__';
const FILES=['./','app.css','vendor.js','charts.js','manifest.webmanifest','icon-180.png','icon-192.png',...['protein','water','steps','read','lang','gym','head','portrait'].map(n=>'img/'+n+'.jpg')];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('ascension-')&&k!==C&&k!==FONTS&&k!==VALLEY).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const keep=async(name,req)=>{const c=await caches.open(name),hit=await c.match(req,{ignoreSearch:name===C});if(hit)return hit;const r=await fetch(req);if(r.ok)c.put(req,r.clone());return r};
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com')e.respondWith(keep(FONTS,e.request));
  // the 3D valley is large, so it is kept from its first visit on, and fetched again only when it changes
  else if(u.origin===location.origin&&u.pathname.includes('/valley/'))e.respondWith(keep(VALLEY,e.request));
  else if(u.origin===location.origin)e.respondWith(keep(C,e.request.mode==='navigate'?new Request('./'):e.request))});
