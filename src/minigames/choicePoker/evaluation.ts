export type PokerSuit='S'|'H'|'D'|'C'|'J';
export interface PokerCard {id:string;rank:number;suit:PokerSuit}
export type ChoiceDirection='HIGH'|'LOW';
export interface ChoiceRank {category:number;name:string;tie:number[];score:number;jokerAs:PokerCard|null}
export const CHOICE_CATEGORIES=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺','五条'] as const;
export const choiceCardLabel=(c:PokerCard)=>c.suit==='J'?'JOKER':`${({S:'♠',H:'♥',D:'♦',C:'♣'} as const)[c.suit]}${c.rank===14?'A':c.rank===13?'K':c.rank===12?'Q':c.rank===11?'J':c.rank}`;
export const createChoiceDeck=():PokerCard[]=>[...(['S','H','D','C'] as const).flatMap(suit=>Array.from({length:13},(_,i)=>({id:`${suit}${i+2}`,rank:i+2,suit}))),{id:'JOKER',rank:0,suit:'J'}];
const integer=(n:unknown,a:number,b:number)=>Number.isSafeInteger(n)&&Number(n)>=a&&Number(n)<=b;
function rankNatural(cards:readonly PokerCard[]):ChoiceRank {
 const ranks=cards.map(c=>c.rank).sort((a,b)=>b-a),counts=new Map<number,number>();for(const r of ranks)counts.set(r,(counts.get(r)??0)+1);
 const groups=[...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0]),unique=[...new Set(ranks)],flush=cards.every(c=>c.suit===cards[0]!.suit),straight=unique.length===5&&(unique[0]!-unique[4]===4||unique.join(',')==='14,5,4,3,2'),straightHigh=unique.join(',')==='14,5,4,3,2'?5:unique[0]!;
 let category=0,tie=ranks;
 if(groups[0]![1]===5){category=9;tie=[groups[0]![0]];}else if(flush&&straight){category=8;tie=[straightHigh];}else if(groups[0]![1]===4){category=7;tie=[groups[0]![0],groups[1]![0]];}else if(groups[0]![1]===3&&groups[1]![1]===2){category=6;tie=[groups[0]![0],groups[1]![0]];}else if(flush){category=5;}else if(straight){category=4;tie=[straightHigh];}else if(groups[0]![1]===3){category=3;tie=[groups[0]![0],...groups.slice(1).map(g=>g[0]).sort((a,b)=>b-a)];}else if(groups[0]![1]===2&&groups[1]![1]===2){category=2;tie=[Math.max(groups[0]![0],groups[1]![0]),Math.min(groups[0]![0],groups[1]![0]),groups[2]![0]];}else if(groups[0]![1]===2){category=1;tie=[groups[0]![0],...groups.slice(1).map(g=>g[0]).sort((a,b)=>b-a)];}
 const score=[category,...Array.from({length:5},(_,i)=>tie[i]??0)].reduce((n,v)=>n*15+v,0);return {category,name:CHOICE_CATEGORIES[category]!,tie,score,jokerAs:null};
}
/** Joker Low picks the weakest legal replacement without changing the four real cards. */
export function evaluateChoiceHand(cards:readonly PokerCard[],direction:ChoiceDirection='HIGH'):ChoiceRank {
 if(cards.length!==5||new Set(cards.map(c=>c.id)).size!==5||cards.some(c=>c.suit==='J'?c.rank!==0:!['S','H','D','C'].includes(c.suit)||!integer(c.rank,2,14))||cards.filter(c=>c.suit==='J').length>1||!['HIGH','LOW'].includes(direction))throw Error('五张牌或裁决方向无效。');
 const joker=cards.find(c=>c.suit==='J');if(!joker)return rankNatural(cards);const real=cards.filter(c=>c.suit!=='J');
 const replacements=createChoiceDeck().filter(c=>c.suit!=='J'&&(direction==='HIGH'||!real.some(r=>r.id===c.id)));
 const possible=replacements.map(card=>({...rankNatural([...real,card]),jokerAs:{...card}}));
 return possible.sort((a,b)=>direction==='HIGH'?b.score-a.score:a.score-b.score)[0]!;
}
export function compareChoiceHands(a:readonly PokerCard[],b:readonly PokerCard[],direction:ChoiceDirection){const delta=evaluateChoiceHand(a,direction).score-evaluateChoiceHand(b,direction).score;return Math.sign(direction==='LOW'?-delta:delta);}
