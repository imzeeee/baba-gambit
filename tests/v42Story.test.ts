import test from 'node:test';
import assert from 'node:assert/strict';
import {POTATO_STORY_SCENES,activePotatoScene,advancePotatoStory,createPotatoPreview,createPotatoStory,getColdLightLevel,getPotatoStage,readPotatoStory,syncPotatoStory,type PotatoStoryContext,type PotatoStoryState} from '../src/story/potatoStory';

const context=(overrides:Partial<PotatoStoryContext>={}):PotatoStoryContext=>({sessionId:'seed:42',initialCount:8,aliveCount:8,humanAlive:true,scope:'season',...overrides});
const start=()=>syncPotatoStory(createPotatoStory('seed:42'),context());
function drain(state:PotatoStoryState):PotatoStoryState {
  for(let i=0;i<80&&activePotatoScene(state);i++)state=advancePotatoStory(state,activePotatoScene(state)!.id);
  assert.equal(state.queue.length,0);return state;
}
const sceneIds=(state:PotatoStoryState)=>state.queue.map(cursor=>cursor.sceneId);

test('v4.2: ten authored scenes cover six narrative nodes with nonempty immutable source lines',()=>{
  assert.equal(POTATO_STORY_SCENES.length,10);assert.equal(new Set(POTATO_STORY_SCENES.map(scene=>scene.id)).size,10);
  assert.equal(new Set(POTATO_STORY_SCENES.map(scene=>scene.nodeId)).size,6);
  for(const scene of POTATO_STORY_SCENES){assert.equal(scene.id,scene.artId);assert.ok(scene.title);assert.ok(scene.lines.length);for(const line of scene.lines)assert.ok(line.text.trim());}
});
test('v4.2: the two prologue acts preserve the supplied four lines verbatim',()=>{
  assert.deepEqual(POTATO_STORY_SCENES.slice(0,2).flatMap(scene=>scene.lines.map(line=>line.text)),[
    '我原本只是一颗普通的土豆。我这辈子最大的梦想，是在某个老太太的菜篮子里安稳睡一觉，或者运气好点，被遗忘在橱柜角落，悄悄发个芽。',
    '直到那个破洞出现。我骨碌碌地滚出塑料袋，滚过积水的柏油路，掉进了一个散发着冷气的铁栅栏里。',
    '编号09，黄皮土豆，录入完毕。欢迎来到‘特级食材筛选室’。你们中只有一位能活着离开这里，获得‘免烹金牌’与重返泥土的资格。',
    '我看了一眼角落里正在空转的巨大榨汁机和冒着热气的油锅，又摸了摸自己粗糙的表皮。我不想变成薯条。既然出不去，那就只能把他们都熬死了。',
  ]);
});
test('v4.2: the three intermissions preserve all supplied dialogue verbatim',()=>{
  assert.deepEqual(POTATO_STORY_SCENES.slice(2,5).flatMap(scene=>scene.lines.map(line=>line.text)),[
    '一号淘汰者已确认。正在执行‘风味处理’。',
    '空气里飘来了一股……居然有点诱人的香味。但所有人的脸色都白了。我缩在角落里，尽量让自己看起来像一块毫无价值的泥巴。在这里，出头的人死得最快。',
    '头顶的白灯越来越刺眼了，照得我表皮发烫，心里也越来越躁。每次有人被拖走，剩下的家伙眼神就更疯狂一分。',
    '我能感觉到自己的身体里好像有什么东西正在顶破表皮……大概是太久没沾泥土，压力太大了吧。无所谓了，只要能赢，变成什么样都行。',
    '终于只剩我和对面那个家伙了。没有盟友，没有退路，冷库里静得只能听见机器的嗡嗡声。它盯着我，我也盯着它。我们都在等对方先露出破绽——或者，先疯掉。',
  ]);
});
test('v4.2: victory keeps four acts and the final black-screen title',()=>{
  const scenes=POTATO_STORY_SCENES.filter(scene=>scene.nodeId==='victory');
  assert.deepEqual(scenes.map(scene=>scene.id),['ending_false_victory','ending_michelin','ending_solanine','ending_dealer']);
  assert.equal(scenes[0]!.lines[0]!.text,'恭喜你，编号09。你是最后的幸存者，特级食材的桂冠属于你。');
  assert.equal(scenes[1]!.lines[0]!.text,'太完美了！简直是艺术品！普通的土豆只有淀粉的寡淡，但你不一样——你经历过背叛、猜忌、绝望和生离死别！恐惧和求生欲已经彻底渗进了你的每一个细胞，这就是我追求的‘最高级风味’！');
  assert.equal(scenes[1]!.lines[1]!.text,'原来……根本没有什么‘免烹金牌’。这场该死的生存游戏，只是这个疯子为了给食材‘心理腌制’而搞出来的把戏。');
  assert.equal(scenes[2]!.lines[0]!.text,'他是个顶级厨师，但他忘了一个最基本的生物学常识——土豆在长期的强光照射和极端高压下，会疯狂发芽、变绿，并产生致命的毒素：龙葵素。');
  assert.equal(scenes[2]!.lines[1]!.text,'这场该死的游戏让我晒了太久的白灯，也承受了太多的恶意。我赢了，但也彻底‘毒化’了。');
  assert.equal(scenes[2]!.lines[2]!.text,'（主厨脸上的陶醉瞬间凝固，他猛地掐住自己的脖子，不可置信地看着盘子里的土豆，随后抽搐着倒在桌边）');
  assert.equal(scenes[3]!.lines[0]!.text,'餐厅里乱作一团，尖叫声此起彼伏。没人注意到，盘子里的土豆晃了晃，骨碌碌地滚下了白桌布。');
  assert.equal(scenes[3]!.lines[1]!.text,'（土豆滚过漆黑的后厨走廊，停在一扇半开的玻璃门前。门外停着一辆巨大的冷链货车，车厢门微微敞开，里面隐约传来新一批蔬菜们懵懂的吵闹声）');
  assert.equal(scenes[3]!.lines[2]!.text,'既然这么喜欢玩游戏……那下一局，就换我来当庄家吧。');
  assert.deepEqual(scenes[3]!.lines[3],{speaker:'title',text:'The End?'});
});
test('v4.2: defeat keeps the full authored broadcast and monologue',()=>{
  assert.deepEqual(POTATO_STORY_SCENES.at(-1)!.lines.map(line=>line.text),[
    '编号09，黄皮土豆，筛选不合格。正在送往炸薯条流水线执行‘风味处理’。',
    '油锅的热浪扑面而来。早知道会被切片油炸，当初滚出菜篮子时就该直接扎进马路牙子的土缝里……',
  ]);
});
test('v4.2: a fresh season queues exactly two prologue scenes',()=>{
  const state=start();assert.deepEqual(sceneIds(state),['prologue_fall','prologue_coldroom']);assert.equal(state.seenPrologue,true);assert.equal(state.potatoStage,0);
});
test('v4.2: manual advancement waits on each line and enters the next act in order',()=>{
  let state=start(),active=activePotatoScene(state)!;assert.equal(active.line,0);assert.equal(active.sceneCount,2);
  state=advancePotatoStory(state,active.id);assert.equal(activePotatoScene(state)!.line,1);
  state=advancePotatoStory(state,active.id);assert.equal(activePotatoScene(state)!.sceneId,'prologue_coldroom');
  assert.equal(activePotatoScene(state)!.line,0);assert.equal(activePotatoScene(state)!.sceneIndex,1);
});
test('v4.2: skip-act never skips the following act',()=>{
  const state=start(),next=advancePotatoStory(state,activePotatoScene(state)!.id,true);
  assert.deepEqual(sceneIds(next),['prologue_coldroom']);assert.equal(next.queue[0]!.line,0);
});
test('v4.2: a delayed click from another session is a no-op',()=>{
  const state=start();assert.equal(advancePotatoStory(state,'old:potato:prologue_fall'),state);
  assert.equal(advancePotatoStory(state,'prologue_fall'),state);
});
test('v4.2: first NPC elimination queues once independent of opponent identity',()=>{
  const state=syncPotatoStory(drain(start()),context({aliveCount:7}));
  assert.deepEqual(sceneIds(state),['intermission_first_blood']);assert.equal(state.seenFirstBlood,true);
  assert.equal(syncPotatoStory(state,context({aliveCount:7})),state);
  assert.equal(syncPotatoStory(drain(state),context({aliveCount:6})).queue.length,0);
});
test('v4.2: crossing half the roster raises stage and queues the pressure intermission',()=>{
  let state=syncPotatoStory(drain(start()),context({aliveCount:5}));state=drain(state);
  state=syncPotatoStory(state,context({aliveCount:4}));assert.deepEqual(sceneIds(state),['intermission_mid_pressure']);assert.equal(state.potatoStage,1);
});
test('v4.2: compact six-person season uses its own half-count threshold',()=>{
  let state=syncPotatoStory(createPotatoStory('seed:42'),context({initialCount:6,aliveCount:6}));state=drain(state);
  state=syncPotatoStory(state,context({initialCount:6,aliveCount:3}));assert.equal(state.seenMidPressure,true);assert.equal(state.potatoStage,1);
});
test('v4.2: two survivors trigger final eve once and promote the potato',()=>{
  let state=syncPotatoStory(drain(start()),context({aliveCount:4}));state=drain(state);
  state=syncPotatoStory(state,context({aliveCount:2}));assert.deepEqual(sceneIds(state),['intermission_final_eve']);assert.equal(state.potatoStage,2);
  assert.equal(syncPotatoStory(drain(state),context({aliveCount:2})).queue.length,0);
});
test('v4.2: multi-elimination backfills crossed windows in narrative order without duplicates',()=>{
  const state=syncPotatoStory(drain(start()),context({aliveCount:2}));
  assert.deepEqual(sceneIds(state),['intermission_first_blood','intermission_mid_pressure','intermission_final_eve']);
  assert.equal(syncPotatoStory(state,context({aliveCount:2})),state);
});
test('v4.2: queued prologue remains first when a multi-elimination happens before it is read',()=>{
  const state=syncPotatoStory(start(),context({aliveCount:2}));
  assert.deepEqual(sceneIds(state),['prologue_fall','prologue_coldroom','intermission_first_blood','intermission_mid_pressure','intermission_final_eve']);
});
test('v4.2: a final sole survivor waits for certified season outcome, preserving override combat',()=>{
  const state=syncPotatoStory(drain(start()),context({aliveCount:1}));assert.equal(state.seenEnding,false);assert.ok(!state.queue.some(cursor=>cursor.sceneId.startsWith('ending_')));
});
test('v4.2: a certified victory appends all four ending acts after crossed intermissions',()=>{
  const state=syncPotatoStory(drain(start()),context({aliveCount:1,outcome:'win'}));
  assert.deepEqual(sceneIds(state),['intermission_first_blood','intermission_mid_pressure','intermission_final_eve','ending_false_victory','ending_michelin','ending_solanine','ending_dealer']);
  assert.equal(state.seenEnding,true);assert.equal(syncPotatoStory(drain(state),context({aliveCount:1,outcome:'win'})).queue.length,0);
});
test('v4.2: a player eliminated first is not counted as the first NPC elimination',()=>{
  const state=syncPotatoStory(drain(start()),context({aliveCount:7,humanAlive:false,outcome:'loss'}));
  assert.deepEqual(sceneIds(state),['ending_eliminated']);assert.equal(state.seenFirstBlood,false);assert.equal(state.seenEnding,true);
});
test('v4.2: a loss after NPC deaths can queue first blood but never the surviving-player final eve',()=>{
  const state=syncPotatoStory(drain(start()),context({aliveCount:2,humanAlive:false,outcome:'loss'}));
  assert.deepEqual(sceneIds(state),['intermission_first_blood','ending_eliminated']);assert.equal(state.seenFinalEve,false);
});
for(const scope of ['pure','practice','arena','endless'] as const)test(`v4.2: ${scope} never queues or unlocks automatic story`,()=>{
  const state=syncPotatoStory(createPotatoStory('seed:42'),context({scope,aliveCount:1,outcome:'win'}));
  assert.deepEqual(state.queue,[]);assert.deepEqual(state.unlockedStoryNodes,[]);
});
test('v4.2: skip-story marks crossed nodes but does not interrupt play',()=>{
  const state=syncPotatoStory(createPotatoStory('seed:42'),context({aliveCount:2,skipStory:true}));
  assert.deepEqual(state.queue,[]);assert.deepEqual(state.unlockedStoryNodes,['prologue','first_blood','mid_pressure','final_eve']);
  assert.equal(syncPotatoStory(state,context({aliveCount:2})).queue.length,0);
});
test('v4.2: switching skip-story on safely closes an active queue',()=>{
  const state=syncPotatoStory(start(),context({skipStory:true}));assert.deepEqual(state.queue,[]);assert.equal(state.seenPrologue,true);
});
for(const aliveCount of [8,6,4,2,1])test(`v4.2: legacy saves at ${aliveCount} survivors infer stage without replaying past scenes`,()=>{
  const state=readPotatoStory(undefined,context({aliveCount}));assert.equal(state.seenPrologue,true);assert.equal(state.potatoStage,getPotatoStage(aliveCount,8));assert.deepEqual(state.queue,[]);
  assert.equal(syncPotatoStory(state,context({aliveCount})).queue.length,0);
});
test('v4.2: a legacy save can continue naturally at its next new threshold',()=>{
  const old=readPotatoStory(undefined,context({aliveCount:5}));const next=syncPotatoStory(old,context({aliveCount:4}));
  assert.deepEqual(sceneIds(next),['intermission_mid_pressure']);
});
test('v4.2: in-flight queue and line cursor survive serialization exactly',()=>{
  let state=start();state=advancePotatoStory(state,activePotatoScene(state)!.id);
  const restored=readPotatoStory(JSON.parse(JSON.stringify(state)),context());assert.deepEqual(restored,state);assert.equal(activePotatoScene(restored)!.currentLine.text,POTATO_STORY_SCENES[0]!.lines[1]!.text);
});
test('v4.2: malformed optional fields and duplicate/untrusted scene IDs are repaired safely',()=>{
  const state=readPotatoStory({version:1,seenPrologue:'yes',potatoStage:99,unlockedStoryNodes:['bad','final_eve','final_eve'],queue:[{sceneId:'bad',line:5},{sceneId:'prologue_fall',line:999},{sceneId:'prologue_fall',line:0},{sceneId:'prologue_coldroom',line:-2}],lastAliveCount:NaN});
  assert.equal(state.potatoStage,0);assert.equal(state.lastAliveCount,null);assert.equal(state.seenPrologue,true);assert.equal(state.seenFinalEve,true);
  assert.deepEqual(state.queue,[{sceneId:'prologue_fall',line:1},{sceneId:'prologue_coldroom',line:0}]);assert.deepEqual(state.unlockedStoryNodes,['prologue','final_eve']);
});
test('v4.2: state from another active session is never overwritten',()=>{
  const state=start();assert.equal(syncPotatoStory(state,context({sessionId:'other'})),state);
});
test('v4.2: stage and light mappings are bounded and monotonic across the roster',()=>{
  assert.equal(getPotatoStage(8,8),0);assert.equal(getPotatoStage(5,8),0);assert.equal(getPotatoStage(4,8),1);assert.equal(getPotatoStage(3,8),1);assert.equal(getPotatoStage(2,8),2);assert.equal(getPotatoStage(1,8),2);
  assert.equal(getPotatoStage(4,7),1);assert.equal(getColdLightLevel(8,8),0);assert.equal(getColdLightLevel(4,8),0.5);assert.equal(getColdLightLevel(2,8),0.75);
  for(let alive=8;alive>0;alive--)assert.ok(getColdLightLevel(alive-1,8)>=getColdLightLevel(alive,8));
});
test('v4.2: invalid counts cannot produce NaN CSS brightness or an invalid portrait stage',()=>{
  for(const alive of [NaN,Infinity,-3,99])for(const total of [NaN,Infinity,-2,0,8]){
    const level=getColdLightLevel(alive,total);assert.ok(Number.isFinite(level)&&level>=0&&level<=1);assert.ok([0,1,2].includes(getPotatoStage(alive,total)));
  }
});
test('v4.2: an unexpected survivor-count increase cannot undo the visual evolution',()=>{
  const state=syncPotatoStory(drain(start()),context({aliveCount:2}));const next=syncPotatoStory(drain(state),context({aliveCount:5}));
  assert.equal(next.potatoStage,2);assert.equal(next.lastAliveCount,2);assert.deepEqual(next.queue,[]);
});
test('v4.2: preview state is deterministic and does not mutate the live queue',()=>{
  const live=start(),snapshot=JSON.stringify(live),preview=createPotatoPreview('victory');
  assert.deepEqual(preview,createPotatoPreview('victory'));assert.equal(preview.queue.length,4);assert.equal(preview.potatoStage,2);assert.equal(JSON.stringify(live),snapshot);
  assert.equal(drain(preview).queue.length,0);assert.equal(live.queue.length,2);
});
test('v4.2: all six node previews can finish by clicking or by skipping acts',()=>{
  for(const node of ['prologue','first_blood','mid_pressure','final_eve','victory','eliminated'] as const){
    let state=createPotatoPreview(node);for(let i=0;i<10&&activePotatoScene(state);i++)state=advancePotatoStory(state,activePotatoScene(state)!.id,true);
    assert.equal(state.queue.length,0);assert.ok(state.unlockedStoryNodes.includes(node));
  }
});
