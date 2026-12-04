/** Pure printed 1–5 poker ranking; shared by referee and legal-observation evaluation. */
export const CHOICE_KINDS=['HIGH','PAIR','TWO_PAIR','TRIPS','STRAIGHT','FULL_HOUSE','QUADS'] as const;
export type ChoiceKind=typeof CHOICE_KINDS[number];
export interface ChoiceBest {kind:ChoiceKind;main:number;kickers:number[]}
export function evaluateChoiceHand(values:readonly number[]):ChoiceBest {
 if(values.length!==5||!values.every(v=>Number.isInteger(v)&&v>=1&&v<=5)||values.some(n=>values.filter(x=>x===n).length>4))throw Error('须由五张1至5牌组成，点数最多四张。');
 const counts=new Map<number,number>();for(const n of values)counts.set(n,(counts.get(n)??0)+1);const groups=[...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0]),a=groups[0]!,b=groups[1]!;
 let kind:ChoiceKind='HIGH',kickers=[...values].sort((x,y)=>y-x);
 if(a[1]===4){kind='QUADS';kickers=[a[0],b[0]];}else if(a[1]===3&&b[1]===2){kind='FULL_HOUSE';kickers=[a[0],b[0]];}else if(groups.length===5){kind='STRAIGHT';kickers=[5];}else if(a[1]===3){kind='TRIPS';kickers=[a[0],...groups.slice(1).map(g=>g[0])];}else if(a[1]===2&&b[1]===2){kind='TWO_PAIR';kickers=[Math.max(a[0],b[0]),Math.min(a[0],b[0]),groups[2]![0]];}else if(a[1]===2){kind='PAIR';kickers=[a[0],...groups.slice(1).map(g=>g[0])];}
 return {kind,main:kickers[0]!,kickers};
}
export function compareChoiceHands(a:ChoiceBest,b:ChoiceBest):number {const rank=CHOICE_KINDS.indexOf(a.kind)-CHOICE_KINDS.indexOf(b.kind);if(rank)return rank;for(let i=0;i<Math.max(a.kickers.length,b.kickers.length);i++){const d=(a.kickers[i]??0)-(b.kickers[i]??0);if(d)return d;}return 0;}
