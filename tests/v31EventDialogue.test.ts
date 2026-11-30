import test from 'node:test';
import assert from 'node:assert/strict';
import {createV2SeasonPlayers} from '../src/data/npcs';
import {createPsyche,readPsyche} from '../src/v3/psychology/engine';
import {generateModularDialogue} from '../src/v3/psychology/dialogue';
import {EVENT_LINES,INTERACTION_LINES} from '../src/v3/psychology/eventDialogueData';
import {readTableLog,selectTableDialogue,seasonSpoken,reconcileTableDialogue,type TableEvent} from '../src/v3/psychology/tableDialogue';
import {evolveMatchRuntime,runtimePsychPlayers,type PsychMatchContext} from '../src/v3/psychology/runtime';
import {createConfiguredSeason} from '../src/season/engine';
import {createSeasonConfig} from '../src/v2/types';
import {writeCampaignPsyches} from '../src/v3/psychology/campaign';
import type {PluginRuntimeSnapshot} from '../src/v2/pluginTypes';
const players=()=>createV2SeasonPlayers(8,()=>.4).map(p=>({...p,psyche:createPsyche(p)}));
const snapshot=(state:unknown,pluginId='blindAuction',matchId='event-match'):PluginRuntimeSnapshot=>({pluginId,matchId,state,rngStep:17,profileDelta:{}});
const ctx=(p=players(),gameId='blindAuction',matchId='event-match'):PsychMatchContext=>({players:p,gameId,matchId,day:1,seed:40});
test('whole sentence libraries contain every identity and event, without the retired assembly syntax',()=>{
  assert.equal(Object.keys(EVENT_LINES).length,8);
  for(const actor of Object.values(EVENT_LINES))for(const lines of Object.values(actor)){assert.ok(lines.length>=2);for(const line of lines){assert.ok(line.length>=5&&line.length<55);assert.ok(!line.includes('在《'));}}
  assert.ok(!JSON.stringify(INTERACTION_LINES).includes('在《'));
});
test('ordinary completed wins and losses remain quiet while psychology still evolves',()=>{
  const p=players(),raw=snapshot({players:p,round:1,phase:'ROUND_RESULT',history:[{round:1,winnerId:'human',bids:{human:8}}]});
  const next=evolveMatchRuntime(raw,ctx(p));assert.deepEqual(next.ui?.psycheLog,[]);
  assert.ok(runtimePsychPlayers(next,ctx(p)).find(a=>!a.isHuman)!.psyche!.lossStreak===1);assert.equal(next.rngStep,17);
});
test('a one-chip completed auction loss speaks only through its directly affected bidder',()=>{
  const p=players(),victim=p.find(a=>!a.isHuman)!,raw=snapshot({players:p,round:1,phase:'ROUND_RESULT',history:[{round:1,winnerId:'human',bids:{human:8,[victim.id]:7}}]});
  const next=evolveMatchRuntime(raw,ctx(p)),logs=readTableLog(next.ui?.psycheLog);assert.equal(logs.length,1);assert.equal(logs[0]!.actorId,victim.id);assert.equal(logs[0]!.event,'OUTBID');
});
test('simultaneous collapse candidates are capped at two directly affected speakers per round',()=>{
  const p=players().map(a=>({...a,psyche:{...a.psyche,panic:79}})),next=evolveMatchRuntime(snapshot({players:p,round:1,history:[]}),ctx(p));
  const lines=readTableLog(next.ui?.psycheLog);assert.equal(lines.length,2);assert.ok(lines.every(l=>l.event==='COLLAPSE'));assert.equal(new Set(lines.map(l=>l.actorId)).size,2);
  assert.ok(runtimePsychPlayers(next,ctx(p)).filter(a=>!a.isHuman).every(a=>a.psyche!.panic>80));
});
test('repeating a checkpoint does not produce new speech or change the random cursor',()=>{
  const p=players().map(a=>({...a,psyche:{...a.psyche,panic:79}})),raw=snapshot({players:p,round:1,history:[]}),first=evolveMatchRuntime(raw,ctx(p)),again=evolveMatchRuntime(raw,ctx(p),first);
  assert.deepEqual(again.ui?.psycheLog,first.ui?.psycheLog);assert.deepEqual(again.ui?.psycheActors,first.ui?.psycheActors);assert.equal(again.rngStep,raw.rngStep);
});
test('global receipt book prevents cross-character repeats and chooses silence when complete sentences run out',()=>{
  let p=players(),lines:string[]=[];
  for(let round=1;round<=20;round++){
    const events=p.filter(a=>!a.isHuman).map(a=>({id:`${round}:${a.id}`,actorId:a.id,round,kind:'OUTBID' as const,priority:70}));
    const result=selectTableDialogue(p,events,[],1);p=result.players.map(a=>({...a,psyche:readPsyche(a.psyche,a)}));lines.push(...result.logs.map(l=>l.line));assert.ok(result.logs.length<=2);
  }
  assert.equal(new Set(lines).size,lines.length);assert.ok(lines.length<=14);assert.ok(p.find(a=>a.isHuman)!.psyche!.dialogue.spoken!.length>0);
});
test('all survivors carry spoken text across JSON saves, games and removed opponents',()=>{
  let p=players(),target=p.find(a=>!a.isHuman)!;
  const event:TableEvent={id:'first',actorId:target.id,round:1,kind:'BETRAYED',priority:90};const result=selectTableDialogue(p,[event],[],5),said=result.logs[0]!.line;
  p=JSON.parse(JSON.stringify(result.players)).filter((a:typeof target)=>a.id!==target.id);
  const fresh=p.map(a=>({...a,psyche:readPsyche(a.psyche,a)}));assert.ok(seasonSpoken(fresh).includes(said));assert.ok(fresh.find(a=>a.isHuman)!.psyche.dialogue.spoken!.includes(said));
});
test('campaign merge preserves departed participant speech on the human and every other identity',()=>{
  const season=createConfiguredSeason('dialogue-campaign',createSeasonConfig('grand_5d','pro',90)),p=season.players.map(a=>({...a,psyche:createPsyche(a)})),target=p.find(a=>!a.isHuman)!;
  const spoken=selectTableDialogue(p,[{id:'last-word',actorId:target.id,round:1,kind:'LOOPHOLE',priority:85}],[],4);
  const next=writeCampaignPsyches({...season,players:p},spoken.players.filter(a=>a.id===target.id));
  const line=spoken.logs[0]!.line;assert.ok(next.players.every(a=>a.psyche!.dialogue.spoken!.includes(line)));
});
test('interaction replies are complete, seeded, globally de-duplicated and free of mechanical game tails',()=>{
  let p=players(),all:string[]=[];
  for(let i=0;i<60;i++){
    const id=1+i%(p.length-1),actor=p[id]!,spoken=generateModularDialogue(actor,'TENSE','PROBE',[],{day:1,round:i+1,gameId:'indianPoker',seed:i});
    if(spoken.line){assert.ok(!spoken.line.includes('在《'));assert.ok(!all.includes(spoken.line));all.push(spoken.line);}
    p=p.map(a=>({...a,psyche:{...(a.id===actor.id?spoken.psyche:a.psyche),dialogue:{...(a.id===actor.id?spoken.psyche:a.psyche).dialogue,spoken:[...all]}}}));
  }
  assert.equal(all.length,24);
});
test('event picker has no hidden card, die, ballot or infection input and cannot leak appended private fields',()=>{
  const p=players();for(const actor of p)for(const key of ['cards','dice','votes','infected','secrets'])Object.defineProperty(actor,key,{get(){throw Error(`private ${key}`);}});
  const result=selectTableDialogue(p,[{id:'visible',actorId:p[1]!.id,round:1,kind:'PRESSURED',priority:80}],[],2);
  assert.ok(!/底牌为|感染者是|密码是|下注为/.test(result.logs[0]!.line));
});
test('old or malformed talk history falls back safely and legacy mechanical logs are not replayed',()=>{
  const a=players()[1]!;assert.deepEqual(readPsyche(undefined,a).dialogue,{cursor:0,recent:[]});
  assert.deepEqual(readTableLog(undefined),[]);assert.deepEqual(readTableLog([{id:'old',actorId:a.id,round:1,line:'在《盲注竞拍》，还没到最后的结算。'}]),[]);
  assert.deepEqual(readPsyche({...a.psyche,dialogue:{cursor:2,recent:[],spoken:[4,'',null,'一句话','一句话']}},a).dialogue.spoken,['一句话']);
});
test('external loophole reactions consolidate to the same two-speaker limit and survive idempotent refresh',()=>{
  const p=players(),raw={...snapshot({players:p,round:1}),ui:{psycheLog:p.filter(a=>!a.isHuman).map(a=>({id:`event-match:shout-exposed:1:${a.id}`,actorId:a.id,round:1,line:'已经公开证伪。',emotion:'tilt'}))}};
  const next=reconcileTableDialogue(raw,p,42),again=reconcileTableDialogue(next,runtimePsychPlayers(next,ctx(p)),42);
  assert.equal(readTableLog(next.ui?.psycheLog).length,2);assert.deepEqual(again.ui?.psycheLog,next.ui?.psycheLog);
});
test('only actual player hedge betrayal writes a dated betrayal memory; NPC betrayal does not blame the player',()=>{
  for(const humanBroke of [true,false]){
    const p=players(),target=p[1]!,raw=snapshot({players:p,round:1,phase:'ROUND_RESULT',control:{events:[{id:`broke:${humanBroke}`,round:1,kind:'BROKEN',targetId:target.id,betrayerId:humanBroke?'human':target.id}] }},'minorityGame');
    const out=evolveMatchRuntime(raw,ctx(p,'minorityGame')),npc=runtimePsychPlayers(out,ctx(p,'minorityGame')).find(a=>a.id===target.id)!;
    assert.equal(npc.psyche!.memoryTags.some(m=>m.kind==='betrayed_by_player'),humanBroke);
  }
});
