import {mkdirSync,writeFileSync} from 'node:fs';
import {enableM5Plugins} from '../../src/m5/register';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {readComicStory} from '../../src/v3/presentation/comicState';
enableM5Plugins();
const root=new URL('../../artifacts/v3.1-b-qa/',import.meta.url);mkdirSync(root,{recursive:true});
function ending(kind:'NORMAL'|'TRUE'){
  const season=createConfiguredSeason(`qa31b-ending-${kind}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:3131,modifierMode:'off',skipStory:false}));
  Object.assign(season,{phase:'SEASON_END',day:kind==='TRUE'?6:5,championId:'human',endReason:'CHAMPION',finalStage:'FINAL',ending:kind});
  season.players=season.players.map(p=>({...p,isAlive:p.isHuman,pieces:p.isHuman?Array.from({length:17},(_,i)=>({id:`ending-${kind}-${i}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const})):[]}));
  if(kind==='TRUE')Object.assign(season,{overrideEligibleAtFinal:true,overrideStage:'COMPLETE',mirrorScores:{human:5,ai:2}});
  season.presentation={version:1,seenIds:[`${season.sessionId}:opening-comic`],queue:[],comic:readComicStory({version:1,introStep:7,motivation:kind==='NORMAL'?'surgery':'vindication',signed:true})};
  const data:Record<string,string>={'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false},version:1})};
  const store=createSaveStore({storage:{getItem:key=>data[key]??null,setItem:(key,value)=>{data[key]=value;},removeItem:key=>{delete data[key];}}});
  if(!store.getState().save('autosave',{season,runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1}))throw Error(store.getState().notice??'Invalid ending fixture');
  return data;
}
writeFileSync(new URL('story-fixtures.json',root),JSON.stringify({normal:ending('NORMAL'),truth:ending('TRUE')}));
console.log('2 validated story ending fixtures');
