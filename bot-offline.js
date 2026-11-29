const cacheName='le-club-bots-offline-v5';
const assets=['/jouer','/club-ui.css','/club-atmosphere.css','/preferences.css','/preferences-ui.mjs','/preferences-core.mjs','/club-nav.js','/bot-ui.mjs','/chess.js','/stockfish-18-lite-single.js','/stockfish-18-lite-single.wasm','/training-puzzles.json','/analyse','/analysis.js','/coach.css','/coach-chat.mjs','/coach-core.mjs','/stats-core.mjs','/bot-engine.mjs','/openings.json'];
const allowed=new Set(assets);
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{if(event.data!=='cache-bot'||!event.ports[0])return;event.waitUntil((async()=>{try{const cache=await caches.open(cacheName);await cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})));for(const name of await caches.keys())if(name.startsWith('le-club-bots-offline-')&&name!==cacheName)await caches.delete(name);event.ports[0].postMessage({ok:true});}catch{event.ports[0].postMessage({ok:false,error:'Téléchargement hors ligne incomplet. Vérifie la connexion et l’espace disponible.'});}})());});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!allowed.has(url.pathname))return;
 event.respondWith((async()=>{const cache=await caches.open(cacheName), path=url.pathname;if(path==='/jouer'||path==='/analyse'){const stored=await cache.match(path)??await caches.match(path);try{const net=stored?await fetch(event.request,{signal:AbortSignal.timeout(2500)}):await fetch(event.request);if(net.ok)return net;}catch{}return stored||Response.error();}return await cache.match(path)||fetch(event.request).catch(async()=>await caches.match(path)||Response.error());})());
});
