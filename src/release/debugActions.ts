import type {PieceItem} from '../types/game';
import type {SeasonState} from '../types/season';
import type {MetaState} from '../types/meta';
import {createConfiguredSeason,debugMainMatch,enterMainMatch,prepareDeathChoice} from '../season/engine';
import {createSeasonConfig} from '../v2/types';
import {createTrackedRng,deriveRngSeed} from '../v2/random';
import {listDeathMetadata} from '../minigames/catalog';
import {modernProtagonist} from '../v32/backgroundCampaign';
import {ensureM2} from '../m2/engine';
import {ensureCampaignPsychology} from '../v3/psychology/campaign';
import {GLYPH_ORDER,GLYPH_TARGET_ROTATIONS} from '../meta/pieces';

export const GLOBAL_DEBUG_ACTIONS=['NORMAL_ENDING','TRUE_ENDING','OVERRIDE','SKIP_MAIN','DEATH_CHOICE','TEST_NIGHT','GRANT_PIECES','TOGGLE_PURE','TOGGLE_ARCHIVES','TOGGLE_LOOPHOLES'] as const;
export type GlobalDebugAction=typeof GLOBAL_DEBUG_ACTIONS[number];
export const isGlobalDebugAction=(value:unknown):value is GlobalDebugAction=>GLOBAL_DEBUG_ACTIONS.includes(value as GlobalDebugAction);
export const isDebugProgressToggle=(action:GlobalDebugAction)=>action.startsWith('TOGGLE_');

export function debugPieces(sessionId:string,count=6):PieceItem[]{
  return Array.from({length:count},(_,index)=>({id:`${sessionId}:debug-piece:${index}`,source:'TRADE',glyphId:GLYPH_ORDER[index]??'NONE',isFlipped:index<4,rotation:0}));
}

/** These authored fixtures do not call any permanent progress or save store. */
export function buildGlobalDebugSeason(action:GlobalDebugAction,previous:SeasonState,sessionId:string):SeasonState {
  if(isDebugProgressToggle(action))throw new Error('永久进度切换不创建预览赛季。');
  const seed=deriveRngSeed(previous.rngSeed??321,sessionId),stream=createTrackedRng(seed);
  const config=createSeasonConfig({mode:previous.config?.mode??'compact_3d',difficulty:previous.config?.difficulty??'pro',rngSeed:seed,skipStory:false,playMode:'story',modifierMode:'off'});
  let base=ensureM2(ensureCampaignPsychology(modernProtagonist(createConfiguredSeason(sessionId,config))));
  base={...base,profileSnapshot:previous.profileSnapshot,backgroundPending:false,prologue:{version:1,stage:'complete',panel:7},
    presentation:{version:1,seenIds:[`${sessionId}:opening-comic`],queue:[],comic:{version:1,introStep:7,motivation:null,signed:false,endings:{}}},
    m2:{...base.m2!,storyQueue:[]},developerOverridePreview:true,
    players:base.players.map(p=>p.isHuman?{...p,pieces:debugPieces(sessionId)}:p),log:['[DEBUG] 隔离预览，不写入自动或手动赛季槽。']};
  const human=base.players.find(p=>p.isHuman)!,rival=base.players.find(p=>!p.isHuman)!;
  switch(action){
    case 'NORMAL_ENDING':
    case 'TRUE_ENDING': {
      const truth=action==='TRUE_ENDING';
      return {...base,phase:'SEASON_END',day:config.days+(truth?1:0),ending:truth?'TRUE':'NORMAL',championId:human.id,endReason:'CHAMPION',finalStage:'FINAL',actionPoints:0,
        ...(truth?{overrideStage:'COMPLETE',overrideEligibleAtFinal:true,mirrorScores:{human:5,ai:2}}:{}),
        players:base.players.map(p=>({...p,isAlive:p.isHuman})),log:[...base.log,truth?'镜像观测单元宕机，尾声审阅。':'常规冠军结算，尾声审阅。']};
    }
    case 'OVERRIDE':return {...base,phase:'OVERRIDE',day:config.days+1,overrideStage:'BATTLE',overrideEligibleAtFinal:true,championId:human.id,endReason:'CHAMPION',finalStage:'FINAL',actionPoints:0,players:base.players.map(p=>({...p,isAlive:p.isHuman}))};
    case 'DEATH_CHOICE':return prepareDeathChoice({...base,phase:'DEATH_MATCH',eliminationPair:[rival.id,human.id],duelId:1,actionPoints:0},human.id,listDeathMetadata().map(g=>g.id),stream.next);
    case 'TEST_NIGHT':return {...base,phase:'NIGHT_SHIFT',day:2,actionPoints:0,players:base.players.map(p=>p.isHuman?{...p,isDetained:true}:p)};
    case 'SKIP_MAIN': {
      let main=previous.phase==='MAIN_MATCH'&&previous.players.filter(p=>p.isAlive).length>=4?structuredClone(previous):enterMainMatch(base,stream.next);
      main={...main,developerSkipMain:true,backgroundPending:false,presentation:base.presentation,prologue:base.prologue,...(main.m2?{m2:{...main.m2,storyQueue:[]}}:{})};
      return debugMainMatch(main,{},stream.next);
    }
    case 'GRANT_PIECES': {
      const current=previous.config?modernProtagonist(structuredClone(previous)):{...base,players:base.players.map(p=>p.isHuman?{...p,pieces:structuredClone(previous.players.find(p=>p.isHuman)?.pieces??[])}:p)};
      return {...current,backgroundPending:false,presentation:base.presentation,prologue:base.prologue,players:current.players.map(p=>p.isHuman?{...p,pieces:[...p.pieces,...debugPieces(`${sessionId}:grant`,5)]}:p)};
    }
  }
  throw new Error('不支持的调试动作。');
}

export function snapshotDebugMeta(meta:MetaState):MetaState {
  const {saveId,overrideCode,unlockedArchives,playerProfile,trueEndingUnlocked,imprints,imprintSourceIds,puzzleSlots,puzzleSolved,processedEventIds,trueEndingBadge}=meta;
  return structuredClone({saveId,overrideCode,unlockedArchives,playerProfile,trueEndingUnlocked,imprints,imprintSourceIds,puzzleSlots,puzzleSolved,processedEventIds,trueEndingBadge});
}

/** Puzzle prerequisites are temporary inside the preview namespace; gameplay rules stay authoritative. */
export function debugMetaKey(meta:MetaState,pieces:readonly PieceItem[]):MetaState {
  const imprints=GLYPH_ORDER.map(glyph=>({id:`imprint-${glyph}`,source:'TRADE' as const,glyphId:glyph,isFlipped:true,rotation:0 as const}));
  return {...meta,unlockedArchives:['01','02','03','04'],imprints,
    imprintSourceIds:{...meta.imprintSourceIds,...Object.fromEntries(pieces.filter(p=>p.glyphId!=='NONE').map(p=>[p.id,p.glyphId]))} as MetaState['imprintSourceIds'],
    puzzleSlots:GLYPH_ORDER.map((glyph,index)=>({pieceId:imprints[index]!.id,glyphId:glyph,rotation:GLYPH_TARGET_ROTATIONS[glyph]})),puzzleSolved:true};
}
