// Offline read-only shell. Caches static files only. Never caches /api or any private response,
// and never replays writes: financial actions always need a live server answer.
const VERSION='unloq-shell-3.2.0'
const SHELL=['/','/index.html','/style.css','/engine.js','/app.js','/icon.svg','/icon-192.png','/icon-512.png','/icon-maskable-512.png','/apple-touch-icon.png','/app.webmanifest','/fonts/DMSans_400Regular.ttf','/fonts/DMSans_700Bold.ttf','/fonts/NotoSansArabic-Regular.ttf','/fonts/NotoSansArabic-Bold.ttf','/desk.webp','/phone.webp','/speaker.webp']
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())))
// Safe invalidation: a new VERSION deletes every older cache
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url)
  if(e.request.method!=='GET'||url.origin!==location.origin||url.pathname==='/api'||url.pathname.endsWith('.mp4'))return
  // Network first so updates appear immediately; cached shell only when offline
  e.respondWith(fetch(e.request).then(r=>{
    if(r.ok&&SHELL.includes(url.pathname)){const copy=r.clone();caches.open(VERSION).then(c=>c.put(e.request,copy))}
    return r
  }).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('/index.html'))))
})
