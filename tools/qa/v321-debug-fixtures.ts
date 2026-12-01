import {mkdirSync,writeFileSync} from 'node:fs';
import {enableM5Plugins} from '../../src/m5/register';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {ensureM2} from '../../src/m2/engine';
import {readComicStory} from '../../src/v3/presentation/comicState';
import type {SeasonState} from '../../src/types/season';

enableM5Plugins();
const directory=new URL(`../../artifacts/${process.env.QA_SUITE??'v3.2.1-qa'}/`,import.meta.url);mkdirSync(directory,{recursive:true});
function season(id:string):SeasonState {
  const state=activateBackground(ensureM2(createConfiguredSeason(`qa321-${id}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:321321,modifierMode:'off',skipStory:false}))),'forensic_auditor');
  return {...state,prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[`${state.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,signed:true})}};
}
function fixture(kind:'social'|'main'|'death'|'night'){
  const data:Record<string,string>={'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false},version:1})};
  const saver=createSaveStore({storage:{getItem:key=>data[key]??null,setItem:(key,value)=>{data[key]=value;},removeItem:key=>{delete data[key];}},now:()=>1796040000000});
  const save=(slot:'autosave'|'slot_1'|'slot_2'|'slot_3',state:SeasonState)=>{
    if(!saver.getState().save(slot,{season:state,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:3}))throw Error(`${kind}/${slot}: ${saver.getState().notice??'Invalid snapshot'}`);
  };
  for(const slot of ['slot_1','slot_2','slot_3'] as const)save(slot,season(slot));
  let active=season(kind);
  if(kind==='main')active={...active,phase:'MAIN_MATCH',mainMatchId:`${active.sessionId}-main-1`,mainSchedule:['blindAuction',...active.mainSchedule!.filter(id=>id!=='blindAuction')].slice(0,5)};
  if(kind==='death')active={...active,phase:'DEATH_MATCH',duelId:1,eliminationPair:['human','lin-mo'],deathGameId:'blackAndWhite'};
  if(kind==='night')active={...active,phase:'NIGHT_SHIFT',players:active.players.map(p=>p.isHuman?{...p,isDetained:true}:p)};
  save('autosave',active);
  return data;
}
writeFileSync(new URL('debug-fixtures.json',directory),JSON.stringify({social:fixture('social'),main:fixture('main'),death:fixture('death'),night:fixture('night')}));
console.log('4 validated v3.2.1 scene fixtures; each retains 3 real manual save slots');
