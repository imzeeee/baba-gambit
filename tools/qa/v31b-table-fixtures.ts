import {mkdirSync,writeFileSync} from 'node:fs';
import {enableM5Plugins} from '../../src/m5/register';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {createSaveStore} from '../../src/store/useSaveStore';
import {createMinorityGame,declareMinorityRound} from '../../src/minigames/minorityGame/engine';
import {createPsyche} from '../../src/v3/psychology/engine';
import {createSeededRng} from '../../src/utils/rng';
enableM5Plugins();
const root=new URL(`../../artifacts/${process.env.QA_SUITE??'v3.1-b-qa'}/`,import.meta.url);mkdirSync(root,{recursive:true});
function fixture(kind:'buy'|'refuse'|'hedge'){
  const seed=313181,season=createConfiguredSeason(`qa-b-${kind}`,createSeasonConfig({mode:'grand_5d',difficulty:'pro',rngSeed:seed,modifierMode:'off',skipStory:true}));
  season.phase='MAIN_MATCH';season.mainSchedule=['minorityGame',...season.mainSchedule!.filter(g=>g!=='minorityGame')].slice(0,5);season.mainMatchId=`${season.sessionId}-main-1`;
  season.players=season.players.map((p,i)=>{const grudge=kind==='refuse'&&i===1?95:0,greed=i===1&&kind==='buy'?95:35,panic=i>1?65:10;
    return {...p,pieces:Array.from({length:p.isHuman?4:kind==='buy'&&i===1?0:3},(_,n)=>({id:`${kind}-${p.id}-${n}`,source:'TRADE' as const,glyphId:'NONE' as const,isFlipped:false,rotation:0 as const})),personality:{...p.personality,loyalty:kind==='hedge'?.55:p.personality.loyalty},psyche:{...createPsyche(p),panic,greed,grudge}};});
  const target=season.players[1]!;season.relationships[target.id]!.human={...season.relationships[target.id]!.human!,trust:kind==='hedge'?5:kind==='refuse'?-80:20,grudge:kind==='refuse'?95:0};
  const game=declareMinorityRound(createMinorityGame({players:season.players,relationships:season.relationships,contracts:[],socialSignals:[],day:1,matchId:season.mainMatchId,allowExpandedPlayers:true,difficulty:'pro'}),'A',createSeededRng(seed));
  const runtime={pluginId:'minorityGame',matchId:season.mainMatchId,state:game,rngStep:0,profileDelta:{}};
  const data:Record<string,string>={'black-box-protocol-settings-v1':JSON.stringify({state:{soundEnabled:false},version:1}),'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}})};
  const storage={getItem:(key:string)=>data[key]??null,setItem:(key:string,value:string)=>{data[key]=value;},removeItem:(key:string)=>{delete data[key];}};
  const saves=createSaveStore({storage});if(!saves.getState().save('autosave',{season,runtimeSnapshots:{[runtime.matchId]:runtime},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:1}))throw Error(saves.getState().notice??'fixture');return data;
}
writeFileSync(new URL('table-fixtures.json',root),JSON.stringify({buy:fixture('buy'),refuse:fixture('refuse'),hedge:fixture('hedge')}));
