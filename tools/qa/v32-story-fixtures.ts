import {mkdirSync,writeFileSync} from 'node:fs';
import {enableM5Plugins} from '../../src/m5/register';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {readComicStory,type DebtMotivation} from '../../src/v3/presentation/comicState';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {ensureM2} from '../../src/m2/engine';
enableM5Plugins();
const root=new URL(`../../artifacts/${process.env.QA_SUITE??'v3.2-qa'}/`,import.meta.url);mkdirSync(root,{recursive:true});
function fixture(kind:'NORMAL'|'TRUE'|DebtMotivation){
  let season=createConfiguredSeason(`qa32-${kind}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:323231,modifierMode:'off',skipStory:false}));
  if(kind==='NORMAL'||kind==='TRUE'){
    season=activateBackground(season,'forensic_auditor');
    Object.assign(season,{phase:'SEASON_END',day:kind==='TRUE'?6:5,championId:'human',endReason:'CHAMPION',finalStage:'FINAL',ending:kind,prologue:{version:1,stage:'complete',panel:7}});
    season.players=season.players.map(p=>({...p,isAlive:p.isHuman,pieces:p.isHuman?Array.from({length:17},(_,i)=>({id:`ending-${kind}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const})):[]}));
    if(kind==='TRUE')Object.assign(season,{overrideEligibleAtFinal:true,overrideStage:'COMPLETE',mirrorScores:{human:5,ai:2}});
    season.presentation={version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,motivation:'vindication',signed:true})};
  }else{
    season.presentation={version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,motivation:kind,signed:true})};
  }
  const data:Record<string,string>={'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false},version:1})};
  const store=createSaveStore({storage:{getItem:key=>data[key]??null,setItem:(key,value)=>{data[key]=value;},removeItem:key=>{delete data[key];}}});
  if(!store.getState().save('autosave',{season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1}))throw Error(store.getState().notice??'Invalid v32 fixture');return data;
}
function brokerWaiverFixture(){
  let season=activateBackground(ensureM2(createConfiguredSeason('qa32-broker-waiver',createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:323232,modifierMode:'off',skipStory:false}))),'debt_broker');
  const target=season.players.find(p=>!p.isHuman)!;
  const proposal={id:'qa32-broker-proposal',matchId:`${season.sessionId}-main-${season.day}`,type:'auction_yield' as const,proposerId:'human',targetIds:[target.id],depositPieces:0,roundsCovered:2};
  season={...season,mainSchedule:['blindAuction',...season.mainSchedule!.filter(id=>id!=='blindAuction')],prologue:{version:1,stage:'complete',panel:7},
    presentation:{version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,motivation:'inheritance',signed:true})},
    m2:{...season.m2!,currentRoomId:'hall',locations:{...season.m2!.locations,[target.id]:'hall'},pendingNegotiationId:'qa32-broker-pending',negotiations:[{id:'qa32-broker-pending',proposal,targetId:target.id,state:'pending',attempts:0,
      outcome:{status:'countered',dialogueLine:'先放一枚匹斯作保证金，我才接这份约。',expression:'calm',counterCondition:'deposit',counterProposal:{...proposal,depositPieces:1},secretWillBetray:false}}]}};
  const data:Record<string,string>={'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false},version:1})};
  const store=createSaveStore({storage:{getItem:key=>data[key]??null,setItem:(key,value)=>{data[key]=value;},removeItem:key=>{delete data[key];}}});
  if(!store.getState().save('autosave',{season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1}))throw Error(store.getState().notice??'Invalid broker waiver fixture');
  return data;
}
writeFileSync(new URL('story-fixtures.json',root),JSON.stringify({normal:fixture('NORMAL'),truth:fixture('TRUE'),legacySurgery:fixture('surgery'),legacyVindication:fixture('vindication'),legacyInheritance:fixture('inheritance'),brokerWaiver:brokerWaiverFixture()}));
console.log('6 validated v3.2 story/migration/waiver fixtures');
