import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ColdroomJournal,{coldroomSecretDate} from '../src/coldroom/ColdroomJournal';
import SecretCard,{SecretCardContents,SecretIcon} from '../src/coldroom/SecretCard';
import {BACKGROUND_IDS} from '../src/v32/backgrounds';
import {COLDROOM_SECRETS,SECRET_ROOM_NAMES,resolveColdroomSecret,type SecretStage} from '../src/coldroom/coldroomSecrets';
import {emptyColdroomSecrets,readColdroomSecrets,useSecretStore} from '../src/coldroom/secretStore';
import ColdroomArchive from '../src/story/ColdroomArchive';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useColdroomLibrary} from '../src/story/library';

function renderJournal(stage:SecretStage=0,data=emptyColdroomSecrets(),preview=false){
  return renderToStaticMarkup(createElement(ColdroomJournal,{context:{stage},data,preview}));
}

test('an empty journal presents twelve masked entries with five room filters and no secret titles or bodies',()=>{
  const html=renderJournal();
  assert.match(html,/data-coldroom-journal/);assert.match(html,/data-secret-count="true">0 \/ 12/);
  assert.equal((html.match(/data-journal-secret=/g)??[]).length,12);
  assert.equal((html.match(/data-discovered="false"/g)??[]).length,12);
  assert.equal((html.match(/data-secret-icon="unknown"/g)??[]).length,12);
  assert.equal((html.match(/ disabled=""/g)??[]).length,12);
  assert.equal((html.match(/aria-pressed=/g)??[]).length,6);
  for(const name of Object.values(SECRET_ROOM_NAMES))assert.ok(html.includes(name));
  for(const secret of COLDROOM_SECRETS){
    assert.ok(html.includes(secret.hint),secret.id);assert.ok(!html.includes(secret.title),secret.id);
    if(secret.body)assert.ok(!html.includes(secret.body),secret.id);
  }
  assert.doesNotMatch(html,/绿斑与新芽|活不到最后|白手套|机械夹|质检警告|龙葵素/);
});

test('undiscovered journal content stays identically masked at all three stages',()=>{
  assert.equal(renderJournal(0),renderJournal(1));assert.equal(renderJournal(1),renderJournal(2));
});

test('known entries show only their own title and date while the eleven unknown objects stay sealed',()=>{
  const data=readColdroomSecrets({discoveredColdroomSecrets:['egg_damp_soil'],discoveredAt:{egg_damp_soil:Date.UTC(2026,11,14)}}),html=renderJournal(0,data);
  assert.match(html,/data-secret-count="true">1 \/ 12/);assert.match(html,/箱底半撮湿泥/);assert.match(html,/2026/);
  assert.equal((html.match(/data-discovered="true"/g)??[]).length,1);
  assert.equal((html.match(/data-secret-icon="unknown"/g)??[]).length,11);
  assert.equal((html.match(/ disabled=""/g)??[]).length,11);
  for(const secret of COLDROOM_SECRETS){if(secret.id!=='egg_damp_soil')assert.ok(!html.includes(secret.title));}
  assert.ok(!html.includes(resolveColdroomSecret('egg_damp_soil',{stage:0})!.body));
  assert.doesNotMatch(html,/role="dialog"/);
});

test('permanent discoveries remain readable after returning to an earlier season stage',()=>{
  const data=readColdroomSecrets({discoveredColdroomSecrets:['egg_claw_shadow','egg_sprout_memo']}),html=renderJournal(0,data);
  assert.match(html,/data-secret-count="true">2 \/ 12/);assert.match(html,/磨砂玻璃上的白手套影/);assert.match(html,/被丢弃的质检警告条/);
  assert.equal((html.match(/data-discovered="true"/g)??[]).length,2);
  assert.doesNotMatch(html,/绿斑与新芽|土豆活不到最后/);
  assert.equal((html.match(/已留存/g)??[]).length,2);
});

test('a completed collection shows twelve real icons and no disabled or placeholder entries',()=>{
  const html=renderJournal(2,readColdroomSecrets({discoveredColdroomSecrets:COLDROOM_SECRETS.map(secret=>secret.id)}));
  assert.match(html,/data-secret-count="true">12 \/ 12/);assert.equal((html.match(/data-discovered="true"/g)??[]).length,12);
  assert.doesNotMatch(html,/data-secret-icon="unknown"|disabled=""|待拾遗/);
  for(const secret of COLDROOM_SECRETS)assert.ok(html.includes(secret.title));
});

test('journal normalizes injected legacy data and duplicate progress before counting or showing titles',()=>{
  const old={version:1 as const,discoveredColdroomSecrets:['egg_market_scale','egg_market_scale','unannounced-secret'],discoveredAt:{egg_market_scale:NaN}};
  const before=JSON.stringify(old),html=renderJournal(0,old);
  assert.equal(JSON.stringify(old),before);assert.match(html,/data-secret-count="true">1 \/ 12/);assert.match(html,/偏心菜场老秤/);assert.match(html,/已留存/);
  assert.doesNotMatch(html,/unannounced-secret/);
  assert.match(renderJournal(0,readColdroomSecrets({nodes:['final_eve'],roster:{human:42}})),/data-secret-count="true">0 \/ 12/);
});

test('all journal preview renders are isolated from the live collection and season stores',()=>{
  const before=useSecretStore.getState().data,seasonBefore=useSeasonStore.getState().season,libraryBefore=useColdroomLibrary.getState().data;
  const full=readColdroomSecrets({discoveredColdroomSecrets:COLDROOM_SECRETS.map(secret=>secret.id),discoveredAt:{egg_sprout_memo:123}});
  for(const stage of [0,1,2] as const){
    const html=renderJournal(stage,full,true);assert.match(html,/data-secret-preview="true"/);
    assert.match(html,/data-secret-count="true">12 \/ 12/);
  }
  const empty=renderToStaticMarkup(createElement(ColdroomJournal,{preview:true,context:{stage:2}}));
  assert.match(empty,/data-secret-count="true">0 \/ 12/);
  assert.strictEqual(useSecretStore.getState().data,before);assert.strictEqual(useSeasonStore.getState().season,seasonBefore);assert.strictEqual(useColdroomLibrary.getState().data,libraryBefore);
});

test('server-rendering secret cards never touches progress or opens a browser portal',()=>{
  const before=useSecretStore.getState().data;
  for(const secret of COLDROOM_SECRETS)for(const preview of [false,true]){
    const html=renderToStaticMarkup(createElement(SecretCard,{secretId:secret.id,context:{stage:2},preview,onClose:()=>assert.fail('SSR must not close or discover')}));
    assert.equal(html,'');
  }
  assert.strictEqual(useSecretStore.getState().data,before);
});

test('the mirror artwork updates all three potato stages and all three quality marks without collection',()=>{
  const before=useSecretStore.getState().data,marks=['mud','price','bruise'];
  for(const stage of [0,1,2] as const)for(const [index,qualityId] of BACKGROUND_IDS.entries()){
    const context={stage,qualityId},secret=resolveColdroomSecret('egg_box_mirror',context)!;
    const html=renderToStaticMarkup(createElement(SecretCardContents,{secret,context}));
    assert.ok(html.includes(`data-secret-mirror="${stage}"`));assert.ok(html.includes(`data-potato-stage="${stage}"`));
    assert.ok(html.includes(`data-quality-mark="${marks[index]}"`));
    for(const other of [0,1,2].filter(value=>value!==stage))assert.ok(!html.includes(`data-potato-stage="${other}"`));
  }
  assert.strictEqual(useSecretStore.getState().data,before);
});

test('the photo wall draws only provided eliminated food portraits, stamps and their public quotes',()=>{
  const context={stage:0 as const,eliminated:[{id:'lin-mo',name:'霜降和牛',quote:'已公开的告别'},{id:'soft-tofu',name:'嫩豆腐'}]};
  const secret=resolveColdroomSecret('egg_photo_wall',context)!;
  const html=renderToStaticMarkup(createElement(SecretCardContents,{secret,context}));
  assert.equal((html.match(/data-secret-photo=/g)??[]).length,2);assert.equal((html.match(/data-elimination-stamp="OUT"/g)??[]).length,2);
  assert.match(html,/data-food-number="01"/);assert.match(html,/data-food-number="14"/);assert.match(html,/已公开的告别/);
  assert.doesNotMatch(html,/data-food-number="09"|data-food-number="03"/);
  const empty=renderToStaticMarkup(createElement(SecretCardContents,{secret:resolveColdroomSecret('egg_photo_wall',{stage:0})!,context:{stage:0}}));
  assert.doesNotMatch(empty,/data-secret-photo=|data-food-number=/);assert.match(empty,/今日冷库尚未开张，大家都很体面/);
});

test('locked illustrated plates conceal each object behind the same question mark drawing',()=>{
  const silhouettes=COLDROOM_SECRETS.map(secret=>renderToStaticMarkup(createElement(SecretIcon,{icon:secret.icon,locked:true})));
  assert.equal(new Set(silhouettes).size,1);
  const illustrations=COLDROOM_SECRETS.map(secret=>renderToStaticMarkup(createElement(SecretIcon,{icon:secret.icon})));
  assert.equal(new Set(illustrations).size,12);
  for(const html of [...silhouettes,...illustrations])assert.match(html,/aria-hidden="true"/);
});

test('the existing coldroom archive contains a compact journal entry inside its own four-tab navigation',()=>{
  const before=useSecretStore.getState().data;
  const html=renderToStaticMarkup(createElement(ColdroomArchive,{onReplay:()=>assert.fail('SSR must not replay')}));
  assert.match(html,/data-coldroom-journal-entry/);assert.match(html,/冷库见闻录 <span>0\/12<\/span>/);
  assert.equal((html.match(/role="tablist"/g)??[]).length,1);assert.equal((html.match(/role="tab"/g)??[]).length,4);
  assert.match(html,/冷库剧情档案/);assert.match(html,/冷库食材名录/);assert.match(html,/冷库冤家实录/);
  assert.equal((html.match(/data-ending-slot=/g)??[]).length,5);
  assert.strictEqual(useSecretStore.getState().data,before);
});

test('journal date fallback handles legacy missing dates and malformed numeric timestamps',()=>{
  for(const time of [undefined,NaN,Infinity,-1,Number.MAX_VALUE])assert.equal(coldroomSecretDate(time),'已留存');
  assert.match(coldroomSecretDate(Date.UTC(2026,11,14)),/2026/);
});
