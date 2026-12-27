import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/v40/bootstrap';
import {readMystery,syncMystery} from '../src/narrative/coldroomMystery';
import {mysterySocial} from '../src/narrative/mysterySocial';
import {createConfiguredSeason} from '../src/season/engine';
import {ensureM2} from '../src/m2/engine';
import {startColdroom} from '../src/story/campaign';
import {createSeasonConfig} from '../src/v2/types';
import {useColdroomLibrary, readColdroomLibrary} from '../src/story/library';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {chooseEve} from '../src/narrative/finale';
import type {SeasonState} from '../src/types/season';

function giftTable():SeasonState {
  const s=ensureM2(startColdroom(createConfiguredSeason('gift',createSeasonConfig('grand_5d','pro',515))));
  return {...s,actionPoints:3,mystery:readMystery({keys:['KEY_PRICE']}),
    players:s.players.map(p=>p.isHuman?{...p,pieces:[1,2,3,4].map(i=>({
      id:'market-'+i,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const
    }))}:p)};
}

test('今日受赠只认实际交割，兼容旧存档、夜间补赠与跨日重开',()=>{
  const s=giftTable();
  const [a,b,c]=s.players.filter(p=>!p.isHuman).map(p=>p.id);
  const meet=(state:SeasonState,id:string)=>({...state,m2:{...state.m2!,currentRoomId:state.m2!.locations[id]}});
  const before=meet(s,a);
  assert.equal(mysterySocial(before,a,{kind:'gift',amount:7}),before);
  assert.equal(before.mystery?.giftedToday,undefined);
  const first=mysterySocial(before,a,{kind:'gift',amount:2});
  assert.equal(mysterySocial(first,a,'gift'),first);
  const second=mysterySocial(meet(first,b),b,'gift');
  const restored=syncMystery(undefined,JSON.parse(JSON.stringify(second)));
  assert.deepEqual(restored.mystery?.giftedToday,{day:s.day,ids:[a,b]});
  assert.equal(restored.players.find(p=>p.isHuman)?.pieces.length,1);
  assert.equal(restored.actionPoints,1);
  const old=readMystery({...second.mystery,giftedToday:undefined});
  assert.deepEqual(old.giftedTo,[a,b]);
  assert.equal(old.giftedToday,undefined);
  const morning=syncMystery(second,{...second,day:2});
  assert.equal(morning.mystery?.giftedToday,undefined);
  assert.deepEqual(morning.mystery?.giftedTo,[a,b]);
  const night=chooseEve({...morning,day:4,phase:'NIGHT_SHIFT'},{type:'gift',id:c});
  assert.ok(night.mystery!.giftedTo.includes(c));
  assert.equal(night.mystery?.giftedToday,undefined);
  assert.deepEqual(readMystery({...old,giftedToday:{day:1,ids:[b,b,c]}}).giftedToday?.ids,[b]);
  assert.equal(readMystery({...old,giftedToday:{day:-1,ids:[a]}}).giftedToday,undefined);
});

test('正式仓库只为尚未收章且无破口的 A 签发旧签，回放沿用封秤快照',()=>{
  const store=useSeasonStore.getState(),lib=useColdroomLibrary.getState();
  try{
    const base=giftTable(),rival=base.players.find(p=>!p.isHuman)!.id;
    const table:SeasonState={...base,day:5,duelId:21,phase:'DEATH_MATCH',finalStage:'FINAL',
      eliminationPair:['human',rival],players:base.players.map(p=>({...p,isAlive:p.isHuman||p.id===rival}))};
    const finish=()=>{
      useSeasonStore.setState({season:table,hasRun:true,debugSession:false});
      store.complete({winnerIds:['human'],loserId:rival,pieceRewards:{},summaryLog:[],
        playerStatsDelta:{bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0}},table.sessionId,21);
      assert.equal(useSeasonStore.getState().error,null);
      assert.equal(useSeasonStore.getState().season.fate?.ending,'A');
      return useSeasonStore.getState().season.fate!;
    };
    useColdroomLibrary.setState({data:readColdroomLibrary(null)});
    assert.equal(finish().blindSlip,true);
    const saved=JSON.stringify(useColdroomLibrary.getState().data);
    assert.equal(finish().blindSlip,undefined);
    assert.equal(readColdroomLibrary(JSON.parse(saved)).fates?.A?.blindSlip,true);
    useColdroomLibrary.setState({data:readColdroomLibrary({breaches:['price']})});
    assert.equal(finish().blindSlip,undefined);
  }finally{
    useSeasonStore.setState(store,true);
    useColdroomLibrary.setState(lib,true);
  }
});
