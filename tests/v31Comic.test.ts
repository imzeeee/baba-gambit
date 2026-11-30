import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {emptyComicStory,readComicStory,reduceComicStory,mergeComicStory,advanceEnding,motivationEcho,DEBT_MOTIVATIONS} from '../src/v3/presentation/comicState';
import {OPENING_COMIC,DEBT_CHOICES} from '../src/v3/presentation/comicData';
import {readCampaignPresentation} from '../src/v3/presentation/campaign';
import CinematicOverlay from '../src/v3/presentation/CinematicOverlay';
import EndingCG from '../src/v3/presentation/EndingCG';
import ComicArt from '../src/v3/presentation/ComicArt';

test('v31 manual comic missing old optional state defaults without inventing debt or signature',()=>{
  for(const value of [undefined,null,{},[],false,{version:4,introStep:7}])assert.deepEqual(readComicStory(value),emptyComicStory());
  assert.deepEqual(readCampaignPresentation(undefined),{version:1,seenIds:[],queue:[]});
});
test('v31 comic reader clamps cursors, rejects unsigned transport and unknown motives',()=>{
  assert.deepEqual(readComicStory({version:1,introStep:6,signed:true,motivation:'invalid',endings:{NORMAL:99,TRUE:-3,SECRET:3}}),{version:1,introStep:4,signed:false,motivation:null,endings:{NORMAL:3,TRUE:0}});
  assert.equal(readComicStory({version:1,introStep:NaN}).introStep,0);
  assert.equal(readComicStory({version:1,introStep:5,signed:true,motivation:'surgery'}).introStep,5);
});
test('v31 comic reads only authored story fields and never touches private data getters',()=>{
  const raw={version:1,introStep:2,get hiddenHands(){throw Error('sealed cards');},get rngSeed(){throw Error('RNG');}};
  assert.equal(readComicStory(raw).introStep,2);assert.equal('hiddenHands' in readComicStory(raw),false);
});
test('v31 opening has four debt panels and three distinct authored motivations',()=>{
  assert.equal(OPENING_COMIC.length,4);assert.deepEqual(OPENING_COMIC.map(p=>p.art),['comic_debt','comic_freeze','comic_alley','comic_envelope']);
  assert.deepEqual(DEBT_CHOICES.map(c=>c.id),[...DEBT_MOTIVATIONS]);
  assert.ok(OPENING_COMIC.every(panel=>panel.line.includes('我')&&panel.line.length<45));
});
test('v31 comic page reveals one extra panel per explicit next action',()=>{
  let state=emptyComicStory();for(let expected=1;expected<=4;expected++){state=reduceComicStory(state,{type:'NEXT'});assert.equal(state.introStep,expected);}
  assert.deepEqual(reduceComicStory(state,{type:'NEXT'}),state);assert.equal(state.signed,false);
});
test('v31 elapsed time is not a comic action and cannot sign the contract',()=>{
  const state=reduceComicStory(emptyComicStory(),{type:'FAST_FORWARD'});assert.equal(state.introStep,4);
  assert.deepEqual(reduceComicStory(state,{type:'SIGN'}),state);assert.deepEqual(reduceComicStory(state,{type:'NEXT'}),state);
});
test('v31 only the contract page can choose a motivation',()=>{
  assert.deepEqual(reduceComicStory(emptyComicStory(),{type:'CHOOSE',motivation:'surgery'}),emptyComicStory());
  const page=reduceComicStory(emptyComicStory(),{type:'FAST_FORWARD'}),chosen=reduceComicStory(page,{type:'CHOOSE',motivation:'vindication'});
  assert.equal(chosen.motivation,'vindication');assert.equal(chosen.introStep,4);assert.equal(chosen.signed,false);
});
test('v31 signature requires a chosen reason and repeated click or hold cannot sign twice',()=>{
  let state=reduceComicStory(emptyComicStory(),{type:'FAST_FORWARD'});state=reduceComicStory(state,{type:'CHOOSE',motivation:'inheritance'});state=reduceComicStory(state,{type:'SIGN'});
  assert.equal(state.introStep,5);assert.equal(state.signed,true);assert.deepEqual(reduceComicStory(state,{type:'SIGN'}),state);
  assert.equal(reduceComicStory(state,{type:'CHOOSE',motivation:'surgery'}).motivation,'inheritance');
});
test('v31 after signing, transport and waking each require another manual next',()=>{
  let state=reduceComicStory(reduceComicStory(reduceComicStory(emptyComicStory(),{type:'FAST_FORWARD'}),{type:'CHOOSE',motivation:'surgery'}),{type:'SIGN'});
  assert.equal(state.introStep,5);state=reduceComicStory(state,{type:'NEXT'});assert.equal(state.introStep,6);state=reduceComicStory(state,{type:'NEXT'});assert.equal(state.introStep,7);
  assert.deepEqual(reduceComicStory(state,{type:'NEXT'}),state);
});
test('v31 skip completes only presentation without fabricating signature or motive',()=>{
  const skipped=reduceComicStory(emptyComicStory(),{type:'SKIP'});assert.equal(skipped.introStep,7);assert.equal(skipped.motivation,null);assert.equal(skipped.signed,false);
  assert.deepEqual(readComicStory(JSON.parse(JSON.stringify(skipped))),skipped);
});
test('v31 fast-forward goes to the contract and never bypasses fingerprint selection',()=>{
  const state=reduceComicStory(emptyComicStory(),{type:'FAST_FORWARD'});assert.equal(state.introStep,4);assert.equal(state.signed,false);assert.equal(state.motivation,null);
  assert.deepEqual(reduceComicStory(state,{type:'FAST_FORWARD'}),state);
});
test('v31 merge refuses a stale callback changing a signed reason or rewinding pages',()=>{
  const signed=readComicStory({version:1,introStep:6,motivation:'surgery',signed:true,endings:{NORMAL:3}});
  const old=readComicStory({version:1,introStep:1,motivation:'inheritance',signed:false,endings:{NORMAL:1,TRUE:2}}),merged=mergeComicStory(signed,old);
  assert.equal(merged.motivation,'surgery');assert.equal(merged.signed,true);assert.equal(merged.introStep,6);assert.deepEqual(merged.endings,{NORMAL:3,TRUE:2});
});
test('v31 each ending advances independently in exactly three manual page turns',()=>{
  for(const kind of ['NORMAL','TRUE','MIRROR_DEFEAT'] as const){let state=emptyComicStory();for(let page=1;page<=3;page++){state=advanceEnding(state,kind);assert.equal(state.endings[kind],page);}assert.deepEqual(advanceEnding(state,kind),state);assert.equal(Object.keys(state.endings).length,1);}
});
test('v31 ending skip is idempotent and preserves the signed motivation',()=>{
  const state=readComicStory({version:1,introStep:7,signed:true,motivation:'vindication'}),next=advanceEnding(state,'TRUE',true);
  assert.equal(next.endings.TRUE,3);assert.equal(next.motivation,'vindication');assert.deepEqual(advanceEnding(next,'TRUE',true),next);
});
test('v31 story and ending cursors round trip through the optional campaign field',()=>{
  const story=readComicStory({version:1,introStep:5,motivation:'surgery',signed:true,endings:{NORMAL:2}}),raw={version:1,seenIds:['old:stamp'],queue:[{id:'run:opening',kind:'INTRO'}],comic:story};
  assert.deepEqual(readCampaignPresentation(JSON.parse(JSON.stringify(raw))),raw);
});
test('v31 motivation echoes are distinct at entry, a high-pressure node and ending',()=>{
  for(const node of ['entry','pressure','ending'] as const){const lines=DEBT_MOTIVATIONS.map(motivation=>motivationEcho({version:1,motivation},node));assert.equal(new Set(lines).size,3);assert.ok(lines.every(line=>line.length>=15&&!line.includes('在《')));}
  assert.ok(motivationEcho(undefined,'ending').length>10);
});
test('v31 manual opening SSR reveals just the first panel and never completes on render',()=>{
  let calls=0;const markup=renderToStaticMarkup(createElement(CinematicOverlay,{event:{id:'intro',kind:'INTRO'},onComplete:()=>calls++,onStoryChange:()=>calls++}));
  assert.ok(markup.includes('data-comic-page="1"'));assert.ok(markup.includes('data-comic-step="0"'));assert.equal((markup.match(/manual-ink-panel revealed/g)??[]).length,1);assert.ok(markup.includes('下一格'));assert.ok(markup.includes('跳过开场漫画'));assert.equal(calls,0);
});
test('v31 unsigned contract offers three choices and a disabled fingerprint',()=>{
  const story=readComicStory({version:1,introStep:4}),markup=renderToStaticMarkup(createElement(CinematicOverlay,{event:{id:'intro',kind:'INTRO'},story,onComplete:()=>{}}));
  for(const choice of DEBT_CHOICES)assert.ok(markup.includes(choice.label));assert.ok(markup.includes('manual-fingerprint')&&markup.includes('disabled=""'));assert.ok(markup.includes('先选定一个参赛理由'));
});
test('v31 restored signed transport recalls the chosen debt without reopening choices',()=>{
  const story=readComicStory({version:1,introStep:5,motivation:'inheritance',signed:true}),markup=renderToStaticMarkup(createElement(CinematicOverlay,{event:{id:'intro',kind:'INTRO'},story,onComplete:()=>{}}));
  assert.ok(markup.includes('父亲留下的门牌'));assert.equal(markup.includes('选择参赛执念'),false);assert.ok(markup.includes('门锁落下'));
});
test('v31 all new opening illustrations are asset-free SVGs and retain local override slots',()=>{
  for(const id of [...OPENING_COMIC.map(p=>p.art),'comic_contract'] as const){const markup=renderToStaticMarkup(createElement(ComicArt,{id,label:'债务记录'}));assert.ok(markup.includes('<svg'));assert.equal(markup.includes('<img'),false);assert.equal(markup.includes('http'),false);}
});
test('v31 ending book uses only final public pieces, survival and authored motivation',()=>{
  const markup=renderToStaticMarkup(createElement(EndingCG,{kind:'NORMAL',facts:{pieces:17,survivors:2},story:readComicStory({version:1,motivation:'surgery'})}));
  assert.ok(markup.includes('结局翻页漫画'));assert.ok(markup.includes('17枚匹斯'));assert.ok(markup.includes('2个编号'));
  const echo=renderToStaticMarkup(createElement(EndingCG,{kind:'TRUE',story:readComicStory({version:1,motivation:'surgery',endings:{TRUE:1}})}));assert.ok(echo.includes('那间等我缴费的病房'));
});
test('v31 ending children stay preserved and unlock after manual reading or skip-story',()=>{
  const button=createElement('button',null,'开启新周目'),unread=renderToStaticMarkup(createElement(EndingCG,{kind:'NORMAL'},button));assert.ok(unread.includes('开启新周目'));assert.ok(unread.includes('presentation-ending-content" hidden=""'));
  for(const props of [{kind:'NORMAL' as const,skipStory:true},{kind:'NORMAL' as const,story:advanceEnding(undefined,'NORMAL',true)}]){const markup=renderToStaticMarkup(createElement(EndingCG,props,button));assert.ok(markup.includes('开启新周目'));assert.equal(markup.includes('presentation-ending-content" hidden=""'),false);assert.equal(markup.includes('结局翻页漫画'),false);}
});
