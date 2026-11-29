import {Chess} from './chess.js';
export const dayMs=86400000, cadences=[1,3,7,14], initialFen=new Chess().fen(), opposite=s=>s==='w'?'b':'w';
export const repetitionKey=f=>f.split(' ').slice(0,4).join(' ');
export const uci=m=>m.from+m.to+(m.promotion??'');
export function apply(g,code){if(typeof code!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(code))throw Error('Coup mal formé.');return g.move({from:code.slice(0,2),to:code.slice(2,4),promotion:code[4]});}
export function loadGame(seq){const g=new Chess(),counts=new Map([[repetitionKey(initialFen),1]]);for(const m of seq){apply(g,m);const key=repetitionKey(g.fen());counts.set(key,(counts.get(key)??0)+1);}return {g,counts};}
export function outcomes(g,counts){if(g.isCheckmate())return {score:g.turn()==='w'?0:1,reason:'mate'};if(g.isStalemate())return {score:.5,reason:'stalemate'};if(g.isInsufficientMaterial())return {score:.5,reason:'dead'};if((counts.get(repetitionKey(g.fen()))??0)>=5)return {score:.5,reason:'fivefold'};if(+g.fen().split(' ')[4]>=150)return {score:.5,reason:'seventyfive'};return null;}
export function claim(g,counts){return (counts.get(repetitionKey(g.fen()))??0)>=3?'threefold':g.isDrawByFiftyMoves()?'fifty':null;}
export function flag(g){const losing=g.turn(),winner=opposite(losing),pieces=g.board().flat().filter(Boolean),mine=pieces.filter(p=>p.color===winner&&p.type!=='k'),theirs=pieces.filter(p=>p.color===losing&&p.type!=='k');if(!mine.length||g.isInsufficientMaterial()||(!theirs.length&&mine.length===1&&['n','b'].includes(mine[0].type)))return {score:.5,reason:'timeout-dead'};return {score:winner==='w'?1:0,reason:'timeout'};}
