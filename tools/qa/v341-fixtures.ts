import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/m6/bootstrap';
import {listMainPlugins,listDeathPlugins} from '../../src/minigames/registry';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {SAVE_SLOT_IDS,SAVE_STORAGE_KEY,type RunSnapshot} from '../../src/v2/saves';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createProgressStore} from '../../src/store/useProgressStore';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {ROUND_RECAP_SETTINGS_KEY} from '../../src/v341/recapPreferences';
import {buildRoundRecap} from '../../src/v341/recaps';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {readComicStory} from '../../src/v3/presentation/comicState';
import {createMatch,lockCard,resolveRound} from '../../src/minigames/blackAndWhite/engine';
import {createIndianPoker,applyPokerAction,advancePokerRound} from '../../src/minigames/indianPoker/engine';
import {createAuction,declareAuctionInterest,prepareAuctionBids,lockAuctionBid,resolveAuctionRound,type AuctionState} from '../../src/minigames/blindAuction/engine';
import {attachContract} from '../../src/ai/relationships';
import {emptySignalUi,revealedBetrayalLines} from '../../src/m2/matchTactics';
import {createSeededRng} from '../../src/utils/rng';
import {makeMainRecapStates} from '../../tests/helpers/v341MainStates';
import {makeSealedRecapStates} from '../../tests/helpers/v341SealedStates';
import {makeBoardRecapStates} from '../../tests/helpers/v341BoardStates';
import type {Player} from '../../src/types/game';
import type {SeasonState} from '../../src/types/season';
import type {PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';
import type {SecretContract} from '../../src/types/social';

/** Isolated, legally settled checkpoints. No player storage or foreground browser is used. */
const outputRoot=new URL('../../artifacts/v3.4.1-qa/',import.meta.url);
mkdirSync(outputRoot,{recursive:true});
const seed=341;
interface Fixture {id:string;name:string;kind:'MAIN_MATCH'|'DEATH_MATCH';data:Record<string,string>}
const fixtures:Fixture[]=[];
const settled={...makeMainRecapStates(),...makeSealedRecapStates(),...makeBoardRecapStates()};

function baseSeason(id:string,participants:readonly Player[],main:boolean):SeasonState {
 let season=createConfiguredSeason(`qa341-${id}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'pure'}));
 // A duel has two active participants, while the canonical season retains its full roster.
 const byId=new Map(participants.map(player=>[player.id,player]));
 season={...season,players:season.players.map(player=>structuredClone(byId.get(player.id)??player)),
  phase:main?'MAIN_MATCH':'DEATH_MATCH',mainMatchId:`${season.sessionId}-main-1`,
  ...(main?{mainSchedule:[id,...season.mainSchedule!.filter(gameId=>gameId!==id)].slice(0,5)}:
   {duelId:1,deathGameId:id,eliminationPair:[participants.find(player=>player.isHuman)!.id,participants.find(player=>!player.isHuman)!.id] as [string,string]}),
  prologue:{version:1,stage:'complete',panel:7},
  presentation:{version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})},
 };
 season=ensureCampaignPsychology(ensureM2(season));
 return {...season,m2:{...season.m2!,storyQueue:[]}};
}

function saveInAllSlots(season:SeasonState,runtime:PluginRuntimeSnapshot):Record<string,string> {
 const data:Record<string,string>={
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  [ROUND_RECAP_SETTINGS_KEY]:JSON.stringify({version:1,state:{popupsEnabled:true}}),
 };
 const storage={getItem:(key:string)=>data[key]??null,setItem:(key:string,value:string)=>{data[key]=value;},removeItem:(key:string)=>{delete data[key];}};
 createProgressStore({storage}).getState().setPureUnlocked(true);
 const store=createSaveStore({storage,now:()=>Date.UTC(2026,11,2,0,0,0)});
 const snapshot:RunSnapshot={season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1};
 for(const slot of SAVE_SLOT_IDS)if(!store.getState().save(slot,snapshot))throw Error(`${runtime.pluginId}/${slot}: ${store.getState().notice}`);
 for(const slot of SAVE_SLOT_IDS){
  const restored=store.getState().load(slot),restoredRuntime=restored?.runtimeSnapshots[runtime.matchId];
  if(!restored||!restoredRuntime)throw Error(`${runtime.pluginId}/${slot}: official read-back failed`);
  if(!buildRoundRecap(restoredRuntime,restored.season.players))throw Error(`${runtime.pluginId}/${slot}: settled checkpoint has no recap`);
  if(JSON.stringify(restoredRuntime.ui?.roundRecap)!==JSON.stringify(runtime.ui?.roundRecap))throw Error(`${runtime.pluginId}/${slot}: recap initialization changed`);
 }
 return data;
}

for(const plugin of [...listMainPlugins(),...listDeathPlugins()]){
 const main=plugin.kind==='MAIN_MATCH';
 let checkpoint=settled[plugin.id];
 if(plugin.id==='blackAndWhite'){
  const roster=createConfiguredSeason('qa341-blackAndWhite',createSeasonConfig('grand_5d','pro',seed)).players;
  let match=createMatch();match=lockCard(match,'human',8);match=lockCard(match,'ai',3);match=resolveRound(match);
  checkpoint={state:match,players:roster.slice(0,2)};
 }
 if(!checkpoint)throw Error(`No legal settled checkpoint for ${plugin.id}`);
 const season=baseSeason(plugin.id,checkpoint.players,main),matchId=`${season.sessionId}-${main?'main':'duel'}-1`;
 const state=structuredClone(checkpoint.state) as Record<string,unknown>;
 if(plugin.id!=='blackAndWhite')state.matchId=matchId;
 const runtime:PluginRuntimeSnapshot={pluginId:plugin.id,matchId,state,rngStep:0,profileDelta:{},ui:{participantIds:checkpoint.players.map(player=>player.id),roundRecap:{version:1,last:null,dismissedIds:[]}}};
 fixtures.push({id:plugin.id,name:plugin.name,kind:plugin.kind,data:saveInAllSlots(season,runtime)});
}
if(fixtures.length!==21||new Set(fixtures.map(fixture=>fixture.id)).size!==21)throw Error(`Expected 21 unique games, received ${fixtures.length}`);
writeFileSync(new URL('fixtures.json',outputRoot),JSON.stringify(fixtures));

// Remove only the new optional UI field from a real four-slot file to exercise old-save migration.
const legacy=structuredClone(fixtures.find(fixture=>fixture.id==='minorityGame')!);
const file=JSON.parse(legacy.data[SAVE_STORAGE_KEY]!);
for(const slot of SAVE_SLOT_IDS)for(const runtime of Object.values(file.slots[slot].snapshot.runtimeSnapshots) as PluginRuntimeSnapshot[])if(runtime.ui)delete runtime.ui.roundRecap;
legacy.data[SAVE_STORAGE_KEY]=JSON.stringify(file);
const legacyStore=createSaveStore({storage:{getItem:key=>legacy.data[key]??null,setItem:(key,value)=>{legacy.data[key]=value;},removeItem:key=>{delete legacy.data[key];}}});
for(const slot of SAVE_SLOT_IDS)if(!legacyStore.getState().load(slot))throw Error(`Legacy ${slot}: official read-back failed`);
writeFileSync(new URL('legacy.json',outputRoot),JSON.stringify(legacy));
console.log(`Saved and read back ${fixtures.length} legally settled games × ${SAVE_SLOT_IDS.length} official slots; legacy.json also validated.`);

// The eighth hand waits for one real human check, rather than fabricating a final result.
const indianPlayers=settled.indianPoker!.players,finalSeason=baseSeason('indianPoker',indianPlayers,false),finalMatchId=`${finalSeason.sessionId}-duel-1`;
let finalPoker=createIndianPoker({players:indianPlayers,contracts:[],day:1,matchId:finalMatchId,rngSeed:seed,difficulty:'pro'},createSeededRng(seed));
for(let hand=1;hand<=7;hand++){
 finalPoker=applyPokerAction(finalPoker,finalPoker.turn,{kind:'CHECK'});
 finalPoker=applyPokerAction(finalPoker,finalPoker.turn,{kind:'CHECK'});
 finalPoker=advancePokerRound(finalPoker);
}
// Even-numbered hands start at the other seat. Commit that public check so the browser acts next.
finalPoker=applyPokerAction(finalPoker,finalPoker.turn,{kind:'CHECK'});
if(finalPoker.round!==8||finalPoker.history.length!==7||finalPoker.turn!=='human'||applyPokerAction(finalPoker,'human',{kind:'CHECK'}).status!=='FINISHED')throw Error('Final-hand checkpoint is not one human check from a definitive result');
const finalRuntime:PluginRuntimeSnapshot={pluginId:'indianPoker',matchId:finalMatchId,state:finalPoker,rngStep:0,profileDelta:{},ui:{participantIds:indianPlayers.map(player=>player.id)}};
const viewedRecap=buildRoundRecap(finalRuntime,finalSeason.players)!;
finalRuntime.ui!.roundRecap={version:1,last:viewedRecap,dismissedIds:[viewedRecap.id]};
const preFinal:Fixture={id:'indianPoker',name:'印第安扑克 · 第8手行动前',kind:'DEATH_MATCH',data:saveInAllSlots(finalSeason,finalRuntime)};
writeFileSync(new URL('pre-final.json',outputRoot),JSON.stringify(preFinal));
console.log('pre-final.json: seven legally settled hands, eighth hand awaits human CHECK; the prior receipt is confirmed.');

// Keep the real M2 betrayal vignette enabled: it must finish before the new recap claims the drawer.
let tacticalSeason=baseSeason('blindAuction',settled.blindAuction!.players,true);
tacticalSeason={...tacticalSeason,config:{...tacticalSeason.config!,skipStory:false,playMode:'story'}};
const tacticalMatchId=tacticalSeason.mainMatchId;
const tacticalPact:SecretContract={id:`${tacticalMatchId}:yield-pact`,members:['human','lin-mo'],dayCreated:1,scope:'NO_ATTACK',isBroken:false,plannedBetrayerIds:['human'],
 tactical:{proposalId:`${tacticalMatchId}:yield-offer`,type:'auction_yield',roundsCovered:2}};
tacticalSeason={...tacticalSeason,contracts:[tacticalPact],relationships:attachContract(tacticalSeason.relationships,tacticalPact)};
let tacticalAuction:AuctionState|undefined;
for(let attempt=0;attempt<64&&!tacticalAuction;attempt++){
 const rng=createSeededRng(seed+attempt);
 let auction=createAuction({players:tacticalSeason.players,relationships:tacticalSeason.relationships,contracts:tacticalSeason.contracts,socialSignals:[],day:1,
  matchId:tacticalMatchId,rngSeed:seed,difficulty:'pro',allowExpandedPlayers:true,m2Enabled:true},rng);
 auction=declareAuctionInterest(auction,'human',true);auction=prepareAuctionBids(auction,rng);
 auction=resolveAuctionRound(lockAuctionBid(auction,'human',7));
 if(auction.breaches.some(b=>b.contractId===tacticalPact.id))tacticalAuction=auction;
}
if(!tacticalAuction||tacticalAuction.status!=='ROUND_RESULT')throw Error('Expected a legally resolved first-round auction betrayal');
const tacticalUi={...emptySignalUi(),highlight:revealedBetrayalLines(tacticalAuction,tacticalAuction.breaches)};
if(tacticalUi.highlight.length!==3)throw Error('Expected exactly three realized M2 betrayal lines');
const tacticalRuntime:PluginRuntimeSnapshot={pluginId:'blindAuction',matchId:tacticalMatchId,state:tacticalAuction,rngStep:0,profileDelta:{},
 ui:{participantIds:tacticalAuction.players.map(p=>p.id),tableSignals:tacticalUi,roundRecap:{version:1,last:null,dismissedIds:[]}}};
const tacticalFixture:Fixture={id:'blindAuction',name:'盲注竞拍 · 契约破裂与小轮回执顺序',kind:'MAIN_MATCH',data:saveInAllSlots(tacticalSeason,tacticalRuntime)};
writeFileSync(new URL('tactical.json',outputRoot),JSON.stringify(tacticalFixture));
console.log('tactical.json: story mode, three real breach lines; acknowledge “记下这笔账” or “跳过本轮短对话”, close 条款战术, then show recap.');
