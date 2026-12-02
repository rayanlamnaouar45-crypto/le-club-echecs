import {notFoundPage} from './not-found.mjs';
import {createClubOverview} from './club-overview.mjs';
import {createCorrespondence} from './correspondence.mjs';
import {createPreferences} from './preferences-service.mjs';
import {createChallenges} from './challenges.mjs';
import {createStatsService} from './stats-service.mjs';
import {createLiveService} from './live-service.mjs';
import {createOpeningService} from './opening-service.mjs';
import {createRankings} from './rankings.mjs';
import {createCommunity} from './community.mjs';
import {createTournamentService} from './tournaments.mjs';
import {accounts,ratedUser,settleElo,archiveOnline,pool,socialVisibility} from './accounts.mjs';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises'
import {gzipSync,brotliCompressSync,constants} from 'node:zlib';
import {randomBytes,randomInt} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {Chess} from './engine.mjs';
const stats=createStatsService({pool,auth:ratedUser,origin:process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL});
const openingService=createOpeningService({pool,auth:ratedUser,origin:process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL});
const rankings=createRankings({pool,auth:ratedUser,visibility:socialVisibility,origin:process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL});
const rooms=new Map(),queue=new Map(),presence=new Map(),waiters=new Map();
const id=()=>randomBytes(18).toString('hex'), other=s=>s==='w'?'b':'w', store=process.env.ROOMS_FILE;
const presets=new Map(['1+0','2+1','3+0','3+2','5+0','5+3','10+0','10+5','15+10'].map(k=>{const [m,i]=k.split('+').map(Number);return [k,{ms:m*60000,inc:i*1000,category:m<3?'bullet':m<10?'blitz':'rapide',label:k}];}));
const terminal=r=>!!r.result||r.g.isGameOver(), kind=r=>r.category??(r.ms<180000?'bullet':r.ms<600000?'blitz':'rapide');
if(store)try{for(const [code,r] of JSON.parse(readFileSync(store,'utf8'))){if(Date.now()-r.t>86400000)continue;const g=new Chess();g.loadPgn(r.pgn);rooms.set(code,{...r,g});}}catch(e){if(e.code!=='ENOENT')throw e;}
function persist(){if(!store)return;writeFileSync(store+'.tmp',JSON.stringify([...rooms].map(([code,{g,saving,...r}])=>[code,{...r,pgn:g.pgn()}])),{mode:0o600});renameSync(store+'.tmp',store);}
function wake(code,r){r.rev=(r.rev??0)+1;for(const done of waiters.get(code)??[])done();}
function wait(code,res){return new Promise(resolve=>{const group=waiters.get(code)??new Set();waiters.set(code,group);const timer=setTimeout(done,8000);function done(){clearTimeout(timer);res.off('close',done);group.delete(done);if(!group.size)waiters.delete(code);resolve();}group.add(done);res.once('close',done);});}
function clean(now){for(const [u,q] of queue)if(now-q.seen>15000)queue.delete(u);for(const [u,t] of presence)if(now-t>15000)presence.delete(u);for(const [c,r] of rooms)if(now-r.t>86400000)rooms.delete(c);}
const active=u=>[...rooms].find(([,r])=>!terminal(r)&&(r.players?.w===u||r.players?.b===u));
function makeRoom(config,w,b=null,matched=false,ranked=false){const now=Date.now();return {w:id(),b:b?id():null,g:new Chess(),t:now,...config,ranked,matched,players:{w:w?.id??null,b:b?.id??null},profiles:{w,b},last:{w:now,b:now},offline:{w:false,b:false},round:id(),remaining:{w:config.ms,b:config.ms},since:matched?now:null,rev:1};}
const roomRecord=({g,saving,checkpointing,checkpointed,...r})=>({...r,pgn:g.pgn()});
const community=createCommunity({auth:ratedUser,presets,active,launch(preset,a,b){if(!a||!b||a.id===b.id||active(a.id)||active(b.id)||tournaments.reserved(a.id)||tournaments.reserved(b.id)||rooms.size>=1000)return null;const cfg=presets.get(preset);if(!cfg)return null;const [w,z]=randomInt(2)?[a,b]:[b,a], code=id(),r=makeRoom(cfg,w,z,true,false);r.social=true;rooms.set(code,r);queue.delete(a.id);queue.delete(b.id);return {code,rollback:()=>rooms.delete(code)};},roomAccess(code,u){const r=rooms.get(code);if(!r||terminal(r))return null;const side=r.players?.w===u?'w':r.players?.b===u?'b':null;return side?{code,token:r[side]}:null;}});
const tournaments=createTournamentService({auth:ratedUser,presets,active,clubRole:community.clubRole,clubEvent:community.clubEvent,eventResult:community.eventResult,teamResults:community.teamResults,publicClub:community.publicClub,teams:community.teams,openRoom(code,config,w,b,tournament){const r=makeRoom(config,w,b,true,true);r.tournament=tournament;rooms.set(code,r);return roomRecord(r);},restoreRoom(code,data){if(!data){rooms.delete(code);return;}const g=new Chess();g.loadPgn(data.pgn);const now=Date.now(),side=g.turn();if(data.since&&!data.result&&!g.isGameOver()){const saved=data.checkpointAt??data.t;const gone=Math.min(data.remaining[side],Math.max(0,saved-data.since));data.turnCarry=(data.turnCarry??0)+gone;data.remaining[side]=Math.max(0,data.remaining[side]-gone);data.since=now;}rooms.set(code,{...data,g,t:now,last:{w:now,b:now},offline:{w:false,b:false},checkpointed:data.rev});},roomAccess(code,u){const r=rooms.get(code);if(!r)return null;if(u===null)return true;const side=r.players.w===u?'w':r.players.b===u?'b':null;return side?{code,token:r[side]}:null;}});
const spectatorRooms=new WeakMap();
function liveRoom(code){const r=rooms.get(code);if(!r?.tournament)return null;let saved=spectatorRooms.get(r);if(!saved||saved.rev!==r.rev){saved={rev:r.rev,fen:r.g.fen(),pgn:r.g.pgn(),turn:r.g.turn(),since:r.since??null,clock:r.ms?{...r.remaining}:null,done:terminal(r),reason:result(r)};spectatorRooms.set(r,saved);}return saved;}
const ratedActive=u=>!!u&&[...rooms.values()].some(r=>r.ranked&&r.b&&!terminal(r)&&[r.players?.w,r.players?.b].includes(u));
const live=createLiveService({pool,auth:ratedUser,origin:process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL,tournament:tournaments.broadcastEvent,clubRole:community.clubRole,room:liveRoom,ratedActive});
function checkpoint(code,r){if(!r.tournament||r.checkpointed===r.rev)return r.checkpointing;if(r.checkpointing)return r.checkpointing.then(()=>checkpoint(code,r));const rev=r.rev;const entry={...roomRecord(r),checkpointAt:Date.now()};r.checkpointing=tournaments.checkpoint(code,entry).then(()=>{r.checkpointed=rev;}).finally(()=>{delete r.checkpointing;});return r.checkpointing;}
function result(r){return r.result??(r.g.isCheckmate()?'Échec et mat : '+(r.g.turn()==='w'?'les noirs':'les blancs')+' gagnent':r.g.isDraw()?'Partie nulle':null);}
function settle(r){if(!terminal(r)||r.saving||r.saved)return r.saving;const score=r.score??(r.g.isCheckmate()?(r.g.turn()==='w'?0:1):.5);r.saving=(async()=>{if(r.ranked&&r.g.history().length>=2)r.elo=await settleElo(r.round,kind(r),r.players.w,r.players.b,score,{source:r.tournament?'tournament':r.ratedRematch?'rematch':r.matched?'queue':'private',moves:r.g.history().length});if(r.g.history().length&&r.players&&(r.players.w||r.players.b))await archiveOnline({id:r.round,...r.players,pgn:r.g.pgn(),category:r.ms?kind(r):'Sans limite',ranked:r.ranked,result:result(r),score,source:r.tournament?'tournament':r.social?'friendly':r.ratedRematch?'rematch':r.matched?'queue':'private',tournament:r.tournament?.event??null,forfeit:!!(r.disconnectForfeit||r.doubleForfeit),moves:r.g.history({verbose:true}).reduce((a,m)=>(a[m.color]++,a),{w:0,b:0}),timing:r.timing??null,timeline:r.timeline??null,ratings:r.ranked?Object.fromEntries(['w','b'].map(c=>[c,r.elo?.[c]?r.elo[c].rating-r.elo[c].delta:r.profiles?.[c]?.ratings?.[kind(r)]??null])):null});if(r.tournament)await tournaments.result(r.tournament,{score,pgn:r.g.pgn(),moves:r.g.history().length,reason:result(r),double:r.doubleForfeit,forfeit:r.disconnectForfeit});r.saved=true;persist();})().catch(e=>console.error('Résultat à réessayer :',e.code||e.name)).finally(()=>{delete r.saving;});return r.saving;}
function tick(code,r,now){if(terminal(r))return;const side=r.g.turn();if(r.since&&r.ms&&now-r.since>=r.remaining[side]){r.remaining[side]=0;r.since=null;r.score=side==='w'?0:1;r.result='Temps écoulé : '+(side==='w'?'les noirs':'les blancs')+' gagnent';wake(code,r);persist();return;}
if(r.matched){for(const s of ['w','b']){const off=now-r.last[s]>=18000;if(off!==r.offline[s]){r.offline[s]=off;wake(code,r);}}const gone=['w','b'].filter(s=>now-r.last[s]>=63000);if(gone.length){r.disconnectForfeit=true;r.doubleForfeit=gone.length===2;const s=gone[0];r.score=gone.length===2?.5:s==='w'?0:1;r.result=gone.length===2?'Partie nulle : joueurs déconnectés':'Déconnexion : '+(s==='w'?'les noirs':'les blancs')+' gagnent';wake(code,r);persist();}}}
setInterval(()=>{const now=Date.now();clean(now);for(const [c,r] of rooms){tick(c,r,now);if(r.tournament&&!r.checkpointing&&r.checkpointed!==r.rev)void checkpoint(c,r).catch(e=>console.error('Sauvegarde partie :',e.code||e.name));if(terminal(r)&&(!r.retry||now-r.retry>10000)){r.retry=now;void settle(r);}}},1000).unref();
function snapshot(code,r,side){const running=!!r.since&&!terminal(r),turn=r.g.turn(),safe=p=>p?{name:p.name,avatar:p.avatar,rating:p.ratings?.[kind(r)]??1200,provisional:Object.values(p.stats?.[kind(r)]??{}).reduce((a,b)=>a+b,0)<10}:null;return {code,token:r[side],side,rev:r.rev??0,ready:!!r.b,ranked:!!r.ranked,category:kind(r),label:r.label,tournament:r.tournament?{id:r.tournament.event,title:r.tournament.title}:null,elo:r.elo?.[side]??null,players:{w:safe(r.profiles?.w),b:safe(r.profiles?.b)},opponentOffline:!!r.offline?.[other(side)],reconnectMs:r.offline?.[other(side)]?Math.max(0,63000-(Date.now()-r.last[other(side)])):null,clock:r.ms?{...r.remaining,[turn]:Math.max(0,r.remaining[turn]-(running?Date.now()-r.since:0)),running}:null,fen:r.g.fen(),moves:r.g.history(),pgn:r.g.pgn(),rematch:r.rematch??null,offer:r.offer??null,status:result(r)};}
const challenges=createChallenges({pool,auth:ratedUser,ratedActive});
const preferences=createPreferences({pool,auth:ratedUser});
const correspondence=createCorrespondence({pool,auth:ratedUser});
const overview=createClubOverview({pool,auth:ratedUser});
// Only browser assets are routable; private services and the SQLite snapshot are not static files.

// Compression à la volée des réponses texte. Les gros JSON du site pèsent
// plusieurs centaines de kilo-octets : gzip les divise par quatre environ.
const compressibles=/^(text\/|application\/(json|xml|wasm|manifest\+json))/, cacheZippes=new Map();
// Brotli d'abord : 12 à 19 % de mieux que gzip sur nos fichiers texte.
// Négociation d'encodage. Une simple recherche de « br » dans l'en-tête ne
// suffit pas : RFC 9110 donne à chaque encodage un facteur de qualité, et
// « br;q=0 » veut dire « surtout pas brotli ». Le client le plus exigeant est
// le proxy d'entreprise, et il se plaint en octets illisibles.
const encodageAccepte=(req)=>{
  const qualites=new Map();
  for(const partie of String(req.headers['accept-encoding']||'').split(',')){
    const [nomBrut,...parametres]=partie.trim().split(';');
    const nom=nomBrut.trim().toLowerCase();
    if(!nom)continue;
    let q=1;
    for(const parametre of parametres){
      const m=/^\s*q\s*=\s*([0-9.]+)\s*$/i.exec(parametre);
      if(m)q=Number(m[1]);
    }
    qualites.set(nom,q);
  }
  // « * » vaut pour tout ce qui n'est pas nommé ; l'absence de mention vaut 0.
  const note=nom=>qualites.has(nom)?qualites.get(nom):(qualites.has('*')?qualites.get('*'):0);
  const br=note('br'),gzip=note('gzip');
  if(br>0&&br>=gzip)return 'br';
  if(gzip>0)return 'gzip';
  return null;
};
async function envoyerTexte(req,res,{code=200,type,corps,cache,clef,modifie,taille}){
  const brut=Buffer.isBuffer(corps)?corps:Buffer.from(corps),encodage=encodageAccepte(req);
  if(cache)res.setHeader('Cache-Control',cache);
  res.setHeader('Content-Type',type);
  res.setHeader('Vary','Accept-Encoding');
  // Revalidation : le HTML est servi en no-cache, donc chaque navigation
  // redemande la page. Sans étiquette, c'est 10 Ko renvoyés pour rien ; avec,
  // c'est un 304 de quelques octets. L'étiquette dépend de l'encodage : deux
  // représentations différentes ne doivent pas la partager.
  let etag=null;
  if(modifie&&taille){
    const mp=Math.round(modifie);
    etag='"'+taille.toString(16)+'-'+mp.toString(16)+(encodage?'-'+encodage:'')+'"';
    res.setHeader('ETag',etag);
    res.setHeader('Last-Modified',new Date(mp).toUTCString());
    const inm=(req.headers['if-none-match']||'').split(',').map(v=>v.trim().replace(/^W\//,''));
    const ims=Date.parse(req.headers['if-modified-since']||'');
    const frais=inm.includes(etag.replace(/^W\//,''))||(!inm.some(Boolean)&&Number.isFinite(ims)&&ims>=Math.floor(mp/1000)*1000);
    if(frais){res.writeHead(304);return res.end();}
  }
  if(brut.length<1024||!compressibles.test(type)||!encodage){res.writeHead(code,{'Content-Length':brut.length});return res.end(brut);}
  const memo=clef&&clef+':'+encodage;
  let zippe=memo&&cacheZippes.get(memo);
  if(!zippe){
    // La qualité brotli maximale coûte cher sur un gros fichier pour un gain
    // nul : au-delà d'un mégaoctet, on redescend à 5 (0,2 s au lieu de 1 s
    // sur le moteur, pour 10 Ko d'écart).
    zippe=encodage==='br'
      ? brotliCompressSync(brut,{params:{[constants.BROTLI_PARAM_QUALITY]:brut.length>1048576?5:11}})
      : gzipSync(brut,{level:6});
    // Compresser coûte plus cher que servir : on garde le résultat, borné.
    // Éviction du plus ancien plutôt que purge complète : sinon un moteur de
    // 5,5 Mo recompressé (0,2 s de boucle bloquée) à chaque fois que le cache
    // débordait sur les petites ressources.
    if(memo){if(cacheZippes.size>200)cacheZippes.delete(cacheZippes.keys().next().value);cacheZippes.set(memo,zippe);}
  }
  res.setHeader('Content-Encoding',encodage);
  // La taille est connue d'avance : la donner évite le transfert en morceaux
  // et rend un HEAD aussi informatif qu'un GET.
  res.writeHead(code,{'Content-Length':zippe.length});
  return res.end(zippe);
}
const pages={'/lexique':'lexique.html','/lexique.css':'lexique.css','/lexique.js':'lexique.js','/lexique-boards.mjs':'lexique-boards.mjs','/pieces-license':'PIECES.md','/library-pieces-license':'PIECES.md','/favicon.svg':'favicon.svg','/favicon.ico':'favicon.svg','/manifest.webmanifest':'manifest.webmanifest','/editorial.mjs':'editorial.mjs','/bibliotheque':'bibliotheque.html','/bibliotheque.css':'bibliotheque.css','/bibliotheque.js':'bibliotheque.js','/bibliotheque.json':'bibliotheque.json','/archive-hero.jpg':'assets/archive-hero.jpg','/club-refresh.mjs':'club-refresh.mjs','/correspondance':'correspondance.html','/correspondance.css':'correspondance.css','/correspondance-ui.mjs':'correspondance-ui.mjs','/correspondence-rules.mjs':'correspondence-rules.mjs','/parametres':'parametres.html','/board-sound.mjs':'board-sound.mjs','/chess-pieces.mjs':'chess-pieces.mjs','/preferences-core.mjs':'preferences-core.mjs','/preferences-ui.mjs':'preferences-ui.mjs','/preferences-page.mjs':'preferences-page.mjs','/preferences.css':'preferences.css','/jouer-ui.css':'jouer-ui.css','/defis':'defis.html','/defis-ui.mjs':'defis-ui.mjs','/defis.css':'defis.css','/clubs':'clubs.html','/clubs-ui.mjs':'clubs-ui.mjs','/clubs.css':'clubs.css','/coach':'coach.html','/coach.css':'coach.css','/coach-core.mjs':'coach-core.mjs','/coach-chat.mjs':'coach-chat.mjs','/coach-plan.mjs':'coach-plan.mjs','/statistiques':'statistiques.html','/stats-ui.mjs':'stats-ui.mjs','/stats-core.mjs':'stats-core.mjs','/stats.css':'stats.css','/direct':'direct.html','/live-ui.mjs':'live-ui.mjs','/live.css':'live.css','/club-atmosphere.css':'club-atmosphere.css','/club-nav.js':'club-nav.js','/club-lobby.mjs':'club-lobby.mjs','/club-daily.json':'club-daily.json','/club-hero.jpg':'club-hero.jpg','/ouvertures':'ouvertures.html','/opening-ui.mjs':'opening-ui.mjs','/opening-link.mjs':'opening-link.mjs','/opening-notes.mjs':'opening-notes.mjs','/opening-core.mjs':'opening-core.mjs','/bot-ui.mjs':'bot-ui.mjs','/bot-engine.mjs':'bot-engine.mjs','/bot-offline.js':'bot-offline.js','/classements':'classements.html','/rankings-ui.js':'rankings-ui.js','/':'home.html','/jouer':'index.html','/communaute':'communaute.html','/social-ui.js':'social-ui.js','/tournois':'tournois.html','/tournament-ui.js':'tournament-ui.js','/compte':'compte.html','/joueurs':'joueurs.html','/matchmaking':'matchmaking.html','/analyse':'analyse.html','/entrainement':'entrainement.html','/training.js':'training.js','/training-puzzles.json':'training-puzzles.json','/analysis.js':'analysis.js','/club-ui.css':'club-ui.css','/openings.json':'openings.json','/salon':'online.html','/online.html':'online.html','/chess.js':'chess.js','/jouer-app.js':'jouer-app.js'};
// Pages qu'un moteur de recherche peut indexer : le contenu public du Club.
const indexables=['/','/jouer','/analyse','/entrainement','/ouvertures','/bibliotheque','/lexique','/defis',
 '/coach','/clubs','/communaute','/tournois','/classements','/joueurs','/statistiques','/direct','/correspondance','/matchmaking'];
// Pages personnelles ou transactionnelles : présentes, mais hors index.
const privees=['/compte','/parametres','/salon'];

createServer(async(req,res)=>{const send=(code,data)=>{if(res.destroyed||res.writableEnded)return;res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};try{
  const path=new URL(req.url,'http://local').pathname;
  // HEAD suit GET : les surveillances, les vérificateurs de liens et les
  // plateformes d'hébergement commencent souvent par un HEAD pour sonder une
  // adresse. Répondre 404 à une page servie en GET est un mensonge, et le corps
  // n'est de toute façon pas envoyé (Node l'omet pour HEAD).
  // Seuls les flux du Direct gardent leur méthode : un HEAD ne doit pas ouvrir
  // de flux d'événements.
  if(req.method==='HEAD'&&!path.endsWith('/stream'))req.method='GET';
  // Deux politesses d'HTTP que le site ignorait : une adresse connue suivie
  // d'une barre oblique mène à l'adresse canonique, et une méthode inattendue
  // sur une page répond 405 avec Allow, pas 404 (« cette page n'existe pas »
  // serait faux : elle existe, c'est la méthode qui ne s'applique pas).
  if(path.length>1&&path.endsWith('/')&&Object.hasOwn(pages,path.slice(0,-1))){
    res.writeHead(301,{Location:path.slice(0,-1)+(new URL(req.url,'http://local').search||''),'Cache-Control':'public, max-age=3600'});
    return res.end();
  }
  if(req.method!=='GET'&&Object.hasOwn(pages,path)){
    res.writeHead(405,{'Allow':'GET, HEAD','Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    return res.end(JSON.stringify({error:'Méthode non autorisée.'}));
  }
  // En-têtes de sécurité communs à toutes les réponses. Pas de CSP ni
  // d'X-Frame-Options pour l'instant : le site s'affiche aussi dans un cadre
  // d'aperçu, et ses pages embarquent des scripts en ligne.
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
  // HSTS uniquement quand la réponse part réellement en https : un navigateur
  // ignore cet en-tête reçu en clair, et l'envoyer sur un serveur local
  // n'aurait aucun sens. Pas d'includeSubDomains : l'hébergeur est partagé.
  {
    const protoAnnonce=String(req.headers['x-forwarded-proto']||'').split(',')[0].trim();
    const hoteAnnonce=String(req.headers.host||'localhost');
    const estLocal=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(hoteAnnonce);
    const enHttps=protoAnnonce?protoAnnonce==='https':(req.socket.encrypted||!estLocal);
    if(enHttps)res.setHeader('Strict-Transport-Security','max-age=31536000');
  }// Sonde de disponibilité, volontairement minuscule : un service gratuit
// s'endort, et une surveillance externe doit pouvoir le réveiller sans
// télécharger une page de 157 Ko. Réponse : trois octets, sans cache.
  if(req.method==='GET'&&(path==='/ping'||path==='/healthz')){
    res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
    return res.end('ok');
  }
  if(req.method==='GET'&&path==='/analysis-access'){const u=await ratedUser(req,false,true);return send(200,{allowed:!ratedActive(u),coachOwner:u??null});}if(req.method==='GET'&&/^\/stockfish-18-lite-single\.(js|wasm)$/.test(path)){
    // Le moteur pèse 7,3 Mo : brotli en retire 1,8 Mo, une fois pour toutes
    // (le buffer compressé est gardé). Le fichier ne change jamais dans une
    // version donnée, d'où le cache immuable.
    const fichier=new URL('./node_modules/stockfish/src'+path,import.meta.url);
    const {mtimeMs,size}=await stat(fichier);
    return envoyerTexte(req,res,{type:path.endsWith('.wasm')?'application/wasm':'text/javascript',corps:await readFile(fichier),cache:'public, max-age=31536000, immutable',clef:path,modifie:mtimeMs,taille:size});
  }
  // Fichier de vérification de propriété d'un moteur (Google Search Console,
  // Bing Webmaster). Il doit être servi tel quel à la racine du domaine :
  // présent dans le dépôt ne suffit pas, le moteur interroge l'adresse et
  // n'accepte qu'une réponse 200. Le motif est strict : aucune traversée de
  // chemin possible, et un fichier absent retombe sur la 404 habituelle.
  if(req.method==='GET'&&/^\/google[0-9a-z]+\.html$/i.test(path)){
    try{
      const corps=await readFile(new URL('.'+path,import.meta.url));
      return envoyerTexte(req,res,{type:'text/html; charset=utf-8',cache:'no-cache',corps});
    }catch{/* fichier absent : la suite du routage répond 404 */ }
  }
  if(req.method==='GET'&&(path==='/robots.txt'||path==='/sitemap.xml')){
  // Sur une plateforme qui termine le TLS (Render, Fly…), le socket arrive en
  // clair alors que le visiteur est en https : se fier au socket annoncerait
  // http:// pour des adresses publiques, et un sitemap qui annonce http pour un
  // site en https est refusé par les moteurs. On tranche donc ainsi : l'en-tête
  // du proxy s'il existe, sinon https dès que l'hôte n'est pas local.
  const enteteProto=String(req.headers['x-forwarded-proto']||'').split(',')[0].trim();
  const hote=String(req.headers.host||'localhost');
  const local=/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(hote);
  const proto=enteteProto||(req.socket.encrypted||!local?'https':'http'),origine=proto+'://'+hote;
  if(path==='/robots.txt'){
    return envoyerTexte(req,res,{type:'text/plain; charset=utf-8',cache:'public, max-age=300',corps:['User-agent: *','Allow: /','Disallow: /api/',...privees.map(r=>'Disallow: '+r),'','Sitemap: '+origine+'/sitemap.xml',''].join('\n')});
  }
  const jour=async route=>{try{const {mtime}=await stat(new URL(pages[route],import.meta.url));return mtime.toISOString().slice(0,10);}catch{return new Date().toISOString().slice(0,10);}};
  const url=[];
  for(const route of indexables)url.push('  <url><loc>'+origine+route+'</loc><lastmod>'+await jour(route)+'</lastmod></url>');
  return envoyerTexte(req,res,{type:'application/xml; charset=utf-8',cache:'public, max-age=3600',corps:'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+url.join('\n')+'\n</urlset>\n'});
}
if(req.method==='GET'&&path==='/stockfish-license'){res.setHeader('Content-Type','text/plain; charset=utf-8');return res.end(await readFile(new URL('./node_modules/stockfish/Copying.txt',import.meta.url)));}if(path.startsWith('/api/stats/'))return stats(req,res);if(path.startsWith('/api/live/'))return live(req,res);if(path.startsWith('/api/openings/'))return openingService(req,res);if(path==='/api/rankings/list'||path==='/api/rankings/review')return rankings(req,res);if(path.startsWith('/api/community/'))return community.handler(req,res);if(path.startsWith('/api/tournaments/'))return tournaments.handler(req,res);if(path==='/api/club-overview')return overview(req,res);if(path.startsWith('/api/correspondance/'))return correspondence.handler(req,res);if(path==='/api/preferences')return preferences(req,res);if(path.startsWith('/api/challenges/'))return challenges.handler(req,res);if(path.startsWith('/api/user/'))return accounts(req,res,path);if(req.method==='GET'&&path==='/bibliotheque-sources'){res.writeHead(302,{Location:'/bibliotheque?vue=sources'});return res.end();}if(req.method==='GET'&&Object.hasOwn(pages,path)){
  const type=path==='/favicon.ico'?'image/svg+xml':(path.endsWith('.js')||path.endsWith('.mjs'))?'text/javascript':path==='/manifest.webmanifest'?'application/manifest+json; charset=utf-8':path.endsWith('.json')?'application/json':path.endsWith('.css')?'text/css; charset=utf-8':path.endsWith('.jpg')?'image/jpeg':path.endsWith('.svg')?'image/svg+xml':path==='/pieces-license'||path==='/library-pieces-license'?'text/plain; charset=utf-8':'text/html; charset=utf-8';
  // Le HTML se revalide toujours ; le reste se garde un moment, sans hachage dans les URL.
  const cache=type.startsWith('text/html')?'no-cache':path.endsWith('.json')?'public, max-age=600':(path.endsWith('.jpg')||path.endsWith('.svg')||path.endsWith('.ico'))?'public, max-age=604800':'public, max-age=3600';
  const fichier=new URL(pages[path],import.meta.url);
  // La date du fichier entre dans la clé : une modification ne sert jamais
  // une version compressée périmée, même sans redémarrer le serveur.
  const {mtimeMs,size}=await stat(fichier);
  return envoyerTexte(req,res,{type,corps:await readFile(fichier),cache,clef:path+':'+Math.round(mtimeMs),modifie:mtimeMs,taille:size});
}if(req.method!=='POST'||!['/create','/join','/state','/move','/action','/queue'].includes(path)){
    const wantsHtml=(req.headers.accept||'').includes('text/html')&&!path.startsWith('/api/');
    if(wantsHtml){res.writeHead(404,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(notFoundPage);}
    return send(404,{error:'Introuvable'});
  }if(req.headers['content-type']!=='application/json')return send(415,{error:'Format invalide'});let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)return send(413,{error:'Requête trop grande'});}const input=JSON.parse(body||'{}');let code=input.code,token=input.token,r;
if(path==='/queue'){const u=await ratedUser(req,true);if(!u)return send(401,{error:'Connecte-toi pour chercher un adversaire.'});const now=Date.now();clean(now);presence.set(u.id,now);community.mark(u.id);const current=active(u.id);if(current){const [code,r]=current;if(!r.matched)return send(409,{error:'Tu as déjà une partie privée ou un salon ouvert.'});return send(200,{match:true,code,token:r[r.players.w===u.id?'w':'b']});}if(tournaments.reserved(u.id))return send(409,{error:'Tu as un appariement de tournoi en attente.'});if(input.action==='cancel')queue.delete(u.id);const preset=presets.get(input.preset);if(input.action==='start'){if(!preset)return send(400,{error:'Choisis une cadence proposée.'});if(!queue.has(u.id)&&queue.size>=1000)return send(503,{error:'File temporairement pleine.'});const old=queue.get(u.id);if(!old||old.preset!==input.preset)queue.set(u.id,{u,preset:input.preset,at:now,seen:now});}const q=queue.get(u.id);if(q){q.seen=now;const config=presets.get(q.preset),rating=x=>x.u.ratings?.[config.category]??1200,band=x=>Math.min(800,100+50*Math.floor((now-x.at)/10000));const candidates=[...queue.values()].filter(x=>x.u.id!==u.id&&x.preset===q.preset&&!active(x.u.id)&&!tournaments.reserved(x.u.id)&&Math.abs(rating(x)-rating(q))<=Math.min(band(x),band(q))).sort((a,b)=>a.at-b.at);if(candidates.length&&rooms.size<1000){const v=candidates[0].u,[w,b]=randomInt(2)?[u,v]:[v,u];code=id();r=makeRoom(config,w,b,true,true);rooms.set(code,r);queue.delete(u.id);queue.delete(v.id);persist();return send(200,{match:true,code,token:r[w.id===u.id?'w':'b']});}}return send(200,{queued:!!q,preset:q?.preset,elapsed:q?now-q.at:0,waiting:[...queue.values()].filter(x=>x.preset===(q?.preset??input.preset)).length,online:presence.size});}
if(path==='/create'){clean(Date.now());if(rooms.size>=1000)return send(503,{error:'Trop de salons actifs'});const u=await ratedUser(req,true);if(u&&(active(u.id)||tournaments.reserved(u.id)))return send(409,{error:'Tu as déjà une partie ou un salon ouvert.'});const cfg=presets.get(input.preset)??presets.get(input.minutes+'+0')??{ms:0,inc:0,category:'',label:'Sans limite'};if(input.rated===true)return send(403,{error:'Les parties classées passent par le matchmaking ou les tournois.'});if(u)queue.delete(u.id);code=id();r=makeRoom(cfg,u,null,false,input.rated===true);token=r.w;rooms.set(code,r);}else{r=rooms.get(code);if(!r)return send(404,{error:'Salon introuvable ou expiré'});if(path==='/join'&&!r.b&&!r.matched){const u=await ratedUser(req,true);if(r.b)return send(403,{error:'Ce salon est déjà complet'});if(r.ranked&&(!u||u.id===r.players?.w))return send(403,{error:'Connecte-toi avec un autre compte pour cette partie classée.'});if(u&&(active(u.id)||tournaments.reserved(u.id)))return send(409,{error:'Tu as déjà une partie ou un salon ouvert.'});if(u)queue.delete(u.id);r.players??={};r.profiles??={};r.players.b=u?.id??null;r.profiles.b=u;r.round??=id();r.b=token=id();wake(code,r);}}
let side=token===r.w?'w':token&&token===r.b?'b':null;if(!side)return send(403,{error:'Ce salon est complet ou l’accès est invalide.'});community.mark(r.players?.[side]);const now=Date.now();tick(code,r,now);r.t=now;if(r.matched){r.last[side]=now;if(!terminal(r)&&r.offline[side]){r.offline[side]=false;wake(code,r);}}
if(path==='/state'&&input.wait===true&&input.rev===(r.rev??0)&&!terminal(r)){if((waiters.get(code)?.size??0)>=8)return send(429,{error:'Trop de connexions sur cette partie.'});await wait(code,res);if(res.destroyed)return;side=token===r.w?'w':'b';tick(code,r,Date.now());}
if(path==='/action'){
if(input.action==='resign'&&!r.b&&!r.matched){r.result='Salon fermé';wake(code,r);}else if(input.action==='rematch'){if(r.tournament)return send(409,{error:'La prochaine partie est organisée par le tournoi.'});if(!r.b||!terminal(r))return send(409,{error:'La partie est encore en cours'});await settle(r);side=token===r.w?'w':'b';if(!terminal(r))return send(409,{error:'La revanche a déjà commencé.'});if([r.players?.w,r.players?.b].some(u=>u&&(active(u)||tournaments.reserved(u))))return send(409,{error:'Un joueur a déjà une autre partie en cours.'});if(r.rematch&&r.rematch!==side){[r.w,r.b]=[r.b,r.w];for(const key of ['players','profiles'])if(r[key])[r[key].w,r[key].b]=[r[key].b,r[key].w];side=other(side);r.g=new Chess();r.round=id();r.saved=false;r.timing=r.timeline=null;r.turnCarry=0;r.ratedRematch=r.ranked;r.ranked=false;r.elo=r.score=r.rematch=r.result=r.offer=null;r.since=r.matched?Date.now():null;r.remaining={w:r.ms,b:r.ms};r.last={w:Date.now(),b:Date.now()};r.offline={w:false,b:false};}else r.rematch=side;wake(code,r);}else{if(!r.b||terminal(r))return send(409,{error:'Partie inactive'});if(input.action==='resign'){r.score=side==='w'?0:1;r.result='Abandon : '+(side==='w'?'les noirs':'les blancs')+' gagnent';}else if(input.action==='draw'){if(r.offer&&r.offer!==side){r.score=.5;r.result='Partie nulle par accord';}else r.offer=side;}else if(input.action==='decline'&&r.offer===other(side))r.offer=null;else return send(400,{error:'Action invalide'});if(terminal(r))r.offer=null;wake(code,r);}}
if(path==='/move'){if(!r.b||terminal(r)||r.g.turn()!==side)return send(409,{error:'Ce n’est pas ton tour'});try{r.g.move({from:input.from,to:input.to,promotion:input.promotion});}catch{return send(400,{error:'Coup illégal'});}if(r.ms){if(r.since){const carry=r.turnCarry??0,ms=carry+Math.max(0,Math.min(r.remaining[side],now-r.since));r.turnCarry=0;r.timing??={w:{n:0,ms:0},b:{n:0,ms:0}};r.timing[side].n++;r.timing[side].ms+=ms;if(r.rev<3000){r.timeline??={};r.timeline[r.g.moveNumber()*2-(r.g.turn()==='b'?1:2)]={ms,before:Math.round(r.remaining[side]+carry),side};}}r.remaining[side]=Math.max(0,r.remaining[side]-(r.since?now-r.since:0))+(r.inc??0);r.since=terminal(r)?null:now;}if(r.offer!==side)r.offer=null;wake(code,r);}
if(path!=='/state'){persist();if(r.tournament)await checkpoint(code,r);}if(terminal(r))await settle(r);send(200,snapshot(code,r,side));}catch(e){console.error(e.code||e.name);send(400,{error:'Impossible de traiter la requête.'});}}).listen(process.env.PORT||8091,'0.0.0.0');
