import assert from 'node:assert/strict';
import test from 'node:test';
import {GameRegistry,type MainMatchPlugin,type DeathMatchPlugin} from '../src/v2/pluginTypes';
import {listMainPlugins,listDeathPlugins,getMainPlugin} from '../src/minigames/registry';
import {MAIN_GAME_METADATA,DEATH_GAME_METADATA,registerMainMetadata,registerDeathMetadata,type MainGameMetadata,type DeathGameMetadata,listMainMetadata,listDeathMetadata} from '../src/minigames/catalog';
import {enableM5Plugins} from '../src/m5/register';
import {drawMainSchedule,drawDeathCandidates} from '../src/v2/season';
import {createSeededRng} from '../src/utils/rng';
import {getQuickLookCard,type QuickLookCard} from '../src/v31/quicklookData';
import {getRulebookDefinition} from '../src/v3/intrigue/rulebookData';
import {endlessDraw,createEndlessRun,createArena} from '../src/m6/modes';

enableM5Plugins();
const View=()=>null;
const stats={bluffsAttempted:0,bluffsCaught:0,betrayalsCommitted:0,piecesBurned:0};
const quickLook=(id:string,kind:'main'|'death'):QuickLookCard=>({gameId:id,name:`测试${id}`,kind,goal:'只用于隔离注册测试',steps:[{icon:'①',text:'开始'},{icon:'②',text:'选择'},{icon:'③',text:'结算'}],example:{left:'甲',right:'乙',outcome:'按测试规则结算'}});
const mainMeta=(id:string):MainGameMetadata=>({id,name:id,title:id,kind:'MAIN_MATCH',minPlayers:3,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'WINNERS',breachScope:'NO_ATTACK',maxRounds:5,privileges:{},rules:['测试主赛的规则来自注册元数据。'],quickLook:quickLook(id,'main')});
const deathMeta=(id:string):DeathGameMetadata=>({id,name:id,title:id,kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,rules:['测试淘汰赛的规则来自注册元数据。'],quickLook:quickLook(id,'death')});
function main(id:string):MainMatchPlugin {return {id,name:id,title:id,subtitle:'隔离mock',kind:'MAIN_MATCH',archetype:'math',minPlayers:3,maxPlayers:8,supportedProposals:[],proposalTemplates:[],ruleSummary:'隔离测试',metadata:mainMeta(id),View,createInitialState:ctx=>({players:ctx.players,matchId:ctx.matchId}),getAiDecision:()=>null,getResult:()=>({gameId:id,matchId:'mock',rankingIds:['a','b','c'],winnerIds:['a'],loserId:'c',pieceRewards:{},breaches:[],playerStatsDelta:stats,summaryLog:[]}),validateRuntime:()=>true};}
function death(id:string):DeathMatchPlugin {return {id,name:id,title:id,subtitle:'隔离mock',kind:'DEATH_MATCH',archetype:'math',minPlayers:2,maxPlayers:2,metadata:deathMeta(id),View,createInitialState:ctx=>({players:ctx.players,matchId:ctx.matchId}),getAiDecision:()=>null,getResult:()=>({winnerIds:['a'],loserId:'b',pieceRewards:{},playerStatsDelta:stats,summaryLog:[]}),validateRuntime:()=>true};}

test('an isolated registry supports eleven main and ten death plugins without changing the shipped pool',()=>{
  const beforeMain=listMainPlugins().map(p=>p.id),beforeDeath=listDeathPlugins().map(p=>p.id),beforeMeta=[listMainMetadata(),listDeathMetadata()],registry=new GameRegistry();
  for(let n=0;n<11;n++)registry.registerMain(main(`isolated-main-${n}`));for(let n=0;n<10;n++)registry.registerDeath(death(`isolated-death-${n}`));
  assert.equal(registry.listMain().length,11);assert.equal(registry.listDeath().length,10);assert.equal(registry.getMain('isolated-main-10').name,'isolated-main-10');assert.equal(registry.getDeath('isolated-death-9').name,'isolated-death-9');
  assert.throws(()=>registry.registerMain(main('isolated-main-0')));assert.throws(()=>registry.registerDeath(death('isolated-main-0')));assert.throws(()=>registry.registerMain({...main('invalid'),minPlayers:9}));
  assert.deepEqual(listMainPlugins().map(p=>p.id),beforeMain);assert.deepEqual(listDeathPlugins().map(p=>p.id),beforeDeath);assert.deepEqual([listMainMetadata(),listDeathMetadata()],beforeMeta);assert.throws(()=>getMainPlugin('isolated-main-10'));
  assert.equal(beforeMain.length,7);assert.equal(beforeDeath.length,7);assert.equal(new Set([...beforeMain,...beforeDeath]).size,14);
});

for(const size of [0,1,2,7,10])test(`dynamic schedule and candidate pools remain deterministic at size ${size}`,()=>{
  const pool=Array.from({length:size},(_,i)=>`pool-${i}`);
  if(!size){assert.throws(()=>drawMainSchedule(5,createSeededRng(4),pool));assert.throws(()=>drawDeathCandidates(pool,createSeededRng(4)));return;}
  const schedule=drawMainSchedule(size*2+3,createSeededRng(17),pool);assert.deepEqual(schedule,drawMainSchedule(size*2+3,createSeededRng(17),pool));assert.equal(schedule.length,size*2+3);assert.ok(schedule.every(id=>pool.includes(id)));
  for(let i=0;i+size<=schedule.length;i+=size)assert.equal(new Set(schedule.slice(i,i+size)).size,size);if(size>1)for(let i=1;i<schedule.length;i++)assert.notEqual(schedule[i],schedule[i-1]);
  const candidates=drawDeathCandidates(pool,createSeededRng(99));assert.deepEqual(candidates,drawDeathCandidates(pool,createSeededRng(99)));assert.equal(candidates.length,Math.min(3,size));assert.equal(new Set(candidates).size,candidates.length);assert.ok(candidates.every(id=>pool.includes(id)));
  const coverage=new Set<string>();for(let seed=0;seed<80;seed++)drawDeathCandidates(pool,createSeededRng(seed)).forEach(id=>coverage.add(id));assert.equal(coverage.size,size);
});

test('new metadata supplies rulebook and quick look and reaches endless and arena without hardcoded ids',()=>{
  const mainEntries=MAIN_GAME_METADATA as MainGameMetadata[],deathEntries=DEATH_GAME_METADATA as DeathGameMetadata[],savedMain=[...mainEntries],savedDeath=[...deathEntries];
  try{
    const registry=new GameRegistry({main:p=>registerMainMetadata(p.metadata!),death:p=>registerDeathMetadata(p.metadata!)});
    registry.registerMain(main('metadata-only-main'));registry.registerDeath(death('metadata-only-death'));
    for(const [id,kind] of [['metadata-only-main','main'],['metadata-only-death','death']] as const){
      assert.equal(getQuickLookCard(id)!.gameId,id);assert.equal(getQuickLookCard(id)!.kind,kind);const rules=getRulebookDefinition(id)!;assert.equal(rules.kind,kind);assert.equal(rules.clauses.length,1);assert.match(rules.clauses[0]!.text,/注册元数据/);
      const arena=createArena({gameId:id,kind:kind==='main'?'MAIN_MATCH':'DEATH_MATCH',count:kind==='main'?3:2,difficulty:'pro',seed:91,archetypes:Array(kind==='main'?2:1).fill('balanced'),modifierId:null});assert.equal(arena.current.gameId,id);assert.equal(arena.stage,'PLAYING');
    }
    const mainCount=listMainMetadata().length,deathCount=listDeathMetadata().length,seenMain=new Set<string>(),seenDeath=new Set<string>();
    for(let round=1;round<=2*Math.max(mainCount,deathCount);round++){const draw=endlessDraw(91,round);assert.deepEqual(draw,endlessDraw(91,round));(draw.kind==='MAIN_MATCH'?seenMain:seenDeath).add(draw.gameId);}
    assert.equal(seenMain.size,mainCount);assert.equal(seenDeath.size,deathCount);assert.ok(seenMain.has('metadata-only-main'));assert.ok(seenDeath.has('metadata-only-death'));
    // Restrict metadata to the injected entries to prove mode construction also uses the live pool.
    mainEntries.splice(0,mainEntries.length,mainMeta('metadata-only-main'));deathEntries.splice(0,deathEntries.length,deathMeta('metadata-only-death'));
    assert.equal(createEndlessRun(91,'pro',false).current.gameId,'metadata-only-death');assert.deepEqual(endlessDraw(91,2),{gameId:'metadata-only-main',kind:'MAIN_MATCH'});
  }finally{mainEntries.splice(0,mainEntries.length,...savedMain);deathEntries.splice(0,deathEntries.length,...savedDeath);}
  assert.equal(listMainPlugins().length,7);assert.equal(listDeathPlugins().length,7);assert.equal(listMainMetadata().length,7);assert.equal(listDeathMetadata().length,7);
});
