import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MysteryPaper, type MysteryPaperProps} from '../src/coldroom/MysteryPapers';
import {FOOD_NPC_PRESETS, FOOD_PROTAGONIST} from '../src/story/foodRoster';

function draw(kind:MysteryPaperProps['kind'], options:Partial<MysteryPaperProps>={}) {
  const art=renderToStaticMarkup(createElement(MysteryPaper, {
    kind, wiped:false, canWipe:false, flipped:false, onFlip:assert.fail, onWipe:assert.fail, pcs:14, ...options,
  }));
  assert.ok(art.startsWith('<svg'));
  assert.ok(art.includes(`data-paper="${kind}"`));
  assert.doesNotMatch(art,/SOL-12|特级溢价回执|估值榜首|系统提示|undefined|NaN/);
  return art;
}

test('M2 · the extra character does not exist in the notification until the grease is removed',()=>{
  const first=draw('poster');
  assert.doesNotMatch(first,/粗|冷猪油/);
  assert.match(first,/aria-disabled="true"/);
  const can=draw('poster',{canWipe:true});
  assert.match(can,/data-wipe/);
  assert.match(can,/aria-disabled="false"/);
  assert.doesNotMatch(can,/粗/);
  const after=draw('poster',{wiped:true});
  assert.match(after,/>粗</);
  assert.doesNotMatch(after,/data-wipe/);
});

test('M2 · the scale prints the current wallet, not a fixed threshold',()=>{
  for(const pcs of [0,4,6,10,23]) {
    const art=draw('scale',{pcs});
    assert.ok(art.includes('NO.09') && art.includes(pcs+' PCS') && art.includes('留晚市'));
  }
});

test('M2 · the torn order uses the supplied seat and the aside only when it is known',()=>{
  const shock='领班怎么混进配菜筐了';
  for(const number of ['01','NO.01','1']) {
    const art=draw('menu',{dish:{number,name:'霜降和牛'}});
    assert.ok(art.includes('NO.01')&&art.includes('霜降和牛')&&art.includes('PCS'));
    assert.ok(!art.includes(shock));
  }
  assert.ok(draw('menu',{dish:{number:'08',name:'冰鲜秋刀鱼',shock}}).includes(shock));
});

test('M2 · only the reverse of the corrugated mat exposes the chalk instruction',()=>{
  const front=draw('cardboard');
  assert.match(front,/data-flip/);
  assert.doesNotMatch(front,/别洗泥|D08/);
  const back=draw('cardboard',{flipped:true});
  assert.match(back,/别洗泥/);
  assert.match(back,/D08/);
  assert.match(back,/data-flip/);
});

test('M2.1 · the number and weight stay machine-printed, the red circle and note share one crayon',()=>{
  const ticket=draw('scale',{pcs:10});
  assert.match(ticket,/class="case-print"[^]*?>鲜货过秤<[^]*?>NO.09<[^]*?>10 PCS</);
  const mark=ticket.slice(ticket.indexOf('data-hand="crayon"'),ticket.indexOf('shape-rendering="crispEdges"'));
  assert.match(mark,/aria-label="留晚市"/);
  assert.ok((mark.match(/<path /g)??[]).length>=10);
  assert.doesNotMatch(mark,/<text/);
  assert.match(ticket,/feTurbulence/);
});

test('M2.1 · every order keeps the printed slip, with four stable handwritten fields including the optional aside',()=>{
  const cast=[FOOD_PROTAGONIST,...FOOD_NPC_PRESETS];
  assert.equal(cast.length,17);
  for(const {name,number} of cast){
    const shock='领班怎么混进配菜筐了？';
    const order=draw('menu',{dish:{name,number,shock}});
    assert.match(order,/class="case-print"[^]*?>点 菜 单<[^]*?>桌号<[^]*?>经手</);
    const lines=[...order.matchAll(/<text data-hand="carbon"[^>]+>([^<]+)<\/text>/g)];
    assert.deepEqual(lines.map(m=>m[1]),['NO.'+number,name,'PCS',shock]);
    for(const [tag,copy] of lines){
      const angles=tag.match(/ rotate="([^"]+)"/)![1].split(' ').map(Number);
      const offsets=tag.match(/ dy="([^"]+)"/)![1].split(' ').map(Number);
      assert.equal(angles.length,copy.length);
      assert.equal(offsets.length,copy.length);
      assert.ok(new Set(angles).size>1&&angles.every(a=>Math.abs(a)<=2.5));
      let baseline=0;
      for(const delta of offsets)assert.ok(Math.abs(baseline+=delta)<=1.5);
    }
    assert.equal(order,draw('menu',{dish:{name,number,shock}}));
  }
});

test('M2.1 · pencil stays under the posted notice and dry chalk stays on the back of the mat',()=>{
  const notice=draw('poster'),back=draw('cardboard',{flipped:true});
  assert.match(notice,/class="case-print"[^]*?>入库须知</);
  assert.equal(notice.match(/data-hand="pencil"/g)?.length,2);
  assert.match(notice,/别信，前辈走那天，[^]*?门里飘的是炖汤味。/);
  assert.equal(back.match(/data-hand="chalk"/g)?.length,3);
  assert.match(back,/feTurbulence[^]*?东 D08[^]*?别洗泥！变绿发苦了他们嫌磕碜，[^]*?会连筐倒门口！/);
});

test('M2.1 · two small local WOFF2 faces, no network or system script font',()=>{
  const css=readFileSync(new URL('../src/coldroom/mysteryPapers.css',import.meta.url),'utf8');
  assert.doesNotMatch(css,/https?:|KaiTi|Kaiti SC|FangSong/i);
  for(const name of ['carbon','chalk']){
    const path='fonts/coldroom-'+name+'.woff2';
    assert.ok(css.includes('/'+path));
    const file=readFileSync(new URL('../public/'+path,import.meta.url));
    assert.equal(file.toString('ascii',0,4),'wOF2');
    assert.equal(file.readUInt32BE(8),file.length);
    assert.ok(file.length>0&&file.length<50000);
  }
});
