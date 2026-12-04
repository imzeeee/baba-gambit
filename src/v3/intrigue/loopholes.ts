import {resolveIntelDirective} from './intel';
import type {Player} from '../../types/game';
import type {SecretContract} from '../../types/social';
import type {PluginRuntimeSnapshot} from '../../v2/pluginTypes';
import type {DifficultyLevel} from '../../v2/types';
import type {AuctionState} from '../../minigames/blindAuction/engine';
import type {MinorityState} from '../../minigames/minorityGame/engine';
import type {DarkHorseState,HorseOrder} from '../../minigames/darkHorseRace/engine';
import {getGameExtension} from '../../v40/extensions';
import type {SilentContactState} from '../../minigames/silentContact/engine';
import type {FormulaRushState} from '../../minigames/formulaRush/engine';
import type {NewMainState} from '../../m3/mainEngine';
import {latestLoophole,loopholeNoise,readLoopholeRuntime,type LoopholeUse,type WithLoopholes} from './loopholeTypes';
import {readPsyche} from '../psychology/engine';

export interface LoopholeContext {humanId:string;day:number;seed:number;difficulty:DifficultyLevel}
export interface LoopholeAction {gameId:string;targetId?:string;eventId?:string;lie?:boolean;side?:'A'|'B';ownBid?:number}
export interface LoopholeOption {gameId:string;name:string;description:string;enabled:boolean;reason?:string;targets:{id:string;name:string}[];events?:{id:string;label:string}[];readings?:string[];maxOwnBid?:number}
type State=WithLoopholes&{players:Player[];round:number;matchId:string;status?:string;phase?:string;contracts:SecretContract[]};
const names:Record<string,string>={blindAuction:'暗标互亮',darkHorseRace:'公开喊单',minorityGame:'交叉对冲',commonsPlunder:'雇佣拆台',silentContact:'公开点名排雷',formulaRush:'弃选顺延垄断',uniqueMinimum:'定向护航',lifetimeAuction:'零秒钓鱼',auditLedger:'交叉对账',smuggling:'箱底密约',sniperPoker:'反直觉诱狙',siegeBlockade:'原地封喉',unknownLaw:'借刀放逐'};
const descriptions:Record<string,string>={blindAuction:'向盟友申请展示拟价。展示是承诺，不是系统验真，反水者可以谎报。',darkHorseRace:'公开一条自己持有的赛道消息，选择如实喊单或反向喊单。',minorityGame:'与高信任盟友约定相反阵营；结算均分双方实际所得匹斯，奇数余币归原得主。平票仍按原规则处理。',commonsPlunder:'付1枚真实匹斯雇佣已经落后的垫底者同步掠夺；若另有掠夺者，照常冲突归零。',silentContact:'公开点名一人并发起正常邀约。拒绝成为公开疑点，不能证明感染。',formulaRush:'本轮放弃一次公共池选牌，下一轮优先领取两张符号；其余选牌顺位照常进行。',uniqueMinimum:'与高信任盟友约定锁1撞掉低位。只有自己按正常唯一数规则赢分，且盟友确实参与撞号才记破局。',lifetimeAuction:'公开声称零秒，再独立锁定最终暗标。只有以1–10秒正常夺冠才记成功，对手也可能识破。',auditLedger:'在中央核验单用两次质询取得同条款矛盾证词，再公开标疑；真实识破且本人押对才能取得核查奖励。',smuggling:'在中央暗线交易卡向敌方当值官出售队友区间，换取真实返利或未来放行。普通阵营规则不禁止交易，但被察觉会损害信任。',sniperPoker:'在中央宣告诱狙，按真实牌型赢池才登记；喊出的牌型不是验真。',siegeBlockade:'选择己方棋子原格落点再筑合法墙，真实增加独占领地才登记。',unknownLaw:'在中央声明借刀放逐，依法推动对手入白格并实际触发回起点才登记。'};
function stateOf(r:PluginRuntimeSnapshot):State|null {const s=r.state as State;return s&&Array.isArray(s.players)&&Array.isArray(s.contracts)&&Number.isInteger(s.round)?s:null;}
function ally(s:State,humanId:string,id:string):boolean{return s.contracts.some(c=>!c.isBroken&&c.members.includes(humanId)&&c.members.includes(id));}
const append=<T extends State>(s:T,use:LoopholeUse):T=>{const old=readLoopholeRuntime(s.loopholes);return {...s,loopholes:{version:1,uses:[...(old?.uses??[]),use],...(old?.publicSuspicion?{publicSuspicion:old.publicSuspicion}:{})}};};
export function loopholeOptions(runtime:PluginRuntimeSnapshot,ctx:LoopholeContext):LoopholeOption[]{
  const s=stateOf(runtime),gameId=runtime.pluginId;if(!s||!names[gameId])return [];
  const human=s.players.find(p=>p.id===ctx.humanId&&p.isHuman);if(!human)return [];
  let targets=s.players.filter(p=>p.id!==human.id),events:LoopholeOption['events'],enabled=true;
  const stage=s.status??s.phase;
  if(gameId==='blindAuction'){enabled=stage==='BIDDING'&&(s as AuctionState).bids[human.id]===undefined;targets=targets.filter(p=>ally(s,human.id,p.id));}
  if(gameId==='darkHorseRace'){targets=[];const horse=s as DarkHorseState;enabled=['DECLARE','CHOOSING'].includes(stage??'')&&!horse.orders[human.id];events=(horse.intel[human.id]??[]).filter(e=>e.round>=s.round).map(e=>({id:e.id,label:`R${e.round} · ${e.trackIndex+1}号轨 ${e.delta>=0?'+':''}${e.delta}`}));enabled&&=events.length>0;}
  if(gameId==='minorityGame'){const m=s as MinorityState;enabled=['DECLARE','VOTE'].includes(stage??'')&&m.activeIds.includes(human.id)&&!m.votes[human.id];targets=targets.filter(p=>m.activeIds.includes(p.id)&&!m.control?.locks[p.id]&&!m.control?.hedges.some(h=>h.round===m.round&&h.humanId===human.id&&h.targetId===p.id&&['COUNTER','ACCEPTED'].includes(h.status))&&ally(s,human.id,p.id)&&(m.relationships[p.id]?.[human.id]?.trust??0)>=30);}
  if(gameId==='commonsPlunder'){const m=s as NewMainState;enabled=['DECLARE','CHOOSING'].includes(stage??'')&&m.choices[human.id]===undefined&&human.pieces.length>0&&!m.modifier?.hideMidStats;const max=Math.max(...Object.values(m.scores)),min=Math.min(...Object.values(m.scores));targets=targets.filter(p=>m.scores[p.id]===min&&max-min>=4&&!resolveIntelDirective(p,gameId,s.matchId));}
  if(gameId==='silentContact'){const m=s as SilentContactState;enabled=stage==='CHOOSING'&&m.choices[human.id]===undefined;}
  if(gameId==='formulaRush'){const m=s as FormulaRushState;enabled=['DECLARE','CHOOSING'].includes(stage??'')&&s.round<5&&(m.status==='DECLARE'||m.draftOrder?.[m.draftCursor]===human.id&&!m.pickHistory.some(p=>p.playerId===human.id&&!p.priority))&&!readLoopholeRuntime(s.loopholes)?.uses.some(u=>u.gameId===gameId&&!u.fulfilled);targets=[];}
  if(gameId==='uniqueMinimum'){
    const u=s as State&{offers:Record<string,number[]>;choices:Record<string,number>;relationships:Record<string,Record<string,{trust:number}>>;peeks?:Record<string,{round:number;targetId:string}>};
    enabled=stage==='LOCK'&&u.choices[human.id]===undefined;
    targets=enabled?targets.filter(p=>(u.relationships[p.id]?.[human.id]?.trust??0)>=35&&u.offers[p.id]?.includes(1)&&!(u.peeks?.[human.id]?.round===u.round&&u.peeks[human.id]!.targetId===p.id)):[];
    enabled&&=targets.length>0;
  }
  if(gameId==='lifetimeAuction'){const a=s as State&{bids:Record<string,number>};enabled=stage==='BIDDING'&&Object.keys(a.bids).length===0;targets=[];}
  if(['auditLedger','smuggling','sniperPoker','siegeBlockade','unknownLaw'].includes(gameId)){targets=[];enabled=false;}
  const previous=latestLoophole(s,gameId,s.round);if(previous)enabled=false;
  if(['blindAuction','minorityGame','commonsPlunder','silentContact'].includes(gameId)&&!targets.length)enabled=false;
  return [{gameId,name:names[gameId]!,description:descriptions[gameId]!,enabled,...(!enabled?{reason:['sniperPoker','siegeBlockade','unknownLaw'].includes(gameId)?'请使用中央战场的条款战术按钮，按完整行动完成核验。':gameId==='auditLedger'?'请在中央核验单的矛盾证词处执行交叉对账。':gameId==='smuggling'?'请在旁观同组队友时使用中央暗线交易卡。':previous?'本轮已经执行；刷新不会重置。':'窗口、盟友信任、公开排名或资源条件尚未满足。'}:{}),targets:targets.map(p=>({id:p.id,name:p.name})),...(gameId==='blindAuction'?{maxOwnBid:human.tempChips}:{}),...(events?{events}:{}),...(previous?.shownBid!==undefined?{readings:[`${s.players.find(p=>p.id===previous.targetId)?.name}展示拟价 ${previous.shownBid}（可能谎报）`]}:{})}];
}
export function executeLoophole(runtime:PluginRuntimeSnapshot,ctx:LoopholeContext,action:LoopholeAction):{runtime:PluginRuntimeSnapshot;notice:string;benefited:boolean;cost?:{fromId:string;toId:string;pieceId:string}}|null{
  if(runtime.pluginId!==action.gameId)return null;const base=stateOf(runtime),option=loopholeOptions(runtime,ctx)[0];if(!base||!option?.enabled)return null;
  if(option.targets.length&&!option.targets.some(t=>t.id===action.targetId))return null;
  const use:LoopholeUse={gameId:action.gameId,round:base.round,humanId:ctx.humanId,...(action.targetId?{targetId:action.targetId}:{})};
  let s:State=base,notice=`${option.name}已执行。`,cost:{fromId:string;toId:string;pieceId:string}|undefined;
  if(action.gameId==='blindAuction'){
    const a=base as AuctionState,bid=a.bids[action.targetId!],offered=action.ownBid??0;if(!Number.isInteger(bid)||!Number.isInteger(offered)||offered<0||offered>(a.players.find(p=>p.id===ctx.humanId)?.tempChips??0))return null;use.offeredBid=offered;
    const lies=a.contracts.some(c=>!c.isBroken&&c.members.includes(ctx.humanId)&&c.members.includes(action.targetId!)&&c.plannedBetrayerIds.includes(action.targetId!));
    use.shownBid=lies?Math.max(0,bid===0?1:bid-1):bid;
    notice=`你亮出拟价${offered}，对方递来纸条：“我拟出${use.shownBid}。”这不是验真，不能据此读取外人的暗标。`;
    if(ctx.difficulty==='god'&&loopholeNoise(ctx.seed,`${a.matchId}:${a.round}:counter`) < .35){const bids={...a.bids};for(const p of a.players.filter(p=>!p.isHuman&&p.id!==action.targetId&&!resolveIntelDirective(p,'blindAuction',a.matchId)))bids[p.id]=Math.min(p.tempChips,(bids[p.id]??0)+1);s={...a,bids} as AuctionState;use.countered=true;notice+=' 有人注意到你们传纸条，临时上调了自己的拟价。';}
  }else if(action.gameId==='darkHorseRace'){
    const h=base as DarkHorseState,source=h.intel[ctx.humanId]?.find(i=>i.id===action.eventId&&i.round>=h.round);if(!source)return null;
    use.eventId=source.id;use.trackIndex=source.trackIndex;use.eventRound=source.round;use.claimedDelta=action.lie?(source.delta>0?-2:4):source.delta;
    s=append(base,use);const horse=s as DarkHorseState,orders={...horse.orders};
    if(horse.status==='CHOOSING')for(const p of horse.players.filter(p=>!p.isHuman&&!resolveIntelDirective(p,'darkHorseRace',horse.matchId))){const n=loopholeNoise(ctx.seed,`${horse.matchId}:${horse.round}:${p.id}:shout`);const decision=getGameExtension('darkHorseRace')?.recalculateDecision?.(horse,p.id,()=>n);if(decision)orders[p.id]=decision as HorseOrder;}
    s={...horse,orders} as DarkHorseState;notice=`你公开喊单：R${source.round}的${source.trackIndex+1}号轨 ${use.claimedDelta>=0?'+':''}${use.claimedDelta}。消息来源已留痕，公开事件会验真。`;
  }else if(action.gameId==='minorityGame'){
    if(action.side!=='A'&&action.side!=='B')return null;const d=resolveIntelDirective(base.players.find(p=>p.id===action.targetId)!,'minorityGame',base.matchId);if(d?.command?.kind===(action.side==='A'?'VOTE_A':'VOTE_B'))return null;use.side=action.side;notice=`交叉对冲：你承诺投${action.side}，盟友承诺投${action.side==='A'?'B':'A'}。实际少数、平票与淘汰仍照章结算。`;
  }else if(action.gameId==='commonsPlunder'){
    const m=base as NewMainState,human=m.players.find(p=>p.id===ctx.humanId)!,piece=human.pieces[0];if(!piece)return null;
    const players=m.players.map(p=>p.id===human.id?{...p,pieces:p.pieces.slice(1)}:p.id===action.targetId?{...p,pieces:[...p.pieces,piece]}:p);
    s={...m,players,choices:m.status==='CHOOSING'?{...m.choices,[action.targetId!]:'RAID'}:m.choices} as NewMainState;
    cost={fromId:human.id,toId:action.targetId!,pieceId:piece.id};notice='垫底者收下1匹斯：“我不争第一，但能让独吞的人什么也拿不到。”';
  }else if(action.gameId==='silentContact'){
    const c=base as SilentContactState;s={...c,drafts:{...c.drafts,[ctx.humanId]:action.targetId!}} as SilentContactState;notice='公开点名已记入场上记录；请正常提交对应邀约。拒绝是疑点，绝不是身份确认。';
  }else if(action.gameId==='uniqueMinimum'){use.offeredBid=1;use.accepted=true;const unique=base as State&{choices:Record<string,number>};s={...unique,choices:{...unique.choices,[action.targetId!]:1}} as State;notice='盟友答应锁1。你仍须从自己的公开候选中选牌，只有真实撞号并正常得分才记成功。';
  }else if(action.gameId==='lifetimeAuction'){use.accepted=true;const time=base as State&{zeroClaims:string[]};s={...time,zeroClaims:[...new Set([...time.zeroClaims,ctx.humanId])]} as State;notice='你公开声称本轮零秒。最终暗标仍独立封存，对手可能相信，也可能反向加压。';
  }else if(action.gameId==='formulaRush')notice='已登记弃选：本轮下一次选牌跳过，下轮优先连抽两张符号；不能重复囤积抽牌权。';
  if(action.gameId!=='darkHorseRace')s=append(s,use);
  return {runtime:{...runtime,state:s,ui:{...runtime.ui,loopholeNotice:notice}},notice,benefited:false,...(cost?{cost}:{})};
}
function useBenefited(s:State,u:LoopholeUse):boolean {
  if(u.gameId==='blindAuction')return (s as AuctionState).history.some(h=>h.round===u.round&&h.winnerId===u.humanId);
  if(u.gameId==='commonsPlunder')return (s as NewMainState).history.some(h=>h.round===u.round&&h.choices[u.targetId!]==='RAID'&&Object.values(h.choices).filter(c=>c==='RAID').length>=2&&h.gains[u.humanId]!>0);
  if(u.gameId==='minorityGame')return (s as MinorityState).history.some(h=>h.round===u.round&&h.outcome==='MINORITY'&&(h.survivorIds.includes(u.humanId)||h.survivorIds.includes(u.targetId!)));
  if(u.gameId==='uniqueMinimum')return u.accepted===true&&u.fulfilled===true&&Array.isArray((s as State&{history?:unknown}).history)&&((s as State&{history:Record<string,unknown>[]}).history).some(h=>h.round===u.round&&h.winnerId===u.humanId&&Array.isArray(h.collided)&&h.collided.includes(1)&&!!h.choices&&typeof h.choices==='object'&&(h.choices as Record<string,unknown>)[u.targetId??'']===1);
  if(u.gameId==='auditLedger')return u.accepted===true&&u.fulfilled===true&&u.benefit===true&&Array.isArray((s as State&{history?:unknown}).history)&&((s as State&{history:Record<string,unknown>[]}).history).some(h=>h.round===u.round&&Array.isArray(h.forgedActorIds)&&h.forgedActorIds.length>0&&!!h.gains&&typeof h.gains==='object'&&Number((h.gains as Record<string,unknown>)[u.humanId])>0);
  if(u.gameId==='smuggling')return u.accepted===true&&u.fulfilled===true&&u.benefit===true&&Array.isArray((s as State&{history?:unknown}).history)&&((s as State&{history:Record<string,unknown>[]}).history).some(h=>Number(h.round)>=u.round);
  if(u.gameId==='lifetimeAuction')return u.accepted===true&&u.fulfilled===true&&u.benefit===true&&Array.isArray((s as State&{history?:unknown}).history)&&((s as State&{history:Record<string,unknown>[]}).history).some(h=>h.round===u.round&&h.winnerId===u.humanId&&typeof h.points==='number'&&h.points>0);
  return u.benefit===true;
}
/** Benefits are derived from already settled public results, never from pending NPC choices. */
export function getLoopholeBenefits(runtime:PluginRuntimeSnapshot):string[]{
  const s=stateOf(runtime);if(!s)return [];
  return [...new Set((readLoopholeRuntime(s.loopholes)?.uses??[]).filter(u=>useBenefited(s,u)).map(u=>u.gameId))];
}

export function readHedgeMembers(runtime:PluginRuntimeSnapshot):[string,string]|null {const s=stateOf(runtime);if(runtime.pluginId!=='minorityGame'||!s)return null;const u=readLoopholeRuntime(s.loopholes)?.uses.find(u=>u.gameId==='minorityGame'&&u.targetId);return u?[u.humanId,u.targetId!]:null;}

const reactions:Record<string,string>={airPoker:'你把会撞上的牌也算进去了，连缺氧这笔罚款都想转给我。',handkerchief:'那一分钟多了一拍，你等的就是我先回头。',dotty:'塔顶那声报数不是珠数线索，你拿它等我猜错。',blackWhite2:'灯落了一档，你交出去的却未必有一整档。',runningMate:'你把刺客留到这墩，等的就是那张独裁者。',secretNumber:'你没看我的号，只把两张回执对在了一起。',zombieHunt:'枪没开，阵营倒换了。你从开始就在留这条路。',rpsChess:'出发是剪刀，落下来却成了布，这条路我漏算了。',predictionRace:'你把倒车卡塞进我的槽，名次却按你的单子结了。',horrorRace:'你没压最高一档，是早算到他们会撞掉。',fruitStand:'价格都封着，你偏等到这一轮才换摊。',auctionBingo:'你宁可拆小币也不动那枚十块，后手还留着。',grassLaying:'你没碰我的地，却把那一圈空格全封了。',threeStoryOmok:'我还盯着那条五连，你已经搭好三座塔。',cardChess:'你送来的卡，刚好走不到城堡门口。',cardJanggi:'这张早就排好了，你偏先吃掉能接上它的那枚子。',balanceMancala:'最高那一栏又涨了，你这是替我加分还是记罚？',pointOmok:'三处一起扣点，你只用一枚就抢走另外两处。',monorail:'两头已经接不回来，你等的是这一声宣言。',wallGo2:'原地不能落墙，圆子连转身的空位也被你封了。',pointRoulette:'你等那第六点，原来是要把枪口这笔账换人。',roulette24:'池里已经十五，你偏在这格扣了扳机。',hitStay:'都超了还敢抽，原来是在等那张负牌。',choicePoker:'你抢的不是底池，是替这手牌定强弱的权。',farmBattle:'两张狐狸都扑了空，你把那张小动物留到这间。',ambidex:'你把手环压在五，等的是谁先开口合作。',eden:'红票只剩一枚，你早一步换了颜色。',gradation:'开过的数已经够算，你拿最浅那罐来收尾。',mysteryStock:'量价封存以后，你还敢拿旧流水下单。',zoo:'你把热门组的总价抬高，却把摆放权让给了另一组。',negativeAuction:'你一直不收，是等我用最后一枚筹码替你补连号。',zeroNim:'总和停在九，你还留着那张零。',liarsDeck:'我问的是主牌，你拿那张缺口牌等着我开口。',doubleSidedPoker:'两面都比不过，你还敢把赏金也押进来。',onePoker:'两张低牌里藏着2，拿A也不能省掉这一步。',eCard:'市民一张张耗掉，你把那张奴隶留到了最后。',heavyThirteen:'你先过牌，让我把旧石清掉。零号也算一张，这笔罚分我记住了。',blindAuction:'你们真把暗标拿出来商量？条款只禁筹码转手……',darkHorseRace:'公开消息也能拿来做局？这笔账我记住了。',minorityGame:'一个投A一个投B，原来是在两边都留退路。',commonsPlunder:'你花钱让垫底者也选掠夺？独吞的计划全毁了。',silentContact:'拒绝不等于有病，但现在谁还敢靠近他？',formulaRush:'先弃一轮，再连拿两个符号？你把顺位也算进去了。',uniqueMinimum:'故意把一号撞掉，让高牌拿分。条款还真没禁。',lifetimeAuction:'零秒只是你说的，不是你交的。这个口子我记住了。',auditLedger:'同一条款两份口供摆在一起，这枚红印我没法再遮了。',smuggling:'箱底的区间也能卖？这份交易没有写在队伍名单上。',sniperPoker:'准星打在大牌上，你却带着另一种牌型收了底池。',siegeBlockade:'人一步没动，最后一道口子倒被你封死了。',unknownLaw:'你没走白格，却把我送回了起点。'};
/** Public success produces a saved reaction once; private cards/identities are never quoted. */
export function evolveLoopholeReactions(runtime:PluginRuntimeSnapshot,ctx:LoopholeContext):PluginRuntimeSnapshot{
  const s=stateOf(runtime),meta=readLoopholeRuntime(s?.loopholes);if(!s||!meta)return runtime;
  // A successful sealed fruit sale is known to its owner, not the whole table.
  // It can unlock the owner's record without giving NPCs a hidden-result signal.
  const fresh=meta.uses.filter(u=>u.gameId!=='fruitStand'&&!u.reacted&&useBenefited(s,u));
  const exposed=meta.uses.filter(u=>u.gameId==='darkHorseRace'&&u.exposed&&!u.exposureReacted);
  if(!fresh.length&&!exposed.length)return runtime;
  const actors=s.players.map(p=>({...p})),logs=Array.isArray(runtime.ui?.psycheLog)?[...runtime.ui.psycheLog]:[];
  for(const u of fresh){const actor=actors.find(p=>!p.isHuman&&p.id===u.targetId)??actors.find(p=>!p.isHuman);if(!actor)continue;
    const psyche=readPsyche(actor.psyche,actor),eventId=`${runtime.matchId}:loophole-reaction:${u.gameId}:${u.round}`;
    if(!psyche.eventIds.includes(eventId)){actor.psyche={...psyche,panic:Math.min(100,psyche.panic+9),greed:Math.min(100,psyche.greed+(u.gameId==='darkHorseRace'?9:0)),eventIds:[...psyche.eventIds,eventId].slice(-256)};actor.emotion='sweat';logs.push({id:eventId,actorId:actor.id,round:u.round,line:reactions[u.gameId],emotion:'sweat'});}
  }
  for(const u of exposed)for(const actor of actors.filter(p=>!p.isHuman)){
    const psyche=readPsyche(actor.psyche,actor),eventId=`${runtime.matchId}:shout-exposed:${u.round}:${actor.id}`;
    if(psyche.eventIds.includes(eventId))continue;
    actor.psyche={...psyche,trust:Math.max(0,psyche.trust-10),grudge:Math.min(100,psyche.grudge+10),panic:Math.min(100,psyche.panic+6),caughtPlayerLying:true,
      memoryTags:[...psyche.memoryTags,{id:eventId,kind:'caught_player_lying' as const,day:ctx.day,round:u.eventRound??u.round,gameId:'darkHorseRace',gameName:'暗股赛马',severity:70,targetId:u.humanId}].slice(-48),eventIds:[...psyche.eventIds,eventId].slice(-256)};
    actor.emotion='tilt';logs.push({id:eventId,actorId:actor.id,round:u.eventRound??u.round,line:`第${ctx.day}天的赛道喊单与公开事件对不上。你把所有人的钱都当成诱饵？`,emotion:'tilt'});
  }
  const uses=meta.uses.map(u=>({...u,...(fresh.includes(u)?{reacted:true}:{}),...(exposed.includes(u)?{exposureReacted:true}:{})}));
  const relationships=(s as unknown as {relationships?:Record<string,Record<string,{trust:number;grudge:number;contractIds:string[]}>>}).relationships;
  const patched=relationships?{...relationships}:undefined;
  if(patched)for(const p of actors.filter(p=>!p.isHuman&&p.psyche)){const edge=patched[p.id]?.[ctx.humanId];if(edge)patched[p.id]={...patched[p.id],[ctx.humanId]:{...edge,trust:p.psyche!.trust*2-100,grudge:p.psyche!.grudge}};}
  return {...runtime,state:{...s,players:actors,loopholes:{...meta,uses},...(patched?{relationships:patched}:{})},ui:{...runtime.ui,psycheActors:actors.filter(p=>!p.isHuman&&p.psyche).map(p=>({id:p.id,psyche:p.psyche})),psycheLog:logs.slice(-40),loopholeReactionDay:ctx.day}};
}



