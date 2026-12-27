import {investigate,syncMystery,type MysteryAction} from '../narrative/coldroomMystery';
import {answerBeat,closeBeat,currentBeat,openBeat} from '../narrative/coldroomBeats';
import {cyclePencil} from '../narrative/judasCase';
import {carryFate,chooseEve,eveWindow,restoreFinale,settleFate,type EveAction} from '../narrative/finale';
import {withJudasTactics} from '../narrative/judasAi';
import {mysterySocial,type MysterySocialAction} from '../narrative/mysterySocial';
import type {SecretId} from '../coldroom/coldroomSecrets';
import {readPixelLocation} from '../coldroom/pixelRooms';
import {getColdroomRoom} from '../coldroom/coldroomMap';
import {startColdroom,syncColdroom,migrateColdroom,coldroomFarewells} from '../story/campaign';
import {readExploreState,type ColdroomExploreState} from '../coldroom/exploreState';
import {withColdroomFormalContext,withColdroomNegotiationResponse,seasonColdroomPlacements,seasonPixelPlacements} from '../coldroom/formalActions';
import {INGREDIENT_BANTER,readIngredientBanterProgress} from '../story/ingredientBanter';
import {advancePotatoStory} from '../story/potatoStory';
import {syncSeasonTelemetry,observeSeasonMainResult,observeSeasonRuntime,normalizeSeasonTelemetry} from '../story/seasonEndings';
import {triggerIngredientBanter,type IngredientBanterEntry} from '../story/ingredientBanter';
import {useColdroomLibrary} from '../story/library';
import {createSeededRng as deterministicFallback} from '../utils/rng';
import {brainProfile} from '../ai/kernel/bridge';
import {listMainMetadata} from '../minigames/catalog';
import {reconcileRuntimeWallets} from '../v40/runtimeWallets';
import { create } from 'zustand';
import {
  burnMainPiece, burnSeasonPiece, buyImmunity, completeMainMatch, completeSeasonDuel, createSeason, debugMainMatch,
  enterMainMatch, nextDay, pickEliminationOpponent, setDeveloperSkipMain, simulateSeasonDuel, social, createConfiguredSeason, chooseDeathGame, getSeasonMainGameId,
} from '../season/engine';
import type { MainMatchResult } from '../types/mainMatch';
import type { MinigameResult } from '../types/minigame';
import type { SeasonState } from '../types/season';
import type { SocialAction } from '../types/social';
import type { NightAttempt } from '../types/night';
import type { PieceItem } from '../types/game';
import { buildAiObservation, type CardValue } from '../minigames/blackAndWhite/engine';
import { applyEndingProgression, addProfile, completeOverrideEnding } from '../override/progression';
import {
  createOverrideBattle, purchaseOverride, lockOverrideCard, resolveOverrideRound, advanceOverrideRound, resolveOverrideTiebreak,
  type OverrideBattleState, type OverrideRule,
} from '../override/engine';
import { buildMirrorModel, chooseMirrorCard, type MirrorModel } from '../override/mirror';
import { GLYPH_ORDER, GLYPH_TARGET_ROTATIONS } from '../meta/pieces';
import type { SeasonConfig } from '../v2/types';
import { createSeasonConfig } from '../v2/types';
import { getDeathPlugin } from '../v40/registry';
import type { PluginRuntimeSnapshot } from '../v2/pluginTypes';
import { createTrackedRng, deriveRngSeed, newRunSeed } from '../v2/random';
import {humanCanChooseDeathGame} from '../season/deathSelection';
import type { RandomSource } from '../utils/rng';
import { useSaveStore } from './useSaveStore';
import type { RunSnapshot, SaveSlotId } from '../v2/saves';
import { useMetaStore,EMPTY_PLAYER_PROFILE } from './useMetaStore';
import {chefAiDifficulty} from '../season/chefModifiers';
import { ensureM2, refreshM2, enterRoom, listenRoom, proposeTactic, respondNegotiation, poach, discoverTargetSquads } from '../m2/engine';
import type { RoomId, ProposeTacticInput, NegotiationResponse, PoachInput, TableSignalFeedback } from '../m2/types';
import { deriveStoryEvents, type StoryEvent } from '../m2/story';
import { useDossierStore } from './useDossierStore';
import {mountM3Modifier} from '../m3/modifiers';
import {profileLedgerEventId} from '../meta/profileEvents';
import {mountCampaignModifier} from '../m6/seasonModifiers';
import {skipCampaignStories} from '../m6/StoryPlayback';
import {useProgressStore} from './useProgressStore';
import {ensureCampaignPsychology,syncCampaignPsychology,takeRuntimePsychology,type CampaignPsychAction} from '../v3/psychology/campaign';
import {ensureCampaignIntrigue,syncCampaignIntrigue,applyCampaignIntel,takeRuntimeBook,addCampaignClue,transferLoopholePiece,settleHedgePieces,type LoopholeCost} from '../v3/intrigue/campaign';
import type {IntelAction} from '../v3/intrigue/intel';
import {executeLoophole} from '../v3/intrigue/loopholes';
import {readBookState,type BookState} from '../v3/intrigue/rulebook';
import {startCampaignPresentation,syncCampaignPresentation,finishCampaignPresentation,readCampaignPresentation} from '../v3/presentation/campaign';
import {canPayMinorityBribe} from '../minigames/minorityGame/control';
import type {MinorityState} from '../minigames/minorityGame/engine';
import {minorityBribeReceipt,transferMinorityBribe} from '../v31/minorityPayments';
import {checkpointCampaignComic} from '../v31/comicCampaign';
import {settleMinorityControlCampaign} from '../v31/minorityCampaign';
import type {ComicStoryState} from '../v3/presentation/comicState';
import {activateBackground,migrateBackground,modernProtagonist,revealAuditorClue,recordBackgroundBurn,refundBackgroundWin} from '../v32/backgroundCampaign';
import {readBackground,isBackgroundId,type BackgroundId} from '../v32/backgrounds';
import {readPrologueProgress,mergePrologueProgress,type PrologueProgress} from '../v32/storyState';
import {syncMainline,advanceMainline,createMainlinePreview} from '../v33/mainline';
import {useCaseLibrary} from '../v33/library';
import {buildGlobalDebugSeason,debugMetaKey,snapshotDebugMeta,isGlobalDebugAction,isDebugProgressToggle,type GlobalDebugAction} from '../release/debugActions';
import {useLoopholeRecordStore} from '../v3/intrigue/records';
import {listLoopholeDefinitions} from '../v40/reading';
import type {MetaState} from '../types/meta';
import {
  applySeasonMeta, canEnterNightTerminal, getNightToken, grantBlackBoxCard,
  useBlackBoxCard, getProfileDelta,
} from '../meta/seasonMeta';

interface SeasonStore {
  investigate:(id:SecretId,action:MysteryAction,epoch:number)=>void;
  markOpponent:(id:string,epoch:number,sessionId:string)=>void;
  decideEve:(action:EveAction,epoch:number)=>void;
  closeFate:(epoch:number)=>void;
  mysterySocial:(id:string,action:MysterySocialAction,roam?:boolean)=>void;
  checkpointExplore:(value:ColdroomExploreState,epoch:number)=>void;
  playNearbyBanter:(id:string,round?:number)=>IngredientBanterEntry|null;
  roamRoomAct:(action:SocialAction)=>void;
  roamPropose:(input:ProposeTacticInput)=>void;
  roamRespond:(response:NegotiationResponse)=>void;
  roamListen:(targetId:string)=>void;
  roamPoach:(input:PoachInput)=>void;
  beginPlainBackground:(epoch:number)=>void;
  playIngredientBanter:()=>IngredientBanterEntry|null;
  beginStoryPreview:()=>void;
  advancePotato:(id:string,skip:boolean,epoch:number)=>void;
  mainlinePreview:boolean;
  previewMainlineDay:(day:1|2|3|4|5)=>void;
  finishMainline:(id:string,skip:boolean,epoch:number)=>void;
  debugSession:boolean;
  runGlobalDebug:(action:GlobalDebugAction)=>void;
  exitGlobalDebug:()=>void;
  beginBackground: (id:BackgroundId,epoch:number) => void;
  checkpointPrologue: (progress:PrologueProgress,epoch:number) => void;
  checkpointComic: (story:ComicStoryState,epoch:number) => void;
  finishPresentation: (id:string,epoch:number) => void;
  useIntel: (action:IntelAction) => void;
  markRulebook: (book:BookState,epoch:number) => void;
  payLoophole: (cost:LoopholeCost,sessionId:string,matchId:string,epoch:number) => boolean;
  season: SeasonState;
  error: string | null;
  restart: () => void;
  act: (action: SocialAction) => void;
  purchaseImmunity: () => void;
  enterMain: () => void;
  simulateMain: (loserId?: string) => void;
  setDeveloperSkipMain: (enabled: boolean) => void;
  burnMain: (playerId: string, reason: string, sessionId: string, matchId: string) => boolean;
  completeMain: (result: MainMatchResult, sessionId: string, matchId: string) => void;
  nominate: (targetId?: string) => void;
  burn: (playerId: string, reason: string, sessionId: string, duelId: number) => boolean;
  complete: (result: MinigameResult, sessionId: string, duelId: number) => void;
  simulateDuel: (sessionId: string, duelId: number) => void;
  advance: () => void;
  nightAttempts: Record<string, NightAttempt>;
  beginTerminal: () => NightAttempt | null;
  failTerminal: (attemptId: string) => void;
  claimTerminal: (attemptId: string) => boolean;
  redeemCard: (cardId: string) => void;
  startNightPreview: (detained: boolean) => void;
  inspectPiece: (pieceId: string) => void;
  overrideBattle: OverrideBattleState | null;
  mirrorModel: MirrorModel | null;
  mirrorLog: string[];
  beginOverride: (sessionId: string) => void;
  dispatchOverride: (action: OverrideCommand, sessionId: string, revision: number) => void;
  startEndingPreview: (kind: 'NORMAL' | 'OVERRIDE') => void;
  hasRun: boolean;
  loadEpoch: number;
  saveRevision: number;
  runtimeSnapshots: Record<string, PluginRuntimeSnapshot>;
  nightRuntimes: Record<string, unknown>;
  startSeason: (config: SeasonConfig,chooseBackground?:boolean) => void;
  answerPaper:(id:string,index:number,epoch:number)=>void;
  closePaper:(id:string,epoch:number)=>void;
  loadRun: (slot: SaveSlotId,modernize?:boolean) => boolean;
  saveRun: (slot?: SaveSlotId) => boolean;
  discardRun: () => void;
  checkpointRuntime: (snapshot: PluginRuntimeSnapshot, epoch: number) => void;
  checkpointNight: (id: string, snapshot: unknown, epoch: number) => void;
  chooseDeath: (gameId?: string) => void;
  visitRoom: (roomId: RoomId) => void;
  listenRoom: () => void;
  roomAct: (action: SocialAction) => void;
  proposeTactic: (input: ProposeTacticInput) => void;
  respondNegotiation: (response: NegotiationResponse) => void;
  poach: (input: PoachInput) => void;
  recordTableSignal: (feedback: TableSignalFeedback, sessionId: string, matchId: string, epoch: number) => void;
  finishStory: (id: string, epoch: number) => void;
  enqueueStory: (event: StoryEvent, epoch: number) => void;
}

export type OverrideCommand = { kind: 'PURCHASE'; rule: OverrideRule } | { kind: 'PLAY'; card: CardValue }
  | { kind: 'BOSS' | 'REVEAL' | 'ADVANCE' | 'TIEBREAK' };

let sequence = 1;
const knownWeaknessIds=()=>Object.entries(useDossierStore.getState().entries).filter(([,entry])=>entry.weakness).map(([id])=>id);
const sessionPrefix = `season-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${deterministicFallback('src/store/useSeasonStore.ts')().toString(36).slice(2)}`}`;
function appendStories(season: SeasonState, events: StoryEvent[]): SeasonState {
  if (!season.m2 || !events.length) return season;
  const seen = new Set([...(season.m2.seenStoryIds ?? []), ...(season.m2.storyQueue ?? []).map((event) => event.id)]);
  const fresh = events.filter((event) => !seen.has(event.id));
  return skipCampaignStories(fresh.length ? {...season, m2: {...season.m2, storyQueue: [...(season.m2.storyQueue ?? []), ...fresh]}} : season);
}
function prepareCampaign(season: SeasonState,isolated=false): SeasonState {
  if (!season.config) return season;
  const next = ensureM2(ensureCampaignPsychology(mountCampaignModifier(season)));
  if(!isolated)useDossierStore.getState().observe(null, next);
  const ready=syncMystery(undefined,syncColdroom(startCampaignPresentation(appendStories(ensureCampaignIntrigue(next,knownWeaknessIds()), deriveStoryEvents(null, next)))));
  // Freeze prior-run knowledge at entry. Learning something today must not
  // change tomorrow's voice, or a pending choice when the slot is reloaded.
  if(!isolated&&ready.beats&&useColdroomLibrary.getState().data.breaches?.length)
    return {...ready,beats:{...ready.beats,returning:true},lastNight:{known:[...useColdroomLibrary.getState().data.breaches!]}};
  return ready;
}
export const useSeasonStore = create<SeasonStore>((set, get) => {
  let debugBackup:{run:RunSnapshot;hasRun:boolean;error:string|null;meta:MetaState;metaName:string}|null=null;
  const metaPersistence=()=>(useMetaStore as unknown as {persist:{getOptions:()=>{name:string;storage?:{removeItem:(name:string)=>unknown}};setOptions:(options:{name:string})=>void}}).persist;
  const beginDebug=()=>{
    if(get().debugSession)return;
    const metaName=metaPersistence().getOptions().name;
    debugBackup={run:structuredClone(snapshot()),hasRun:get().hasRun,error:get().error,meta:snapshotDebugMeta(useMetaStore.getState()),metaName};
    metaPersistence().setOptions({name:`${metaName}:debug-preview`});
    set({debugSession:true});
  };
  const toggleArchives=()=>{
    const live=snapshotDebugMeta(useMetaStore.getState()),canonical=debugBackup?.meta??live;
    const unlockedArchives:MetaState['unlockedArchives']=live.unlockedArchives.length===4?[]:['01','02','03','04'];
    const next={...canonical,unlockedArchives};
    if(debugBackup){
      debugBackup.meta=next;
      metaPersistence().setOptions({name:debugBackup.metaName});useMetaStore.setState(next);
      metaPersistence().setOptions({name:`${debugBackup.metaName}:debug-preview`});useMetaStore.setState({...live,unlockedArchives});
    }else useMetaStore.setState(next);
  };
  const commit = (previous: SeasonState, raw: SeasonState, action?:CampaignPsychAction) => {
    if (raw === previous) { set({ error: null }); return; }
    const meta = useMetaStore.getState();
    let next = applySeasonMeta(previous, mountCampaignModifier(syncSeasonTelemetry(previous,raw,get().debugSession,action)), meta.imprints.map((piece) => piece.glyphId));
    if(!get().debugSession){
      const library=useColdroomLibrary.getState().data;
      next=settleFate(previous,next,!library.breaches?.length&&!library.fates);
    }
    next = carryFate(applyEndingProgression(previous, next, meta));
    if (next.config) {
      next = syncCampaignPsychology(previous,next,action);
      next = refreshM2(previous, next);
      next = appendStories(next, next.phase === 'OVERRIDE' ? [] : deriveStoryEvents(previous, next));
      if(!get().debugSession)useDossierStore.getState().observe(previous, next);
      next=syncCampaignIntrigue(previous,next,knownWeaknessIds());
      next=syncCampaignPresentation(previous,next);
      next=revealAuditorClue(next);
      next=syncMainline(previous,next);
      if(!get().debugSession)useCaseLibrary.getState().observe(next.mainline?.records??[]);
    }
    meta.observePieces(next.players.find((player) => player.isHuman)!.pieces);
    const delta = getProfileDelta(previous, next);
    next = { ...next, runProfile: addProfile(next.runProfile, delta) };
    next=syncColdroom(syncMystery(previous,coldroomFarewells(previous,next)));
    if(!get().debugSession)next=openBeat(previous,next);
    if(!get().debugSession)useColdroomLibrary.getState().observe(next,useMetaStore.getState().trueEndingUnlocked||!!useProgressStore.getState().honors.true_clear);
    set({ season: next, error: null });
    if(!get().debugSession)useProgressStore.getState().recordSeasonHonor(next);
    if (Object.values(delta).some((value) => value > 0)) {
      meta.recordProfile(delta, profileLedgerEventId(next));
    }
  };
  const transition = (apply: (state: SeasonState, rng: RandomSource) => SeasonState, action?:CampaignPsychAction) => {
    try {
      const previous = get().season;
      const stream = previous.rngSeed === undefined ? null : createTrackedRng(previous.rngSeed, previous.rngStep ?? 0);
      const raw = apply(previous, stream?.next ?? deterministicFallback('src/store/useSeasonStore.ts'));
      commit(previous, raw !== previous && stream ? {...raw, rngStep: stream.getStep()} : raw,action);
    }
    catch (error) { set({ error: error instanceof Error ? error.message : '操作未完成。' }); }
  };
  const resetTransient = () => ({nightAttempts: {}, nightRuntimes: {}, runtimeSnapshots: {}, overrideBattle: null, mirrorModel: null, mirrorLog: [], error: null});
  const snapshot = (): RunSnapshot => {
    const state = get();
    return {season: state.season, runtimeSnapshots: state.runtimeSnapshots, nightAttempts: state.nightAttempts,
      nightRuntimes: state.nightRuntimes, overrideBattle: state.overrideBattle, mirrorModel: state.mirrorModel,
      mirrorLog: state.mirrorLog, saveRevision: state.saveRevision};
  };
  return {
    decideEve:(action,epoch)=>{
      const {season,hasRun,debugSession,loadEpoch}=get();
      if(epoch!==loadEpoch||!hasRun||debugSession)return;
      const chosen=chooseEve(season,action);
      if(chosen===season)return;
      commit(season,action.type==='seal'&&chosen.phase==='NIGHT_SHIFT'?nextDay(chosen):chosen);
    },
    closeFate:epoch=>{
      const {season,loadEpoch,debugSession}=get();
      if(debugSession||epoch!==loadEpoch||!season.fate||season.fate.seen)return;
      set({season:{...season,fate:{...season.fate,seen:true}}});
    },
    answerPaper:(id,index,epoch)=>{
      const before=get();
      if(before.debugSession||!before.hasRun||epoch!==before.loadEpoch)return;
      const next=answerBeat(before.season,id,index);
      if(next!==before.season)commit(before.season,next);
    },
    closePaper:(id,epoch)=>{
      const before=get();
      if(before.debugSession||!before.hasRun||epoch!==before.loadEpoch)return;
      const next=closeBeat(before.season,id);
      if(next!==before.season)set({season:next,error:null});
    },
    markOpponent:(id,epoch,sessionId)=>{
      const current=get();
      if(current.loadEpoch!==epoch||current.season.sessionId!==sessionId||!current.hasRun||current.debugSession)return;
      // Autosave the pencil stroke without running the season transition machinery.
      const season=cyclePencil(current.season,id);
      if(season!==current.season)set({season});
    },
    investigate:(id,action,epoch)=>{
      const current=get();
      if(epoch!==current.loadEpoch||current.debugSession||!current.hasRun)return;
      const next=investigate(current.season,id,action);
      if(next===current.season)return;
      // A look must never re-deal a table, spend AP, or advance narrative timers.
      if(action==='look'||action==='read')set({season:next,error:null});
      else commit(current.season,next);
    },
    mysterySocial:(id,action,roam=false)=>{
      if(get().debugSession)return;
      transition(s=>roam?withColdroomFormalContext(s,id,located=>mysterySocial(located,id,action)):mysterySocial(s,id,action));
    },
    checkpointExplore:(value,epoch)=>{const current=get();if(epoch!==current.loadEpoch||!current.hasRun||!current.season.coldroom)return;const scope=current.season.runInstanceId??current.season.sessionId;if(value.scope!==scope)return;const exploration=readExploreState(value,scope);if(JSON.stringify(current.season.exploration)!==JSON.stringify(exploration))set({season:{...current.season,exploration}});},
    playNearbyBanter:(id,round=0)=>{const current=get(),s=current.season;if(current.debugSession||!s.coldroom||s.developerSkipMain||s.developerOverridePreview||s.config?.playMode==='pure'||!['PRE_MATCH_SOCIAL','MAIN_MATCH','DEATH_MATCH'].includes(s.phase))return null;const progress=readIngredientBanterProgress(s.ingredientBanter),entry=INGREDIENT_BANTER.find(e=>e.id===id);if(!entry||progress.seenIds.includes(entry.id)||(progress.lastTriggeredRound??0)>=s.day||!entry.participants.every(id=>s.players.some(p=>p.id===id&&p.isAlive)))return null;const pixel=s.exploration?.pixel?readPixelLocation(s.exploration):null,position=pixel?.position??s.exploration?.position,placed=(pixel?seasonPixelPlacements(s,round):seasonColdroomPlacements(s,round)).filter(p=>entry.participants.some(id=>id===p.id));if(!position||s.exploration?.scope!==(s.runInstanceId??s.sessionId)||(pixel?.roomId??getColdroomRoom(position)?.id)!=='shelf_alcove'||placed.length!==2||placed.some(p=>p.roomId!=='shelf_alcove')||!placed.some(p=>Math.hypot(p.position.x-position.x,p.position.y-position.y)<110))return null;set({season:{...s,ingredientBanter:{seenIds:[...progress.seenIds,entry.id],lastTriggeredRound:s.day}}});return entry;},
    roamRoomAct:action=>transition((s,rng)=>withColdroomFormalContext(s,action.targetId,located=>{if(located.m2?.pendingNegotiationId)throw new Error('请先回应正在进行的谈判。');const next=social(located,action,rng);return action.kind==='PROBE'?discoverTargetSquads(next,action.targetId):next;}),action),
    roamPropose:input=>transition(s=>{
      const next=withColdroomFormalContext(s,input.targetIds[0]??'',located=>proposeTactic(located,input),input.targetIds.slice(1));
      const pendingId=next.m2?.pendingNegotiationId;
      return pendingId?{...next,m2:{...next.m2!,roamingNegotiationIds:[...new Set([...(Array.isArray(next.m2!.roamingNegotiationIds)?next.m2!.roamingNegotiationIds:[]),pendingId])]}}:next;
    }),
    roamRespond:response=>transition(s=>s.m2?.pendingNegotiationId&&Array.isArray(s.m2.roamingNegotiationIds)&&s.m2.roamingNegotiationIds.includes(s.m2.pendingNegotiationId)
      ?withColdroomNegotiationResponse(s,located=>respondNegotiation(located,response)):respondNegotiation(s,response)),
    roamListen:targetId=>transition(s=>withColdroomFormalContext(s,targetId,located=>listenRoom(located))),
    roamPoach:input=>transition(s=>withColdroomFormalContext(s,input.targetId,located=>poach(located,input))),
    beginPlainBackground:(epoch)=>{const state=get();if(epoch!==state.loadEpoch||!state.season.backgroundPending)return;commit(state.season,syncColdroom({...state.season,backgroundPending:false}));},
    playIngredientBanter:()=>{
      const state=get().season;
      if(get().debugSession||!state.coldroom||state.config?.playMode==='pure'||state.developerSkipMain||state.developerOverridePreview||!['PRE_MATCH_SOCIAL','MAIN_MATCH','DEATH_MATCH_SELECT','DEATH_MATCH'].includes(state.phase))return null;
      const result=triggerIngredientBanter({rngSeed:state.rngSeed??1,round:state.day,aliveIds:state.players.filter(p=>p.isAlive).map(p=>p.id),
        nominatedIds:['DEATH_MATCH_SELECT','DEATH_MATCH'].includes(state.phase)?state.eliminationPair:undefined},state.ingredientBanter);
      if(!result.banter)return null;
      set({season:{...state,ingredientBanter:result.progress}});
      return result.banter;
    },
    beginStoryPreview:()=>beginDebug(),
    advancePotato:(id,skip,epoch)=>{const s=get().season;if(epoch!==get().loadEpoch||!s.storyState)return;const storyState=advancePotatoStory(s.storyState,id,skip);if(storyState!==s.storyState)set({season:{...s,storyState}});},
    mainlinePreview:false,
    previewMainlineDay:day=>{
      if(![1,2,3,4,5].includes(day))return;
      get().runGlobalDebug('TEST_NIGHT');
      const state=get();if(!state.debugSession)return;
      const config=createSeasonConfig({...state.season.config,mode:'grand_5d',skipStory:false,playMode:'story'});
      let base=modernProtagonist(createConfiguredSeason(`${state.season.sessionId}-story`,config));
      base=ensureM2(ensureCampaignPsychology({...base,day,phase:'PRE_MATCH_SOCIAL'}));
      const next=createMainlinePreview({...base,prologue:{version:1,stage:'complete',panel:7},presentation:{version:1,seenIds:[],queue:[]},m2:base.m2?{...base.m2,storyQueue:[]}:undefined},day);
      set({season:next,mainlinePreview:true,loadEpoch:state.loadEpoch+1});
    },
    finishMainline:(id,skip,epoch)=>{
      if(epoch!==get().loadEpoch)return;const before=get().season,next=advanceMainline(before,id,skip);if(next===before)return;
      if(get().mainlinePreview&&!next.mainline?.queue.length){get().exitGlobalDebug();set({mainlinePreview:false});return;}
      set({season:next});if(!get().debugSession)useCaseLibrary.getState().observe(next.mainline?.records??[]);
    },
    debugSession:false,
    runGlobalDebug:action=>{
      if(!isGlobalDebugAction(action)){set({error:'调试动作无效。'});return;}
      if(isDebugProgressToggle(action)){
        if(action==='TOGGLE_PURE')useProgressStore.getState().setPureUnlocked(!useProgressStore.getState().pureUnlocked);
        else if(action==='TOGGLE_ARCHIVES')toggleArchives();
        else if(action==='TOGGLE_LOOPHOLES'){
          const store=useLoopholeRecordStore.getState();
          const definitions=listLoopholeDefinitions().filter(def=>listMainMetadata().some(game=>game.id===def.gameId));
          if(definitions.every(def=>store.entries[def.gameId]))store.resetAllProgress();
          else for(const def of definitions)store.unlock(def.gameId,{matchId:`debug-unlock-${sequence}`,day:1,benefit:1});
        }
        set({error:null});return;
      }
      try{
        beginDebug();
        const current=get(),next=buildGlobalDebugSeason(action,current.season,`${sessionPrefix}-global-debug-${++sequence}`);
        const pieces=next.players.find(p=>p.isHuman)!.pieces;
        if(['TRUE_ENDING','OVERRIDE','TEST_NIGHT','GRANT_PIECES'].includes(action))useMetaStore.setState({...debugMetaKey(debugBackup!.meta,pieces),...(action==='TRUE_ENDING'?{trueEndingUnlocked:true,trueEndingBadge:{runId:next.sessionId,unlockedAt:Date.now()}}:{})});
        else useMetaStore.setState(debugBackup!.meta);
        if(action==='GRANT_PIECES'){
          const runtimeSnapshots=Object.fromEntries(Object.entries(current.runtimeSnapshots).map(([id,runtime])=>{const state=runtime.state as {players?:import('../types/game').Player[]};return [id,Array.isArray(state?.players)?{...runtime,state:{...state,players:state.players.map(p=>p.isHuman?{...p,pieces}:p)}}:runtime];}));
          set({season:next,runtimeSnapshots,mainlinePreview:false,debugSession:true,hasRun:true,error:null,loadEpoch:current.loadEpoch+1,...(current.overrideBattle?{overrideBattle:{...current.overrideBattle,pieces}}:{})});
        }else set({...resetTransient(),season:next,mainlinePreview:false,debugSession:true,hasRun:true,loadEpoch:current.loadEpoch+1,
          ...(action==='OVERRIDE'?{overrideBattle:createOverrideBattle(`${next.sessionId}-mirror`,pieces,{systemSelfCheck:true}),mirrorModel:buildMirrorModel(next.profileSnapshot??useMetaStore.getState().playerProfile,true)}:{})});
      }catch(error){get().exitGlobalDebug();set({error:error instanceof Error?error.message:'调试预览未能启动。'});}
    },
    exitGlobalDebug:()=>{
      if(!debugBackup)return;
      const backup=debugBackup;debugBackup=null;
      metaPersistence().setOptions({name:backup.metaName});useMetaStore.setState(backup.meta);
      const removal=metaPersistence().getOptions().storage?.removeItem(`${backup.metaName}:debug-preview`);if(removal instanceof Promise)void removal.catch(()=>undefined);
      set({...backup.run,hasRun:backup.hasRun,error:backup.error,debugSession:false,mainlinePreview:false,loadEpoch:get().loadEpoch+1});
    },
    season: createSeason(`${sessionPrefix}-${sequence}`),
    error: null,
    nightAttempts: {},
    overrideBattle: null, mirrorModel: null, mirrorLog: [],
    hasRun: false, loadEpoch: 0, saveRevision: 0, runtimeSnapshots: {}, nightRuntimes: {},
    restart: () => {
      const chooseBackground=Boolean(get().season.coldroom||readBackground(get().season.background)?.active||get().season.backgroundPending);
      const config = get().season.config;
      const season = config ? createConfiguredSeason(`${sessionPrefix}-${++sequence}`, {...config, rngSeed: newRunSeed(),seedCodeImported:false}) : createSeason(`${sessionPrefix}-${++sequence}`);
      if (config) season.profileSnapshot = {...useMetaStore.getState().playerProfile};
      set({...resetTransient(), season: prepareCampaign(chooseBackground?{...startColdroom(modernProtagonist(season)),backgroundPending:true}:season,get().debugSession), hasRun: Boolean(config), loadEpoch: get().loadEpoch + 1});
    },
    startSeason: (config,chooseBackground=false) => {
      const season = createConfiguredSeason(`${sessionPrefix}-${++sequence}`, config);
      season.profileSnapshot = {...(config.seedCodeImported?EMPTY_PLAYER_PROFILE:useMetaStore.getState().playerProfile)};
      set({...resetTransient(), season: prepareCampaign(chooseBackground?{...startColdroom(modernProtagonist(season)),backgroundPending:true}:season,get().debugSession), hasRun: true, loadEpoch: get().loadEpoch + 1, saveRevision: 0});
    },
    discardRun: () => {get().exitGlobalDebug();set({...resetTransient(), season: createSeason(`${sessionPrefix}-${++sequence}`), hasRun: false, loadEpoch: get().loadEpoch + 1, saveRevision: 0});},
    saveRun: (slot = 'autosave') => {
      if(get().debugSession){if(slot!=='autosave')set({error:'隔离调试预览不写入玩家存档槽。'});return false;}
      if (!get().hasRun) { set({error: '没有可保存的赛季。'}); return false; }
      const busy = Object.values(get().runtimeSnapshots).some((runtime) => {
        if (runtime.matchId !== get().season.mainMatchId && runtime.matchId !== `${get().season.sessionId}-duel-${get().season.duelId}`) return false;
        const state = runtime.state as {status?: string; phase?: string};
        return state.status === 'AWAITING_REVEAL' || state.phase === 'REVEAL';
      }) || get().overrideBattle?.match.status === 'AWAITING_REVEAL';
      if (slot !== 'autosave' && busy) { set({error: '正在揭晓结算，请等待本回合裁决后再手动存档。'}); return false; }
      const okay = useSaveStore.getState().save(slot, snapshot());
      set({error: okay ? null : useSaveStore.getState().notice}); return okay;
    },
    loadRun: (slot,modernize=false) => {
      if(get().debugSession)get().exitGlobalDebug();
      const loaded = useSaveStore.getState().load(slot);
      if (!loaded) { set({error: useSaveStore.getState().notice}); return false; }
      const revision = Math.max(get().saveRevision, loaded.saveRevision, useSaveStore.getState().slots.autosave?.meta.revision ?? 0) + 1;
      let season = skipCampaignStories(ensureM2(ensureCampaignPsychology(normalizeSeasonTelemetry(loaded.season))));
      useProgressStore.getState().recordSeasonHonor(season);
      useDossierStore.getState().observe(null, season);
      season=ensureCampaignIntrigue(season,knownWeaknessIds());
      if(season.presentation)season={...season,presentation:readCampaignPresentation(season.presentation)};
      if(modernize)season=revealAuditorClue(modernProtagonist(migrateBackground(season)));
      season=syncMainline(null,season,loaded.runtimeSnapshots[season.mainMatchId]);
      if(modernize)season={...season,coldroom:true};
      season=restoreFinale(syncMystery(undefined,season));
      if(modernize)season=migrateColdroom(season);
      if(season.coldroom)useColdroomLibrary.getState().observe(season);
      useCaseLibrary.getState().observe(season.mainline?.records??[]);
      const restoredRuntimes=modernize?Object.fromEntries(Object.entries(loaded.runtimeSnapshots).map(([id,runtime])=>{const value=runtime.state as {players?:import('../types/game').Player[]};return [id,Array.isArray(value?.players)?{...runtime,state:{...value,players:value.players.map(p=>p.isHuman?{...p,name:season.coldroom?'黄皮土豆':'陈砚',codename:p.codename,roleTitle:season.players.find(a=>a.isHuman)!.roleTitle,background:season.background}:p)}}:runtime];})):loaded.runtimeSnapshots;
      set({...loaded, runtimeSnapshots:restoredRuntimes,season, error: null, hasRun: true, loadEpoch: get().loadEpoch + 1, saveRevision: revision}); return true;
    },
    checkpointRuntime: (runtime, epoch) => {
      if (epoch !== get().loadEpoch) return;
      const state = get().season;
      const expected = state.phase === 'MAIN_MATCH' ? state.mainMatchId : state.phase === 'DEATH_MATCH' ? `${state.sessionId}-duel-${state.duelId}` : '';
      const pluginId = state.phase === 'MAIN_MATCH' ? getSeasonMainGameId(state) : state.deathGameId ?? 'blackAndWhite';
      if (!expected || runtime.matchId !== expected || runtime.pluginId !== pluginId) return;
      runtime=reconcileRuntimeWallets(runtime,state.players);
      const beforeUi = get().runtimeSnapshots[expected]?.ui?.tableSignals as {highlight?: unknown[]} | undefined;
      const afterUi = runtime.ui?.tableSignals as {highlight?: unknown[]} | undefined;
      const breaches = (runtime.state as {breaches?: {contractId: string}[]}).breaches;
      const finishedVignettes = state.m2 && beforeUi?.highlight?.length && Array.isArray(afterUi?.highlight) && afterUi.highlight.length === 0;
      const seenStoryIds = finishedVignettes && Array.isArray(breaches) ? [...new Set([...(state.m2!.seenStoryIds ?? []),
        ...breaches.filter((event) => state.contracts.some((contract) => contract.id === event.contractId))
          .map((event) => `${state.sessionId}:story:betrayal:${event.contractId}`)])] : null;
      const evolved=observeSeasonRuntime(syncMainline(state,takeRuntimeBook(takeRuntimePsychology(state,runtime),runtime),runtime),runtime,get().debugSession);
      const mental={...evolved,players:evolved.players.map(p=>({...p,aiBrain:{enabled:true as const,profile:brainProfile(runtime,evolved.players)}}))};
      if(!get().debugSession)useCaseLibrary.getState().observe(mental.mainline?.records??[]);
      set({runtimeSnapshots: {...get().runtimeSnapshots, [expected]: runtime},
        ...(seenStoryIds ? {season: {...mental, m2: {...mental.m2!, seenStoryIds}}} : mental!==state?{season:mental}:{})});
    },
    checkpointNight: (id, runtime, epoch) => {
      if (epoch !== get().loadEpoch || get().season.phase !== 'NIGHT_SHIFT' || !get().nightAttempts[id]) return;
      set({nightRuntimes: {...get().nightRuntimes, [id]: runtime}});
    },
    act: (action) => transition((state, rng) => social(state, action, rng),action),
    useIntel: action=>transition(state=>applyCampaignIntel(state,action)),
    finishPresentation: (id,epoch)=>{if(epoch!==get().loadEpoch)return;const before=get().season,next=finishCampaignPresentation(before,id);if(next!==before)set({season:next});},
    checkpointComic: (story,epoch)=>{if(epoch!==get().loadEpoch||!get().hasRun)return;const before=get().season,next=checkpointCampaignComic(before,story);if(next!==before)set({season:next});},
    beginBackground:(id,epoch)=>{const season=get().season;if(epoch!==get().loadEpoch||!season.backgroundPending||!isBackgroundId(id))return;let next=activateBackground(season,id);if(next.config?.skipStory||next.config?.playMode==='pure')next={...next,prologue:{version:1,stage:'complete',panel:7}};next=syncColdroom(next);if(!get().debugSession)useColdroomLibrary.getState().observe(next,useMetaStore.getState().trueEndingUnlocked||!!useProgressStore.getState().honors.true_clear);set({season:next});},
    checkpointPrologue:(progress,epoch)=>{if(epoch!==get().loadEpoch||!get().hasRun)return;const season=get().season,next=mergePrologueProgress(readPrologueProgress(season.prologue,season.presentation?.comic),progress);if(JSON.stringify(season.prologue)!==JSON.stringify(next))set({season:{...season,prologue:next}});},
    markRulebook: (book,epoch)=>{
      if(epoch!==get().loadEpoch||!get().hasRun)return;
      const season=ensureCampaignIntrigue(get().season),previous=readBookState(season.intrigue?.book),next=readBookState(book);
      if(season.intrigue)set({season:{...season,intrigue:{...season.intrigue,book:readBookState({marks:[...previous.marks,...next.marks],clues:[...previous.clues,...next.clues]})}}});
    },
    payLoophole: (cost,sessionId,matchId,epoch)=>{
      const state=get().season;
      if(epoch!==get().loadEpoch||sessionId!==state.sessionId||state.phase!=='MAIN_MATCH'||state.mainMatchId!==matchId)return false;
      const runtime=get().runtimeSnapshots[matchId];if(!runtime||runtime.pluginId!=='commonsPlunder')return false;
      const candidate=executeLoophole(runtime,{humanId:state.players.find(p=>p.isHuman)!.id,day:state.day,seed:deriveRngSeed(state.rngSeed??1,`main-${state.day}`),difficulty:state.config?.difficulty??'pro'},{gameId:'commonsPlunder',targetId:cost.toId});
      if(!candidate?.cost||JSON.stringify(candidate.cost)!==JSON.stringify(cost))return false;
      const players=transferLoopholePiece(state.players,cost);if(!players)return false;
      commit(state,{...state,players,log:[...state.log,`雇佣拆台：向${players.find(p=>p.id===cost.toId)!.name}转交1枚现有匹斯。`]});return true;
    },
    visitRoom: (roomId) => transition((state) => enterRoom(state, roomId)),
    listenRoom: () => transition((state) => listenRoom(state)),
    roomAct: (action) => transition((state, rng) => {
      if (!state.m2?.currentRoomId || state.m2.locations[action.targetId] !== state.m2.currentRoomId) throw new Error('请先进入对方所在房间。');
      if (state.m2.pendingNegotiationId) throw new Error('请先回应正在进行的谈判。');
      const next = social(state, action, rng);
      return action.kind === 'PROBE' ? discoverTargetSquads(next, action.targetId) : next;
    },action),
    proposeTactic: (input) => transition((state) => proposeTactic(state, input)),
    respondNegotiation: (response) => transition(state=>state.m2?.pendingNegotiationId&&Array.isArray(state.m2.roamingNegotiationIds)&&state.m2.roamingNegotiationIds.includes(state.m2.pendingNegotiationId)
      ?withColdroomNegotiationResponse(state,located=>respondNegotiation(located,response)):respondNegotiation(state,response)),
    poach: (input) => transition((state) => poach(state, input)),
    recordTableSignal: (feedback, sessionId, matchId, epoch) => {
      const state = get().season;
      if (get().loadEpoch !== epoch || state.sessionId !== sessionId || state.mainMatchId !== matchId || state.phase !== 'MAIN_MATCH' || !state.m2) return;
      if (state.m2.signalFeedback.some((entry) => entry.id === feedback.id) || state.m2.signalsUsed >= 2) return;
      set({season: {...state, m2: {...state.m2, signalsUsed: state.m2.signalsUsed + 1, signalFeedback: [...state.m2.signalFeedback, feedback]},
        log: [...state.log, `桌面信号回应：${feedback.dialogueLine}`]}});
    },
    finishStory: (id, epoch) => {
      const state = get().season;
      if (epoch !== get().loadEpoch || !state.m2?.storyQueue?.some((event) => event.id === id)) return;
      set({season: {...state, m2: {...state.m2, storyQueue: state.m2.storyQueue.filter((event) => event.id !== id),
        seenStoryIds: [...new Set([...(state.m2.seenStoryIds ?? []), id])]}}});
    },
    enqueueStory: (event, epoch) => {
      if (epoch !== get().loadEpoch) return;
      set({season: appendStories(get().season, [event])});
    },
    purchaseImmunity: () => transition((state) => buyImmunity(state)),
    enterMain: () => transition((state, rng) => {
      if(currentBeat(state))return state;
      if (state.m2?.pendingNegotiationId) throw new Error('请先成交、还价或终止当前谈判。');
      return state.config?.modifierMode===undefined?mountM3Modifier(enterMainMatch(state, rng)):mountCampaignModifier(enterMainMatch(state,rng));
    }),
    simulateMain: (loserId) => transition((state, rng) => debugMainMatch(state, { loserId }, rng)),
    setDeveloperSkipMain: (enabled) => transition((state) => setDeveloperSkipMain(state, enabled)),
    burnMain: (playerId, reason, sessionId, matchId) => {
      const state = get().season;
      if (state.sessionId !== sessionId || state.mainMatchId !== matchId) return false;
      if(reason.startsWith('MINORITY_BRIBE:')){
        const runtime=get().runtimeSnapshots[matchId],receipt=minorityBribeReceipt(reason);
        if(state.phase!=='MAIN_MATCH'||state.developerSkipMain||state.activeModifier?.disablePieceBurn||runtime?.pluginId!=='minorityGame'||!receipt||state.mainBurnCounts[playerId]?.[reason]||!canPayMinorityBribe(runtime.state as MinorityState,playerId,reason))return false;
        const players=transferMinorityBribe(state.players,playerId,reason);if(!players)return false;
        commit(state,{...state,players,mainBurnCounts:{...state.mainBurnCounts,[playerId]:{...state.mainBurnCounts[playerId],[reason]:1}}});return true;
      }
      if(reason.includes(':')) {
        const runtime=get().runtimeSnapshots[matchId];
        if(runtime&&(runtime.state as {round?:number}).round!==Number(reason.split(':')[1]))return false;
      }
      try { commit(state, recordBackgroundBurn(burnMainPiece(state, playerId, reason, matchId,get().runtimeSnapshots[matchId]),matchId,playerId)); return true; }
      catch (error) { set({ error: error instanceof Error ? error.message : '无法使用主赛匹斯特权。' }); return false; }
    },
    completeMain: (result, sessionId, matchId) => {
      if (get().season.sessionId !== sessionId) return;
      const before = get().season;
      transition((state) => {
        const settled=completeMainMatch(state,result,matchId);
        if(settled===state)return state;
        return observeSeasonMainResult(refundBackgroundWin(state,settleMinorityControlCampaign(state,settleHedgePieces(state,settled,get().runtimeSnapshots[matchId]),get().runtimeSnapshots[matchId]),matchId,result.winnerIds,'MAIN_MATCH'),result,get().debugSession);
      });
      if (before !== get().season && get().season.settledMainMatchIds.includes(matchId) && result.profileDelta) {
        useMetaStore.getState().recordProfile(result.profileDelta, `${sessionId}-${matchId}-profile`);
        set({ season: { ...get().season, runProfile: addProfile(get().season.runProfile, result.profileDelta) } });
      }
    },
    nominate: (targetId) => transition((state, rng) => pickEliminationOpponent(state, targetId, rng, get().debugSession)),
    chooseDeath: (gameId) => transition((state, rng) => {
      const chooser = state.players.find((player) => player.id === state.deathChooserId);
      if (!chooser) throw new Error('缺少有钦点权的参赛者。');
      if (humanCanChooseDeathGame(state) || chooser.isHuman) {
        if (!gameId) throw new Error('请选择淘汰赛项目。');
        const human=state.players.find(player=>player.isHuman)!;
        return state.config?.modifierMode===undefined?mountM3Modifier(chooseDeathGame(state,gameId,human.id)):mountCampaignModifier(chooseDeathGame(state,gameId,human.id));
      }
      const candidates = state.deathCandidates?.map((id) => {
        const plugin = getDeathPlugin(id);
        const affinity = plugin.archetype === 'math' ? chooser.personality.logic : plugin.archetype === 'bluff' ? chooser.personality.risk : (chooser.personality.logic + chooser.personality.loyalty) / 2;
        return {id, utility: affinity + rng() * 0.2};
      }).sort((a, b) => b.utility - a.utility);
      if (!candidates?.length) throw new Error('没有可用的淘汰赛候选。');
      return state.config?.modifierMode===undefined?mountM3Modifier(chooseDeathGame(state,candidates[0]!.id)):mountCampaignModifier(chooseDeathGame(state,candidates[0]!.id));
    }),
    burn: (playerId, reason, sessionId, duelId) => {
      const state = get().season;
      if (state.sessionId !== sessionId || state.duelId !== duelId) return false;
      if(reason.includes(':')) {
        const runtime=get().runtimeSnapshots[`${sessionId}-duel-${duelId}`];
        if(runtime&&(runtime.state as {round?:number}).round!==Number(reason.split(':')[1]))return false;
      }
      try { commit(state, recordBackgroundBurn(burnSeasonPiece(state, playerId, reason, get().runtimeSnapshots[`${sessionId}-duel-${duelId}`]),`${sessionId}-duel-${duelId}`,playerId)); return true; }
      catch (error) { set({ error: error instanceof Error ? error.message : '无法烧毁匹斯。' }); return false; }
    },
    complete: (result, sessionId, duelId) => {
      if (get().season.sessionId !== sessionId) return;
      const before = get().season;
      transition((state) => refundBackgroundWin(state,completeSeasonDuel(state,result,duelId),`${sessionId}-duel-${duelId}`,result.winnerIds,'DEATH_MATCH'));
      if (before !== get().season && get().season.settledDuelIds.includes(duelId) && result.profileDelta) {
        useMetaStore.getState().recordProfile(result.profileDelta, `${sessionId}-duel-${duelId}-profile`);
        set({ season: { ...get().season, runProfile: addProfile(get().season.runProfile, result.profileDelta) } });
      }
    },
    simulateDuel: (sessionId, duelId) => {
      if (get().season.sessionId !== sessionId || get().season.duelId !== duelId) return;
      transition((state, rng) => {
        if (!state.config) return completeSeasonDuel(state, simulateSeasonDuel(state, rng), duelId);
        const plugin = getDeathPlugin(state.deathGameId ?? 'blackAndWhite');
        if (!plugin.simulate) throw new Error('本项目暂不支持旁观演算。');
        const pair = state.eliminationPair!.map((id) => state.players.find((player) => player.id === id)!);
        const context={players: withJudasTactics(state,pair,get().debugSession),
          contracts: state.contracts, day: state.day, matchId: `${state.sessionId}-duel-${duelId}`,
          difficulty: chefAiDifficulty(state.config), profileSnapshot: state.profileSnapshot, modifier: state.activeModifier,chefModifiers:state.config.chefModifiers};
        const mounted=context.modifier&&plugin.onModifierMount?plugin.onModifierMount(context,context.modifier):context;
        const result = plugin.simulate(mounted, rng);
        return completeSeasonDuel(state, result, duelId);
      });
    },
    advance: () => transition((state) => {
      if(currentBeat(state))return state;
      const ready=eveWindow(state)?chooseEve(state,{type:'seal'}):state;
      return ready.phase==='SEASON_END'?ready:nextDay(ready);
    }),
    beginTerminal: () => {
      const state = get().season;
      if (!canEnterNightTerminal(state)) { set({ error: '当前不是可进入暗线的夜晚。' }); return null; }
      const nightId = getNightToken(state);
      const existing = get().nightAttempts[nightId];
      if (existing) {
        if (existing.status === 'ACTIVE' && existing.deadlineAt !== null && Date.now() >= existing.deadlineAt) {
          const expired = { ...existing, status: 'FAILED' as const };
          set({ nightAttempts: { ...get().nightAttempts, [nightId]: expired } });
          return expired;
        }
        return existing;
      }
      const detained = state.players.find((player) => player.isHuman)!.isDetained;
      const attempt: NightAttempt = { id: nightId, nightId, sessionId: state.sessionId, detained,
        deadlineAt: detained ? null : Date.now() + 60_000, status: 'ACTIVE' };
      set({ nightAttempts: { ...get().nightAttempts, [nightId]: attempt }, error: null,
        ...(state.config?{season:addCampaignClue(state,'night')}: {}) });
      return attempt;
    },
    failTerminal: (attemptId) => {
      const attempt = get().nightAttempts[attemptId];
      if (!attempt || attempt.status !== 'ACTIVE' || attempt.sessionId !== get().season.sessionId) return;
      set({ nightAttempts: { ...get().nightAttempts, [attemptId]: { ...attempt, status: 'FAILED' } } });
    },
    claimTerminal: (attemptId) => {
      const { season: state, nightAttempts } = get();
      const attempt = nightAttempts[attemptId];
      if (!attempt || attempt.status !== 'ACTIVE' || attempt.sessionId !== state.sessionId
        || !canEnterNightTerminal(state) || getNightToken(state) !== attempt.nightId
        || !useMetaStore.getState().puzzleSolved) return false;
      if (attempt.deadlineAt !== null && Date.now() >= attempt.deadlineAt) { get().failTerminal(attemptId); return false; }
      try {
        const next = grantBlackBoxCard(state, attempt.nightId);
        commit(state, next);
        set({ nightAttempts: { ...get().nightAttempts, [attemptId]: { ...attempt, status: 'CLAIMED' } } });
        useMetaStore.getState().unlockNextArchive(attempt.nightId);
        if(state.config&&!get().debugSession){
          const unknown=state.players.filter(p=>!p.isHuman&&!knownWeaknessIds().includes(p.id));
          const npc=unknown[deriveRngSeed(state.rngSeed??1,`${attempt.nightId}:debt-file`)%Math.max(1,unknown.length)];
          if(npc)useDossierStore.getState().unlock([{characterId:npc.id,stage:'weakness',reason:'ENCOUNTER',eventId:`${attempt.id}:night-debt:${npc.id}`}]);
          set({season:ensureCampaignIntrigue(get().season,knownWeaknessIds())});
        }
        return true;
      } catch (error) { set({ error: error instanceof Error ? error.message : '本次奖励已失效。' }); return false; }
    },
    redeemCard: (cardId) => transition((state) => useBlackBoxCard(state, cardId)),
    inspectPiece: (pieceId) => {
      transition((state) => {
        const human = state.players.find((player) => player.isHuman)!;
        if (!human.pieces.some((piece) => piece.id === pieceId)) return state;
        return { ...state, players: state.players.map((player) => player.isHuman ? {
          ...player, pieces: player.pieces.map((piece) => piece.id === pieceId ? { ...piece, isFlipped: true } : piece),
        } : player) };
      });
      const battle = get().overrideBattle;
      if (get().season.phase === 'OVERRIDE' && battle?.pieces.some((piece) => piece.id === pieceId && !piece.isFlipped)) {
        set({ overrideBattle: { ...battle, pieces: battle.pieces.map((piece) => piece.id === pieceId ? { ...piece, isFlipped: true } : piece) } });
      }
    },
    startNightPreview: (detained) => {
      const previous = get().season;
      if (previous.phase !== 'PRE_MATCH_SOCIAL' || !previous.developerSkipMain) {
        set({ error: '请先在赛前打开开发者跳过开关。' }); return;
      }
      const preview = createSeason(`${sessionPrefix}-p2-preview-${++sequence}`);
      if (previous.config) Object.assign(preview, {config: createSeasonConfig('compact_3d', previous.config.difficulty, newRunSeed()),
        profileSnapshot: previous.profileSnapshot, rngStep: 0, mainSchedule: ['blindAuction', 'minorityGame', 'blindAuction']});
      if (preview.config) preview.rngSeed = preview.config.rngSeed;
      const glyphs = ['A', 'B', 'C', 'D'] as const;
      const pieces: PieceItem[] = glyphs.map((glyphId) => ({
        id: `${preview.sessionId}-test-${glyphId}`, source: 'TRADE', glyphId, isFlipped: false, rotation: 0,
      }));
      const next: SeasonState = { ...preview, day: 2, phase: 'NIGHT_SHIFT', developerSkipMain: true,
        actionPoints: 0, players: preview.players.map((player) => player.isHuman
          ? { ...player, pieces, isDetained: detained }
          : ['lin-mo', 'chen-yu'].includes(player.id) ? { ...player, isAlive: false } : player),
        log: [`[P2 开发者测试夜] ${detained ? '隔离室，无倒计时' : '常规夜，60 秒警报'}。4 枚测试匹斯用于翻转拼图，成功破译仍会写入本机档案。`],
      };
      set({ ...resetTransient(), season: next, loadEpoch: get().loadEpoch + 1 });
      useMetaStore.getState().observePieces(pieces);
    },
    beginOverride: (sessionId) => {
      const state = get().season;
      if (state.sessionId !== sessionId || state.phase !== 'OVERRIDE' || state.overrideStage !== 'HIJACK') return;
      const human = state.players.find((player) => player.isHuman)!;
      set({ season: { ...state, overrideStage: 'BATTLE' },
        overrideBattle: createOverrideBattle(`${sessionId}-mirror`, human.pieces, {systemSelfCheck: true}),
        mirrorModel: buildMirrorModel(state.profileSnapshot ? addProfile(state.profileSnapshot, state.runProfile ?? {}) : useMetaStore.getState().playerProfile, state.developerOverridePreview), mirrorLog: [], error: null });
    },
    dispatchOverride: (action, sessionId, revision) => {
      const { season: state, overrideBattle: battle, mirrorModel: model } = get();
      if (state.sessionId !== sessionId || state.phase !== 'OVERRIDE' || state.overrideStage !== 'BATTLE'
        || !battle || !model || battle.id !== `${sessionId}-mirror` || battle.revision !== revision) return;
      try {
        const stream = state.rngSeed === undefined ? null : createTrackedRng(deriveRngSeed(state.rngSeed, 'override'), state.rngStep ?? 0);
        let next: OverrideBattleState;
        let decisionLine: string | undefined;
        switch (action.kind) {
          case 'PURCHASE': next = purchaseOverride(battle, action.rule); break;
          case 'PLAY': next = lockOverrideCard(battle, 'human', action.card); break;
          case 'BOSS': {
            if (battle.match.status !== 'PLAYING' || battle.match.turn !== 'ai') return;
            const decision = chooseMirrorCard(buildAiObservation(battle.match), model, battle.activeRules, stream?.next ?? deterministicFallback('src/store/useSeasonStore.ts'));
            decisionLine = decision.log;
            next = lockOverrideCard(battle, 'ai', decision.card); break;
          }
          case 'REVEAL': next = resolveOverrideRound(battle); break;
          case 'ADVANCE': next = advanceOverrideRound(battle); break;
          case 'TIEBREAK': next = resolveOverrideTiebreak(battle, stream?.next ?? deterministicFallback('src/store/useSeasonStore.ts')); break;
        }
        const log = [...state.log];
        if (action.kind === 'PURCHASE') {
          const label = { INVERT: '大小反转', INTERFERENCE: '信号干扰', DOUBLE: '强制双倍' }[action.rule];
          log.push(`覆写${battle.match.status === 'TIEBREAK' ? `加赛 ${battle.match.tiebreakCount + 1}` : `R${battle.match.round}`}：烧掉 ${battle.pieces.length - next.pieces.length} 枚匹斯，执行“${label}”。`);
        }
        if (action.kind === 'REVEAL') {
          const record = next.match.history.at(-1)!;
          log.push(`覆写 R${record.round}：你·${record.colors.human === 'black' ? '黑' : '白'} / 镜像·${record.colors.ai === 'black' ? '黑' : '白'}，${record.winner === 'human' ? '你得分' : record.winner === 'ai' ? '镜像得分' : '平局'}，${record.scores.human}:${record.scores.ai}。`);
        }
        if (action.kind === 'TIEBREAK') log.push(`覆写加赛 ${next.match.tiebreakCount}：${next.match.winner === 'human' ? '你获胜' : next.match.winner === 'ai' ? '镜像获胜' : '同值，重新抽牌'}，${next.match.scores.human}:${next.match.scores.ai}。`);
        if (!battle.selfCheck?.triggered && next.selfCheck?.triggered) log.push(`镜像触发一次系统自检：第 ${next.selfCheck.surchargeRound} 回合每种覆写费用 +1 匹斯，仅持续一回合。`);
        const nextSeason = { ...state, log, ...(stream ? {rngStep: stream.getStep()} : {}), players: state.players.map((player) => player.isHuman ? { ...player, pieces: next.pieces } : player) };
        set({ overrideBattle: next, ...(decisionLine ? { mirrorLog: [...get().mirrorLog, decisionLine].slice(-8) } : {}) });
        if (next.match.status === 'FINISHED' && next.match.winner) {
          const ending = completeOverrideEnding(nextSeason, next.match.winner, next.match.scores);
          commit(state, { ...ending, runProfile: addProfile(ending.runProfile, next.profileDelta) });
          useMetaStore.getState().recordProfile(next.profileDelta, `${sessionId}-mirror-profile`);
          if (next.match.winner === 'human') useMetaStore.getState().unlockTrueEnding(sessionId);
        } else commit(state, nextSeason);
      } catch (error) { set({ error: error instanceof Error ? error.message : '覆写未被接受。' }); }
    },
    startEndingPreview: (kind) => {
      const previous = get().season;
      if (previous.phase !== 'PRE_MATCH_SOCIAL' || !previous.developerSkipMain) { set({ error: '请先在赛前打开开发者跳过开关。' }); return; }
      const preview = createSeason(`${sessionPrefix}-p3-preview-${++sequence}`);
      if (previous.config) Object.assign(preview, {config: createSeasonConfig('compact_3d', previous.config.difficulty, newRunSeed()),
        profileSnapshot: previous.profileSnapshot, rngStep: 0, mainSchedule: ['blindAuction', 'minorityGame', 'blindAuction']});
      if (preview.config) preview.rngSeed = preview.config.rngSeed;
      const pieces: PieceItem[] = Array.from({ length: 24 }, (_, index) => ({
        id: `${preview.sessionId}-test-${index}`, source: 'TRADE', glyphId: GLYPH_ORDER[index] ?? 'NONE', isFlipped: index < 4, rotation: 0,
      }));
      const meta = useMetaStore.getState();
      if (kind === 'OVERRIDE') {
        meta.observePieces(pieces);
        for (const [index, glyph] of GLYPH_ORDER.entries()) {
          meta.flipImprint(`imprint-${glyph}`); meta.placeImprint(`imprint-${glyph}`, index);
          while (useMetaStore.getState().puzzleSlots[index]!.rotation !== GLYPH_TARGET_ROTATIONS[glyph]) meta.rotateSlot(index);
          meta.unlockNextArchive(`${preview.sessionId}-fixture-${index}`);
        }
      }
      const humanId = preview.players.find((player) => player.isHuman)!.id;
      const final: SeasonState = { ...preview, day: 3, phase: 'DEATH_MATCH', finalStage: 'FINAL', duelId: 1,
        developerSkipMain: true, developerOverridePreview: true, overrideEligibleAtFinal: kind === 'OVERRIDE',
        eliminationPair: [humanId, 'lu-xiao'], actionPoints: 0,
        players: preview.players.map((player) => ({ ...player, isAlive: player.isHuman || player.id === 'lu-xiao', pieces: player.isHuman ? pieces : [] })),
        log: [`[P3 开发者验收] 独立测试赛季，24 枚测试匹斯。${kind === 'OVERRIDE' ? '已补齐本机四档案和闭合密钥；须实际击败镜像，徽章将保存。' : '本次模拟未获得隐藏资格的常规冠军。'}`],
      };
      const champion = completeSeasonDuel(final, { winnerIds: [humanId], loserId: 'lu-xiao', pieceRewards: {},
        playerStatsDelta: { bluffsAttempted: 0, bluffsCaught: 0, betrayalsCommitted: 0, piecesBurned: 0 }, summaryLog: ['开发者模拟：第 3 天冠军已决出。'] }, 1);
      const next = applyEndingProgression(final, champion, useMetaStore.getState());
      set({ ...resetTransient(), season: next, loadEpoch: get().loadEpoch + 1 });
    },
  };
});

// Coalesce host payment + the plugin's synchronous checkpoint into a single durable save.
// Every decision is saved, including ironman; failed/closed dialogs never rewind a random stream.
let autoSaveQueued = false;
let autoSaveToken = 0;
let bumpingRevision = false;
useSeasonStore.subscribe((state, previous) => {
  if(state.debugSession||previous.debugSession){if(state.debugSession!==previous.debugSession){autoSaveToken++;autoSaveQueued=false;}return;}
  if (!state.hasRun || !state.season.config) return;
  const changed = state.season !== previous.season || state.runtimeSnapshots !== previous.runtimeSnapshots
    || state.nightAttempts !== previous.nightAttempts || state.nightRuntimes !== previous.nightRuntimes
    || state.overrideBattle !== previous.overrideBattle || state.mirrorModel !== previous.mirrorModel;
  if (!changed || bumpingRevision) return;
  if (state.saveRevision === previous.saveRevision) {
    bumpingRevision = true;
    useSeasonStore.setState({saveRevision: state.saveRevision + 1});
    bumpingRevision = false;
  }
  if (autoSaveQueued) return;
  autoSaveQueued = true;
  const token=++autoSaveToken;
  queueMicrotask(() => {
    if(token!==autoSaveToken)return;
    autoSaveQueued = false;
    if (useSeasonStore.getState().hasRun && useSeasonStore.getState().season.config) useSeasonStore.getState().saveRun();
  });
});
