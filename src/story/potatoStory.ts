/** Authored food-survival narrative. No game engine or private match state enters this module. */
import {HIDDEN_POTATO_STORY_SCENES} from './hiddenPotatoStory';
import {MYSTERY_FRAMES,MYSTERY_NODES,isMysteryNode,type MysteryNode} from './mysteryEndings';
export {HIDDEN_POTATO_STORY_SCENES} from './hiddenPotatoStory';
export type PotatoStage = 0 | 1 | 2;
export type HiddenPotatoNodeId = 'hidden_uprising' | 'hidden_forgotten_root' | 'hidden_speedrun_fries';
export type PotatoEndingId = 'ending_solanine' | 'ending_eliminated' | HiddenPotatoNodeId | MysteryNode;
export type PotatoStoryNodeId = 'prologue' | 'first_blood' | 'mid_pressure' | 'final_eve' | 'victory' | 'eliminated' | HiddenPotatoNodeId | MysteryNode;
export type PotatoNodeId = PotatoStoryNodeId;
export type HiddenPotatoSceneId = 'ending_uprising_riot' | 'ending_uprising_escape' | 'ending_root_rejected' | 'ending_root_sprout' | 'ending_speedrun_fries';
export type PotatoSceneId = 'prologue_fall' | 'prologue_coldroom' | 'intermission_first_blood' | 'intermission_mid_pressure' | 'intermission_final_eve' | 'ending_false_victory' | 'ending_michelin' | 'ending_solanine' | 'ending_dealer' | 'ending_eliminated' | HiddenPotatoSceneId;
export interface PotatoStoryLine {speaker:'narrator'|'broadcast'|'potato'|'chef'|'ingredients'|'direction'|'title';text:string}
export interface PotatoStoryScene {id:PotatoSceneId;nodeId:PotatoStoryNodeId;title:string;artId:PotatoSceneId;lines:readonly PotatoStoryLine[]}
export const POTATO_STORY_SCENES: readonly PotatoStoryScene[] = [
  {id:'prologue_fall',nodeId:'prologue',title:'序幕 · 滚落',artId:'prologue_fall',lines:[
    {speaker:'narrator',text:'我原本只是一颗普通的土豆。我这辈子最大的梦想，是在某个老太太的菜篮子里安稳睡一觉，或者运气好点，被遗忘在橱柜角落，悄悄发个芽。'},
    {speaker:'narrator',text:'直到那个破洞出现。我骨碌碌地滚出塑料袋，滚过积水的柏油路，掉进了一个散发着冷气的铁栅栏里。'},
  ]},
  {id:'prologue_coldroom',nodeId:'prologue',title:'序幕 · 特级食材筛选室',artId:'prologue_coldroom',lines:[
    {speaker:'broadcast',text:'编号09，黄皮土豆，录入完毕。欢迎来到‘特级食材筛选室’。你们中只有一位能活着离开这里，获得‘免烹金牌’与重返泥土的资格。'},
    {speaker:'narrator',text:'我看了一眼角落里正在空转的巨大榨汁机和冒着热气的油锅，又摸了摸自己粗糙的表皮。我不想变成薯条。既然出不去，那就只能把他们都熬死了。'},
  ]},
  {id:'intermission_first_blood',nodeId:'first_blood',title:'幕间 · 风味处理',artId:'intermission_first_blood',lines:[
    {speaker:'broadcast',text:'一号淘汰者已确认。正在执行‘风味处理’。'},
    {speaker:'potato',text:'空气里飘来了一股……居然有点诱人的香味。但所有人的脸色都白了。我缩在角落里，尽量让自己看起来像一块毫无价值的泥巴。在这里，出头的人死得最快。'},
  ]},
  {id:'intermission_mid_pressure',nodeId:'mid_pressure',title:'幕间 · 强光',artId:'intermission_mid_pressure',lines:[
    {speaker:'potato',text:'头顶的白灯越来越刺眼了，照得我表皮发烫，心里也越来越躁。每次有人被拖走，剩下的家伙眼神就更疯狂一分。'},
    {speaker:'potato',text:'我能感觉到自己的身体里好像有什么东西正在顶破表皮……大概是太久没沾泥土，压力太大了吧。无所谓了，只要能赢，变成什么样都行。'},
  ]},
  {id:'intermission_final_eve',nodeId:'final_eve',title:'幕间 · 最后两人',artId:'intermission_final_eve',lines:[
    {speaker:'potato',text:'终于只剩我和对面那个家伙了。没有盟友，没有退路，冷库里静得只能听见机器的嗡嗡声。它盯着我，我也盯着它。我们都在等对方先露出破绽——或者，先疯掉。'},
  ]},
  {id:'ending_false_victory',nodeId:'victory',title:'尾声 · 免烹金牌',artId:'ending_false_victory',lines:[
    {speaker:'broadcast',text:'恭喜你，编号09。你是最后的幸存者，特级食材的桂冠属于你。'},
    {speaker:'narrator',text:'一只戴着白手套的机械臂温柔地托起我，把我送出了那个地狱般的冷库。我以为我终于能见到阳光和泥土了。'},
  ]},
  {id:'ending_michelin',nodeId:'victory',title:'尾声 · 最高级风味',artId:'ending_michelin',lines:[
    {speaker:'chef',text:'太完美了！简直是艺术品！普通的土豆只有淀粉的寡淡，但你不一样——你经历过背叛、猜忌、绝望和生离死别！恐惧和求生欲已经彻底渗进了你的每一个细胞，这就是我追求的‘最高级风味’！'},
    {speaker:'potato',text:'原来……根本没有什么‘免烹金牌’。这场该死的生存游戏，只是这个疯子为了给食材‘心理腌制’而搞出来的把戏。'},
  ]},
  {id:'ending_solanine',nodeId:'victory',title:'尾声 · 龙葵素',artId:'ending_solanine',lines:[
    {speaker:'narrator',text:'他是个顶级厨师，但他忘了一个最基本的生物学常识——土豆在长期的强光照射和极端高压下，会疯狂发芽、变绿，并产生致命的毒素：龙葵素。'},
    {speaker:'narrator',text:'这场该死的游戏让我晒了太久的白灯，也承受了太多的恶意。我赢了，但也彻底‘毒化’了。'},
    {speaker:'direction',text:'（主厨脸上的陶醉瞬间凝固，他猛地掐住自己的脖子，不可置信地看着盘子里的土豆，随后抽搐着倒在桌边）'},
  ]},
  {id:'ending_dealer',nodeId:'victory',title:'尾声 · 下一局',artId:'ending_dealer',lines:[
    {speaker:'narrator',text:'餐厅里乱作一团，尖叫声此起彼伏。没人注意到，盘子里的土豆晃了晃，骨碌碌地滚下了白桌布。'},
    {speaker:'direction',text:'（土豆滚过漆黑的后厨走廊，停在一扇半开的玻璃门前。门外停着一辆巨大的冷链货车，车厢门微微敞开，里面隐约传来新一批蔬菜们懵懂的吵闹声）'},
    {speaker:'narrator',text:'既然这么喜欢玩游戏……那下一局，就换我来当庄家吧。'},
    {speaker:'title',text:'The End?'},
  ]},
  {id:'ending_eliminated',nodeId:'eliminated',title:'尾声 · 筛选不合格',artId:'ending_eliminated',lines:[
    {speaker:'broadcast',text:'编号09，黄皮土豆，筛选不合格。正在送往炸薯条流水线执行‘风味处理’。'},
    {speaker:'narrator',text:'油锅的热浪扑面而来。早知道会被切片油炸，当初滚出菜篮子时就该直接扎进马路牙子的土缝里……'},
  ]},
];

/** Keep the original ten-scene contract intact; explicit consumers opt into the new endings. */
export const ALL_POTATO_STORY_SCENES:readonly PotatoStoryScene[]=[...POTATO_STORY_SCENES,...HIDDEN_POTATO_STORY_SCENES];
const STORY_FRAMES=[...ALL_POTATO_STORY_SCENES,...MYSTERY_FRAMES];
export const NODE_ORDER: readonly PotatoStoryNodeId[] = ['prologue','first_blood','mid_pressure','final_eve','victory','eliminated','hidden_uprising','hidden_forgotten_root','hidden_speedrun_fries',...MYSTERY_NODES];
export type PotatoFrameId=PotatoSceneId|MysteryNode;
export interface PotatoStoryCursor {sceneId:PotatoFrameId;line:number}
export interface PotatoStoryState {
  version:1;sessionId:string;
  seenPrologue:boolean;seenFirstBlood:boolean;seenMidPressure:boolean;seenFinalEve:boolean;seenEnding:boolean;
  potatoStage:PotatoStage;unlockedStoryNodes:PotatoStoryNodeId[];queue:PotatoStoryCursor[];
  /** Smallest published alive count seen; no NPC identity or hidden decision is retained. */
  lastAliveCount:number|null;
}
export interface PotatoStoryContext {
  sessionId:string;initialCount:number;aliveCount:number;humanAlive:boolean;
  scope?:'season'|'pure'|'practice'|'arena'|'endless';skipStory?:boolean;outcome?:'win'|'loss'|null;
  /** Certified season resolver output; absent on legacy contexts preserves the original ending. */
  endingId?:PotatoEndingId|null;
}
export interface ActivePotatoScene extends Omit<PotatoStoryScene,'id'> {
  /** Includes the session to make a late click from an old overlay harmless. */
  id:string;
  recordId:string;sceneId:PotatoFrameId;line:number;currentLine:PotatoStoryLine;sceneIndex:number;sceneCount:number;
}
const isObject=(raw:unknown):raw is Record<string,unknown>=>!!raw&&typeof raw==='object'&&!Array.isArray(raw);
const count=(value:number,fallback:number)=>Number.isFinite(value)?Math.max(0,Math.floor(value)):fallback;
const counts=(alive:number,initial:number)=>{const total=Math.max(2,count(initial,8));return {total,alive:Math.min(total,count(alive,total))};};
export const getPotatoStoryScene=(id:unknown)=>STORY_FRAMES.find(scene=>scene.id===id);
export const getPotatoStoryScenes=(node:PotatoStoryNodeId)=>STORY_FRAMES.filter(scene=>scene.nodeId===node);
const sceneFor=getPotatoStoryScene,scenesFor=getPotatoStoryScenes;
const flagFor=(node:PotatoStoryNodeId)=>isMysteryNode(node)?'seenEnding':({prologue:'seenPrologue',first_blood:'seenFirstBlood',mid_pressure:'seenMidPressure',final_eve:'seenFinalEve',victory:'seenEnding',eliminated:'seenEnding',hidden_uprising:'seenEnding',hidden_forgotten_root:'seenEnding',hidden_speedrun_fries:'seenEnding'} as const)[node];
export function potatoEndingNode(endingId:PotatoEndingId|null|undefined,outcome:'win'|'loss'):PotatoStoryNodeId {
  if(outcome==='loss')return endingId==='hidden_speedrun_fries'?endingId:'eliminated';
  return isMysteryNode(endingId)||endingId==='hidden_uprising'||endingId==='hidden_forgotten_root'?endingId:'victory';
}

export function getPotatoStage(aliveCount:number,initialCount:number):PotatoStage {
  const {alive,total}=counts(aliveCount,initialCount);
  return alive<=2?2:alive<=Math.ceil(total/2)?1:0;
}
export function getColdLightLevel(aliveCount:number,initialCount:number):number {
  const {alive,total}=counts(aliveCount,initialCount);return Math.max(0,Math.min(1,1-alive/total));
}
export function createPotatoStory(sessionId=''):PotatoStoryState {
  return {version:1,sessionId,seenPrologue:false,seenFirstBlood:false,seenMidPressure:false,seenFinalEve:false,seenEnding:false,potatoStage:0,unlockedStoryNodes:[],queue:[],lastAliveCount:null};
}

/** Missing optional legacy state starts after all past windows, never replaying an old prologue. */
function legacyProgress(context:PotatoStoryContext):PotatoStoryState {
  const state=createPotatoStory(context.sessionId),{alive,total}=counts(context.aliveCount,context.initialCount);
  state.seenPrologue=true;state.unlockedStoryNodes=['prologue'];state.lastAliveCount=alive;state.potatoStage=getPotatoStage(alive,total);
  if(total-alive-(context.humanAlive?0:1)>0){state.seenFirstBlood=true;state.unlockedStoryNodes.push('first_blood');}
  if(alive<=Math.ceil(total/2)){state.seenMidPressure=true;state.unlockedStoryNodes.push('mid_pressure');}
  if(alive<=2){state.seenFinalEve=true;state.unlockedStoryNodes.push('final_eve');}
  if(context.outcome||!context.humanAlive||alive<=1){state.seenEnding=true;state.unlockedStoryNodes.push(potatoEndingNode(context.endingId,context.outcome==='loss'||!context.humanAlive?'loss':'win'));}
  return state;
}

/** Only authored IDs and bounded cursors survive loading; save data cannot inject dialogue. */
export function readPotatoStory(raw:unknown,context?:PotatoStoryContext):PotatoStoryState {
  if(!isObject(raw)||raw.version!==1)return context?legacyProgress(context):createPotatoStory();
  const state=createPotatoStory(typeof raw.sessionId==='string'?raw.sessionId.slice(0,240):context?.sessionId??'');
  for(const flag of ['seenPrologue','seenFirstBlood','seenMidPressure','seenFinalEve','seenEnding'] as const)state[flag]=raw[flag]===true;
  state.potatoStage=raw.potatoStage===1||raw.potatoStage===2?raw.potatoStage:0;
  state.lastAliveCount=typeof raw.lastAliveCount==='number'&&Number.isFinite(raw.lastAliveCount)?count(raw.lastAliveCount,0):null;
  state.unlockedStoryNodes=NODE_ORDER.filter(id=>Array.isArray(raw.unlockedStoryNodes)&&raw.unlockedStoryNodes.includes(id));
  for(const candidate of Array.isArray(raw.queue)?raw.queue:[]){
    if(!isObject(candidate))continue;const scene=sceneFor(candidate.sceneId);
    if(!scene||state.queue.some(item=>item.sceneId===scene.id))continue;
    const line=typeof candidate.line==='number'&&Number.isFinite(candidate.line)?Math.max(0,Math.min(scene.lines.length-1,Math.floor(candidate.line))):0;
    state.queue.push({sceneId:scene.id,line});state[flagFor(scene.nodeId)]=true;
    if(!state.unlockedStoryNodes.includes(scene.nodeId))state.unlockedStoryNodes.push(scene.nodeId);
  }
  state.unlockedStoryNodes=NODE_ORDER.filter(id=>state.unlockedStoryNodes.includes(id));
  for(const node of state.unlockedStoryNodes)state[flagFor(node)]=true;
  return state;
}

function enqueue(state:PotatoStoryState,node:PotatoStoryNodeId,skip:boolean):void {
  const flag=flagFor(node);if(state[flag])return;
  state[flag]=true;state.unlockedStoryNodes.push(node);
  if(!skip)state.queue.push(...scenesFor(node).map(scene=>({sceneId:scene.id,line:0})));
}

/** Survivor counts dispatch in order, so an NPC multi-elimination cannot skip a threshold scene. */
export function syncPotatoStory(raw:unknown,context:PotatoStoryContext):PotatoStoryState {
  const nonStory=context.scope&&context.scope!=='season';
  const state=readPotatoStory(raw,nonStory?undefined:context),{alive,total}=counts(context.aliveCount,context.initialCount);
  if(state.sessionId&&state.sessionId!==context.sessionId)return raw as PotatoStoryState;
  state.sessionId=context.sessionId;
  state.potatoStage=Math.max(state.potatoStage,getPotatoStage(alive,total)) as PotatoStage;
  const previous=state.lastAliveCount??total;state.lastAliveCount=Math.min(previous,alive);
  if(nonStory){
    state.queue=[];
    return isObject(raw)&&JSON.stringify(raw)===JSON.stringify(state)?raw as unknown as PotatoStoryState:state;
  }
  const skip=context.skipStory===true;
  if(skip)state.queue=[];
  enqueue(state,'prologue',skip);
  const npcEliminations=total-alive-(context.humanAlive?0:1);
  if(npcEliminations>0)enqueue(state,'first_blood',skip);
  if(context.humanAlive){
    if(alive<=Math.ceil(total/2))enqueue(state,'mid_pressure',skip);
    if(alive<=2)enqueue(state,'final_eve',skip);
  }
  if(context.outcome==='loss'||!context.humanAlive)enqueue(state,potatoEndingNode(context.endingId,'loss'),skip);
  else if(context.endingId==='mystery_inspector')enqueue(state,context.endingId,skip);
  else if(context.outcome==='win')enqueue(state,potatoEndingNode(context.endingId,'win'),skip);
  return isObject(raw)&&JSON.stringify(raw)===JSON.stringify(state)?raw as unknown as PotatoStoryState:state;
}

export function activePotatoScene(state:PotatoStoryState):ActivePotatoScene|null {
  const cursor=state.queue[0],scene=cursor?sceneFor(cursor.sceneId):undefined;if(!cursor||!scene)return null;
  const siblings=scenesFor(scene.nodeId),line=Math.min(cursor.line,scene.lines.length-1);
  const recordId=`${state.sessionId}:potato:${scene.id}`;
  return {...scene,id:recordId,recordId,sceneId:scene.id,line,currentLine:scene.lines[line]!,sceneIndex:siblings.findIndex(item=>item.id===scene.id),sceneCount:siblings.length};
}
/** A skip completes this act only; the next act still waits for the player's input. */
export function advancePotatoStory(state:PotatoStoryState,activeId:string,skipAct=false):PotatoStoryState {
  const scene=activePotatoScene(state);
  if(!scene||scene.recordId!==activeId)return state;
  const queue=state.queue.map(cursor=>({...cursor}));
  if(skipAct||scene.line+1>=scene.lines.length)queue.shift();else queue[0]!.line+=1;
  return {...state,queue};
}

/** Preview is an isolated value; it neither consumes the season's queue nor writes storage. */
export function createPotatoPreview(nodeId:PotatoStoryNodeId,sessionId='preview'):PotatoStoryState {
  const state=createPotatoStory(sessionId);enqueue(state,nodeId,false);
  state.potatoStage=isMysteryNode(nodeId)||['victory','eliminated','final_eve'].includes(nodeId)?2:nodeId==='mid_pressure'?1:0;
  return state;
}
