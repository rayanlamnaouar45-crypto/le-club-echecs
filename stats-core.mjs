export const cadences=['bullet','blitz','rapide'];
export const phases=['Ouverture','Milieu de partie','Finale'];
export const mean=(sum,n)=>n?sum/n:null;
const pct=(n,d)=>d?100*n/d:null;
const counter=()=>({games:0,w:0,d:0,l:0,unknown:0,moveN:0,moves:0,timeN:0,ms:0});
export const summary=x=>({...x,winPct:pct(x.w,x.w+x.d+x.l),scorePct:pct(x.w+x.d/2,x.w+x.d+x.l),moveAvg:mean(x.moves,x.moveN),think:mean(x.ms,x.timeN)});
function add(a,g){a.games++;a[g.outcome]++;if(Number.isInteger(g.moves)&&g.moves>=0){a.moves+=g.moves;a.moveN++;}if(g.timing?.n>0&&Number.isFinite(g.timing.ms)){a.timeN+=g.timing.n;a.ms+=g.timing.ms;}return a;}
export function matchResult(score,reason,side){if(![0,.5,1].includes(score)){if(typeof reason!=='string')return 'unknown';if(/les blancs(?:\s+\([^)]*\))? gagnent/i.test(reason))score=1;else if(/les noirs(?:\s+\([^)]*\))? gagnent/i.test(reason))score=0;else if(/nulle|pat\b/i.test(reason))score=.5;else return 'unknown';}return score===.5?'d':((score===1)===(side==='w'))?'w':'l';}
export function aggregate(games){const total=counter(),groups=new Map(),months=new Map(),elo=Object.fromEntries(cadences.map(c=>[c,[]])),streak={best:0,current:0,result:null,longest:{w:0,d:0,l:0}};let run=0,last=null,wins=0;
 for(const g of games){add(total,g);const month=new Date(g.date).toISOString().slice(0,7);const m=months.get(month)??{month,...counter(),streak:0};add(m,g);if(g.outcome!=='unknown'&&g.outcome===last)run++;else run=g.outcome==='unknown'?0:1;last=g.outcome==='unknown'?null:g.outcome;if(last)streak.longest[last]=Math.max(streak.longest[last],run);wins=g.outcome==='w'?wins+1:0;streak.best=Math.max(streak.best,wins);m.streak=Math.max(m.streak,wins);months.set(month,m);
  const range=Number.isFinite(g.opponentElo)?`${Math.floor(g.opponentElo/200)*200}–${Math.floor(g.opponentElo/200)*200+199}`:'Elo inconnu',key=[g.category,range].join('|');if(!groups.has(key))groups.set(key,{category:g.category,range,...counter()});add(groups.get(key),g);
  if(elo[g.category]&&Number.isFinite(g.elo?.rating)&&Number.isFinite(g.elo?.delta))elo[g.category].push({date:g.date,rating:g.elo.rating,delta:g.elo.delta,id:g.id});}
 streak.current=run;streak.result=last;return {summary:summary(total),months:[...months.values()].map(summary),groups:[...groups.values()].map(summary),streak,elo};}
export function phaseOf(g,k){const material=g.board().flat().reduce((s,p)=>s+({n:3,b:3,r:5,q:9}[p?.type]??0),0);return material<=24?'Finale':k<20&&material>=48?'Ouverture':'Milieu de partie';}
