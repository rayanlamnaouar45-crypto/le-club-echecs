import {parentPort} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {textKey} from './opening-core.mjs';
const db=new DatabaseSync(fileURLToPath(new URL('./opening-broadcasts.sqlite',import.meta.url)),{readOnly:true});db.exec('PRAGMA query_only=ON; PRAGMA cache_size=-7000');
const k=s=>createHash('sha256').update(s).digest().subarray(0,16), get=(s,...x)=>db.prepare(s).get(...x), all=(s,...x)=>db.prepare(s).all(...x);
const lineFields='t.id,t.eco,t.name,t.pgn,t.seq';
function info(p){const positions=p.keys.map(k), pos=positions.at(-1);let known=[];for(let i=positions.length-1;i>=0&&!known.length;i--)known=all(`SELECT id,eco,name,pgn,seq FROM theory WHERE pos=? ORDER BY len DESC,id LIMIT 6`,positions[i]).map(x=>({...x,exact:i===positions.length-1}));
 const variants=all(`SELECT ${lineFields},p.next,p.ply FROM paths p JOIN theory t ON p.id=t.id WHERE p.pos=? AND p.next<>'' ORDER BY t.len,p.ply,t.id LIMIT 18`,pos);
 const routes=all(`SELECT route,MIN(ply) ply FROM paths WHERE pos=? GROUP BY route ORDER BY MIN(ply),route LIMIT 12`,pos).map(x=>x.route);
 return {known,variants,routes};}
function stats(p){const pos=k(p.key),args=[pos],where=['v.pos=?'];if(p.event){where.push('g.event=?');args.push(p.event);}if(p.speed){where.push('g.speed=?');args.push(p.speed);}if(p.result){where.push('g.result=?');args.push(p.result);}if(p.since){where.push('g.date>=?');args.push(p.since);}if(p.until){where.push('g.date<=?');args.push(p.until);}if(p.min!==null){where.push('g.we>=? AND g.be>=?');args.push(p.min,p.min);}if(p.max!==null){where.push('g.we<=? AND g.be<=?');args.push(p.max,p.max);}const join=' FROM visits v JOIN games g ON g.id=v.game WHERE '+where.join(' AND ');
 const rows=all(`SELECT v.uci,COUNT(*) n,SUM(g.result='1-0') white,SUM(g.result='0-1') black,SUM(g.result='1/2-1/2') draws ${join} GROUP BY v.uci ORDER BY n DESC,v.uci`,...args);
 const counts=rows.reduce((o,r)=>({white:o.white+r.white,draws:o.draws+r.draws,black:o.black+r.black}),{white:0,draws:0,black:0});
 const games=all(`SELECT g.url,g.event,g.date,g.white,g.black,g.we,g.be,g.result,v.uci ${join} ORDER BY COALESCE(g.we,0)+COALESCE(g.be,0) DESC,g.id LIMIT 8`,...args);
 return {...counts,moves:rows.filter(r=>r.uci),games};}
const action={stats,info,events:()=>all('SELECT DISTINCT event FROM games ORDER BY event').map(x=>x.event),search:p=>{const terms=textKey(p.q).split(' ').filter(Boolean).slice(0,8);if(!terms.length)return [];return all(`SELECT id,eco,name,pgn,seq FROM theory WHERE ${terms.map(()=>`search LIKE ?`).join(' AND ')} ORDER BY CASE WHEN eco=? THEN 0 ELSE 1 END,len,name LIMIT 24`,...terms.map(x=>`%${x}%`),p.q.toUpperCase());},identify:p=>p.games.map(a=>{for(let i=a.keys.length-1;i>=0;i--){const x=get('SELECT eco,name,seq FROM theory WHERE pos=? ORDER BY len DESC,id LIMIT 1',k(a.keys[i]));if(x)return x;}return null;})};
parentPort.on('message',({id,op,input})=>{try{parentPort.postMessage({id,value:action[op](input)});}catch(e){parentPort.postMessage({id,error:e.message});}});
