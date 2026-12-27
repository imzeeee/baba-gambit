import type {SeasonState} from '../types/season';
import {eveWindow,eveOptions} from './finale';
import {syncJudasCase} from './judasCase';
import {restoreBeats} from './coldroomBeats';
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
  const terms=keyTerms[s.config?.mode??(s.players.length===6?'compact_3d':'grand_5d')];
  return s.beats?.flags.leakingPipe?{...terms,solCost:terms.solCost-1}:terms;
}
export type MysteryAction='confront'|'look'|'read'|'inspect'|'pry'|'photo'|'lift'|'sprout'|'wipe'|'receipt'|'report'|'buy'|'listen';
export interface ColdroomMystery {
  keys:MysteryKey[];
  seen:SecretId[];
  revisited:SecretId[];
  evidence:('scale'|'photo')[];
  unread:SecretId[];
  shownTo:string[];
  giftedTo:string[];
  /** Daytime gifts only. Historical giftedTo entries do not establish a date. */
  giftedToday?:{day:number;ids:string[]};
  sharedWith?:string;
  confidants?:string[];
  firstLoss?:{id:string;day:number};
  priceAt?:number;
  heard:number[];
  losses?:{id:string;day:number}[];
  collectedMenu?:boolean;
  testimonyUnread?:boolean;
  elderPaid?:number;
  elderConfessed?:boolean;
  revised:boolean;
  sprout:'none'|'early'|'timely';
  decision?:'report';
}

const definitions={
 egg_box_mirror:['KEY_OIL','沿着缺口擦。镜框和条码翘角都粘着东西。','inspect','细看镜缝','镜子是从纸箱里面撞裂的。'],
 egg_market_scale:['KEY_PRICE','秤盘底下多焊了一块东西，难怪指针不回零。','pry','撬开秤盘','生铁片上冲了个 09，单搁到秤上，正好 12 克。焊点下压着半张旧条码。'],
 egg_damp_soil:['KEY_MENU','纸板底下露出一小截白粉笔印。','lift','掀开旧纸板','一道新鲜拖痕，跟我的腰一样宽。泥里还压着卷边的 09 号签。'],
 egg_photo_wall:['KEY_MENU','把领花和菜单右上角的小字对一对。','photo','揭下冠军照','第九届后面直接是十一届。第十届只剩四个胶印。相纸背面写着「六号桌，趁热」。'],
 egg_rule_poster:['KEY_OIL','油圈底下压着半个米字旁。餐巾纸还有一角是干净的。','wipe','擦去油渍','免粗烹登记。那块油抹得齐齐整整，刚够盖住一个「粗」。'],
 egg_sprout_memo:['KEY_PRICE','价签背面的数字，和桌底那排刻痕对得上。','inspect','拓下刻痕','小字藏在桌沿：「多出来的塞给隔壁，让他当头盘。」交涉时可以把匹斯送给别人。'],
 egg_vent_draft:['KEY_SOL12','老芽薯收了匹斯。「翻翻箱底纸板。终局前夜再沾泥。见绿、发苦的，连筐往东边 D08 退。」','buy','听听开价',''],
 egg_alliance_napkin:['KEY_OIL','纸背还干着。拿去擦大厅的《入库须知》。','inspect','对照落款','把签名那角留着，明早再对笔迹。'],
 egg_lucky_toothpick:['KEY_MENU','尖头粘着半透明的白浆。','inspect','刮下白浆','熟淀粉。纸套里头另印着一行字：「一扎就透，捞起来。」'],
 egg_wall_scratches:['KEY_MENU','两截碎条码拼在一起，背面还有字。','inspect','拼合条码','「榜首、垫底，同走一扇门。」缝里掉下红锈，外头的铁插销压得死死的。'],
 egg_torn_menu:['KEY_PRICE','红蜡笔在 09 号上来回绕了三圈。旁边写着「留晚市」。','receipt','捡起门缝里的纸',''],
 egg_claw_shadow:['KEY_MENU','灯每亮一档，门里的吩咐就换一句。','listen','贴门偷听',''],
} as const satisfies Record<SecretId,readonly [MysteryKey,string,MysteryAction,string,string]>;
export const clues=(Object.keys(definitions) as SecretId[]).map((id,i)=>{
  const [key,redNote,revisitAction,label,result]=definitions[id];
  const item=COLDROOM_SECRETS.find(v=>v.id===id)!;
  return {...item,id,number:String(i+1).padStart(2,'0'),key,redNote,revisitAction,label,result,firstLook:
    item.body||(id==='egg_photo_wall'?'照片一水儿的大红领花。上面写「历届优秀员工」，底下没见一张返聘的。':'镜子缺了一角，正好把泥点藏在外面。')};
});
export const clueFor=(id:SecretId)=>clues.find(c=>c.id===id)!;
const cleanIds=(raw:unknown)=>Array.isArray(raw)?[...new Set(raw.filter((x):x is string=>typeof x==='string'))]:[];
export function readMystery(raw?:Partial<ColdroomMystery>):ColdroomMystery {
  const seen=cleanIds(raw?.seen).filter(isSecretId);
  const subset=(ids:unknown)=>cleanIds(ids).filter((id):id is SecretId=>isSecretId(id)&&seen.includes(id));
  const keys=cleanIds(raw?.keys).filter((x):x is MysteryKey=>keyIds.some(k=>k===x));
  const loss=raw?.firstLoss;
  const gifts=raw?.giftedToday;
  const giftedTo=cleanIds(raw?.giftedTo);
  const losses=Array.isArray(raw?.losses)?raw.losses.filter((v,i,all)=>
    v&&typeof v.id==='string'&&Number.isInteger(v.day)&&v.day>0&&v.day<=5&&all.findIndex(x=>x?.id===v.id)===i
  ).map(({day,id})=>({day,id})).slice(0,7):[];
  return {
    losses, collectedMenu:raw?.collectedMenu===true || (keys.includes('KEY_MENU')&&subset(raw?.revisited).includes('egg_torn_menu')),
    testimonyUnread:raw?.testimonyUnread===true,
    elderPaid:keys.includes('KEY_SOL12') && (raw?.elderPaid===1||raw?.elderPaid===2||raw?.elderPaid===3)?raw.elderPaid:0,
    elderConfessed:keys.includes('KEY_SOL12') && raw?.elderConfessed===true,
    keys,seen,revisited:subset(raw?.revisited),unread:subset(raw?.unread),
    evidence:cleanIds(raw?.evidence).filter((v):v is 'scale'|'photo'=>v==='scale'||v==='photo'),
    sharedWith:typeof raw?.sharedWith==='string'?raw.sharedWith:undefined,
    confidants:cleanIds(raw?.confidants),
    shownTo:cleanIds(raw?.shownTo),giftedTo,
    giftedToday:gifts&&Number.isInteger(gifts.day)&&gifts.day>=1&&gifts.day<=5?
      {day:gifts.day,ids:cleanIds(gifts.ids).filter(id=>giftedTo.includes(id))}:undefined,
    firstLoss:loss&&typeof loss.id==='string'&&Number.isInteger(loss.day)&&loss.day>0?{...loss}:undefined,
    priceAt:Number.isInteger(raw?.priceAt)?raw?.priceAt:undefined,
    heard:[0,1,2].filter(v=>Array.isArray(raw?.heard)&&raw.heard.includes(v)),
    revised:raw?.revised===true, sprout:raw?.sprout==='timely'||raw?.sprout==='early'?raw.sprout:'none',
    decision:raw?.decision==='report'?'report':undefined,
  };
}

export const isMysteryRun=(s:SeasonState)=>!!s.coldroom&&s.config?.playMode!=='pure'&&!s.developerSkipMain&&!s.developerOverridePreview;
export const isFinalEve=(s:SeasonState)=>s.phase==='NIGHT_SHIFT'&&s.finalStage==='SEMIFINAL'&&s.players.filter(p=>p.isAlive).length===2;
export const listeningStage=(s:SeasonState)=>eveWindow(s)||isFinalEve(s)||s.finalStage==='FINAL'?2:s.day>=2?1:0;
export const whispers=[
  '一片掌声。有人在喊：「九号，笑一笑，拍完好挂墙！」',
  '啪，啪，案板上拍蒜。热油滋啦一响。「小份送粗烹，大份留着！」',
  '「九号，留晚市。明早把东边八号门打开，退筐的走 D08。」',
];
export const elderConfession='老芽薯攥紧了照片。「第十届是我。我也涂过那块油。教会徒弟，他转头就报我发绿，害我在这儿躺到今天。」';
export function dailyMenu(s:SeasonState){
  const m=s.mystery;
  if(!m?.keys.includes('KEY_MENU'))return;
  // There is no fourth morning in a short season. The final night patrol
  // receives the last regular order, never the losing semifinalist's name.
  const closed=isFinalEve(s)||s.finalStage==='FINAL';
  const orders=(m.losses?.length?m.losses:m.firstLoss?[m.firstLoss]:[])
    .filter(row=>!s.lastNight?.held?.includes(row.id)&&(row.day<s.day||(closed&&row.day===s.day))&&s.players.some(p=>p.id===row.id&&!p.isHuman&&!p.isAlive));
  const last=orders.at(-1);
  if(!last)return;
  const p=s.players.find(x=>x.id===last.id)!;
  const shock = s.judas?.judasEliminatedEarly && s.judas.eliminatedDay===last.day && p.id===s.judas.judasId
    ? '领班怎么混进配菜筐了？' : undefined;
  return {day:last.day, name:p.name, number:String(p.foodNumber??p.codename),shock};
}
export function menuText(s:SeasonState){
  const dish=dailyMenu(s);
  return dish?'蓝色复写单 · 第 '+dish.day+' 天 · NO.'+dish.number+' '+dish.name+' × 1 PCS ｜ 已送风味处理。'+(dish.shock??''):'';
}
export function signatures(s:SeasonState){
  if(s.day<2||!s.mystery?.keys.includes('KEY_OIL'))return '';
  const group=s.m2?.day===s.day?s.m2.npcSquads.find(g=>g.day===s.day&&g.members.filter(id=>s.players.some(p=>p.id===id&&!p.isHuman&&p.isAlive)).length>=2):undefined;
  const names=s.players.filter(p=>!p.isHuman&&p.isAlive&&group?.members.includes(p.id)).map(p=>p.name);
  return names.length?'今日同签 · '+names.join('、')+'。只看得清落款。':'今天还没凑齐两枚签章。';
}
// The scrap pushed under the crate can wipe the poster. It has no signatures
// on the back, so it cannot grant the shelf napkin's evidence or mirror clue.
function canWipe(s:SeasonState,m:ColdroomMystery){
  return m.keys.includes('KEY_OIL')||s.beats?.flags.posterGrease===true||s.lastNight?.known?.includes('coarse')===true;
}
export function redNoteFor(s:SeasonState,id:SecretId){
  const m=s.mystery,c=clueFor(id);
  if(!m?.seen.includes(id))return '';
  if(id==='egg_box_mirror'&&!s.judas?.judasId)return '';
  const bits:string[]=[];
  if(id==='egg_market_scale'&&s.lastNight?.known?.includes('price')&&!m.revisited.includes(id))bits.push('一枚一份。我记得那块铁片焊在哪儿。');
  if(id==='egg_box_mirror'&&s.lastNight?.known?.includes('swap')&&!m.revisited.includes(id))bits.push('先挑开裂缝。上一张签的胶还在。');
  if(id==='egg_rule_poster'?canWipe(s,m)&&!m.revisited.includes(id):m.keys.includes(c.key))bits.push(c.redNote);
  if(id==='egg_torn_menu')bits.push(menuText(s));
  if(id==='egg_alliance_napkin'&&m.keys.includes('KEY_OIL')){
    bits.push(signatures(s));
    const today=s.judas?.ledger.find(page=>page.day===s.day);
    const names=today?.alibis.map(actor=>s.players.find(p=>p.id===actor)?.name).filter(Boolean);
    if(names?.length===2)bits.push('背面两道指印。'+names.join('、')+'，事发时在一处，能互相作证。');
  }
  if(s.beats?.flags.leakingPipe&&id==='egg_damp_soil')bits.push('管子漏了一夜，纸板翘起来了。');
  if(s.beats?.flags.leakingPipe&&id==='egg_vent_draft'&&!m.elderPaid)bits.push('老芽薯说了，少收一枚。');
  if(id==='egg_vent_draft'&&m.elderConfessed)bits.push(elderConfession);
  if(id==='egg_wall_scratches'&&m.revisited.includes(id)&&m.firstLoss){
    const lost=s.players.find(p=>!p.isAlive&&p.id===m.firstLoss!.id);
    const prefix=lost&&'NO.'+(lost.foodNumber??lost.codename)+' '+lost.name+' · 正在送往风味处理。';
    const lastWords=prefix&&s.log.find(line=>line.startsWith(prefix))?.slice(prefix.length).trim();
    if(lost)bits.push(lost.name+'的编号。'+(lastWords?'那晚它说：「'+lastWords+'」':''));
  }
  if(id==='egg_damp_soil'&&m.keys.includes('KEY_SOL12'))bits.push('等到最后一回敲门，回纸箱催芽。');
  if(id==='egg_claw_shadow')bits.push(...m.heard.map(i=>whispers[i]));
  if(id==='egg_box_mirror'&&s.judas?.judasId&&m.revisited.includes(id)){
    const group=traceFor(s.judas.judasId);
    if(group)bits.push(TRACE_GROUPS[group].clue);
    if(m.sprout!=='none')bits.push('对过镜子，绿芽长在我头上。');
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
  m.revised=m.revised||(m.keys.includes('KEY_PRICE')&&canWipe(s,m)&&m.revisited.includes('egg_rule_poster'));
  return next;
}
/** Delayed keys are earned from public receipts, never from a forecast or permanent collection. */
export function syncMystery(previous:SeasonState|undefined,s:SeasonState):SeasonState {
  if(!isMysteryRun(s))return s;
  s=syncJudasCase(previous,s);
  const m=readMystery(s.mystery),me=s.players.find(p=>p.isHuman);
  if(m.giftedToday?.day!==s.day)m.giftedToday=undefined;
  if(!previous)s={...s,beats:restoreBeats({...s,mystery:m})};
  if(!me?.isAlive||s.phase==='SEASON_END'||s.phase==='OVERRIDE')return {...s,mystery:m};
  // Reconstruct pre-M2 receipts from the public farewell order. Preserve
  // firstLoss for old slots and never expose a slip on the night of a duel.
  const fallen=s.players.filter(p=>!p.isAlive&&!p.isHuman&&!s.lastNight?.held?.includes(p.id));
  const orders=m.losses!;
  if(!orders.length&&m.firstLoss)orders.push(m.firstLoss);
  if(fallen.length>orders.length&&orders.length<(s.config?.days??5)){
    const announcements=s.log.map(line=>fallen.find(p=>line.startsWith('NO.'+(p.foodNumber??p.codename)+' '+p.name+' · 正在送往风味处理。')||line.startsWith(p.name+'被淘汰，')));
    for(const out of [...announcements,...fallen]){
      if(orders.length>=(s.config?.days??5))break;
      if(!out||orders.some(row=>row.id===out.id))continue;
      const day=previous?.sessionId===s.sessionId&&previous.players.some(p=>p.id===out.id&&p.isAlive)
        ? previous.day : Math.min(s.day,orders.length+1);
      orders.push({id:out.id,day});
    }
    m.firstLoss??=orders[0];
  }
  const role=s.judas;
  if(role?.judasId&&!role.eliminatedDay){
    const loss=orders.find(row=>row.id===role.judasId&&row.day<=3);
    if(loss)s={...s,judas:{...role,judasEliminatedEarly:true,eliminatedDay:loss.day}};
  }
  if(m.firstLoss&&s.day>m.firstLoss.day&&!m.keys.includes('KEY_MENU'))m.keys.push('KEY_MENU');
  if(previous && (previous.day<s.day||(!isFinalEve(previous)&&isFinalEve(s))) && orders.some(row=>row.day===previous.day)){
    m.revisited=m.revisited.filter(id=>id!=='egg_torn_menu');
  }
  const lead=s.day>=2&&s.players.some(p=>!p.isHuman&&p.isAlive)&&s.players.every(p=>p.isHuman||!p.isAlive||me.pieces.length>p.pieces.length);
  if(!m.keys.includes('KEY_PRICE')&&(me.pieces.length>=mysteryTerms(s).priceThreshold||lead)){
    m.keys.push('KEY_PRICE');m.priceAt=me.pieces.length;
    m.revisited=m.revisited.filter(id=>id!=='egg_torn_menu');
  }
  return syncNotes(previous??s,s,m);
}
export function canReport(s:SeasonState){
  const m=s.mystery;
  return !s.lastNight?.sealed&&isFinalEve(s)&&!!m?.revised&&m.evidence.length>0&&m.seen.includes('egg_vent_draft')&&m.sprout!=='timely';
}
export function availableActions(s:SeasonState,id:SecretId):MysteryAction[]{
  const m=s.mystery,c=clueFor(id),actions:MysteryAction[]=[];
  if(!m||!m.seen.includes(id)||m.decision||!isMysteryRun(s)||!s.players.some(p=>p.isHuman&&p.isAlive)||s.phase==='SEASON_END')return [];
  const free=s.phase==='PRE_MATCH_SOCIAL'||s.phase==='NIGHT_SHIFT';
  if(id==='egg_claw_shadow'){
    if(!m.heard.includes(listeningStage(s)))actions.push('listen');
    if(canReport(s))actions.push('report');
  }else if(id==='egg_vent_draft'&&m.keys.includes('KEY_SOL12')){
    if(free&&s.judas?.judasId&&!m.elderConfessed&&m.evidence.includes('photo')&&m.revisited.includes('egg_rule_poster'))actions.push('confront');
  }else if(id==='egg_damp_soil'&&eveWindow(s)&&eveOptions(s).canSprout){
    if(!m.revisited.includes(id))actions.push('lift');
    actions.push('sprout');
  }else if(id==='egg_damp_soil'&&m.revisited.includes(id)){
    if(free&&!s.lastNight?.sealed&&m.sprout==='none'&&m.keys.includes('KEY_SOL12'))actions.push('sprout');
  }else if(!m.revisited.includes(id)){
    if(id==='egg_vent_draft'){
      if(free&&!m.keys.includes('KEY_SOL12')&&s.players.some(p=>p.isHuman&&p.pieces.length>=mysteryTerms(s).solThreshold))actions.push('buy');
    }else if(id==='egg_torn_menu'){
      if(m.keys.includes('KEY_PRICE')||dailyMenu(s))actions.push('receipt');
    }else if(id==='egg_rule_poster'&&canWipe(s,m)){
      actions.push('wipe');
    }else if(id==='egg_market_scale'&&s.lastNight?.known?.includes('price')){
      actions.push('pry');
    }else if(id==='egg_box_mirror'&&s.judas?.judasId&&s.lastNight?.known?.includes('swap')){
      actions.push('inspect');
    }else if(id==='egg_box_mirror'&&!s.judas?.judasId){
      return actions;
    }else if(m.keys.includes(c.key)||(id==='egg_damp_soil'&&s.beats?.flags.leakingPipe)||((id==='egg_damp_soil'||id==='egg_box_mirror')&&m.keys.includes('KEY_SOL12')))actions.push(c.revisitAction);
  }
  return actions;
}
export function investigate(s:SeasonState,id:SecretId,action:MysteryAction):SeasonState {
  if(!isMysteryRun(s)||s.phase==='SEASON_END'||!isSecretId(id)||!s.players.some(p=>p.isHuman&&p.isAlive))return s;
  const m=readMystery(s.mystery);
  if(action==='read')return m.unread.length||m.testimonyUnread?{...s,mystery:{...m,unread:[],testimonyUnread:false}}:s;
  if(action==='look'){
    if(m.seen.includes(id))return s;
    m.seen.push(id);
    if(id==='egg_alliance_napkin'&&!m.keys.includes('KEY_OIL'))m.keys.push('KEY_OIL');
    return syncNotes(s,s,m);
  }
  if(!availableActions(s,id).includes(action))return s;
  let {players,relationships}=s;
  const me=players.find(p=>p.isHuman)!;
  if(action!=='sprout'&&!m.revisited.includes(id))m.revisited.push(id);
  if(action==='pry')m.evidence.push('scale');
  if(action==='photo')m.evidence.push('photo');
  if(action==='listen')m.heard.push(listeningStage(s));
  if(action==='receipt'&&dailyMenu(s))m.collectedMenu=true;
  if(action==='confront')m.elderConfessed=true;
  if(action==='buy'){
    m.elderPaid=mysteryTerms(s).solCost;
    players=players.map(p=>p.isHuman?{...p,pieces:p.pieces.slice(0,-mysteryTerms(s).solCost)}:p);
    m.keys.push('KEY_SOL12');
  }
  if(action==='sprout'){
    m.sprout=(isFinalEve(s)||eveWindow(s))?'timely':'early';
    if(m.sprout==='early'){
      for(const p of players)if(!p.isHuman&&p.isAlive&&Math.max(p.personality.loyalty,p.personality.logic)>=.6)
        relationships=adjustRelationship(relationships,p.id,me.id,{trust:-35});
      players=syncPlayerMemories(players,relationships);
    }
  }
  if(action==='report')m.decision='report';
  const line=action==='sprout'?(m.sprout==='timely'?'终局前夜 · 湿泥催芽':'提前催芽 · 重名声的食材信任下降'):action==='buy'?'验资通过 · 交付 '+mysteryTerms(s).solCost+' 匹斯，记下东边退筐的门路':action==='report'?'证物与风口位置已上交，留任质检。':clueFor(id).title;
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
