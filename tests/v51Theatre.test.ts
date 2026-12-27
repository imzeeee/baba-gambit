import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import FateTheatre, {fateFrames} from '../src/narrative/FateTheatre';
import {FatePrint, type Plate} from '../src/narrative/FatePrint';
import {fateNames, type FateReceipt} from '../src/narrative/finale';
import {getFoodPreset} from '../src/story/foodRoster';
import {JUDAS_CANDIDATES} from '../src/narrative/judasRoster';

function ticket(ending:FateReceipt['ending'], extra:Partial<FateReceipt>={}):FateReceipt {
  return {ending, zone:ending==='A'?'Z-06':ending==='B'?'Z-02':'Z-07',emptySeat:false,
    judasId:'lin-mo',topId:ending==='D'?'lin-mo':'human',topPcs:19,seen:false,allies:[],...extra};
}
const print=(receipt:FateReceipt,plate:Plate)=>renderToStaticMarkup(createElement(FatePrint,{receipt,plate}));
const dialogue=(r:FateReceipt)=>fateFrames(r).map(f=>f.caption+f.line).join('');
const cast=(svg:string)=>[...svg.matchAll(/data-cast="([^"]+)"/g)].map(m=>m[1]).sort();

for(const [ending,plates] of [
  ['A',['supper','wipe']], ['B',['swap','grease']],
  ['C',['scales','ditch']], ['D',['ticket','ditch','flower']],
] as const)test('M4 · '+ending+' 尾声逐页印版与回放使用相同回执',()=>{
  const receipt=ticket(ending);
  const sheet=()=>renderToStaticMarkup(createElement(FateTheatre,{receipt,onClose:()=>assert.fail('预览不得写存档')}));
  const opening=sheet();
  assert.ok(opening.includes(fateNames[ending])&&opening.includes(receipt.zone));
  assert.match(opening,/data-fate-next/);
  assert.equal(opening,sheet());
  const frames=fateFrames(receipt);
  assert.deepEqual(frames.map(f=>f.plate),plates);
  for(const frame of frames){
    assert.ok(frame.caption.trim()&&frame.line.trim());
    const svg=print(receipt,frame.plate);
    assert.match(svg,/^<svg .*role="img" aria-label="[^"]+"/);
    assert.ok(svg.includes('data-fate-print="'+frame.plate+'"'));
    assert.doesNotMatch(svg,/NaN|undefined|Infinity|https?:|art\/story\//);
    assert.ok(svg.includes('<pattern')&&svg.includes('<path'));
    // Every scene is drawn directly. Only the cast uses local sprite images.
    for(const [,href] of svg.matchAll(/<image [^>]*href="([^"]+)"/g)){
      assert.match(href,/^\.\/art\/processed\/sprites\/no\d\d_\w+\.png$/);
      assert.ok(existsSync(new URL('../public/'+href,import.meta.url)),href);
    }
  }
});

test('M4 · 端盘与泥坑的空席变体中，连留在旧回执里的名字也不再出镜',()=>{
  const a=ticket('A',{emptySeat:true}),c=ticket('C',{emptySeat:true});
  assert.match(dialogue(a),/金丝蝴蝶结.*骨瓷.*帮厨/);
  assert.match(dialogue(c),/椅子空着.*洗牌/);
  assert.doesNotMatch(dialogue(a)+dialogue(c),/霜降和牛/);
  assert.ok(!cast(print(a,'wipe')).includes('lin-mo'));
  assert.deepEqual(cast(print(c,'ditch')),['human']);
});

test('M4 · 接班只见新旧九号，不复用老领班立绘',()=>{
  const r=ticket('B');
  assert.match(dialogue(r),/条码.*小土豆.*粗.*冷猪油/);
  assert.deepEqual(cast(print(r,'swap')),['human','human']);
  assert.deepEqual(cast(print(r,'grease')),['human']);
});

test('M4 · 误认的菜去磨砂门，不能同时出现在退货筐内',()=>{
  const r=ticket('C',{wrongedId:'xia-zhi',topId:'xia-zhi',allies:['gu-an']});
  assert.match(dialogue(r),/白萝卜.*留晚市.*磨砂门.*土鸡蛋.*霜降和牛/);
  assert.deepEqual(cast(print(r,'ditch')),['gu-an','human','lin-mo']);
  assert.doesNotMatch(dialogue(ticket('C')),/白萝卜|真是我/);
});

test('M4 · 八种在任领班的姓名与现场擦印、最后红签一一相符',()=>{
  for(const id of JUDAS_CANDIDATES){
    const a=ticket('A',{judasId:id}),d=ticket('D',{judasId:id,topId:id});
    const name=getFoodPreset(id)!.name;
    assert.ok(dialogue(a).includes(name));
    assert.deepEqual(cast(print(a,'wipe')),[id]);
    assert.ok(dialogue(d).includes(name+'，19 PCS'));
    assert.deepEqual(cast(print(d,'ticket')),[id]);
    assert.deepEqual(cast(print(d,'ditch')),['human']);
  }
});

for(const allies of [[],['gu-an'],['gu-an','xia-zhi']])test('M4 · D08 门下到小白花保留 '+allies.length+' 个同行者',()=>{
  const r=ticket('D',{allies});
  const basket=print(r,'ditch'),flower=print(r,'flower');
  assert.match(basket,/D08/);
  assert.match(flower,/fate-flower/);
  assert.match(dialogue(r),/报废铃.*土豆苗.*小白花/);
  assert.deepEqual(cast(basket),['human',...allies].sort());
  assert.deepEqual(cast(flower),cast(basket));
  for(const id of allies)assert.ok(dialogue(r).includes(getFoodPreset(id)!.name));
});
