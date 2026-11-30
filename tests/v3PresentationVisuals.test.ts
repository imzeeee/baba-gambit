import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {cinematicPhase,deriveScreenFilters,readCinematicEvent,readPresentationProgress,markPresentationSeen,shouldPlayIntro,INTRO_PANEL_MS,BROADCAST_MS,type CinematicEvent} from '../src/v3/presentation/visualState';
import {INTRO_PANELS,IMAGE_OVERRIDES,ENDING_COPY} from '../src/v3/presentation/visualData';
import CinematicOverlay,{IntroIllustration} from '../src/v3/presentation/CinematicOverlay';
import EndingCG from '../src/v3/presentation/EndingCG';
import ScreenFilters from '../src/v3/presentation/ScreenFilters';

const intro:CinematicEvent={id:'run:intro',kind:'INTRO'};
const broadcast:CinematicEvent={id:'run:day2:main',kind:'BROADCAST',title:'Day 2 / 主赛'};
const elimination:CinematicEvent={id:'run:duel:1',kind:'ELIMINATION',name:'林晚',codename:'01'};

test('presentation old v2/M1/M2/M3 missing fields normalize without replaying an intro',()=>{
  for(const raw of [undefined,null,{},'old',42,{version:1,seenIds:null}])assert.deepEqual(readPresentationProgress(raw),{version:1,seenIds:[]});
  assert.equal(shouldPlayIntro({newSeason:false,eventId:intro.id}),false);
});
test('presentation seen receipts whitelist IDs and discard duplicate or executable values',()=>{
  const old={seenIds:['run:a','run:a','',null,()=>null,'x'.repeat(401),'run:b'],foreign:{secret:'never-copy'}};
  assert.deepEqual(readPresentationProgress(old),{version:1,seenIds:['run:a','run:b']});
  assert.equal('foreign' in readPresentationProgress(old),false);
});
test('presentation intro requires a new story season and a unique event',()=>{
  assert.equal(shouldPlayIntro({newSeason:true,eventId:intro.id}),true);
  assert.equal(shouldPlayIntro({newSeason:true,eventId:intro.id,skipStory:true}),false);
  assert.equal(shouldPlayIntro({newSeason:true,eventId:intro.id,pure:true}),false);
  assert.equal(shouldPlayIntro({newSeason:true,eventId:intro.id,seenIds:[intro.id]}),false);
  assert.equal(shouldPlayIntro({newSeason:true,eventId:''}),false);
});
test('presentation completed or skipped receipts are idempotent and preserve earlier events',()=>{
  const a=markPresentationSeen({seenIds:['old']},intro.id),b=markPresentationSeen(a,intro.id);
  assert.deepEqual(a,{version:1,seenIds:['old',intro.id]});assert.deepEqual(b,a);
  assert.deepEqual(markPresentationSeen(a,''),a);assert.deepEqual(markPresentationSeen(a,'x'.repeat(401)),a);
});
test('presentation archive receipts survive JSON restoration without touching independent old fields',()=>{
  const legacy={archives:['A'],mute:false,puzzle:{rotation:90},rngStep:18};
  const snapshot={...legacy,presentation:markPresentationSeen(undefined,'run:intro')},restored=JSON.parse(JSON.stringify(snapshot));
  assert.deepEqual(restored.archives,legacy.archives);assert.equal(restored.mute,false);assert.equal(restored.rngStep,18);
  assert.deepEqual(readPresentationProgress(restored.presentation),{version:1,seenIds:['run:intro']});
});
test('presentation event reader keeps only authored presentation fields',()=>{
  const raw={id:'duel:end',kind:'ELIMINATION',name:'陆沉',codename:'04',title:'清算',detail:'账户关闭',hiddenCards:[9],infected:true};
  assert.deepEqual(readCinematicEvent(raw),{id:'duel:end',kind:'ELIMINATION',title:'清算',codename:'04',name:'陆沉',detail:'账户关闭'});
  for(const bad of [null,{},[],{id:'ok',kind:'SECRET'},{id:'',kind:'INTRO'}])assert.equal(readCinematicEvent(bad),null);
});
test('presentation event projection never touches unknown hidden getters',()=>{
  const raw={id:'safe',kind:'BROADCAST',title:'已公开主赛',get hiddenCards(){throw Error('hidden cards');},get infection(){throw Error('secret identity');}};
  assert.deepEqual(readCinematicEvent(raw),{id:'safe',kind:'BROADCAST',title:'已公开主赛'});
});
test('presentation five comic panels advance deterministically and complete before two minutes',()=>{
  assert.equal(INTRO_PANELS.length,5);assert.ok(INTRO_PANEL_MS*5<120000);
  for(let panel=0;panel<5;panel++){const frame=cinematicPhase(intro,panel*INTRO_PANEL_MS);assert.equal(frame.phase,'panel');assert.equal(frame.panel,panel);}
  assert.equal(cinematicPhase(intro,INTRO_PANEL_MS*5-1).panel,4);assert.equal(cinematicPhase(intro,INTRO_PANEL_MS*5).phase,'complete');
});
test('presentation malformed or negative time never skips a new scene',()=>{
  for(const time of [-100,NaN,Infinity]){const frame=cinematicPhase(intro,time);assert.equal(frame.phase,'panel');assert.equal(frame.panel,0);}
});
test('presentation broadcast is one second and reduced mode shortens it safely',()=>{
  assert.equal(BROADCAST_MS,1000);assert.equal(cinematicPhase(broadcast,999).phase,'broadcast');assert.equal(cinematicPhase(broadcast,1000).phase,'complete');
  assert.equal(cinematicPhase(broadcast,299,true).phase,'broadcast');assert.equal(cinematicPhase(broadcast,300,true).phase,'complete');
});
test('presentation red elimination order is collar then black then stamp then completion',()=>{
  assert.equal(cinematicPhase(elimination,0).phase,'collar');assert.equal(cinematicPhase(elimination,599).phase,'collar');
  assert.equal(cinematicPhase(elimination,600).phase,'black');assert.equal(cinematicPhase(elimination,1049).phase,'black');
  assert.equal(cinematicPhase(elimination,1050).phase,'stamp');assert.equal(cinematicPhase(elimination,2749).phase,'stamp');assert.equal(cinematicPhase(elimination,2750).phase,'complete');
});
test('presentation reduced elimination retains the order without prolonged flashing or shakes',()=>{
  assert.equal(cinematicPhase(elimination,0,true).phase,'collar');assert.equal(cinematicPhase(elimination,120,true).phase,'black');
  assert.equal(cinematicPhase(elimination,240,true).phase,'stamp');assert.equal(cinematicPhase(elimination,1090,true).phase,'complete');
});
test('presentation filters are absent without a public trigger',()=>{
  assert.deepEqual(deriveScreenFilters({}),{grain:false,vignette:false,glitch:false,shake:false,reduced:false});
});
test('presentation each of three filters responds to its own public boundary',()=>{
  assert.equal(deriveScreenFilters({archive:true}).grain,true);assert.equal(deriveScreenFilters({opening:true}).grain,true);
  assert.equal(deriveScreenFilters({danger:true}).vignette,true);assert.equal(deriveScreenFilters({override:true}).glitch,true);
  const shock=deriveScreenFilters({shock:true});assert.equal(shock.glitch,true);assert.equal(shock.shake,true);
  assert.equal(deriveScreenFilters({archive:true}).vignette,false);assert.equal(deriveScreenFilters({danger:true}).grain,false);
});
test('presentation reduced motion disables shake without losing contextual filters',()=>{
  assert.deepEqual(deriveScreenFilters({archive:true,danger:true,override:true,shock:true,reducedMotion:true}),{grain:true,vignette:true,glitch:true,shake:false,reduced:true});
});
test('presentation filters do not read private cards, current votes or psychological numbers',()=>{
  const view={danger:true,get cards(){throw Error('cards');},get psyche(){throw Error('hidden psychology');},get votes(){throw Error('anonymous vote');}};
  assert.equal(deriveScreenFilters(view).vignette,true);assert.doesNotThrow(()=>renderToStaticMarkup(ScreenFilters(view)));
});
test('presentation all five art panels render inline SVG with no remote bitmap dependency',()=>{
  assert.deepEqual(IMAGE_OVERRIDES,{});
  for(const panel of INTRO_PANELS){const html=renderToStaticMarkup(createElement(IntroIllustration,{id:panel.id}));assert.ok(html.includes('<svg'));assert.ok(html.includes('viewBox="0 0 480 240"'));assert.equal(html.includes('<img'),false);assert.equal(html.includes('http'),false);}
});
test('presentation comic overlay has accessible next, fast-forward and skip controls',()=>{
  let calls=0;const html=renderToStaticMarkup(createElement(CinematicOverlay,{event:intro,onComplete:()=>calls++}));
  assert.ok(html.includes('role="dialog"'));assert.ok(html.includes('下一格'));assert.ok(html.includes('快进至末格'));assert.ok(html.includes('跳过开场漫画'));assert.equal(calls,0);
});
test('presentation broadcast and elimination SSR are side-effect free before a browser gesture',()=>{
  let called=0;for(const event of [broadcast,elimination]){const html=renderToStaticMarkup(createElement(CinematicOverlay,{event,onComplete:()=>called++,onCue:()=>called++}));assert.ok(html.includes('data-cinematic-kind'));assert.ok(html.includes('跳过演出'));}
  assert.equal(called,0);
});
test('presentation normal ending has background/midground/foreground and no true-ending spoiler',()=>{
  const html=renderToStaticMarkup(createElement(EndingCG,{kind:'NORMAL'}));
  for(const layer of ['background','midground','foreground'])assert.ok(html.includes(`data-layer="${layer}"`));
  assert.ok(html.includes(ENDING_COPY.NORMAL.monologue));assert.equal(html.includes(ENDING_COPY.TRUE.monologue),false);assert.equal(html.includes('<img'),false);
});
test('presentation true and failed-override endings render their own layers and text',()=>{
  for(const kind of ['TRUE','MIRROR_DEFEAT'] as const){const html=renderToStaticMarkup(createElement(EndingCG,{kind,reducedMotion:true}));assert.ok(html.includes(`data-ending-cg="${kind}"`));assert.ok(html.includes('presentation-reduced'));assert.ok(html.includes(ENDING_COPY[kind].monologue));assert.equal(html.includes('<img'),false);}
});
test('presentation ending container preserves existing result controls and reports as children',()=>{
  const html=renderToStaticMarkup(createElement(EndingCG,{kind:'NORMAL'},createElement('button',null,'开启新周目')));
  assert.ok(html.includes('presentation-ending-content'));assert.ok(html.includes('开启新周目'));
});
test('presentation screen overlays are noninteractive and expose only requested filter layers',()=>{
  const html=renderToStaticMarkup(createElement(ScreenFilters,{archive:true,danger:true,shock:true,reducedMotion:true}));
  assert.ok(html.includes('aria-hidden="true"'));for(const name of ['desperation_vignette','memory_grain','broadcast_glitch'])assert.ok(html.includes(`data-filter="${name}"`));
  assert.equal(html.includes('presentation-shock'),false);
});
