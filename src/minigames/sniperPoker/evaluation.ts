import type {SniperBest,SniperKind} from './engine';
const SNIPER_KINDS=['HIGH','PAIR','TWO_PAIR','TRIPS','STRAIGHT','FULL_HOUSE','QUADS'] as const;
const card=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=1&&Number(n)<=10;
const createSniperDeck=()=>Array.from({length:10},(_,i)=>Array<number>(4).fill(i+1)).flat();
const rank=(b:SniperBest)=>SNIPER_KINDS.indexOf(b.kind);
export function compareSniperHands(a:SniperBest,b:SniperBest):number {if(rank(a)!==rank(b))return rank(a)-rank(b);for(let i=0;i<Math.max(a.kickers.length,b.kickers.length);i++){const diff=(a.kickers[i]??0)-(b.kickers[i]??0);if(diff)return diff;}return 0;}
export function evaluateFive(values:readonly number[]):SniperBest {
 if(values.length!==5||!values.every(card)||new Set(values).size===1)throw Error('牌型须由五张合法牌组成。');
 const cards=[...values].sort((a,b)=>b-a),counts=new Map<number,number>();for(const n of cards)counts.set(n,(counts.get(n)??0)+1);
 const groups=[...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0]),a=groups[0]!,b=groups[1]!,straight=groups.length===5&&cards[0]!-cards[4]===4;
 let kind:SniperKind='HIGH',kickers:number[]=[...cards];
 if(a[1]===4){kind='QUADS';kickers=[a[0],b[0]];}
 else if(a[1]===3&&b[1]===2){kind='FULL_HOUSE';kickers=[a[0],b[0]];}
 else if(straight){kind='STRAIGHT';kickers=[cards[0]!];}
 else if(a[1]===3){kind='TRIPS';kickers=[a[0],...groups.slice(1).map(g=>g[0]).sort((x,y)=>y-x)];}
 else if(a[1]===2&&b[1]===2){kind='TWO_PAIR';kickers=[Math.max(a[0],b[0]),Math.min(a[0],b[0]),groups[2]![0]];}
 else if(a[1]===2){kind='PAIR';kickers=[a[0],...groups.slice(1).map(g=>g[0]).sort((x,y)=>y-x)];}
 return {kind,main:kickers[0]!,kickers,cards};
}
export function evaluateSniperHand(values:readonly number[]):SniperBest {
 if(values.length!==6||!values.every(card)||createSniperDeck().some(n=>values.filter(x=>x===n).length>4))throw Error('须以六张牌选五，点数最多四张。');
 return values.map((_,i)=>evaluateFive(values.filter((__,j)=>j!==i))).sort((a,b)=>compareSniperHands(b,a))[0]!;
}
