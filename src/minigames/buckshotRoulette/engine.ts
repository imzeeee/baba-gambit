import {resolveIsmctsAction} from '../../ai/ismcts/resolve';
import {buckshotIsmctsAdapter} from '../../ai/ismcts/games/buckshotRoulette';
import type {DeathMatchInitContext,PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {MinigameResult} from '../../types/minigame';
import type {Player} from '../../types/game';
import type {LedgerFrame} from '../../v3/ledger';
import {createSeededRng,shuffle,type RandomSource} from '../../utils/rng';
import {record,validM3Players} from '../../m3/validation';
import {mentalPolicy,mentalPersonality} from '../../v3/psychology/decision';
import {highlight,recapId,type RoundRecap} from '../../v341/recapTypes';
import {chooseUtilityAction,type AiCandidate} from '../../ai/kernel';

export const BUCKSHOT_ITEMS=['MAGNIFIER','SAW','CUFFS','BEER','CIGARETTE','INVERTER','PHONE','ADRENALINE','MEDICINE'] as const;
export type BuckshotItem=typeof BUCKSHOT_ITEMS[number];
export type Shell='LIVE'|'BLANK';
export const ITEM_NAMES:Record<BuckshotItem,string>={MAGNIFIER:'放大镜',SAW:'手锯',CUFFS:'手铐',BEER:'啤酒',CIGARETTE:'香烟',INVERTER:'逆转器',PHONE:'一次性手机',ADRENALINE:'肾上腺素',MEDICINE:'过期药'};
export interface BuckshotHistory {event:number;round:number;actorId:string;kind:'SHOT'|'ITEM';item?:BuckshotItem;targetId?:string;shell?:Shell;damage:number;hpBefore:Record<string,number>;hpAfter:Record<string,number>;winnerId:string|null;summary:string;reload:number}
export interface ShellReceipt {load:number;index:number;shell:Shell;source:'MAGNIFIER'|'PHONE'|'PIECE'}
export type BuckshotAction={kind:'FIRE';target:'SELF'|'OPPONENT'}|{kind:'USE';item:BuckshotItem;steal?:BuckshotItem};
export type BuckshotCommand=BuckshotAction&{actorId:string}|{kind:'ADVANCE'}|{kind:'PEEK';actorId:string};
export interface BuckshotState {
 gameId:'buckshotRoulette';rulesVersion:1;matchId:string;day:number;players:Player[];contracts:[];difficulty:'rookie'|'pro'|'god';rngSeed:number;randomStep:number;modifier?:DeathMatchInitContext['modifier'];
 round:number;status:'PLAYING'|'ACTION_RESULT'|'ROUND_RESULT'|'FINISHED';turn:string;pendingTurn:string;hp:Record<string,number>;wins:Record<string,number>;items:Record<string,BuckshotItem[]>;
 load:number;loadedCount:number;chamber:Shell[];cursor:number;announced:{live:number;blank:number};spent:{shell:Shell;kind:'SHOT'|'EJECT';load:number;index:number}[];uncalibrated:boolean;
 saw:boolean;cuffedId:string|null;cuffLock:Record<string,boolean>;knowledge:Record<string,ShellReceipt[]>;peekKeys:string[];history:BuckshotHistory[];commands:BuckshotCommand[];roundShots:number;winnerId:string|null;priorityId:string;
}
const copy=<T,>(v:T):T=>structuredClone(v);
const other=(s:Pick<BuckshotState,'players'>,id:string)=>s.players.find(p=>p.id!==id)!.id;
const actor=(s:Pick<BuckshotState,'players'>,id:string)=>{const p=s.players.find(p=>p.id===id);if(!p)throw Error('该编号不在桌边。');return p;};
const draw=(s:BuckshotState)=>createSeededRng(`${s.rngSeed}:buckshot-draw:${s.randomStep++}`)();
const pick=(s:BuckshotState,n:number)=>Math.floor(draw(s)*n);
function reload(s:BuckshotState){
 const total=2+pick(s,7),live=1+pick(s,total-1);s.load++;s.loadedCount=total;s.chamber=shuffle(Array.from({length:total},(_,i):Shell=>i<live?'LIVE':'BLANK'),()=>draw(s));s.cursor=0;s.announced={live,blank:total-live};s.uncalibrated=false;s.saw=false;
 for(const p of s.players){const count=2+pick(s,3);for(let i=0;i<count;i++){const item=BUCKSHOT_ITEMS[pick(s,BUCKSHOT_ITEMS.length)]!;if(s.items[p.id]!.length<8)s.items[p.id]!.push(item);}}
}
export function createBuckshot(ctx:DeathMatchInitContext):BuckshotState {
 if(!validM3Players(ctx.players,2)||ctx.players.filter(p=>p.isHuman).length>1)throw Error('恶魔轮盘需要两名不同参赛者。');
 const players=copy(ctx.players).sort((a,b)=>Number(b.isHuman)-Number(a.isHuman)),ids=players.map(p=>p.id),seed=(ctx.rngSeed??1)>>>0;
 const s:BuckshotState={gameId:'buckshotRoulette',rulesVersion:1,matchId:ctx.matchId,day:ctx.day,players,contracts:[],difficulty:ctx.difficulty??'pro',rngSeed:seed,randomStep:0,...(ctx.modifier?{modifier:copy(ctx.modifier)}:{}),round:1,status:'PLAYING',turn:ids[0]!,pendingTurn:ids[0]!,hp:Object.fromEntries(ids.map(id=>[id,4])),wins:Object.fromEntries(ids.map(id=>[id,0])),items:Object.fromEntries(ids.map(id=>[id,[]])),load:0,loadedCount:0,chamber:[],cursor:0,announced:{live:0,blank:0},spent:[],uncalibrated:false,saw:false,cuffedId:null,cuffLock:Object.fromEntries(ids.map(id=>[id,false])),knowledge:Object.fromEntries(ids.map(id=>[id,[]])),peekKeys:[],history:[],commands:[],roundShots:0,winnerId:null,priorityId:ids[createSeededRng(`${seed}:buckshot-priority`)()<.5?0:1]!};reload(s);return s;
}
function demandTurn(s:BuckshotState,id:string){actor(s,id);if(s.status!=='PLAYING'||s.turn!==id)throw Error('只有当前执枪者可以行动。');}
function recordEvent(s:BuckshotState,h:Omit<BuckshotHistory,'event'|'round'|'hpAfter'|'winnerId'|'reload'>){
 let winner:string|null=null;const dead=s.players.find(p=>s.hp[p.id]!<=0);
 if(dead)winner=other(s,dead.id);
 if(!winner&&s.roundShots>=96){const [a,b]=s.players;winner=s.hp[a!.id]===s.hp[b!.id]?s.priorityId:s.hp[a!.id]!>s.hp[b!.id]!?a!.id:b!.id;h.summary+='；本局96枪封盘，按电量、开局优先编号裁定。';}
 if(winner){s.wins[winner]!++;s.pendingTurn=winner;s.status=s.wins[winner]!>=2?'FINISHED':'ROUND_RESULT';s.winnerId=s.status==='FINISHED'?winner:null;}
 else s.status='ACTION_RESULT';
 s.history.push({...h,event:s.history.length+1,round:s.round,hpAfter:{...s.hp},winnerId:winner,reload:s.load});
}
function setNext(s:BuckshotState,next:string){if(s.cuffedId===next){s.cuffedId=null;next=other(s,next);}else s.cuffLock[other(s,next)]=false;s.pendingTurn=next;}
function remember(s:BuckshotState,id:string,index:number,source:ShellReceipt['source']){const receipt={load:s.load,index,shell:s.chamber[index]!,source};s.knowledge[id]!.push(receipt);}
export function canUseBuckshotItem(s:BuckshotState,id:string,item:BuckshotItem,steal?:BuckshotItem):boolean {
 if(s.status!=='PLAYING'||s.turn!==id||!s.items[id]?.includes(item))return false;
 const o=other(s,id);
 if(item==='SAW')return !s.saw;if(item==='CUFFS')return s.cuffedId===null&&!s.cuffLock[id];if(item==='CIGARETTE')return s.hp[id]!<4;
 if(item==='PHONE')return s.chamber.length-s.cursor>=2;
 if(item==='ADRENALINE')return !!steal&&steal!=='ADRENALINE'&&s.items[o]!.includes(steal)&&canEffect(s,id,steal);
 return true;
}
function canEffect(s:BuckshotState,id:string,item:BuckshotItem){return item==='SAW'?!s.saw:item==='CUFFS'?s.cuffedId===null&&!s.cuffLock[id]:item==='CIGARETTE'?s.hp[id]!<4:item==='PHONE'?s.chamber.length-s.cursor>=2:item!=='ADRENALINE';}
function effect(s:BuckshotState,id:string,item:BuckshotItem):{shell?:Shell;targetId?:string;damage:number;summary:string}{
 const name=actor(s,id).name,o=other(s,id);let damage=0;
 if(item==='MAGNIFIER'){remember(s,id,s.cursor,'MAGNIFIER');return {damage,summary:`${name}使用放大镜，观察结果已封存。`};}
 if(item==='SAW'){s.saw=true;return {damage,summary:`${name}锯短枪管，下一发实弹伤害为2。`};}
 if(item==='CUFFS'){s.cuffedId=o;s.cuffLock[id]=true;return {damage,targetId:o,summary:`${name}锁住${actor(s,o).name}，跳过其下一次交接。`};}
 if(item==='BEER'){const shell=s.chamber[s.cursor]!;s.spent.push({shell,kind:'EJECT',load:s.load,index:s.cursor++});s.saw=false;return {damage,shell,summary:`${name}退壳：${shell==='LIVE'?'实弹':'空包弹'}，没有开枪。`};}
 if(item==='CIGARETTE'){s.hp[id]=Math.min(4,s.hp[id]!+1);return {damage,summary:`${name}恢复1格电量，上限4。`};}
 if(item==='INVERTER'){
  const index=s.cursor;s.chamber[index]=s.chamber[index]==='LIVE'?'BLANK':'LIVE';s.uncalibrated=true;
  // Current private receipts become stale when a different actor secretly changes polarity.
  for(const p of s.players)s.knowledge[p.id]=s.knowledge[p.id]!.filter(r=>r.load!==s.load||r.index!==index);
  return {damage,summary:`${name}使用逆转器；下一发极性已改，账面余弹暂未校准。`};
 }
 if(item==='PHONE'){remember(s,id,s.cursor+1+pick(s,s.chamber.length-s.cursor-1),'PHONE');return {damage,summary:`${name}接通一次性手机，后续单发提示已封存。`};}
 if(item==='MEDICINE'){const healed=draw(s)<.5;s.hp[id]=Math.max(0,Math.min(4,s.hp[id]!+(healed?2:-1)));damage=healed?0:1;return {damage,summary:`${name}服用过期药，${healed?'恢复至多2格':'损失1格'}电量。`};}
 throw Error('不能以肾上腺素窃取肾上腺素。');
}
export function useBuckshotItem(s:BuckshotState,id:string,item:BuckshotItem,steal?:BuckshotItem):BuckshotState {
 demandTurn(s,id);if(!canUseBuckshotItem(s,id,item,steal))throw Error('该道具当前不可使用，不消耗库存。');
 const next=copy(s),before={...s.hp};next.items[id]!.splice(next.items[id]!.indexOf(item),1);let used=item;
 if(item==='ADRENALINE'){used=steal!;const o=other(next,id);next.items[o]!.splice(next.items[o]!.indexOf(used),1);}
 const result=effect(next,id,used);next.pendingTurn=id;recordEvent(next,{actorId:id,kind:'ITEM',item,...result,hpBefore:before});
 next.commands.push({kind:'USE',actorId:id,item,...(steal?{steal}:{})});return next;
}
export function fireBuckshot(s:BuckshotState,id:string,target:'SELF'|'OPPONENT'):BuckshotState {
 demandTurn(s,id);if(target!=='SELF'&&target!=='OPPONENT')throw Error('请选择朝自己或对手开枪。');
 const next=copy(s),before={...s.hp},shell=next.chamber[next.cursor]!,targetId=target==='SELF'?id:other(next,id),damage=shell==='LIVE'?(next.saw?2:1):0;
 next.hp[targetId]=Math.max(0,next.hp[targetId]!-damage);next.spent.push({shell,kind:'SHOT',load:next.load,index:next.cursor++});next.roundShots++;next.saw=false;
 setNext(next,target==='SELF'&&shell==='BLANK'?id:other(next,id));
 recordEvent(next,{actorId:id,kind:'SHOT',targetId,shell,damage,hpBefore:before,summary:`${actor(s,id).name}朝${target==='SELF'?'自己':actor(s,targetId).name}开枪：${shell==='LIVE'?`实弹，扣${damage}格电量`:'空包弹'}${target==='SELF'&&shell==='BLANK'?'，连续执枪':''}。`});next.commands.push({kind:'FIRE',actorId:id,target});return next;
}
export function advanceBuckshot(s:BuckshotState):BuckshotState {
 if(s.status!=='ACTION_RESULT'&&s.status!=='ROUND_RESULT')throw Error('本轮回执尚未形成。');const next=copy(s);
 if(s.status==='ROUND_RESULT'){next.round++;next.hp=Object.fromEntries(s.players.map(p=>[p.id,4]));next.items=Object.fromEntries(s.players.map(p=>[p.id,[]]));next.cuffLock=Object.fromEntries(s.players.map(p=>[p.id,false]));next.cuffedId=null;next.roundShots=0;reload(next);}
 else if(next.cursor===next.chamber.length)reload(next);
 next.turn=next.pendingTurn;next.status='PLAYING';next.commands.push({kind:'ADVANCE'});return next;
}
export function canPeekBuckshot(s:BuckshotState,id:string){return s.status==='PLAYING'&&s.turn===id&&!s.modifier?.disablePieceBurn&&!!actor(s,id).pieces.length&&!s.peekKeys.includes(`${id}:${s.load}:${s.cursor}`);}
export function peekBuckshot(s:BuckshotState,id:string):BuckshotState {
 demandTurn(s,id);if(!canPeekBuckshot(s,id))throw Error('本发已读取、匹斯不足或禁烧，不再收费。');const next=copy(s);remember(next,id,next.cursor,'PIECE');next.peekKeys.push(`${id}:${next.load}:${next.cursor}`);next.commands.push({kind:'PEEK',actorId:id});return next;
}
const publicHistory=(s:BuckshotState)=>s.history.map(h=>({event:h.event,round:h.round,actorId:h.actorId,kind:h.kind,...(h.item?{item:h.item}:{}),...(h.targetId?{targetId:h.targetId}:{}),...(h.shell?{shell:h.shell}:{}),damage:h.damage,hpBefore:{...h.hpBefore},hpAfter:{...h.hpAfter},winnerId:h.winnerId,summary:h.summary,reload:h.reload}));
/** The gun's hidden order is never indexed here, even to calculate a probability. */
export function buildBuckshotObservation(s:BuckshotState,id:string){
 const p=actor(s,id),o=other(s,id),spent=s.spent.filter(r=>r.load===s.load),ownReceipts=s.knowledge[id]!.filter(r=>r.load===s.load&&r.index>=s.cursor);
 const live=Math.max(0,s.announced.live-spent.filter(r=>r.shell==='LIVE').length),blank=Math.max(0,s.announced.blank-spent.filter(r=>r.shell==='BLANK').length);
 return {actorId:id,opponentId:o,round:s.round,status:s.status,turn:s.turn,hp:{...s.hp},wins:{...s.wins},ownItems:[...s.items[id]!],opponentItems:[...s.items[o]!],remaining:s.loadedCount-s.cursor,live,blank,...(s.announced?{announced:{...s.announced}}:{}),uncalibrated:s.uncalibrated,cursor:s.cursor,load:s.load,ownReceipts:copy(ownReceipts),saw:s.saw,cuffedId:s.cuffedId,cuffLocked:!!s.cuffLock[id],difficulty:s.difficulty,personality:{...p.personality},...(p.aiBrain?{aiBrain:copy(p.aiBrain),actorName:p.name}:{}),...(p.psyche?{psyche:copy(p.psyche)}:{}),history:publicHistory(s)};
}
export type BuckshotObservation=ReturnType<typeof buildBuckshotObservation>;
/** Every item legality and expectation here is derived from public inventory and owned receipts. */
export function buckshotUtilityCandidates(o:BuckshotObservation):AiCandidate<BuckshotAction>[] {
 const known=o.ownReceipts.find(r=>r.index===o.cursor)?.shell,p=known?Number(known==='LIVE'):o.uncalibrated?.5:o.live/Math.max(1,o.live+o.blank),hp=o.hp[o.actorId]!,enemy=o.hp[o.opponentId]!,damage=o.saw?2:1;
 const rows:AiCandidate<BuckshotAction>[]=[{action:{kind:'FIRE',target:'SELF'},baseScore:8+(1-p)*22-p*(hp<=damage?80:30),tags:['defense','control'],label:'保留执枪权',decisive:known==='BLANK'},{action:{kind:'FIRE',target:'OPPONENT'},baseScore:8+p*28+(enemy<=damage?p*35:0),tags:['offense'],label:'向对席施压',decisive:known==='LIVE'&&enemy<=damage}];
 // Certain harmless self-fire and a certain kill must remain sharp at the top difficulty.
 if(known==='BLANK')rows[0]!.baseScore=150;if(known==='LIVE'&&enemy<=damage)rows[1]!.baseScore=250;
 const valid=(item:BuckshotItem)=>item==='SAW'?!o.saw:item==='CUFFS'?!o.cuffedId&&!o.cuffLocked:item==='CIGARETTE'?hp<4:item==='PHONE'?o.remaining>=2:item!=='ADRENALINE';
 const value=(item:BuckshotItem)=>item==='CIGARETTE'?23+(4-hp)*10:item==='MAGNIFIER'?known?2:30+Math.min(p,1-p)*20:item==='PHONE'?known?10:22:item==='SAW'?8+p*30:item==='CUFFS'?18+p*16:item==='INVERTER'?known==='BLANK'?37:known==='LIVE'?1:12+(1-p)*8:item==='BEER'?known==='LIVE'&&hp<=damage?48:3+(1-p)*3:item==='MEDICINE'?hp===1?21:hp===2?15:-5:0;
 const tags=(item:BuckshotItem):AiCandidate<BuckshotAction>['tags']=>['CIGARETTE','MEDICINE','BEER'].includes(item)?['defense']:['MAGNIFIER','PHONE'].includes(item)?['callBluff','control']:['offense','control'];
 for(const item of [...new Set(o.ownItems)])if(item!=='ADRENALINE'&&valid(item))rows.push({action:{kind:'USE',item},baseScore:value(item),tags:tags(item),label:'使用公开持有道具'});
 if(o.ownItems.includes('ADRENALINE'))for(const item of [...new Set(o.opponentItems)])if(item!=='ADRENALINE'&&valid(item))rows.push({action:{kind:'USE',item:'ADRENALINE',steal:item},baseScore:value(item)+4,tags:[...tags(item),'retaliate'],label:'夺取对席公开道具'});
 return rows.map(row=>({...row,baseScore:Math.max(0,row.baseScore)}));
}
export function chooseBuckshotAction(o:BuckshotObservation,rng:RandomSource=()=>.5):BuckshotAction {
 if(o.aiBrain?.enabled){const actor={id:o.actorId,name:o.actorName,personality:o.personality,psyche:o.psyche,aiBrain:o.aiBrain},collapse=mentalPolicy(actor,{gameId:'buckshotRoulette',round:o.round})?.collapse,forced=collapse&&collapse!=='NONE'?chooseBuckshotAction({...o,aiBrain:undefined},rng):null;if(!forced)return resolveIsmctsAction({gameId:'buckshotRoulette',actor,difficulty:o.difficulty,round:o.round},o,buckshotIsmctsAdapter,rng);return chooseUtilityAction({gameId:'buckshotRoulette',actor,difficulty:o.difficulty,round:o.round},[{action:forced,baseScore:100,tags:[collapse==='FOLLOW'?'defense':'offense'],label:'高压既定反应',decisive:true}],rng);}
 const mental={id:o.actorId,personality:o.personality,psyche:o.psyche},p=mentalPersonality(mental,{gameId:'buckshotRoulette',round:o.round}),policy=mentalPolicy(mental,{gameId:'buckshotRoulette',round:o.round}),known=o.ownReceipts.find(r=>r.index===o.cursor)?.shell;
 const probability=known?Number(known==='LIVE'):o.uncalibrated?.5:o.live/Math.max(1,o.live+o.blank),own=o.hp[o.actorId]!,enemy=o.hp[o.opponentId]!;
 if(o.ownItems.includes('CIGARETTE')&&own<4)return {kind:'USE',item:'CIGARETTE'};
 if(o.difficulty!=='rookie'){
  if(!known&&o.ownItems.includes('MAGNIFIER'))return {kind:'USE',item:'MAGNIFIER'};
  if(!known&&o.remaining>=2&&o.ownItems.includes('PHONE')&&!o.ownReceipts.some(r=>r.source==='PHONE'))return {kind:'USE',item:'PHONE'};
  if(probability<.45&&o.ownItems.includes('INVERTER')&&o.difficulty==='god')return {kind:'USE',item:'INVERTER'};
  if(probability>=.6&&!o.saw&&o.ownItems.includes('SAW'))return {kind:'USE',item:'SAW'};
  if(!o.cuffedId&&!o.cuffLocked&&o.ownItems.includes('CUFFS')&&(probability>.45||o.difficulty==='god'))return {kind:'USE',item:'CUFFS'};
  if(own<=2&&o.ownItems.includes('MEDICINE')&&(own===1||enemy>=3)&&policy?.collapse!=='FOLLOW')return {kind:'USE',item:'MEDICINE'};
  if(o.difficulty==='god'&&o.ownItems.includes('ADRENALINE')){const wanted=o.opponentItems.find(i=>i!=='ADRENALINE'&&(i==='CIGARETTE'&&own<4||i==='MAGNIFIER'&&!known||i==='SAW'&&!o.saw&&probability>.6));if(wanted)return {kind:'USE',item:'ADRENALINE',steal:wanted};}
  if(known==='LIVE'&&o.saw===false&&own===1&&enemy>=3&&o.ownItems.includes('BEER'))return {kind:'USE',item:'BEER'};
 }
 const cautious=policy?.collapse==='FOLLOW',rash=policy?.collapse==='ALL_IN';
 return {kind:'FIRE',target:known==='BLANK'?'SELF':known==='LIVE'?'OPPONENT':o.difficulty==='rookie'?(rng()<.25?'SELF':'OPPONENT'):probability<(cautious?.15:rash?.25:.36+(1-p.risk)*.08)?'SELF':'OPPONENT'};
}
export function applyBuckshotAction(s:BuckshotState,id:string,a:BuckshotAction){return a.kind==='FIRE'?fireBuckshot(s,id,a.target):useBuckshotItem(s,id,a.item,a.steal);}
export function getBuckshotPublicView(s:BuckshotState,viewerId='human'){
 const o=buildBuckshotObservation(s,viewerId);return {round:s.round,status:s.status,turn:s.turn,load:s.load,live:o.live,blank:o.blank,remaining:o.remaining,uncalibrated:o.uncalibrated,saw:s.saw,cuffedId:s.cuffedId,actors:s.players.map(p=>({id:p.id,name:p.name,health:s.hp[p.id]!,wins:s.wins[p.id]!,items:[...s.items[p.id]!]})),spent:s.spent.filter(r=>r.load===s.load).map(r=>({shell:r.shell,kind:r.kind})),ownReceipts:o.ownReceipts.map(r=>({offset:r.index-s.cursor+1,shell:r.shell,source:r.source})),history:publicHistory(s),winnerId:s.winnerId,priorityName:actor(s,s.priorityId).name};
}
export function getBuckshotLedger(s:BuckshotState,_viewerId='human'):LedgerFrame{return {gameId:s.gameId,matchId:s.matchId,round:s.history.length,actors:s.players.map(p=>({id:p.id,name:p.name})),events:s.history.flatMap(h=>[
 {id:`${h.event}:${h.actorId}:action`,actorId:h.actorId,round:h.event,kind:h.kind==='SHOT'&&h.targetId!==h.actorId?'capture' as const:'play' as const,label:h.kind==='SHOT'?'已公开开枪':'已公开使用道具'},
 ...s.players.map(p=>({id:`${h.event}:${p.id}:energy`,actorId:p.id,round:h.event,kind:'chips' as const,value:h.hpAfter[p.id]!,label:`第${h.round}局电量；${h.summary}`}))])};}
export function getBuckshotRecap(runtime:PluginRuntimeSnapshot,players:readonly Player[],viewerId='human'):RoundRecap|null {
 const s=runtime.state as BuckshotState,h=s.history?.at(-1);if(!h)return null;const roster=s.players??players;
 const rows=roster.map(p=>highlight(p.id,p.name,h.hpAfter[p.id]!-h.hpBefore[p.id]!,h.hpAfter[p.id]!,'电',p.id===h.winnerId));
 return {id:recapId(runtime,h.event),gameId:s.gameId,round:h.event,roundLabel:`第 ${h.round} 局 · 第 ${h.event} 次${h.kind==='SHOT'?'开枪':'道具'}回执`,winnerTitle:h.winnerId?`${roster.find(p=>p.id===h.winnerId)?.name}赢下本局`:h.kind==='SHOT'?h.shell==='BLANK'?'本枪空包 · 无人失电':`${roster.find(p=>p.id===h.actorId)?.name}开枪已裁决`:'道具操作已核销',reasonSummary:h.summary,playerDelta:rows.find(r=>r.actorId===viewerId)?.text??'±0 电 → 0 电',highlights:rows,mode:'popup',details:[`局分：${roster.map(p=>`${p.name} ${s.wins[p.id]}`).join(' : ')}；先赢两局者胜。`,'私密观察仅交付道具使用者；后续弹序不列入回执。']};
}
export function getBuckshotResult(s:BuckshotState):MinigameResult {
 if(s.status!=='FINISHED'||!s.winnerId)throw Error('尚未赢下两局。');const human=s.players.find(p=>p.isHuman)?.id;
 return {winnerIds:[s.winnerId],loserId:other(s,s.winnerId),pieceRewards:{},playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:s.peekKeys.filter(k=>human&&k.startsWith(`${human}:`)).length},profileDelta:{buckshotRounds:Object.values(s.wins).reduce((a,b)=>a+b,0),buckshotShots:s.history.filter(h=>h.kind==='SHOT'&&h.actorId===human).length,buckshotSelfShots:s.commands.filter(c=>c.kind==='FIRE'&&c.actorId===human&&c.target==='SELF').length,buckshotItems:s.history.filter(h=>h.kind==='ITEM'&&h.actorId===human).length,buckshotPeeks:s.peekKeys.filter(k=>human&&k.startsWith(`${human}:`)).length},summaryLog:[`${actor(s,s.winnerId).name}以${s.wins[s.winnerId]}局赢下恶魔轮盘。`]};
}
export function validateBuckshotRuntime(value:unknown,expected?:readonly Player[],matchId?:string):value is BuckshotState {
 try{
 if(!record(value))return false;const s=value as unknown as BuckshotState;
 if(s.gameId!=='buckshotRoulette'||s.rulesVersion!==1||!validM3Players(s.players,2,expected)||typeof s.matchId!=='string'||matchId&&s.matchId!==matchId||!Number.isSafeInteger(s.day)||s.day<1||!Number.isInteger(s.rngSeed)||s.rngSeed<0||s.rngSeed>0xffffffff||!['rookie','pro','god'].includes(s.difficulty)||!Array.isArray(s.commands)||s.commands.length>5000)return false;
 let replay=createBuckshot({players:s.players,contracts:[],day:s.day,matchId:s.matchId,rngSeed:s.rngSeed,difficulty:s.difficulty,modifier:s.modifier});
 for(const c of s.commands){if(!record(c))return false;if(c.kind==='ADVANCE')replay=advanceBuckshot(replay);else if(c.kind==='PEEK'){
   if(typeof c.actorId!=='string'||!replay.players.some(p=>p.id===c.actorId))return false;
   // Currency is settled by the outer ledger; the private receipt itself is replayed once.
   const p=replay.players.find(p=>p.id===c.actorId)!;const pieces=p.pieces;if(!pieces.length)p.pieces=[{id:'receipt-audit',source:'TRADE',glyphId:'NONE',isFlipped:false,rotation:0}];replay=peekBuckshot(replay,c.actorId);replay.players.find(p=>p.id===c.actorId)!.pieces=pieces;
  }else if(c.kind==='FIRE'&&typeof c.actorId==='string'&&(c.target==='SELF'||c.target==='OPPONENT'))replay=fireBuckshot(replay,c.actorId,c.target);else if(c.kind==='USE'&&typeof c.actorId==='string'&&BUCKSHOT_ITEMS.includes(c.item as BuckshotItem))replay=useBuckshotItem(replay,c.actorId,c.item as BuckshotItem,c.steal as BuckshotItem|undefined);else return false;}
 for(const key of ['round','status','turn','pendingTurn','hp','wins','items','load','loadedCount','chamber','cursor','announced','spent','uncalibrated','saw','cuffedId','cuffLock','knowledge','peekKeys','history','randomStep','roundShots','winnerId','priorityId'] as const)if(JSON.stringify(replay[key])!==JSON.stringify(s[key]))return false;
 return true;
 }catch{return false;}
}
