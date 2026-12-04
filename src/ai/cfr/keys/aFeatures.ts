/** Pure legal-observation features shared by offline models and lazy runtime adapters. */
export const A_ACTIONS={
 eCard:['STAKE_1','STAKE_2','STAKE_3','STAKE_4','STAKE_5','ACE','CIVILIAN'],
 onePoker:['SELECT_LOW','SELECT_HIGH','CHECK','CALL','FOLD','RAISE_LOW','RAISE_HIGH'],
 indianPoker:['CHECK','CALL','FOLD','RAISE_LOW','RAISE_HIGH'],
 doubleSidedPoker:['FRONT','BACK','CHECK','CALL','FOLD','RAISE_LOW','RAISE_HIGH','DOUBLE'],
 blackAndWhite:['LOW_BLACK','MID_BLACK','HIGH_BLACK','LOW_WHITE','MID_WHITE','HIGH_WHITE'],
} as const;
export const rankType=(n:number)=>n===2?0:n===14?4:n<=7?1:n<=10?2:3;
export const rankRepresentative=[2,5,9,12,14] as const;
export const strength3=(n:number)=>n<=3?0:n<=7?1:2;
export const representative3=[2,5,9] as const;
export const potBucket=(pot:number,stack:number)=>pot/Math.max(1,stack)<.3?0:pot/Math.max(1,stack)<.8?1:2;
export const wagerHistory=(toCall:number,raises:number)=>toCall===0?0:raises>=2?2:1;
export const eStakeBand=(stake:number)=>stake<=1?0:stake<=3?1:2;
export const eSelectKey=(side:'EMPEROR'|'SLAVE',remaining:number,stakeBand:number)=>`c:${side==='SLAVE'?'s':'e'}${remaining}${stakeBand}`;
export const eStakeKey=(limit:number,enemyChips:number)=>`t:${limit}:${Math.min(25,Math.max(1,Math.floor(enemyChips)))}`;
export const oneSelectKey=(pair:readonly number[],opponentUp:number)=>`s:${[...pair].sort((a,b)=>a-b).join('')}${opponentUp}`;
export const oneBetKey=(rank:number,twoDown:boolean,opponentUp:number,pot:number,history:number)=>`b:${rank}${Number(twoDown)}${opponentUp}${pot}${history}`;
export const indianKey=(opponent:number,penalty:boolean,pot:number,history:number)=>`i:${opponent.toString(16)}${Number(penalty)}${pot}${history}`;
export const doubleFeature=(front:number,back:number,enemyFront:number,backParity:number,enemyParity:number)=>((((front*3+back)*3+enemyFront)*2+backParity)*2+enemyParity);
export const doubleFaceKey=(feature:number)=>`f${feature.toString(36)}`;
export const doubleBetKey=(feature:number,face:'FRONT'|'BACK',context:number)=>`b${(feature*6+(face==='FRONT'?0:3)+context).toString(36)}`;
export const bwKey=(phase:number,gap:number,leader:boolean,color:number,mask:number)=>`k${((((phase*3+gap)*3+(leader?0:color))*63)+mask-1).toString(36)}`;
export const bwCardAction=(card:number)=>(`${card<=2?'LOW':card<=5?'MID':'HIGH'}_${card%2?'BLACK':'WHITE'}`);
export const bwPresenceMask=(hand:readonly number[])=>hand.reduce((mask,card)=>mask|(1<<A_ACTIONS.blackAndWhite.indexOf(bwCardAction(card) as typeof A_ACTIONS.blackAndWhite[number])),0);
