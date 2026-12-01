import {defaults,initial,configFrom,allowedOptions,themes,pieces} from './preferences-core.mjs';
import {play as playSound,unlock as unlockSound,setEnabled as setSoundEnabled,isEnabled as soundEnabled,announce as announceMove} from './board-sound.mjs';
const key='club-guest-preferences-v1',guestAccess={level:1,badges:[]};
const boardSelector='#board,#opening-board,#daily-board,#live-board,.live-mini .open-board,#settings-board';
let model={account:false,saved:false,config:initial(),access:guestAccess},current={...defaults},loaded=false,version=0,draft=null,offline=false;
function guest(){try{const v=localStorage.getItem(key);return {account:false,saved:!!v,config:v?configFrom(JSON.parse(v)):initial(),access:guestAccess};}catch{return {account:false,saved:false,config:initial(),access:guestAccess};}}
model=guest();export const prefs=()=>current;export const settings=()=>({...model,offline,loaded});
const manual=new WeakMap();export function flipFacing(board,native,turn){manual.set(board,facing(native,turn,board)==='w'?'b':'w');}
export function facing(native,turn,board){if(board&&manual.has(board))return manual.get(board);const mode=current.orientation;return mode==='white'?'w':mode==='black'?'b':mode==='turn'&&turn?turn:native;}
export const mayConfirm=message=>!current.confirm||confirm(message);
let lastApplied='',focusDismissed=false;
function set(p,enabled){const sig=JSON.stringify([p,enabled]),changed=sig!==lastApplied;if(current.layout!==p.layout)focusDismissed=false;if(current.orientation!==p.orientation)for(const board of document.querySelectorAll(boardSelector))manual.delete(board);current=p;lastApplied=sig;setSoundEnabled(!!p.sounds);if(!document.body)return;const b=document.body;b.toggleAttribute('data-preferences',enabled);for(const k of ['theme','pieces','layout','coordinates','move'])b.dataset['pref'+k[0].toUpperCase()+k.slice(1)]=p[k];for(const k of ['legal','last','arrows','animations','clock','shortcuts'])b.toggleAttribute('data-no-'+k,!p[k]);if(focusDismissed&&b.dataset.prefLayout==='focus')b.dataset.prefLayout='classic';const t=themes[p.theme];for(const [n,v] of Object.entries({light:t.light,dark:t.dark,legal:p.legalColor,last:p.lastColor,arrow:p.arrowColor,pattern:t.pattern}))b.style.setProperty('--pref-'+n,v);b.dataset.prefPattern=t.pattern;
for(const board of document.querySelectorAll(boardSelector))decorate(board);const main=document.querySelector('main:not(.settings-page)');if(main){let exit=main.querySelector('.prefs-exit');if(!exit&&p.layout==='focus'){exit=document.createElement('button');exit.className='prefs-exit';exit.type='button';exit.textContent='Quitter le mode concentration pour cette page';exit.onclick=()=>{focusDismissed=true;b.dataset.prefLayout='classic';exit.hidden=true;};main.prepend(exit);}if(exit)exit.hidden=b.dataset.prefLayout!=='focus';}if(changed)window.dispatchEvent(new Event('club-preferences'));}
function apply(){const p=draft??model.config.profiles.find(x=>x.id===model.config.active)?.options??defaults;set(allowedOptions(p,model.access),!!draft||model.saved);}
async function request(body){const r=await fetch('/api/preferences',{cache:'no-store',signal:AbortSignal.timeout(6000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error??'Synchronisation indisponible.'),{status:r.status});return d;}
export async function reload(){const v=++version;try{const data=await request();if(v!==version)return settings();offline=false;model=data.account?data:guest();try{localStorage.setItem('club-preferences-last-mode',data.account?'account':'guest');}catch{}}catch{if(v!==version)return settings();offline=true;}loaded=true;apply();return settings();}
export async function save(config){const clean=configFrom(config);if(!loaded)await ready;if(offline){const knownGuest=localStorage.getItem('club-preferences-last-mode')==='guest';if(model.account||!knownGuest)throw Error('Impossible de vérifier la connexion au compte. Rien n’a été enregistré.');}++version;if(model.account){const result=await request(clean);if(!result.account)throw Error('Session expirée. Reconnecte-toi avant d’enregistrer.');model=result;}else{if(!offline){const fresh=await request();if(fresh.account){model=fresh;apply();throw Error('Un compte vient d’être connecté. Recharge ses profils avant d’enregistrer.');}}for(const p of clean.profiles)p.options=allowedOptions(p.options,guestAccess);localStorage.setItem(key,JSON.stringify(clean));model=guest();}draft=null;apply();return settings();}
export function preview(p){draft=p;apply();}

/** Un échiquier signale son coup : son juste + animation précise. */
export function boardMoved(board,move,extra={}){
  const state=board?registry.get(board):null;
  if(!move)return;
  if(state){state.silent=true;state.pending={move,check:!!extra.check,over:!!extra.over,announced:true};}
  if(extra.over){playSound('end');return;}
  announceMove(move);
  if(extra.check)setTimeout(()=>playSound('check'),120);
}
/** Joue un son ponctuel (coup refusé, sélection…) en respectant le réglage. */
export const soundPlay=kind=>playSound(kind);
export const soundState=()=>!!current.sounds;
/** Bouton son des échiquiers : bascule et retient le choix (profil invité). */
export function toggleSound(){
  const next=!current.sounds;
  current={...current,sounds:next};
  setSoundEnabled(next);
  document.body?.setAttribute('data-pref-sound',next?'on':'off');
  if(!model.account){try{const cfg=model.config;const profile=cfg.profiles?.find(x=>x.id===cfg.active)??cfg.profiles?.[0];if(profile){profile.options={...profile.options,sounds:next};localStorage.setItem(key,JSON.stringify(cfg));}}catch{}}
  if(next)unlockSound();
  return next;
}
const registry=new WeakMap(),glyph=/[♚-♟]/u,squareRE=/^[a-h][1-8]$/;
const sq=b=>b?.dataset?.square??b?.getAttribute('aria-label')?.slice(0,2)??b?.title?.slice(0,2);
const cells=b=>[...b.children].filter(x=>x.matches('button,.open-square,.hero-square'));
window.addEventListener('pointerdown',()=>{if(current.sounds)unlockSound();},{passive:true});
window.addEventListener('keydown',()=>{if(current.sounds)unlockSound();},{passive:true});
function arrow(board,cs){let pair=(board.dataset.prefArrow??'').split(' ').filter(x=>squareRE.test(x));if(pair.length!==2){pair=cs.filter(x=>x.matches('.hint-from,.hint-to')).sort((a,b)=>Number(a.matches('.hint-to'))-Number(b.matches('.hint-to'))).map(sq);}if(pair.length!==2||!current.arrows){board.style.removeProperty('--pref-arrow-image');return;}const a=cs.findIndex(c=>sq(c)===pair[0]),b=cs.findIndex(c=>sq(c)===pair[1]);if(a<0||b<0||a===b){board.style.removeProperty('--pref-arrow-image');return;}const x=i=>i%8+.5,y=i=>(i>>3)+.5,col=current.arrowColor;const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><defs><marker id="a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="3.5" markerHeight="3.5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${col}"/></marker></defs><path d="M${x(a)} ${y(a)}L${x(b)} ${y(b)}" stroke="${col}" stroke-width=".14" stroke-linecap="round" marker-end="url(#a)" fill="none"/></svg>`;board.style.setProperty('--pref-arrow-image',`url("data:image/svg+xml,${encodeURIComponent(svg)}")`);}
const reduceMotion=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const cellIndex=(cs,name)=>name?cs.findIndex(c=>sq(c)===name):-1;
const glyphIn=cell=>[...cell.childNodes].find(n=>n.nodeType===3&&glyph.test(n.textContent));
function wrapPiece(cell){const text=glyphIn(cell);if(!text)return null;const wrap=document.createElement('span');wrap.className='pref-piece';text.replaceWith(wrap);wrap.append(text);return wrap;}
function visualPiece(cell){const svg=cell?.querySelector?.('svg.piece');return svg??wrapPiece(cell);}
let pieceFactory=null;
/** Une page peut fournir le dessin des pièces (SVG) : il sert aux pièces capturées. */
export function registerPieceFactory(fn){pieceFactory=typeof fn==='function'?fn:null;}
const GLYPH_OF={p:'\u265f',r:'\u265c',n:'\u265e',b:'\u265d',q:'\u265b',k:'\u265a'};
function pieceNode(key){
  const text=String(key??'');
  if(/^[wb][kqrbnp]$/.test(text)&&pieceFactory){const holder=document.createElement('div');holder.innerHTML=pieceFactory(text[0],text[1],current.pieces);const node=holder.firstElementChild;if(node)return node;}
  const glyphChar=GLYPH_OF[text.slice(-1)]??(glyph.test(text)?text.slice(0,1):'\u265f');
  const span=document.createElement('span');span.textContent=glyphChar;return span;
}
function animateBoard(board,cs,before,now,state){
  if(!current.animations||reduceMotion()||typeof cs[0]?.animate!=='function')return;
  const pending=state.pending;
  let fromIdx=pending?.move?cellIndex(cs,pending.move.from):-1;
  let toIdx=pending?.move?cellIndex(cs,pending.move.to):-1;
  let captured=pending?.move?.captured,promotion=pending?.move?.promotion;
  if(fromIdx<0||toIdx<0){
    const gone=[],born=[];
    for(let i=0;i<64;i++){const a=before[i],b=now[i];if(a===b)continue;if(a&&!b)gone.push(i);else born.push(i);}
    if(gone.length!==1||born.length!==1)return;
    fromIdx=gone[0];toIdx=born[0];
    captured=before[toIdx]?before[toIdx].slice(0,1):null;
    promotion=!!before[fromIdx]?.startsWith('p')&&!!now[toIdx]&&!now[toIdx].startsWith('p');
  }
  const target=cs[toIdx];if(!target)return;
  const width=cs[fromIdx]?.clientWidth||target.clientWidth||0,height=cs[fromIdx]?.clientHeight||target.clientHeight||0;
  const dx=((fromIdx%8)-(toIdx%8))*width,dy=((fromIdx>>3)-(toIdx>>3))*height;
  if(dx||dy){const wrap=visualPiece(target);if(wrap){try{wrap.animate([{transform:`translate(${dx}px,${dy}px)`,opacity:.55},{transform:'translate(0,0)',opacity:1}],{duration:175,easing:'cubic-bezier(.2,.7,.3,1)'});}catch{}}}
  if(captured){const ghost=document.createElement('span');ghost.className='pref-piece pref-capture';ghost.setAttribute('aria-hidden','true');
    ghost.append(pieceNode(captured));ghost.style.position='absolute';ghost.style.inset='0';ghost.style.display='grid';ghost.style.placeItems='center';target.append(ghost);
    try{const a=ghost.animate([{opacity:.95,transform:'scale(1)'},{opacity:0,transform:'scale(.5)'}],{duration:230,easing:'ease-out'});Promise.resolve(a.finished).then(()=>ghost.remove(),()=>ghost.remove());}catch{ghost.remove();}}
  if(promotion){const wrap=target.querySelector('svg.piece,.pref-piece');try{wrap?.animate?.([{filter:'brightness(1.6)'},{filter:'brightness(1)'}],{duration:280,easing:'ease-out'});}catch{}}
}
function announceChange(board,before,now,cs,state){
  const pending=state.pending;state.pending=null;
  if(pending?.move){if(!pending.announced)announceMove(pending.move);return;}
  let gone=-1,born=-1,count=0;
  for(let i=0;i<64;i++){if(before[i]===now[i])continue;count++;if(before[i]&&!now[i])gone=i;if(now[i])born=i;}
  if(!count||born<0)return;
  if(count>=3)return playSound('castle');
  if(gone>=0&&before[born])return playSound('capture');
  playSound('move');
}
let dragGhost=null,dragCell=null,hoverCell=null;
function ghostStart(cell,text){
  ghostEnd();dragCell=cell;
  const size=Math.round((cell.clientWidth||48)*0.86);
  dragGhost=document.createElement('div');dragGhost.className='pref-drag-ghost';dragGhost.setAttribute('aria-hidden','true');
  const svg=cell.querySelector('svg.piece');
  if(svg){dragGhost.classList.add('pref-drag-ghost-piece');dragGhost.append(svg.cloneNode(true));dragGhost.style.width=`${size}px`;dragGhost.style.height=`${size}px`;}
  else{dragGhost.textContent=text||'\u265f';dragGhost.style.fontSize=`${Math.round(size*0.92)}px`;}
  document.body.append(dragGhost);
  cell.style.opacity='.22';
}
function ghostMove(x,y){if(dragGhost)dragGhost.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;}
function ghostEnd(){dragGhost?.remove();dragGhost=null;if(dragCell){dragCell.style.removeProperty('opacity');dragCell=null;}hoverCell?.classList.remove('pref-hover');hoverCell=null;}
if(typeof window!=='undefined'){
  window.addEventListener('pointerup',()=>ghostEnd(),true);
  window.addEventListener('pointercancel',()=>ghostEnd(),true);
  window.addEventListener('blur',()=>ghostEnd());
}
function hoverTo(board,x,y){
  const cell=document.elementFromPoint(x,y)?.closest?.('button');
  const next=cell&&board.contains(cell)?cell:null;
  if(next===hoverCell)return;
  hoverCell?.classList.remove('pref-hover');hoverCell=next;hoverCell?.classList.add('pref-hover');
}
function decorate(board){const state=registry.get(board);if(!state)return;const cs=cells(board);if(cs.length!==64)return;const active=document.body.hasAttribute('data-preferences');const before=state.pieces;const now=cs.map(c=>{if(c.dataset?.piece)return c.dataset.piece;const p=c.textContent.match(glyph)?.[0]??'';return p+(p&&c.classList.contains('white')?'w':'');});state.pieces=now;const changed=before&&before.some((x,i)=>x!==now[i]);if(active){for(const [i,c] of cs.entries()){const pos=sq(c);if(!squareRE.test(pos))continue;const r=i>>3,col=i%8;let f=c.querySelector('.pref-file'),n=c.querySelector('.pref-rank');if(current.coordinates==='inside'){if(r===7&&!f){f=document.createElement('span');f.className='pref-file';f.setAttribute('aria-hidden','true');f.textContent=pos[0];c.append(f);}if(col===0&&!n){n=document.createElement('span');n.className='pref-rank';n.setAttribute('aria-hidden','true');n.textContent=pos[1];c.append(n);}}if(r!==7||current.coordinates!=='inside')f?.remove();if(col!==0||current.coordinates!=='inside')n?.remove();
}
if(changed){animateBoard(board,cs,before,now,state);if(!state.silent)announceChange(board,before,now,cs,state);}
arrow(board,cs);}else{board.style.removeProperty('--pref-arrow-image');board.querySelectorAll('.pref-file,.pref-rank').forEach(x=>x.remove());}state.silent=false;}
export function registerBoard(board){if(!board||registry.has(board))return;const s={pieces:null,silent:true,drag:false,pointer:null,suppress:0};registry.set(board,s);board.classList.add('prefs-board');new MutationObserver(()=>decorate(board)).observe(board,{childList:true,attributes:true,attributeFilter:['data-pref-arrow']});
board.addEventListener('keydown',e=>{const map={ArrowUp:-8,ArrowDown:8,ArrowLeft:-1,ArrowRight:1};if(!(e.key in map))return;if(!current.shortcuts){e.stopImmediatePropagation();return;}if(board.id==='opening-board'||board.id==='board'&&document.body.dataset.view==='jouer')return;const cs=cells(board),i=cs.indexOf(e.target.closest('button'));if(i<0)return;const j=i+map[e.key];if(j>=0&&j<64&&!(e.key==='ArrowLeft'&&i%8===0)&&!(e.key==='ArrowRight'&&i%8===7)){e.preventDefault();cs[j].focus();}},true);
board.addEventListener('dragstart',e=>{if(current.move!=='native')e.preventDefault();},true);
board.addEventListener('pointerdown',e=>{if(!['drag','both'].includes(current.move)||!e.isPrimary||e.button!==0)return;const b=e.target.closest('button');if(!b||b.disabled||!(b.dataset?.piece||glyph.test(b.textContent))||!squareRE.test(sq(b))||b.dataset.prefDraggable==='false')return;const text=b.textContent.match(glyph)?.[0]??'';s.pointer={id:e.pointerId,from:sq(b),x:e.clientX,y:e.clientY,cell:b,text};},true);
board.addEventListener('pointermove',e=>{const p=s.pointer;if(!p||p.id!==e.pointerId)return;if(!dragGhost&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<7)return;if(!dragGhost){board.setPointerCapture?.(e.pointerId);board.classList.add('prefs-dragging');ghostStart(p.cell,p.text);unlockSound();}ghostMove(e.clientX,e.clientY);hoverTo(board,e.clientX,e.clientY);e.preventDefault();},{passive:false});
function end(e){const p=s.pointer;if(!p||p.id!==e.pointerId)return;s.pointer=null;board.classList.remove('prefs-dragging');ghostEnd();if(e.type!=='pointerup'||Math.hypot(e.clientX-p.x,e.clientY-p.y)<7)return;s.suppress=performance.now()+350;const t=document.elementFromPoint(e.clientX,e.clientY)?.closest('button'),to=sq(t);if(!board.contains(t)||!squareRE.test(to)||to===p.from)return;const from=cells(board).find(c=>sq(c)===p.from);if(!from||from.disabled)return;if(!from.matches('.selected,.manual'))from.click();cells(board).find(c=>sq(c)===to)?.click();}
board.addEventListener('pointerup',end);board.addEventListener('pointercancel',end);board.addEventListener('click',e=>{if(e.isTrusted&&e.detail&&(['drag'].includes(current.move)||performance.now()<s.suppress)&&e.target.closest('button')){e.preventDefault();e.stopImmediatePropagation();}},true);decorate(board);}
function mount(){for(const b of document.querySelectorAll(boardSelector))registerBoard(b);const live=document.querySelector('#live-detail');if(live)new MutationObserver(records=>{for(const r of records)for(const el of r.addedNodes)if(el.nodeType===1){if(el.matches(boardSelector))registerBoard(el);el.querySelectorAll(boardSelector).forEach(registerBoard);}}).observe(live,{childList:true,subtree:true});apply();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
export const ready=reload();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!draft)void reload();});window.addEventListener('storage',e=>{if(e.key===key&&!model.account&&!draft){model=guest();apply();}});

let navCorrInFlight=false;
async function drawCorrespondenceCount(){if(navCorrInFlight||document.hidden)return;const links=[...document.querySelectorAll('.club-nav a[href="/correspondance"]')];if(!links.length)return;if(!settings().account){for(const link of links)link.querySelector('.corr-nav-count')?.remove();return;}navCorrInFlight=true;try{const r=await fetch('/api/correspondance/unread',{cache:'no-store',signal:AbortSignal.timeout(4500)});if(!r.ok)return;const d=await r.json();for(const link of links){let badge=link.querySelector('.corr-nav-count');if(!d.count){badge?.remove();continue;}if(!badge){badge=document.createElement('small');badge.className='corr-nav-count';link.append(badge);}badge.textContent=d.count>=100?'99+':String(d.count);badge.setAttribute('aria-label',d.count+' notification(s) de correspondance non lue(s)');}}catch{}finally{navCorrInFlight=false;}}
void ready.then(drawCorrespondenceCount);setInterval(drawCorrespondenceCount,60000);
