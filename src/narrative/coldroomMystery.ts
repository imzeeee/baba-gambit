import type {SeasonState} from '../types/season';
import {syncJudasCase} from './judasCase';
import {TRACE_GROUPS,traceFor} from './judasRoster';
export {generateJudasRoster,observedEvidence,deduceSuspects,hasTrapEvidence,questionSuspect,accuseSuspect} from './judasCase';
import {resolveSeasonEnding} from '../story/seasonEndings';
import {adjustRelationship,syncPlayerMemories} from '../ai/relationships';
import {COLDROOM_SECRETS,isSecretId,type SecretId} from '../coldroom/coldroomSecrets';

const keyIds=['KEY_MENU','KEY_PRICE','KEY_OIL','KEY_SOL12'] as const;
export type MysteryKey=typeof keyIds[number];
const keyTerms={
  grand_5d:{priceThreshold:10,solThreshold:6,solCost:3},
  compact_3d:{priceThreshold:6,solThreshold:4,solCost:2},
} as const;
export function mysteryTerms(s:SeasonState){
  return keyTerms[s.config?.mode??(s.players.length===6?'compact_3d':'grand_5d')];
}
export type MysteryAction='look'|'read'|'inspect'|'pry'|'photo'|'lift'|'sprout'|'wipe'|'receipt'|'report'|'buy'|'listen';
export interface ColdroomMystery {
  keys:MysteryKey[];
  seen:SecretId[];
  revisited:SecretId[];
  evidence:('scale'|'photo')[];
  unread:SecretId[];
  shownTo:string[];
  giftedTo:string[];
  sharedWith?:string;
  firstLoss?:{id:string;day:number};
  priceAt?:number;
  heard:number[];
  revised:boolean;
  sprout:'none'|'early'|'timely';
  decision?:'report';
}

const definitions={
 egg_box_mirror:['KEY_OIL','用餐巾纸擦净镜框，再对一对条码背胶里的碎屑。','inspect','细看镜缝','有两个芽眼。质检只检查有芽的那一面。'],
 egg_market_scale:['KEY_PRICE','秤砣底下有块刻了加价单位的铁片。','pry','撬开秤盘','取下了铁片。背面刻着“每多一匹斯，加一道工”。可向食材亮证。'],
 egg_damp_soil:['KEY_MENU','旧纸板下面还湿着。翻一下，别把芽眼埋深。','lift','掀开旧纸板','露出一小块湿泥。温度刚好，先找冷风口的老芽薯问清时辰。'],
 egg_photo_wall:['KEY_MENU','冠军的领花上印着桌号。瞧瞧相纸背面。','photo','揭下冠军照','背书“冠军，六号桌，趁热”。收好这张带桌号的照片，可向食材亮证。'],
 egg_rule_poster:['KEY_OIL','油圈下面藏着半个米字旁。用餐巾纸擦。','wipe','擦去油渍','免粗烹登记。冠军免去的只有粗烹，精制另排。'],
 egg_sprout_memo:['KEY_PRICE','刻的不是席位。按溢价从低到高数。','inspect','拓下刻痕','最后一道刻痕最深，正对后厨传菜口。'],
 egg_vent_draft:['KEY_SOL12','SOL-12｜龙葵素阳性，整件退仓。卷帘门编号 D08。','buy','验资交易','老芽薯收好匹斯。“等最后两席定下，再去纸箱用湿泥催芽。”'],
 egg_alliance_napkin:['KEY_OIL','纸背还干着。拿去擦大厅的《入库须知》。','inspect','对照落款','把签名那角撕下，另一半留给海报。'],
 egg_lucky_toothpick:['KEY_MENU','竹签没写吉凶，只刻了三条深浅不同的线。','inspect','比对刻度','夹层里有张便签。“扎到第三道，起锅。”'],
 egg_wall_scratches:['KEY_MENU','把两段条码拼起来，核对门缝那张单子。','inspect','拼合条码','售出与出局用的是同一枚日期章。'],
 egg_torn_menu:['KEY_PRICE','热敏价签上用红蜡笔圈着“09 · 留晚市”。','receipt','查收门缝单据','单据已经夹进见闻录。'],
 egg_claw_shadow:['KEY_MENU','灯每亮一档，门里的吩咐就换一句。','listen','贴门偷听',''],
} as const satisfies Record<SecretId,readonly [MysteryKey,string,MysteryAction,string,string]>;
export const clues=(Object.keys(definitions) as SecretId[]).map((id,i)=>{
  const [key,redNote,revisitAction,label,result]=definitions[id];
  const item=COLDROOM_SECRETS.find(v=>v.id===id)!;
  return {...item,id,number:String(i+1).padStart(2,'0'),key,redNote,revisitAction,label,result,firstLook:
    item.body||(id==='egg_photo_wall'?'冠军的照片裱了金边，怎么张张都只拍到盘沿？':'镜子缺了一角，正好把泥点藏在外面。')};
});
export const clueFor=(id:SecretId)=>clues.find(c=>c.id===id)!;
const cleanIds=(raw:unknown)=>Array.isArray(raw)?[...new Set(raw.filter((x):x is string=>typeof x==='string'))]:[];
export function readMystery(raw?:Partial<ColdroomMystery>):ColdroomMystery {
  const seen=cleanIds(raw?.seen).filter(isSecretId);
  const subset=(ids:unknown)=>cleanIds(ids).filter((id):id is SecretId=>isSecretId(id)&&seen.includes(id));
  const keys=cleanIds(raw?.keys).filter((x):x is MysteryKey=>keyIds.some(k=>k===x));
  const loss=raw?.firstLoss;
  return {
    keys,seen,revisited:subset(raw?.revisited),unread:subset(raw?.unread),
    evidence:cleanIds(raw?.evidence).filter((v):v is 'scale'|'photo'=>v==='scale'||v==='photo'),
    sharedWith:typeof raw?.sharedWith==='string'?raw.sharedWith:undefined,
    shownTo:cleanIds(raw?.shownTo),giftedTo:cleanIds(raw?.giftedTo),
    firstLoss:loss&&typeof loss.id==='string'&&Number.isInteger(loss.day)&&loss.day>0?{...loss}:undefined,
    priceAt:Number.isInteger(raw?.priceAt)?raw?.priceAt:undefined,
    heard:[0,1,2].filter(v=>Array.isArray(raw?.heard)&&raw.heard.includes(v)),
    revised:raw?.revised===true, sprout:raw?.sprout==='timely'||raw?.sprout==='early'?raw.sprout:'none',
    decision:raw?.decision==='report'?'report':undefined,
  };
}

export const isMysteryRun=(s:SeasonState)=>!!s.coldroom&&s.config?.playMode!=='pure'&&!s.developerSkipMain&&!s.developerOverridePreview;
export const isFinalEve=(s:SeasonState)=>s.phase==='NIGHT_SHIFT'&&s.finalStage==='SEMIFINAL'&&s.players.filter(p=>p.isAlive).length===2;
export const listeningStage=(s:SeasonState)=>isFinalEve(s)||s.finalStage==='FINAL'?2:s.day>=2?1:0;
export const whispers=['“再数一遍。多出来那颗，先贴九号。”','“小份送粗烹。金签那份单做，别串味。”','“只剩两份。把检疫单拿来，阳性的走八号门。”'];
export function menuText(s:SeasonState){
  const first=s.mystery?.firstLoss;
  if(!first||!s.mystery?.keys.includes('KEY_MENU'))return '';
  const p=s.players.find(x=>x.id===first.id&&!x.isHuman&&!x.isAlive);
  return p?'蓝色复写单 · 第 '+first.day+' 天首单 · NO.'+(p.foodNumber??p.codename)+' '+p.name+' × 1 PCS ｜ 已送风味处理':'';
}
export function signatures(s:SeasonState){
  if(s.day<2||!s.mystery?.keys.includes('KEY_OIL'))return '';
  const group=s.m2?.day===s.day?s.m2.npcSquads.find(g=>g.day===s.day&&g.members.filter(id=>s.players.some(p=>p.id===id&&!p.isHuman&&p.isAlive)).length>=2):undefined;
  const names=s.players.filter(p=>!p.isHuman&&p.isAlive&&group?.members.includes(p.id)).map(p=>p.name);
  return names.length?'今日同签 · '+names.join('、')+'。只看得清落款。':'今天还没凑齐两枚签章。';
}
export function redNoteFor(s:SeasonState,id:SecretId){
  const m=s.mystery,c=clueFor(id);
  if(!m?.seen.includes(id))return '';
  const bits:string[]=[];
  if(m.keys.includes(c.key))bits.push(c.redNote);
  if(id==='egg_torn_menu')bits.push(menuText(s));
  if(id==='egg_alliance_napkin')bits.push(signatures(s));
  if(id==='egg_damp_soil'&&m.keys.includes('KEY_SOL12'))bits.push('只在半决赛后的终局前夜催芽。');
  if(id==='egg_claw_shadow')bits.push(...m.heard.map(i=>whispers[i]));
  if(id==='egg_box_mirror'&&s.judas?.judasId&&m.revisited.includes(id)){
    const group=traceFor(s.judas.judasId);
    if(group)bits.push(TRACE_GROUPS[group].clue);
  }
  if(m.revisited.includes(id))bits.push(c.result);
  return bits.filter(Boolean).join(' ');
}
function syncNotes(old:SeasonState,s:SeasonState,m:ColdroomMystery){
  const next={...s,mystery:m};
  for(const id of m.seen){
    const note=redNoteFor(next,id);
    if(note&&note!==redNoteFor(old,id)&&!m.unread.includes(id))m.unread.push(id);
  }
  m.revised=m.revised||(m.keys.includes('KEY_PRICE')&&m.keys.includes('KEY_OIL')&&m.revisited.includes('egg_rule_poster'));
  return next;
}
/** Delayed keys are earned from public receipts, never from a forecast or permanent collection. */
export function syncMystery(previous:SeasonState|undefined,s:SeasonState):SeasonState {
  if(!isMysteryRun(s))return s;
  s=syncJudasCase(previous,s);
  const m=readMystery(s.mystery),me=s.players.find(p=>p.isHuman);
  if(!me?.isAlive||s.phase==='SEASON_END'||s.phase==='OVERRIDE')return {...s,mystery:m};
  if(!m.firstLoss){
    const fallen=s.players.filter(p=>!p.isAlive&&!p.isHuman);
    const first=fallen.length?fallen.find(p=>previous?.players.some(old=>old.id===p.id&&old.isAlive))??s.log.map(line=>fallen.find(p=>line.startsWith('NO.'+(p.foodNumber??p.codename)+' '+p.name+' · 正在送往风味处理。'))).find(Boolean)??fallen[0]:undefined;
    if(first)m.firstLoss={id:first.id,day:previous?.players.find(p=>p.id===first.id)?.isAlive?previous.day:1};
  }
  if(m.firstLoss&&s.day>m.firstLoss.day&&!m.keys.includes('KEY_MENU'))m.keys.push('KEY_MENU');
  const lead=s.day>=2&&s.players.some(p=>!p.isHuman&&p.isAlive)&&s.players.every(p=>p.isHuman||!p.isAlive||me.pieces.length>p.pieces.length);
  if(!m.keys.includes('KEY_PRICE')&&(me.pieces.length>=mysteryTerms(s).priceThreshold||lead)){
    m.keys.push('KEY_PRICE');m.priceAt=me.pieces.length;
    m.revisited=m.revisited.filter(id=>id!=='egg_torn_menu');
  }
  return syncNotes(previous??s,s,m);
}
export function canReport(s:SeasonState){
  const m=s.mystery;
  return isFinalEve(s)&&!!m?.revised&&m.evidence.length>0&&m.seen.includes('egg_vent_draft')&&m.sprout!=='timely';
}
export function availableActions(s:SeasonState,id:SecretId):MysteryAction[]{
  const m=s.mystery,c=clueFor(id),actions:MysteryAction[]=[];
  if(!m||!m.seen.includes(id)||m.decision||!isMysteryRun(s)||!s.players.some(p=>p.isHuman&&p.isAlive)||s.phase==='SEASON_END')return [];
  const free=s.phase==='PRE_MATCH_SOCIAL'||s.phase==='NIGHT_SHIFT';
  if(id==='egg_claw_shadow'){
    if(!m.heard.includes(listeningStage(s)))actions.push('listen');
    if(canReport(s))actions.push('report');
  }else if(id==='egg_damp_soil'&&m.revisited.includes(id)){
    if(free&&m.sprout==='none'&&m.keys.includes('KEY_SOL12'))actions.push('sprout');
  }else if(!m.revisited.includes(id)){
    if(id==='egg_vent_draft'){
      if(free&&!m.keys.includes('KEY_SOL12')&&s.players.some(p=>p.isHuman&&p.pieces.length>=mysteryTerms(s).solThreshold))actions.push('buy');
    }else if(m.keys.includes(c.key)||((id==='egg_damp_soil'||id==='egg_box_mirror')&&m.keys.includes('KEY_SOL12'))||(id==='egg_torn_menu'&&m.keys.includes('KEY_MENU')))actions.push(c.revisitAction);
  }
  return actions;
}
export function investigate(s:SeasonState,id:SecretId,action:MysteryAction):SeasonState {
  if(!isMysteryRun(s)||s.phase==='SEASON_END'||!isSecretId(id)||!s.players.some(p=>p.isHuman&&p.isAlive))return s;
  const m=readMystery(s.mystery);
  if(action==='read')return m.unread.length?{...s,mystery:{...m,unread:[]}}:s;
  if(action==='look'){
    if(m.seen.includes(id))return s;
    m.seen.push(id);
    if(id==='egg_alliance_napkin'&&!m.keys.includes('KEY_OIL'))m.keys.push('KEY_OIL');
    return syncNotes(s,s,m);
  }
  if(!availableActions(s,id).includes(action))return s;
  let {players,relationships}=s;
  const me=players.find(p=>p.isHuman)!;
  if(!m.revisited.includes(id))m.revisited.push(id);
  if(action==='pry')m.evidence.push('scale');
  if(action==='photo')m.evidence.push('photo');
  if(action==='listen')m.heard.push(listeningStage(s));
  if(action==='buy'){
    players=players.map(p=>p.isHuman?{...p,pieces:p.pieces.slice(0,-mysteryTerms(s).solCost)}:p);
    m.keys.push('KEY_SOL12');
  }
  if(action==='sprout'){
    m.sprout=isFinalEve(s)?'timely':'early';
    if(m.sprout==='early'){
      for(const p of players)if(!p.isHuman&&p.isAlive&&Math.max(p.personality.loyalty,p.personality.logic)>=.6)
        relationships=adjustRelationship(relationships,p.id,me.id,{trust:-35});
      players=syncPlayerMemories(players,relationships);
    }
  }
  if(action==='report')m.decision='report';
  const line=action==='sprout'?(m.sprout==='timely'?'终局前夜 · 湿泥催芽':'提前催芽 · 重名声的食材信任下降'):action==='buy'?'验资通过 · 交付 '+mysteryTerms(s).solCost+' 匹斯，取得 SOL-12':action==='report'?'证物与风口位置已上交，留任质检。':clueFor(id).title;
  return syncNotes(s,{...s,players,relationships,...(action==='report'?{phase:'SEASON_END' as const}:{}),log:[...s.log,'冷库复查 · '+line]},m);
}
export function resolveMysteryEnding(s:SeasonState):'A'|'B'|'C'|undefined {
  const m=s.mystery;
  if(!isMysteryRun(s)||s.phase!=='SEASON_END'||!m)return;
  if(m.decision==='report')return 'B';
  if(!s.players.some(p=>p.isHuman&&p.id===s.championId))return;
  if(m.keys.includes('KEY_SOL12')&&m.revisited.includes('egg_damp_soil')&&m.sprout==='timely')return 'C';
  // Legacy victory includes both the counterattack and a permanent dock permit.
  // A last-hand comeback or a lost mirror battle cannot issue that permit.
  if(s.ending==='TRUE'||s.storyState?.unlockedStoryNodes?.includes('victory'))return;
  if(m.keys.includes('KEY_PRICE')||s.ending==='MIRROR_DEFEAT'||resolveSeasonEnding(s)==='ending_solanine')return 'A';
}
