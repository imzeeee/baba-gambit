import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {startColdroom} from '../src/story/campaign';
import {COLDROOM_LIBRARY_KEY,observeColdroom,readColdroomLibrary,useColdroomLibrary,type ColdroomLibrary} from '../src/story/library';
import {archiveProgress,INGREDIENTS} from '../src/v50/archiveData';
import {FateStamps,IngredientSeal,ProvenNotes,REVERSE_NOTES} from '../src/v50/FateFolio';
import {fateNames,type FateReceipt} from '../src/narrative/finale';
import type {SeasonState} from '../src/types/season';

const season=()=>startColdroom(createConfiguredSeason('file',createSeasonConfig('grand_5d','pro',515)));
const empty=()=>readColdroomLibrary(null);
const saved=(data:ColdroomLibrary)=>readColdroomLibrary(JSON.parse(JSON.stringify(data)));
const dock=(library:ColdroomLibrary)=>archiveProgress({library,chefUnlocked:true,trueEnding:false}).cards.Z07_dock;
function finish(ending:FateReceipt['ending']):SeasonState{
  const s=season(),judasId=s.judas!.judasId!;
  const allies=s.players.filter(p=>!p.isHuman&&p.id!==judasId).slice(0,2).map(p=>p.id);
  const fate:FateReceipt={ending,zone:ending==='A'?'Z-06':ending==='B'?'Z-02':'Z-07',
    judasId,topId:ending==='D'?judasId:'human',topPcs:13,emptySeat:false,seen:true,allies:ending==='D'?allies:[]};
  return {...s,runInstanceId:'archive-'+ending,phase:'SEASON_END',fate};
}

test('M4 · 旧档不给新印，非法席位、错套印章与伪造 D08 回执不解封',()=>{
  const old=readColdroomLibrary({breaches:['coarse','price','elder'],nodes:['victory']});
  assert.equal(dock(old).action,'finale');
  assert.equal(old.fates,undefined);
  assert.deepEqual(saved(old),old);
  const malformed=readColdroomLibrary({secretBacks:['human','human','stranger'],breaches:['swap','x'],
    fates:{A:finish('C').fate,B:null,C:{},D:{...finish('D').fate,topId:'human'}}});
  assert.deepEqual(malformed.secretBacks,['human']);
  assert.deepEqual(malformed.breaches,['swap']);
  assert.equal(malformed.fates,undefined);
  assert.equal(dock(malformed).action,'sealed');
});

test('M4 · 只有已证实的四处破口永久留档，跳关、纯玩与调试不留背签或回执',()=>{
  const s=finish('D');
  const proof:SeasonState={...s,mystery:{...s.mystery!,keys:['KEY_PRICE','KEY_SOL12'],elderConfessed:true,
    revisited:['egg_rule_poster','egg_torn_menu','egg_damp_soil','egg_box_mirror']}};
  for(const unrecorded of [{...proof,developerSkipMain:true},{...proof,developerOverridePreview:true},
    {...proof,config:{...proof.config!,playMode:'pure' as const}}]){
    const data=observeColdroom(empty(),unrecorded);
    assert.ok(!data.fates&&!data.breaches&&!data.secretBacks);
  }
  const locked=renderToStaticMarkup(createElement(ProvenNotes,{library:empty()}));
  assert.doesNotMatch(locked,/前代犹大|09 号顶包案|免粗烹|PCS 份数/);
  const library=saved(observeColdroom(observeColdroom(empty(),proof),season()));
  assert.deepEqual(library.breaches,['coarse','price','elder','swap']);
  assert.match(renderToStaticMarkup(createElement(ProvenNotes,{library})),/09 号顶包案/);
});

test('M4 · 每位食材都有不同的背签，只对出示证物的对象开放，不提前泄露领班',()=>{
  assert.deepEqual(Object.keys(REVERSE_NOTES).sort(),INGREDIENTS.map(f=>f.id).sort());
  assert.equal(new Set(Object.values(REVERSE_NOTES).map(([,note])=>note)).size,17);
  const s=season(),id=s.judas!.judasId!,other=s.players.find(p=>!p.isHuman&&p.id!==id)!;
  const registered=observeColdroom(empty(),s);
  assert.equal(registered.secretBacks,undefined);
  const library=observeColdroom(registered,{...s,mystery:{...s.mystery!,shownTo:[other.id]}});
  assert.deepEqual(library.secretBacks,[other.id]);
  for(const food of INGREDIENTS){
    const html=renderToStaticMarkup(createElement(IngredientSeal,{food,library}));
    assert.equal(html.includes('disabled=""'),food.id!==other.id);
    assert.ok(!html.includes(REVERSE_NOTES[food.id]![1]));
  }
  const after=saved(observeColdroom(library,{...s,phase:'SEASON_END'}));
  assert.ok(after.secretBacks?.includes(id));
  assert.equal(after.fates,undefined);
});

test('M4 · A/B/C/D 分开保存，C 只到卸货区，D 永久签发通行证并解开同逃背签',()=>{
  const stamps=(library:ColdroomLibrary)=>renderToStaticMarkup(createElement(FateStamps,{library,open:()=>assert.fail()}));
  for(const title of Object.values(fateNames))assert.ok(!stamps(empty()).includes(title));
  let library=empty();
  for(const key of ['A','B','C','D'] as const){
    const end=finish(key);
    library=saved(observeColdroom(library,end));
    assert.equal(dock(library).action,key==='D'?'finale':'sealed');
    assert.equal(library.fates?.[key]?.topId,end.fate!.topId);
    if(key==='D')for(const id of [...end.fate!.allies,'human'])assert.ok(library.secretBacks?.includes(id));
  }
  for(const title of Object.values(fateNames))assert.ok(stamps(library).includes(title));
  assert.equal(dock(saved(observeColdroom(library,finish('C')))).action,'finale');
  assert.deepEqual(saved(library),library);
});

test('M4 · 冷库永久档案落盘后可单独还原，不借用手动槽或当局座次，清档一并移除',()=>{
  const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const before=useColdroomLibrary.getState().data;
  const bank=new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(k:string,v:string)=>bank.set(k,v),removeItem:(k:string)=>bank.delete(k)}});
  try{
    useColdroomLibrary.setState({data:empty()});
    const s=finish('D');
    useColdroomLibrary.getState().observe(s);
    const data=readColdroomLibrary(JSON.parse(bank.get(COLDROOM_LIBRARY_KEY)!));
    assert.deepEqual([...bank.keys()],[COLDROOM_LIBRARY_KEY]);
    assert.deepEqual(data.fates?.D?.allies,s.fate?.allies);
    assert.ok(data.secretBacks?.includes('human'));
    useColdroomLibrary.getState().reset();
    assert.equal(bank.size,0);
    assert.deepEqual(useColdroomLibrary.getState().data,empty());
  }finally{
    useColdroomLibrary.setState({data:before});
    if(storage)Object.defineProperty(globalThis,'localStorage',storage);
    else Reflect.deleteProperty(globalThis,'localStorage');
  }
});
