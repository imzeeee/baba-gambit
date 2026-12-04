export interface LoopholeUse {
  gameId:string; round:number; humanId:string; targetId?:string;
  shownBid?:number;offeredBid?:number; eventId?:string; trackIndex?:number; eventRound?:number; claimedDelta?:number; exposed?:boolean;
  side?:'A'|'B'; accepted?:boolean; fulfilled?:boolean; benefit?:boolean; countered?:boolean;
  reservedIds?:string[];reacted?:boolean;exposureReacted?:boolean;
}
export interface LoopholeRuntime {version:1;uses:LoopholeUse[];publicSuspicion?:Record<string,number>}
export interface WithLoopholes {loopholes?:LoopholeRuntime}
export const loopholeNoise=(seed:number,key:string):number=>{let h=seed>>>0;for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h/4294967296;};
export const LOOPHOLE_GAMES=['blindAuction','darkHorseRace','minorityGame','commonsPlunder','silentContact','formulaRush'] as const;
export const isLoopholeGame=(value:unknown):value is string=>LOOPHOLE_GAMES.includes(value as typeof LOOPHOLE_GAMES[number])||value==='uniqueMinimum'||value==='lifetimeAuction'||value==='auditLedger'||value==='smuggling'||value==='sniperPoker'||value==='siegeBlockade'||value==='unknownLaw'||value==='heavyThirteen'||value==='liarsDeck'||value==='doubleSidedPoker'||value==='onePoker'||value==='eCard'||value==='mysteryStock'||value==='zoo'||value==='negativeAuction'||value==='zeroNim'||value==='farmBattle'||value==='ambidex'||value==='eden'||value==='gradation'||value==='pointRoulette'||value==='roulette24'||value==='hitStay'||value==='choicePoker'||value==='balanceMancala'||value==='pointOmok'||value==='monorail'||value==='wallGo2'||value==='grassLaying'||value==='threeStoryOmok'||value==='cardChess'||value==='cardJanggi'||value==='predictionRace'||value==='horrorRace'||value==='fruitStand'||value==='auctionBingo'||value==='runningMate'||value==='secretNumber'||value==='zombieHunt'||value==='rpsChess'||value==='airPoker'||value==='handkerchief'||value==='dotty'||value==='blackWhite2';
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=300;
export function readLoopholeRuntime(value:unknown):LoopholeRuntime|undefined {
  if(!obj(value)||value.version!==1||!Array.isArray(value.uses))return;
  const uses:LoopholeUse[]=[];
  for(const u of value.uses){
    if(!obj(u)||!isLoopholeGame(u.gameId)||!Number.isInteger(u.round)||Number(u.round)<1||Number(u.round)>1000||!id(u.humanId)||uses.some(p=>p.gameId===u.gameId&&p.round===u.round))continue;
    const clean:LoopholeUse={gameId:String(u.gameId),round:Number(u.round),humanId:u.humanId};
    for(const key of ['targetId','eventId'] as const)if(id(u[key]))clean[key]=u[key];
    for(const key of ['accepted','benefit','countered','exposed','fulfilled','reacted','exposureReacted'] as const)if(typeof u[key]==='boolean')clean[key]=u[key];
    if(Number.isInteger(u.offeredBid)&&Number(u.offeredBid)>=0&&Number(u.offeredBid)<=1000)clean.offeredBid=Number(u.offeredBid);
    if(Number.isInteger(u.shownBid)&&Number(u.shownBid)>=0&&Number(u.shownBid)<=1000)clean.shownBid=Number(u.shownBid);
    if(Number.isInteger(u.claimedDelta)&&Number(u.claimedDelta)>=-4&&Number(u.claimedDelta)<=4)clean.claimedDelta=Number(u.claimedDelta);
    if(Number.isInteger(u.trackIndex)&&Number(u.trackIndex)>=0&&Number(u.trackIndex)<=3)clean.trackIndex=Number(u.trackIndex);
    if(Number.isInteger(u.eventRound)&&Number(u.eventRound)>=1&&Number(u.eventRound)<=5)clean.eventRound=Number(u.eventRound);
    if(u.side==='A'||u.side==='B')clean.side=u.side;
    if(Array.isArray(u.reservedIds))clean.reservedIds=[...new Set(u.reservedIds.filter(id))].slice(0,2);
    uses.push(clean);
  }
  const publicSuspicion:Record<string,number>={};
  if(obj(value.publicSuspicion))for(const [key,n] of Object.entries(value.publicSuspicion))if(id(key)&&Number.isInteger(n)&&Number(n)>=0&&Number(n)<=10)publicSuspicion[key]=Number(n);
  return {version:1,uses:uses.slice(-64),...(Object.keys(publicSuspicion).length?{publicSuspicion}:{})};
}
export function latestLoophole(s:WithLoopholes,id:string,round:number):LoopholeUse|undefined{return Array.isArray(s.loopholes?.uses)?s.loopholes.uses.find(u=>u.gameId===id&&u.round===round):undefined;}
export function changeLoophole<T extends WithLoopholes>(s:T,id:string,round:number,patch:Partial<LoopholeUse>):T{return !s.loopholes?s:{...s,loopholes:{...s.loopholes,uses:s.loopholes.uses.map(u=>u.gameId===id&&u.round===round?{...u,...patch}:u)}};}



