import {Chess} from './chess.js';
export const profiles=[
 {id:'nova',name:'Nova',icon:'♘',style:'Polyvalent',level:2,desc:'Développe ses pièces et s’adapte à la position.'},
 {id:'braise',name:'Braise',icon:'♜',style:'Attaque',level:3,desc:'Cherche l’initiative, les échecs et les sacrifices qu’appuie le calcul.'},
 {id:'silex',name:'Silex',icon:'♝',style:'Positionnel',level:4,desc:'Monte son jeu autour du centre, du développement et d’un roi à l’abri.'},
 {id:'eclair',name:'Éclair',icon:'♞',style:'Tactique',level:5,desc:'Cherche les coups forcés et calcule les prises et les combinaisons.'},
 {id:'bastion',name:'Bastion',icon:'♚',style:'Défense',level:5,desc:'Préfère consolider, réduire les menaces et échanger si cela soulage la pression.'},
 {id:'ambre',name:'Ambre',icon:'♟',style:'Finales',level:6,desc:'Cherche les échanges utiles, les pions passés et l’activité du roi en finale.'}
];
export const levels=[
 ['Premiers pas','≈ 400',3,100,6,250],['Initiation','≈ 650',4,150,6,175],['Débutant','≈ 900',5,200,5,120],['Club loisir','≈ 1150',7,300,5,85],['Club confirmé','≈ 1400',9,430,4,55],['Compétiteur','≈ 1650',11,550,4,38],['Expert','≈ 1900',13,680,3,25],['Maître simulé','≈ 2200',15,900,3,16],['Grand maître simulé','≈ 2500+',18,1350,3,9]
];
export const defaults={calculation:0,tactics:0,defense:0,strategy:0,time:0};
export const uci=m=>m.from+m.to+(m.promotion??'');
export function apply(g,m){return g.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});}
export const score=r=>r.type==='mate'?Math.sign(r.n)*(100000-Math.abs(r.n)):r.n;
export const showScore=r=>r.type==='mate'?'Mat '+(r.n>0?'+':'')+r.n:(r.n>0?'+':'')+(r.n/100).toFixed(2);
export const singleDevice=(globalThis.navigator?.hardwareConcurrency??4)<=4||(globalThis.navigator?.deviceMemory??4)<=4;
const abort=()=>new DOMException('Calcul annulé','AbortError');
export class Engine {
 worker=null; pending=null; busy=false;
 cancel(){this.worker?.terminate();this.worker=null;this.pending?.(abort());this.pending=null;}
 async search(g,{depth=10,ms=400,pv=3,onReady,only}={}){
  if(this.busy)throw Error('Le moteur est déjà occupé.');this.busy=true;
  try{
   if(!this.worker){const w=this.worker=new Worker('/stockfish-18-lite-single.js');await this.wait(w,'uci',s=>s==='uciok'?true:undefined,30000);if(this.worker!==w)throw abort();w.postMessage('setoption name Hash value '+(singleDevice?8:16));await this.wait(w,'isready',s=>s==='readyok'?true:undefined,8000);if(this.worker!==w)throw abort();}onReady?.();
   const w=this.worker,h=g.history({verbose:true}),root=h[0]?.before??g.fen();if(!/^[prnbqkPRNBQK0-9/]+ [wb] [KQkq-]+ [a-h1-8-]+ \d+ \d+$/.test(root))throw Error('Position refusée par le moteur.');
   w.postMessage('setoption name MultiPV value '+pv);w.postMessage('position fen '+root+(h.length?' moves '+h.map(uci).join(' '):''));const map=new Map(), needed=Math.min(pv,g.moves().length);
   return await this.wait(w,`go depth ${depth} movetime ${ms}`+(only&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(only)?` searchmoves ${only}`:''),s=>{
    const best=s.match(/^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)/);if(best){const sorted=[...map.entries()].sort((a,b)=>b[0]-a[0]);const same=sorted.find(([,r])=>r.size>=needed)??sorted.find(([,r])=>r.size>0);return {best:best[1],rows:[...(same?.[1].values()??[])].sort((a,b)=>a.index-b.index)};}
    if(/^bestmove/.test(s))throw Error('Stockfish n’a renvoyé aucun coup légal.');if(!s.startsWith('info ')||/\b(lowerbound|upperbound)\b/.test(s))return;
    const d=s.match(/\bdepth (\d+)/),i=s.match(/\bmultipv (\d+)/),v=s.match(/\bscore (cp|mate) (-?\d+)/),p=s.match(/\bpv (.+)$/);if(d&&v&&p){const depth=+d[1],index=+(i?.[1]??1);if(!map.has(depth))map.set(depth,new Map());map.get(depth).set(index,{depth,index,type:v[1],n:+v[2],line:p[1].trim().split(/\s+/)});}
   },Math.max(7000,ms*4));
  }catch(e){this.worker?.terminate();this.worker=null;throw e;}finally{this.busy=false;}
 }
 wait(w,command,read,deadline){return new Promise((resolve,reject)=>{const finish=(err,x)=>{clearTimeout(timer);w.onmessage=w.onerror=null;this.pending=null;err?reject(err):resolve(x);};const timer=setTimeout(()=>finish(Error('Le moteur ne répond pas. Réessaie.')),deadline);this.pending=finish;w.onerror=()=>finish(Error('Stockfish n’a pas pu se charger.'));w.onmessage=e=>{try{for(const s of String(e.data).split(/\r?\n/)){const x=read(s.trim());if(x!==undefined){finish(null,x);return;}}}catch(err){finish(err);}};w.postMessage(command);});}
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function budget(level,settings,remaining){const [, ,depth,ms,pv]=levels[level];const base=Math.floor(ms*(singleDevice?.75:1)*(1+settings.time*.22));return {depth:clamp(depth+settings.calculation,2,20),ms:Math.max(25,Math.min(base,Number.isFinite(remaining)?Math.floor(remaining*.09):base)),pv:singleDevice?Math.min(pv,4):pv};}
const col=x=>x.charCodeAt(0)-97, row=x=>+x[1], dist=(a,b)=>Math.max(Math.abs(col(a)-col(b)),Math.abs(row(a)-row(b))), center=s=>7-Math.abs(col(s)-3.5)-Math.abs(row(s)-4.5), material={p:1,n:3,b:3,r:5,q:9,k:0};
function features(root,r){const g=new Chess(root.fen()),m=apply(g,r.line[0]),our=m.color,enemy=our==='w'?'b':'w',board=g.board().flat().filter(Boolean),king=board.find(x=>x.color===enemy&&x.type==='k').square,ownKing=board.find(x=>x.color===our&&x.type==='k').square;
 const check=g.isCheck()?1:0, pressure=board.filter(p=>p.color===our&&['p','n','b','r','q'].includes(p.type)&&dist(p.square,king)<=3).length, takes=material[m.captured]??0, castle=/^O-O/.test(m.san)?1:0, development=['n','b'].includes(m.piece)&&row(m.from)===(our==='w'?1:8)?1:0, pawnShield=board.filter(p=>p.color===our&&p.type==='p'&&dist(ownKing,p.square)<=1).length;
 let reply,replies=0;for(const k of r.line.slice(1,5)){try{const n=apply(g,k);reply??=n;if(n.color===our&&(n.captured||/[+#]$/.test(n.san)))replies++;}catch{break;}}
 const hanging=reply?.to===m.to&&reply.captured?Math.max(0,(material[m.piece]??0)-takes):0, endgame=board.filter(p=>!['k','p'].includes(p.type)).length<=5, passed=m.piece==='p'&&!board.some(p=>p.type==='p'&&p.color===enemy&&Math.abs(col(p.square)-col(m.to))<=1&&(our==='w'?row(p.square)>row(m.to):row(p.square)<row(m.to))), advancing=m.piece==='p'?(our==='w'?row(m.to)-2:7-row(m.to)):0;
 return {forcing:check*1.4+takes*.28+(m.promotion?2:0)+replies*.35,attack:check*1.4+pressure*.55-dist(m.to,king)*.18+Math.min(2,hanging)*.35,solid:development*1.65+castle*2+center(m.to)*.32+pawnShield*.5,defense:castle*2.6+pawnShield*.72-hanging*.8-(reply?.san.endsWith('+')?1.2:0),finale:(endgame?1:.35)*(Number(passed)*1.5+advancing*.32+(m.piece==='k'?center(m.to)*.55:0))+takes*.21,hanging,takes,quiet:!check&&!takes};}
export function selectMove(g,result,profile,level,settings){const rows=result.rows;if(rows.length<2)return result.best;const top=score(rows[0]);if(Math.abs(top)>90000)return result.best;const width=levels[level][5],weight=level<=2?13:level<=5?9:level<=7?6:4;
 const pool=rows.filter(x=>x.type!=='mate'&&top-score(x)<=width);if(!pool.length)return result.best;
 const key={nova:null,braise:'attack',silex:'solid',eclair:'forcing',bastion:'defense',ambre:'finale'}[profile.id];const lapse=level<5&&Math.random()<(5-level)*.115;
 const scored=pool.flatMap(r=>{let f;try{f=features(g,r);}catch{return [];}const style=(key?f[key]:0)*weight+f.forcing*settings.tactics*3+f.solid*settings.strategy*3+f.defense*settings.defense*3+(profile.id==='nova'?(f.defense+f.solid+f.forcing)*2:0);
  // Low-level lapses favor a recognizable temptation, not an arbitrary legal move.
  const temptation=lapse?(f.takes*8+(f.quiet?f.solid*4:0)+(!f.hanging?0:(2-settings.defense)*3)):0;
  return [{move:r.line[0],rank:score(r)*(lapse?.44:1)+style+temptation}];});
 return scored.sort((a,b)=>b.rank-a.rank)[0]?.move??result.best;
}
