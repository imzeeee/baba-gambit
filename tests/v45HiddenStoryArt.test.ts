import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ALL_POTATO_STORY_SCENES,HIDDEN_POTATO_STORY_SCENES,POTATO_STORY_SCENES,activePotatoScene,advancePotatoStory,createPotatoPreview,createPotatoStory,getPotatoStoryScenes,readPotatoStory,syncPotatoStory,type PotatoStoryState,type PotatoStoryContext} from '../src/story/potatoStory';
import {ALL_STORY_ART_IDS,HIDDEN_STORY_ART_IDS,STORY_ART_IDS,STORY_ART_LABELS} from '../src/story/StorySceneArt';
import UprisingRiot from '../src/art/hidden/UprisingRiot';
import UprisingEscape from '../src/art/hidden/UprisingEscape';
import RootRejected from '../src/art/hidden/RootRejected';
import RootSprout from '../src/art/hidden/RootSprout';
import SpeedrunFries from '../src/art/hidden/SpeedrunFries';

const drawings=[UprisingRiot,UprisingEscape,RootRejected,RootSprout,SpeedrunFries];
const nodes=['hidden_uprising','hidden_forgotten_root','hidden_speedrun_fries'] as const;
function drain(state:PotatoStoryState){for(let i=0;i<60&&activePotatoScene(state);i++)state=advancePotatoStory(state,activePotatoScene(state)!.id);return state;}
const context=(endingId:PotatoStoryContext['endingId'],outcome:'win'|'loss'='win'):PotatoStoryContext=>({sessionId:'hidden-test',initialCount:8,aliveCount:outcome==='win'?1:7,humanAlive:outcome==='win',outcome,endingId});

test('v4.5 hidden stories extend the original ten scenes through an explicit five-scene catalog',()=>{
 assert.equal(POTATO_STORY_SCENES.length,10);assert.equal(STORY_ART_IDS.length,10);assert.equal(ALL_POTATO_STORY_SCENES.length,15);
 assert.equal(new Set(ALL_POTATO_STORY_SCENES.map(s=>s.id)).size,15);assert.deepEqual(HIDDEN_POTATO_STORY_SCENES.map(s=>s.id),HIDDEN_STORY_ART_IDS);
 assert.deepEqual(ALL_POTATO_STORY_SCENES.map(s=>s.artId),ALL_STORY_ART_IDS);
 assert.deepEqual(nodes.map(n=>getPotatoStoryScenes(n).length),[2,2,1]);
 for(const scene of HIDDEN_POTATO_STORY_SCENES){assert.equal(scene.artId,scene.id);assert.ok(scene.lines.every(l=>l.text.trim().length>0));}
});
test('v4.5 hidden scripts preserve the complete authored dialogue and closing captions',()=>{
 const expected=[
  ['机械臂刚把我托出冷库，身后那扇厚铁门突然被撞得轰隆作响——一路上没被我背刺、还被我拉过一把的那帮家伙，竟然全从后厨备菜车里翻身跳了出来。','想把咱们腌出恐惧风味？今天先请主厨尝尝大蒜熏眼加洋葱催泪套餐！'],
  ['疯子主厨被榴莲刺扎得抱头鼠窜，油锅连同米其林菜单一起翻进了洗碗池。我们顺着斜坡骨碌碌滚上了停在门口的冷链货车。','原来活下去不一定要把所有人都熬死——至少今晚，整个冷库都没人变成配菜。','Uprising Complete.'],
  ['奇怪……你明明活到了最后，怎么连一点焦躁、怨恨和绝望的滋味都没有？平淡得像块刚从菜篮子滚出来的普通泥巴！退货，根本配不上我的菜单！','太好了。装了一整季平平无奇的土疙瘩，总算骗过了这个只爱折磨食材的疯子。'],
  ['我顺着不锈钢桌腿骨碌碌滚进后厨最偏僻的木橱柜底下。这里没有刺眼的白灯，也没有嗡嗡作响的榨汁机，只有墙缝里漏进来的一小撮潮湿泥土。','兜了一大圈，总算实现滚出塑料袋之前的那个梦想了——找个安静角落，好好睡一觉，悄悄发个芽。','Sweet Dreams, NO.09.'],
  ['编号 09 首轮淘汰，刷新冷库最快出局纪录。立即送往炸薯条流水线。','天哪！零焦虑、零猜忌、零发芽，纯天然原生态淀粉的极致清甜！这才是百年难遇的完美黄金薯条！','……早知道第一轮光速躺平就能拿三星好评，冷库里那帮卷王还在勾心斗角图什么呢？','Crispy Ending.'],
 ];
 assert.deepEqual(HIDDEN_POTATO_STORY_SCENES.map(s=>s.lines.map(l=>l.text)),expected);
 for(const node of nodes)assert.equal(getPotatoStoryScenes(node).at(-1)!.lines.at(-1)!.speaker,'title');
});
for(const node of nodes)test(`v4.5 ${node} certified outcome queues only its own ending and survives a line-level reload`,()=>{
 const live=drain(syncPotatoStory(createPotatoStory('hidden-test'),{...context(null),aliveCount:8,outcome:null}));
 const state=syncPotatoStory(live,context(node,node==='hidden_speedrun_fries'?'loss':'win'));
 assert.deepEqual(state.queue.filter(s=>s.sceneId.startsWith('ending_')).map(s=>s.sceneId),getPotatoStoryScenes(node).map(s=>s.id));
 let preview=createPotatoPreview(node,'hidden-test');preview=advancePotatoStory(preview,activePotatoScene(preview)!.id);
 assert.deepEqual(readPotatoStory(JSON.parse(JSON.stringify(preview))),preview);assert.equal(drain(preview).queue.length,0);
 assert.equal(syncPotatoStory(drain(state),context(node,node==='hidden_speedrun_fries'?'loss':'win')).queue.length,0);
});
test('v4.5 ending scope rejects incompatible resolver branches and skip remains a permanent unlock',()=>{
 const win=syncPotatoStory(createPotatoStory('hidden-test'),context('hidden_speedrun_fries'));
 assert.deepEqual(win.queue.filter(c=>c.sceneId.startsWith('ending_')).map(c=>c.sceneId),getPotatoStoryScenes('victory').map(s=>s.id));
 const loss=syncPotatoStory(createPotatoStory('hidden-test'),context('hidden_uprising','loss'));
 assert.deepEqual(loss.queue.filter(c=>c.sceneId.startsWith('ending_')).map(c=>c.sceneId),['ending_eliminated']);
 for(const node of nodes){
  const skipped=syncPotatoStory(createPotatoStory('hidden-test'),{...context(node,node==='hidden_speedrun_fries'?'loss':'win'),skipStory:true});
  assert.deepEqual(skipped.queue,[]);assert.ok(skipped.unlockedStoryNodes.includes(node));assert.equal(skipped.seenEnding,true);
 }
});
test('v4.5 hidden previews are deterministic isolated values and do not touch storage or the current queue',()=>{
 const live=createPotatoStory('live'),before=JSON.stringify(live);
 for(const node of nodes){assert.deepEqual(createPotatoPreview(node),createPotatoPreview(node));assert.deepEqual(drain(createPotatoPreview(node)).queue,[]);}
 assert.equal(JSON.stringify(live),before);assert.doesNotMatch(readFileSync('src/story/hiddenPotatoStory.ts','utf8'),/localStorage|useSeasonStore|Math\.random/);
});
for(const [index,sceneId]of HIDDEN_STORY_ART_IDS.entries())test(`v4.5 native hidden plate ${sceneId} renders physical layers, organic outlines and registered four-ink artwork`,()=>{
 const markup=renderToStaticMarkup(createElement('svg',{viewBox:'0 0 960 480'},createElement(drawings[index]!,{uid:`art-${index}`})));
 assert.match(markup,new RegExp(`data-riso-scene="${sceneId}"`));for(const layer of ['background','midground','foreground','print-finish'])assert.match(markup,new RegExp(`data-riso-layer="${layer}"`));
 assert.ok(markup.length>7500);assert.ok(STORY_ART_LABELS[sceneId].length>15);assert.match(markup,/translate\(1\.7 1\.7\)/);assert.match(markup,/stroke-linecap="round"/);assert.match(markup,/<pattern/);
 assert.doesNotMatch(markup,/<linearGradient|<radialGradient|feGaussianBlur|https?:|data:image|<image|riso-poison/);
 const ids=[...markup.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);for(const ref of markup.matchAll(/url\(#([^)]*)\)/g))assert.ok(ids.includes(ref[1]));
});
test('v4.5 revolt and escape preserve the required ingredients and healthy root never reuses a toxic portrait stage',()=>{
 const riot=renderToStaticMarkup(createElement(UprisingRiot,{uid:'riot'}));for(const n of [3,4,5,9,12,13,14])assert.match(riot,new RegExp(`data-hidden-actor="${n}"`));
 const escape=renderToStaticMarkup(createElement(UprisingEscape,{uid:'escape'}));for(const n of [4,5,6,9,14])assert.match(escape,new RegExp(`data-hidden-actor="${n}"`));
 const sprout=renderToStaticMarkup(createElement(RootSprout,{uid:'sprout'}));assert.match(sprout,/data-healthy-sprout/);assert.match(sprout,/potato-stage-0/);assert.doesNotMatch(sprout,/potato-stage-[12]|riso-poison/);
 const fries=renderToStaticMarkup(createElement(SpeedrunFries,{uid:'fries'}));assert.match(fries,/0 压力原味薯条金奖/);assert.match(fries,/data-hidden-chef="cry"/);assert.match(fries,/data-golden-fries/);
});
test('v4.5 each hidden drawing is an independent dynamic route and has no eager drawing import',()=>{
 const wrapper=readFileSync('src/story/StorySceneArt.tsx','utf8');
 for(const name of ['UprisingRiot','UprisingEscape','RootRejected','RootSprout','SpeedrunFries'])assert.ok(wrapper.includes(`lazy(()=>import('../art/hidden/${name}'))`));
 assert.doesNotMatch(wrapper,/^import\s.+from ['"].*art\/hidden\//m);
 for(const name of ['UprisingRiot','UprisingEscape','RootRejected','RootSprout','SpeedrunFries','hiddenPrint']){
  const source=readFileSync(`src/art/hidden/${name}.tsx`,'utf8');assert.match(source,/C[\d-]|Q[\d-]/);assert.doesNotMatch(source,/<circle\b|<ellipse\b|<rect\b|#[\da-f]{3,8}\b|Math\.random|feGaussianBlur/);
 }
});
