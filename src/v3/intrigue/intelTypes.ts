/** Private tactical instructions. Never project these into public dashboards or ledgers. */
export const INTEL_MAIN_GAMES=['blindAuction','minorityGame','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush','uniqueMinimum','lifetimeAuction','auditLedger','smuggling'] as const;
export type IntelGameId=typeof INTEL_MAIN_GAMES[number];
export type IntelCommand=
  | {kind:'YIELD_AUCTION'}
  | {kind:'VOTE_A'|'VOTE_B'}
  | {kind:'BUILD'}
  | {kind:'LOW_NUMBER'}
  | {kind:'PUSH_LANE';lane:0|1|2|3}
  | {kind:'CONTACT_PLAYER'}
  | {kind:'YIELD_SYMBOL';symbol:'+'|'-'|'×'|'÷'};
export interface IntelDirective {id:string;kind:'BLACKMAIL'|'FRAME';gameId:IntelGameId;matchId:string;targetId:string;day:number;command?:IntelCommand}
export interface IntelChip {id:string;targetActorId:string;title:string;secretSummary:string;acquiredDay:number;status:'HELD'|'USED'|'SEALED';consumed:boolean;usedMode?:'blackmail'|'protect'|'frame';usedDay?:number}
export interface IntelRecord {id:string;chipId:string;targetActorId:string;mode:'blackmail'|'protect'|'frame';day:number;gameId:IntelGameId;matchId:string;recipientId?:string;giftPieceId?:string;sourceExposed?:boolean}
export interface IntelState {version:1;chips:IntelChip[];records:IntelRecord[];directives:IntelDirective[]}
export type IntelAction=
  | {kind:'blackmail';chipId:string;command:IntelCommand}
  | {kind:'protect';chipId:string;gift?:boolean}
  | {kind:'frame';chipId:string;recipientId:string};

const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function isIntelGameId(v:unknown):v is IntelGameId{return INTEL_MAIN_GAMES.includes(v as IntelGameId);}
export function readIntelCommand(value:unknown,gameId:IntelGameId):IntelCommand|undefined{
  if(!obj(value))return;
  switch(gameId){
    case 'smuggling':
    case 'lifetimeAuction':
    case 'blindAuction':return value.kind==='YIELD_AUCTION'?{kind:'YIELD_AUCTION'}:undefined;
    case 'auditLedger':
    case 'minorityGame':return value.kind==='VOTE_A'||value.kind==='VOTE_B'?{kind:value.kind}:undefined;
    case 'commonsPlunder':return value.kind==='BUILD'?{kind:'BUILD'}:undefined;
    case 'uniqueMinimum':
    case 'goldenMean':return value.kind==='LOW_NUMBER'?{kind:'LOW_NUMBER'}:undefined;
    case 'darkHorseRace':return value.kind==='PUSH_LANE'&&Number.isInteger(value.lane)&&Number(value.lane)>=0&&Number(value.lane)<4?{kind:'PUSH_LANE',lane:Number(value.lane) as 0|1|2|3}:undefined;
    case 'silentContact':return value.kind==='CONTACT_PLAYER'?{kind:'CONTACT_PLAYER'}:undefined;
    case 'formulaRush':return value.kind==='YIELD_SYMBOL'&&['+','-','×','÷'].includes(String(value.symbol))?{kind:'YIELD_SYMBOL',symbol:value.symbol as '+'|'-'|'×'|'÷'}:undefined;
  }
}
export function readIntelDirectives(value:unknown):IntelDirective[]{
  const result:IntelDirective[]=[];
  for(const d of Array.isArray(value)?value:[]){
    if(!obj(d)||typeof d.id!=='string'||!d.id.length||d.id.length>400||result.some(e=>e.id===d.id)||!isIntelGameId(d.gameId)||typeof d.matchId!=='string'||!d.matchId.length||d.matchId.length>300||typeof d.targetId!=='string'||!d.targetId.length||d.targetId.length>100||!Number.isInteger(d.day)||Number(d.day)<1)continue;
    const command=readIntelCommand(d.command,d.gameId);
    if(d.kind!=='FRAME'&&(d.kind!=='BLACKMAIL'||!command))continue;
    result.push({id:d.id,kind:d.kind,gameId:d.gameId,matchId:d.matchId,targetId:d.targetId,day:Number(d.day),...(command?{command}:{})});
  }
  return result.slice(-64);
}
