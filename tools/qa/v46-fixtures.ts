import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {createConfiguredSeason} from '../../src/season/engine';
import {createSeasonConfig} from '../../src/v2/types';
import {startColdroom,syncColdroom} from '../../src/story/campaign';
import {activateBackground} from '../../src/v32/backgroundCampaign';
import {ensureM2} from '../../src/m2/engine';
import {ensureCampaignPsychology} from '../../src/v3/psychology/campaign';
import {INGREDIENT_BANTER} from '../../src/story/ingredientBanter';
import {encodeSeedCode,parseSeedCode} from '../../src/season/seedCode';
import {CHEF_MODIFIERS} from '../../src/season/chefModifiers';
import {STICKERS,STICKER_CATEGORIES,STICKER_STORAGE_KEY,emptyStickerBook,readStickerBook,retroactiveStickerSync} from '../../src/archive/stickerBook';
import {PREFERENCES_STORAGE_KEY,PRESENTATION_SETTINGS_KEY} from '../../src/store/usePreferencesStore';
import {createSaveRecord,emptySaveSlots,parseSaveSlots,SAVE_SLOT_IDS,SAVE_STORAGE_KEY,serializeSaveSlots,type RunSnapshot} from '../../src/v2/saves';

/** Only isolated, official serialized save checkpoints; no real player's profile is read. */
const root=new URL('../../artifacts/v4.6-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const libraryKey='black-box-coldroom-library-v1',now=Date.parse('2026-12-13T00:00:00.000Z');
function season(seed:number,id:string){
  let state=startColdroom(createConfiguredSeason(`qa46-old-${id}-${seed}`,createSeasonConfig({mode:'grand_5d',difficulty:'rookie',rngSeed:seed,modifierMode:'off',skipStory:true,playMode:'story'})));
  state=activateBackground(state,'forensic_auditor');
  state={...state,storyState:{...state.storyState!,queue:[],seenPrologue:true,unlockedStoryNodes:['prologue']}};
  return ensureM2(ensureCampaignPsychology(syncColdroom(state)));
}
const slots=emptySaveSlots();
for(const [index,slot] of SAVE_SLOT_IDS.entries()){
  const snapshot:RunSnapshot={season:season(460100+index,slot),runtimeSnapshots:{},nightAttempts:{},nightRuntimes:{},overrideBattle:null,mirrorModel:null,mirrorLog:[],saveRevision:index+1};
  slots[slot]=createSaveRecord(slot,snapshot,'2026-12-13T00:00:00.000Z');
}
// Model v4.5's absent optional fields after using official record construction.
const legacy=JSON.parse(serializeSaveSlots(slots));
for(const record of Object.values(legacy.slots) as {snapshot:RunSnapshot}[]){delete record.snapshot.season.config!.chefModifiers;delete record.snapshot.season.config!.seedCodeImported;}
const bank=JSON.stringify(legacy),roundTrip=parseSaveSlots(bank);
if(roundTrip.notice||SAVE_SLOT_IDS.some(id=>!roundTrip.slots[id]))throw Error('v4.6 official legacy checkpoint round-trip failed: '+roundTrip.notice);
const blankLibrary={nodes:['prologue'],roster:{},receipts:[],unlockedBanterIds:[],unlockedEndingIds:[]};
function data(library:unknown=blankLibrary,stickers=emptyStickerBook()):Record<string,string>{return{
  [SAVE_STORAGE_KEY]:bank,
  [PREFERENCES_STORAGE_KEY]:JSON.stringify({version:1,state:{soundEnabled:false}}),
  [PRESENTATION_SETTINGS_KEY]:JSON.stringify({version:1,state:{bgmEnabled:false,sfxEnabled:false,bgmVolume:.38,sfxVolume:.8,reducedMotion:true,aiSpeed:'1x'}}),
  'black-box-protocol-quicklook-v31':JSON.stringify({version:1,state:{version:1,suppressGlobal:true,seen:[],suppressedRuns:[]}}),
  [libraryKey]:JSON.stringify(library),[STICKER_STORAGE_KEY]:JSON.stringify(readStickerBook(stickers)),
};}
const fullBook=emptyStickerBook();for(const sticker of STICKERS)fullBook.unlocked[sticker.id]={id:sticker.id,unlockedAt:now,eventId:`qa46:gallery:${sticker.id}`};
const historicalLibrary={...blankLibrary,unlockedEndingIds:['ending_solanine','hidden_speedrun_fries'],unlockedBanterIds:INGREDIENT_BANTER.map(item=>item.id)};
const migrated=retroactiveStickerSync(emptyStickerBook(),{library:historicalLibrary},{now});
const fixtures={
  locked:{data:data(),expected:{stickerCount:0,chefUnlocked:false}},
  chefUnlocked:{data:data({...blankLibrary,unlockedEndingIds:['ending_eliminated']}),expected:{chefUnlocked:true}},
  fullBook:{data:data({...blankLibrary,unlockedEndingIds:['ending_eliminated']},fullBook),expected:{stickerCount:24,chefUnlocked:true}},
  historical:{data:{...data(historicalLibrary),[STICKER_STORAGE_KEY]:'null'},expected:{stickerIds:Object.keys(migrated.state.unlocked),stickerCount:Object.keys(migrated.state.unlocked).length}},
};
const seeds=Array.from({length:32},(_,modifierMask)=>{
  const code=encodeSeedCode({rngSeed:460046,mode:'compact_3d',difficulty:'rookie',backgroundId:'debt_broker',modifierMode:'off',modifierMask}),parsed=parseSeedCode(code);
  if(!parsed.ok)throw Error(parsed.error);
  return {modifierMask,code,...parsed.value};
});
const valid=seeds[3]!.code,invalid=valid.slice(0,-1)+(valid.endsWith('2')?'3':'2');
const version=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8')).version;
const output={version,milestone:'v4.6.0',scope:'Official four-slot v4.5-compatible save bank plus isolated gallery checkpoints; not a claim of earning the displayed stickers naturally.',keys:{save:SAVE_STORAGE_KEY,stickers:STICKER_STORAGE_KEY,library:libraryKey},
  fixtures,seeds,invalidSeed:invalid,chefModifiers:CHEF_MODIFIERS,stickers:STICKERS,categories:STICKER_CATEGORIES,expectedLegacyRunIds:SAVE_SLOT_IDS.map(id=>legacy.slots[id].meta.runId)};
writeFileSync(new URL('fixtures.json',root),JSON.stringify(output,null,2));
console.log(JSON.stringify({version,fixtures:Object.keys(fixtures),officialSlots:SAVE_SLOT_IDS.length,seedMasks:seeds.length,retroactiveStickerIds:fixtures.historical.expected.stickerIds}));
