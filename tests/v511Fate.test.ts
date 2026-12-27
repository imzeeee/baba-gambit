import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup as html} from 'react-dom/server';
import {createSeasonConfig} from '../src/v2/types';
import {createConfiguredSeason} from '../src/season/engine';
import type {SeasonState} from '../src/types/season';
import {startColdroom} from '../src/story/campaign';
import {FOOD_NPC_PRESETS} from '../src/story/foodRoster';
import {observeColdroom,readColdroomLibrary} from '../src/story/library';
import {chooseEve,readFateReceipt,settleFate,type FateReceipt} from '../src/narrative/finale';
import {FateCopy,fateFrames} from '../src/narrative/FateTheatre';
import LastEve from '../src/narrative/LastEve';
import {mudLine} from '../src/narrative/mudLines';

const start=()=>startColdroom(createConfiguredSeason('nine',createSeasonConfig('grand_5d','pro',516)));
const copy=(r:FateReceipt)=>fateFrames(r).map(frame=>html(createElement(FateCopy,{frame})));
function podium(s:SeasonState,first=true){
  const before:SeasonState={...s,phase:'DEATH_MATCH',finalStage:'FINAL',day:5};
  return settleFate(before,{...before,phase:'SEASON_END',championId:'human'},first);
}

test('5.1.1 · 旧签只压在首次零破口端盘的最后一页，随结局回执保存',()=>{
  const s=start(),end=podium(s);
  assert.equal(end.fate?.blindSlip,true);
  const library=readColdroomLibrary(JSON.parse(JSON.stringify(observeColdroom(readColdroomLibrary(null),end))));
  const [first,last]=copy(library.fates!.A!);
  assert.doesNotMatch(first,/data-blind-slip/);
  assert.match(last,/data-blind-slip/);
  assert.match(last.replace(/<[^>]*>/g,''),/盘底压着半张卷边旧签：08 席入库清单 · 实到 09 号——八个位子的冷库，为什么你叫九号？/);
  assert.equal(podium(s,false).fate?.blindSlip,undefined);
  assert.equal(podium({...s,lastNight:{known:['price']}}).fate?.blindSlip,undefined);
  assert.equal(podium({...s,mystery:{...s.mystery!,revisited:['egg_rule_poster']}}).fate?.blindSlip,undefined);
  const old=readFateReceipt({...end.fate,blindSlip:undefined})!;
  assert.doesNotMatch(copy(old).join(''),/data-blind-slip/);
  assert.equal(readFateReceipt({...end.fate,ending:'C',zone:'Z-07'})?.blindSlip,undefined);
});

test('5.1.1 · 风口纸条同步我的铅笔画，勾选、改选、取消分泥对应即时反应',()=>{
  const s=start(),[a,b,c]=s.players.filter(p=>!p.isHuman).map(p=>p.id);
  for(const id of [a,b])s.relationships[id].human.trust=70;
  const night:SeasonState={...s,phase:'NIGHT_SHIFT',day:4,
    judas:{...s.judas!,marks:{[a]:'exclude',[b]:'suspect',[c]:'lock'}},
    mystery:{...s.mystery!,confidants:[a,b],sprout:'timely'}};
  const page=(season:SeasonState)=>html(createElement(LastEve,{season,onAction:()=>{},onBack:()=>{}}));
  const before=page(night);
  for(const [id,mark] of Object.entries(night.judas!.marks!)){
    assert.ok(before.includes('data-pencil-actor="'+id+'" data-pencil-mark="'+mark+'"'));
  }
  assert.doesNotMatch(before,/data-mud-line|已指认/);
  const first=chooseEve(night,{type:'ally',id:a});
  const both=chooseEve(first,{type:'ally',id:b});
  assert.ok(page(first).includes(mudLine(a,'share')!.text));
  assert.ok(page(both).includes(mudLine(b,'share')!.text));
  assert.ok(page(chooseEve(both,{type:'ally',id:b})).includes(mudLine(a,'share')!.text));
  assert.doesNotMatch(page(chooseEve(first,{type:'ally',id:a})),/data-mud-line/);
  assert.equal(both.judas?.accusedId,undefined);
});

const d:FateReceipt={ending:'D',topPcs:15,topId:'lin-mo',judasId:'lin-mo',emptySeat:false,
  zone:'Z-07',seen:true,allies:[]};

test('5.1.1 · 四条尾声及误送、空席分支统一直角引号，独逃不借用同伴的台词',()=>{
  const endings:FateReceipt[]=[{...d,ending:'A',zone:'Z-06'},{...d,ending:'B',zone:'Z-02'},
    {...d,ending:'C',wrongedId:'xia-zhi',topId:'xia-zhi'},{...d,ending:'C',emptySeat:true},d];
  for(const r of endings)assert.doesNotMatch(copy(r).join(''),/[“”]|data-ditch-line/);
  assert.match(copy(d)[0],/「霜降和牛，15 PCS。头一名，留晚市。」/);
});

test('5.1.1 · 双人同逃按回执顺序互呛，档案重播不串席',()=>{
  const pages=copy({...d,allies:['red-lobster','soft-tofu']});
  assert.doesNotMatch(pages.slice(0,-1).join(''),/data-ditch-line/);
  assert.match(pages.at(-1)!,/澳洲龙虾.*咳咳，今天这事谁也不准往海鲜区传！.*嫩豆腐.*嘻嘻，灰头土脸的，看着倒像块臭豆腐啦。/);
});

test('5.1.1 · 十六位食材分泥与滚泥坑各有一句，三十二句互不重复',()=>{
  const lines=new Set<string>();
  for(const {id,name} of FOOD_NPC_PRESETS){
    const share=mudLine(id,'share')!,ditch=mudLine(id,'ditch')!;
    assert.equal(share.name,name);
    assert.equal(ditch.name,name);
    assert.ok(share.text.trim()&&ditch.text.trim());
    const leader=id==='lin-mo'?'su-wan':'lin-mo';
    const page=copy({...d,allies:[id],judasId:leader,topId:leader}).at(-1)!;
    assert.ok(page.includes(ditch.text)&&!page.includes(share.text));
    lines.add(share.text);lines.add(ditch.text);
  }
  assert.equal(lines.size,32);
  assert.equal(mudLine('human','share'),undefined);
});
