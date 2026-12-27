import {MysteryReveal} from './narrative/MysteryReveal';
import {useSecretStore} from './coldroom/secretStore';
import {useExplorePreferences} from './coldroom/preferences';
import {ChallengeContext,SeasonSeedShare} from './season/ChallengeHud';
import {StickerSessionContext} from './archive/StickerSessionContext';
import {useStickerStore} from './archive/useStickerStore';
import {chefPresentationStage} from './season/chefModifiers';
import {readSeedChallenge,type SeedBackgroundId} from './season/seedCode';
const StickerToast=lazy(()=>import('./archive/StickerToast'));
import './story/quality.css';
import './story/qualityIdentity.css';
import PotatoStoryOverlay from './components/StoryOverlay';
import {PotatoAppearanceContext} from './story/appearance';
import FoodPortrait from './story/FoodPortrait';
import {useColdroomLibrary} from './story/library';
import {IngredientBanterContext} from './story/BanterContext';
import IngredientBanterStrip from './story/IngredientBanterStrip';
import {INGREDIENT_BANTER,type IngredientBanterEntry} from './story/ingredientBanter';
import './story/collections.css';
import {activePotatoScene,advancePotatoStory,createPotatoPreview,getColdLightLevel,getPotatoStage,type PotatoStoryState,type PotatoNodeId,type PotatoStage} from './story/potatoStory';
import './story/coldroom.css';
import {useRoundRecapPreferences} from './v341/recapPreferences';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import SeasonView from './components/social/SeasonView';
import {currentBeat} from './narrative/coldroomBeats';
import { useSeasonStore } from './store/useSeasonStore';
import { useGameStore } from './store/useGameStore';
import { useSaveStore } from './store/useSaveStore';
import { useMetaStore } from './store/useMetaStore';
import { useDossierStore } from './store/useDossierStore';
import StoryOverlay from './m2/StoryOverlay';
import { usePreferencesStore } from './store/usePreferencesStore';
import { getSeasonMainGameTitle } from './season/engine';
import PieceTrayModal from './meta/PieceTrayModal';
import EraseSaveDialog from './release/EraseSaveDialog';
import {createGlobalDebugState,reduceGlobalDebug,isDebugHotkey} from './release/globalDebug';
import GlobalDebugOverlay from './release/GlobalDebugOverlay';
import type {GlobalDebugAction} from './release/debugActions';
import './release/globalDebug.css';
import {DebugPreviewContext} from './release/DebugPreviewContext';
import { playSfx, setSoundEnabled, unlockAudio } from './utils/sfx';
import {SaveSlots,type NewSeasonOptions} from './v2/MainMenu';
import PracticeRoom from './v2/PracticeRoom';
import CollectionHub from './v2/CollectionHub';
import { createSeasonConfig, DIFFICULTY_LABELS, SEASON_MODE_LABELS, type DifficultyLevel, type SeasonMode } from './v2/types';
import type { SaveSlotId } from './v2/saves';
import { newRunSeed } from './v2/random';
import ModesHub from './m6/ModesHub';
import {SkipStoryContext} from './m6/StoryPlayback';
import {useProgressStore} from './store/useProgressStore';
import {getHonorFrameClass} from './m6/progression';
import {clearModeSaves} from './m6/modeSaves';
import {LedgerHistoryProvider} from './v3/BehaviorLedger';
import {collectSeasonLedger} from './v3/seasonLedger';
import {buildRuntimeLedgerFrame} from './v3/adapters';
import {useObservationStore} from './v3/psychology/mindNotes';
import {useLoopholeRecordStore} from './v3/intrigue/records';
import './v3/intrigue/intrigue.css';
import './v3/intrigue/intel.css';
import PresentationDirector from './v3/presentation/PresentationDirector';
import AudioSettings from './v3/presentation/AudioSettings';
import InstallControl from './pwa/InstallControl';
import CinematicOverlay from './v3/presentation/CinematicOverlay';
import RevealCurtain from './v3/presentation/RevealCurtain';
import {cancelAllReveals} from './v3/presentation/reveal';
import './v3/presentation/presentation.css';
import './v3/presentation/reveal.css';
import './v3/presentation/audioSettings.css';
import {getActiveBattle,subscribeActiveBattle} from './v31/focusState';
import {quickLookPreferences} from './v31/quicklook';
import './v31/quicklook.css';
import './v31/focus.css';
import './v31/mainLayout.css';
import './v31/deathLayout.css';
import './v31/blackWhite.css';
import './v31/speech.css';
import './minigames/minorityGame/control.css';
import DossierFolder from './v32/DossierFolder';
import {readPrologueProgress} from './v32/storyState';
import type {SeasonConfig} from './v2/types';
import './v32/story.css';
import ReadbackProvider from './v3/psychology/ReadbackProvider';
import './meta/meta.css';
import './v2/menu.css';
import TitleMenu from './v33/TitleMenu';
import LaunchModal from './v33/LaunchModal';
import SaveManager from './v33/SaveManager';
import PureMenu from './v33/PureMenu';
import CaseArchive from './v33/CaseArchive';
const ArchiveDesk=lazy(()=>import('./v50/ArchiveDesk'));
import MainlineScene from './v33/MainlineScene';
import {useCaseLibrary} from './v33/library';
import {getSeasonBackgroundPresentation} from './v33/menuData';
import type {MainlineRecord} from './v33/mainline';
import './v33/title.css';
import './v33/modal.css';
import './v33/mainline.css';
import './v33/seasonFocus.css';
import './m3/games.css';
import './minigames/nineGridFlip/nineGridFlip.css';
import './minigames/twelveShogi/shogi.css';
import './m6/honors.css';
import './m6/modes.css';
import './v3/visuals.css';
import './v3/strategic.css';
import './v3/mainPanels.css';
import './v3/deathPanels.css';
import './v3/psychology/mind.css';

function RuleDialog({close, hidden}: {close: () => void; hidden: boolean}) {
  return <div className="modal-backdrop" onClick={close}><section className="rule-dialog panel" role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={(event) => event.stopPropagation()}>
    <span className="section-label">PROTOCOL / 规则档案</span><h2 id="rules-title">黑箱豁免协议</h2>
    <p className="muted">每日密谋后进行主赛。垫底者提名一名无豁免对手进入淘汰赛；败者离场，全部未烧匹斯交给胜者。倒数第二且未参加淘汰赛者，次日少 1 AP。</p>
    <h3>盲注竞拍</h3><p className="muted">五轮宝石为 2 / 3 / 4 / 5 / 6 分。暗标均扣费，最高唯一出价获宝石，同价逐档抵消。标准初始 30 筹码，菜鸟 35，赌神 27。烧 1 匹斯换 10 筹码每场最多两次，窥视出价区间一次。</p>
    <h3>公地掠夺 / 黄金均数</h3><p className="muted">公地六轮暗选独耕、共筑或掠夺。独耕2分；单人掠夺收走未保护的公共份额，两个以上掠夺者冲突得零。黄金均数五轮选0–100整数，最接近均值×0.8者得分；第2轮起撞数无效，第3轮起精准命中得2分。均累计积分排名，同分按编号；每场最多两次、每轮一次烧匹斯特权。</p>
    <h3>印第安扑克 / 双向密码战</h3><p className="muted">扑克只看对方牌：底注1，加注1–5，跟注或弃牌，持10弃牌额外赔付最多3筹码。八局比筹码。密码战使用六选四的不重复符号，先手解出后，后手仍有同轮追平机会。两款均提供烧1匹斯的有限提示，终场平局先按对应规则裁决，完全相同再公开加赛。</p>
    <h3>暗股赛马 / 潜伏接触</h3><p className="muted">赛马五轮买卖四条赛道股份并投筹码推马；每轮一笔交易，统一净买盘清算且收取手续费1，终局每股按名次兑付14/9/5/2。接触五轮，双方同意各得3分并可能感染；3–6人初始一名载体，7–8人两名，仅本人获通知，主动长期独处会扣分。两款均可每轮烧1匹斯获取一次合法私密情报。</p>
    <h3>限定卡片猜拳 / 吹牛骰盅</h3><p className="muted">猜拳各有石头、剪刀、布各3张与20筹码，暗扣后押注；平局退款，弃牌仍消耗并公开两张牌，九轮或归零结束，可在对手扣牌前烧1匹斯封锁花色。骰盅每人5骰，1点不万能；叫价按数量、点数字典序递增，质疑输家掉1骰，归零者败。每盅可烧1匹斯偷看一颗骰子，最多9次质疑收束。</p>
    <h3>公式竞逐</h3><p className="muted">五轮目标数竞逐：暗标竞拍公共数字与运算符，再用自己的牌组成四则算式。乘除优先，禁止除零；精准命中15分，越接近目标收益越高。每轮可烧1匹斯重抽或反转一张手牌运算符。</p>
    <h3>十二将棋 / 九宫翻色棋</h3><p className="muted">将棋为3×4棋盘，俘虏可打入，兵到敌底线升侯；吃将或将安全突入敌底线获胜，不可送将，重复局面与80手按公开物力裁决。每局烧1匹斯可重演一次自己的上步。翻色棋为3×3棋盘，以四向数字严格大于相邻敌牌翻色，满9格后多数获胜；每局最多两次、每己方回合一次烧1匹斯透视最高总值的剩余暗牌。</p>
    <h3>少数决</h3><p className="muted">公开表态再匿名投票，真实少数方晋级。平票或空边重投一次，仍僵持则按匹斯、编号移除一人。最后不超过两名胜者获奖励与豁免。每场可烧 1 匹斯投放一张幽灵票，不能让无真实成员的一侧获胜。</p>
    <h3>黑与白</h3><ol><li>各持 0–8 九张牌，奇数黑、偶数白，每张只用一次。</li><li>先手扣牌，后手只见颜色，大者得 1 分；平局不加分并保留先手。</li><li>先到 5 分或九轮后领先者胜。同分从各自完整牌池独立抽牌，相同重抽。</li><li>己方扣牌前可烧 1 匹斯透视一次：后手看本轮已扣点数，先手看对方剩余最大值。</li></ol>
    <p className="muted">五日大赛季八人、每日 4 AP；三日经典赛季六人、每日 3 AP。最后一个常规日后剩余三人，匹斯最多者轮空，其余两人半决赛，再争唯一冠军。同分按编号判定轮空。</p>
    <p className="muted">赛前可观察五个房间的公开站位，花 1 AP 进入；定向交涉、旁听、战术提案或策反各用 1 AP，回应反条件不另扣 AP。保证金转交真实匹斯，未成交不付款。小队最多三人，具体承诺按约定轮数生效；每场主赛有两次桌面暗语，微表情只供推断。</p>
    {hidden && <><h3>隐藏协议覆写</h3><p className="muted">持完整档案与闭合密钥晋级并赢得最终决赛，覆写日发生在常规赛结束后的次日。可花匹斯反转比较、干扰画像反制或双倍计分。镜像首次落后 2 分后，下个正常回合覆写费增加 1，仅一次。</p></>}
    <button className="button primary" autoFocus onClick={close}>已读协议</button>
  </section></div>;
}

const FateTheatre=lazy(()=>import('./narrative/FateTheatre'));
const ColdroomBeat=lazy(()=>import('./narrative/ColdroomBeat'));
type Screen = 'dossier' | 'menu' | 'season' | 'practice' | 'collection' | 'endless' | 'custom';
export default function App() {
  // Validate durable slots after all eagerly loaded game modules have initialized.
  // A split UI chunk may otherwise construct the store before its validators.
  useEffect(()=>{useSaveStore.getState().refresh();},[]);
  const {season, runtimeSnapshots, hasRun, loadEpoch, startSeason, loadRun, saveRun, discardRun, inspectPiece, error, finishStory, debugSession} = useSeasonStore();
  const ledgerFrames=useMemo(()=>collectSeasonLedger(season,runtimeSnapshots,buildRuntimeLedgerFrame),[season,runtimeSnapshots]);
  const unlockedArchives = useMetaStore((state) => state.unlockedArchives);
  const trueEndingUnlocked = useMetaStore((state) => state.trueEndingUnlocked);
  const slots = useSaveStore((state) => state.slots);
  const sound = usePreferencesStore((state) => state.soundEnabled);
  const presentationSettings=usePreferencesStore();
  const activeBattle=useSyncExternalStore(subscribeActiveBattle,getActiveBattle,()=>null);
  const honors=useProgressStore(s=>s.honors);
  const pureUnlocked=useProgressStore(s=>s.pureUnlocked);
  const debugLoopholeCount=useLoopholeRecordStore(state=>Object.keys(state.entries).length);
  const foodPreviewOwnsDebug=useRef(false);
  const foodPreviewSerial=useRef(0);
  const [potatoPreview,setPotatoPreview]=useState<PotatoStoryState|null>(null);
  const [stagePreview,setStagePreview]=useState<PotatoStage|null>(null);
  const [liveBanter,setLiveBanter]=useState<{entry:IngredientBanterEntry;sessionId:string;day:number}|null>(null);
  const [banterPreview,setBanterPreview]=useState<IngredientBanterEntry|null>(null);
  const [screen, setScreen] = useState<Screen>('menu');
  const [pendingConfig,setPendingConfig]=useState<SeasonConfig|null>(null);
  const [urlChallenge,setUrlChallenge]=useState(()=>readSeedChallenge(window.location));
  const [pendingSeedCode,setPendingSeedCode]=useState('');
  const [stickerPreview,setStickerPreview]=useState(false);
  const coldroomLibrary=useColdroomLibrary(s=>s.data), progress=useProgressStore(), metaProfile=useMetaStore(s=>s.playerProfile);
  const chefUnlocked=Boolean(coldroomLibrary.nodes.some(node=>node.startsWith("mystery_"))||coldroomLibrary.unlockedEndingIds.length||Object.keys(honors).length||Object.values(slots).some(slot=>slot?.snapshot.season.phase==='SEASON_END'));
  useEffect(()=>{if(!debugSession)useStickerStore.getState().retroactive({library:coldroomLibrary,progress,metaProfile,seasons:Object.values(slots).flatMap(slot=>slot?[slot.snapshot.season]:[])});},[coldroomLibrary,honors,progress.bestEndlessStreak,slots,debugSession,metaProfile]);
  useEffect(()=>{if(hasRun&&!debugSession)useStickerStore.getState().observeSeason(season);},[hasRun,season,debugSession]);
  const [titleModal,setTitleModal]=useState<'saves'|'modes'|'archives'|'settings'|null>(null);
  const [replay,setReplay]=useState<MainlineRecord|null>(null);
  const skipStory=useCaseLibrary(s=>s.skipStory);
  const storyReturn=useRef<{screen:Screen;pending:SeasonConfig|null;modal:typeof titleModal}>();
  const cinematic=screen==='season'&&!potatoPreview&&!season.storyState?.queue.length?season.presentation?.queue[0]:undefined;
  const [debugState, setDebugState] = useState(() => createGlobalDebugState(window.location.href));
  const [debugNotice,setDebugNotice]=useState<string|null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [piecesOpen, setPiecesOpen] = useState(false);
  const [archivesOpen, setArchivesOpen] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');
  const human = season.players.find((player) => player.isHuman)!;
  const aliveCount=season.players.filter(p=>p.isAlive).length;
  const potatoStage=stagePreview??(screen==='season'?season.storyState?.potatoStage??getPotatoStage(aliveCount,season.players.length):0);
  const bgmStage=screen==='season'?chefPresentationStage(season.config,potatoStage):potatoStage;
  const rawLightLevel=stagePreview===null?(screen==='season'?getColdLightLevel(aliveCount,season.players.length):0):[0,.5,.85][stagePreview];
  const lightLevel=screen==='season'&&bgmStage>potatoStage?Math.max(.5,rawLightLevel):rawLightLevel;
  const potatoScene=activePotatoScene(potatoPreview??season.storyState??createPotatoPreview('prologue'));
  const showPotato=Boolean(potatoPreview||screen==='season'&&season.coldroom&&!season.backgroundPending&&season.storyState?.queue.length);
  const beginFoodPreview=()=>{if(foodPreviewOwnsDebug.current)return;const state=useSeasonStore.getState();foodPreviewOwnsDebug.current=!state.debugSession;if(foodPreviewOwnsDebug.current)state.beginStoryPreview();};
  const finishFoodPreview=()=>{if(foodPreviewOwnsDebug.current)useSeasonStore.getState().exitGlobalDebug();foodPreviewOwnsDebug.current=false;};
  const previewPotato=(node:PotatoNodeId)=>{beginFoodPreview();setBanterPreview(null);setStagePreview(null);setPotatoPreview(createPotatoPreview(node,`preview:${++foodPreviewSerial.current}`));closeDebug();};
  const previewBanter=()=>{beginFoodPreview();setStagePreview(null);setPotatoPreview(null);setBanterPreview(INGREDIENT_BANTER[0]);closeDebug();};
  const dismissBanterPreview=()=>{setBanterPreview(null);finishFoodPreview();};
  const advancePotato=(skip=false)=>{if(!potatoScene)return;if(potatoPreview){const next=advancePotatoStory(potatoPreview,potatoScene.id,skip);setPotatoPreview(next.queue.length?next:null);if(!next.queue.length)finishFoodPreview();}else useSeasonStore.getState().advancePotato(potatoScene.id,skip,loadEpoch);};
  const debugUnlocked = debugState.unlocked;
  useEffect(() => {setSoundEnabled(sound);}, [sound]);
  useEffect(()=>cancelAllReveals,[screen,season.sessionId,loadEpoch]);
  useEffect(()=>{if(hasRun&&!debugSession)useProgressStore.getState().recordSeasonHonor(season);},[season,hasRun,debugSession]);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{if(!isDebugHotkey(event))return;event.preventDefault();event.stopImmediatePropagation();setDebugState(state=>reduceGlobalDebug(state,{type:'HOTKEY'}));};
    const click=(event:MouseEvent)=>{if(event.target instanceof Element&&event.target.closest('.version-trigger,[data-version-trigger]'))setDebugState(state=>reduceGlobalDebug(state,{type:'VERSION_CLICK',now:Date.now()}));};
    const url=()=>setDebugState(state=>reduceGlobalDebug(state,{type:'URL',url:window.location.href}));
    window.addEventListener('keydown',key,true);window.addEventListener('click',click,true);window.addEventListener('hashchange',url);window.addEventListener('popstate',url);
    return()=>{window.removeEventListener('keydown',key,true);window.removeEventListener('click',click,true);window.removeEventListener('hashchange',url);window.removeEventListener('popstate',url);};
  },[]);
  useEffect(() => {
    const save = () => {const state=useSeasonStore.getState();if(state.debugSession)state.exitGlobalDebug();else if(state.hasRun)state.saveRun();};
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, []);
  useEffect(() => {
    if (!rulesOpen && !piecesOpen && !archivesOpen && !saveOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    dialog?.querySelector<HTMLElement>('button,input')?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const controls = dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]');
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last.focus();}
      else if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first.focus();}
    };
    document.addEventListener('keydown', trap);
    return () => {document.body.style.overflow = overflow; document.removeEventListener('keydown', trap); previous?.focus();};
  }, [rulesOpen, piecesOpen, archivesOpen, saveOpen]);

  const goMenu = () => {setStickerPreview(false);setPotatoPreview(null);setStagePreview(null);setLiveBanter(null);setBanterPreview(null);foodPreviewOwnsDebug.current=false;cancelAllReveals();if(useSeasonStore.getState().debugSession)useSeasonStore.getState().exitGlobalDebug();else if(screen === 'season') saveRun(); setPendingConfig(null);setScreen('menu'); setTitleModal(null);setReplay(null);setSaveOpen(false);};
  const closeDebug=()=>setDebugState(state=>reduceGlobalDebug(state,{type:'CLOSE'}));
  const debugMenu=()=>{goMenu();setRulesOpen(false);setPiecesOpen(false);setArchivesOpen(false);setEraseOpen(false);closeDebug();setDebugNotice(null);};
  const hideDebug=()=>{debugMenu();setDebugState(state=>reduceGlobalDebug(state,{type:'HIDE'}));};
  const runDebug=(action:GlobalDebugAction)=>{
    cancelAllReveals();useSeasonStore.getState().runGlobalDebug(action);
    setDebugNotice(useSeasonStore.getState().error??'操作已执行。');
    if(!action.startsWith('TOGGLE_')){
      setPendingConfig(null);setTitleModal(null);setReplay(null);setRulesOpen(false);setPiecesOpen(false);setArchivesOpen(false);setEraseOpen(false);setSaveOpen(false);setScreen('season');closeDebug();
      requestAnimationFrame(()=>document.querySelector<HTMLElement>('.presentation-ending[role="dialog"],.v32-prologue-book')?.focus());
    }
  };
  const previewDay=(day:1|2|3|4|5)=>{storyReturn.current={screen,pending:pendingConfig,modal:titleModal};useSeasonStore.getState().previewMainlineDay(day);setPendingConfig(null);setTitleModal(null);setReplay(null);setRulesOpen(false);setArchivesOpen(false);setPiecesOpen(false);setSaveOpen(false);setScreen('season');closeDebug();};
  const advanceStory=(skip=false)=>{
    if(replay){if(skip||replay.line>=replay.lines.length-1){setReplay(null);setTitleModal('archives');}else setReplay({...replay,line:replay.line+1});return;}
    const state=useSeasonStore.getState(),record=state.season.mainline?.queue[0];if(!record)return;const preview=state.mainlinePreview;state.finishMainline(record.id,skip,state.loadEpoch);
    if(preview&&!useSeasonStore.getState().debugSession){const back=storyReturn.current;setScreen(back?.screen??'menu');setPendingConfig(back?.pending??null);setTitleModal(back?.modal??null);storyReturn.current=undefined;}
  };
  useEffect(()=>{const navigate=(event:Event)=>{const kind=(event as CustomEvent<string>).detail;if(kind==='archives'&&screen==='season'){setArchivesOpen(true);}else if(kind==='pieces'&&screen==='season'){setPiecesOpen(true);}else if(kind==='save'&&screen==='season'){saveRun();setSaveFeedback('');setSaveOpen(true);}else goMenu();};window.addEventListener('blackbox-table-navigation',navigate);return()=>window.removeEventListener('blackbox-table-navigation',navigate);},[screen]);
  const beginDossier=(id:SeedBackgroundId,config?:SeasonConfig)=>{if(pendingConfig)startSeason(config??pendingConfig,true);const state=useSeasonStore.getState();if(id==='plain')state.beginPlainBackground(state.loadEpoch);else state.beginBackground(id,state.loadEpoch);setPendingSeedCode('');setUrlChallenge(null);setPendingConfig(null);setTitleModal(null);setScreen('season');playSfx('click');};
  const load = (slot: SaveSlotId) => {if(loadRun(slot,true)) {setScreen('season');setTitleModal(null);setSaveOpen(false);playSfx('click');}};
  const start = (mode: SeasonMode, difficulty: DifficultyLevel,modifiers=difficulty!=='rookie',options:NewSeasonOptions={}) => {
    setPendingSeedCode('');const unlocked=useProgressStore.getState().pureUnlocked;
    if(options.pure&&!unlocked)return;
    setPendingConfig(createSeasonConfig({...createSeasonConfig(mode,difficulty,newRunSeed()),modifierMode:modifiers?'random':'off',skipStory:Boolean(skipStory||options.skipStory||options.pure),playMode:options.pure?'pure':'story'}));setTitleModal(null);setScreen('dossier');playSfx('click');
  };
  const toggleSound = async () => {const enabled = !sound; usePreferencesStore.getState().setSoundEnabled(enabled); setSoundEnabled(enabled); if(enabled) {await unlockAudio(); playSfx('click');}};
  const erase = () => {
    useSecretStore.getState().reset();useExplorePreferences.getState().reset();useStickerStore.getState().reset();useColdroomLibrary.getState().reset(); discardRun(); useSaveStore.getState().clearAll(); useMetaStore.getState().resetAllProgress(); useDossierStore.getState().resetAllProgress(); useProgressStore.getState().resetAllProgress(); useCaseLibrary.getState().reset(); clearModeSaves(); useObservationStore.getState().resetAll(); useLoopholeRecordStore.getState().resetAllProgress(); quickLookPreferences.reset(); useRoundRecapPreferences.getState().reset(); usePreferencesStore.getState().resetPreferences(); useGameStore.getState().startDuel('standard');
    setScreen('menu'); setEraseOpen(false); setArchivesOpen(false); setPiecesOpen(false); setSaveOpen(false); setSoundEnabled(true);
    setDebugState(createGlobalDebugState(window.location.href));setDebugNotice(null);
  };
  const phaseLabels: Record<string,string> = {PRE_MATCH_SOCIAL: '赛前密谋 / SOCIAL', MAIN_MATCH: '正式主赛', ELIMINATION_PICK: '指定对手 / NOMINATION', DEATH_MATCH_SELECT: '钦点项目 / SELECTION', DEATH_MATCH: '淘汰赛 / DEATH MATCH', NIGHT_SHIFT: '夜间战报 / NIGHT SHIFT', SEASON_END: '赛季结束 / CLOSED', OVERRIDE: '系统覆写 / OVERRIDE'};
  const phase = season.phase === 'MAIN_MATCH' ? `${getSeasonMainGameTitle(season)} / MAIN MATCH` : phaseLabels[season.phase] ?? season.phase;
  const auto = slots.autosave?.meta;
  const closeArchives=()=>{setArchivesOpen(false);setTitleModal(null);};
  const archiveProps={
    season:screen==='menu'&&!hasRun?(slots.autosave?.snapshot.season??season):season,
    onPotatoReplay:previewPotato,
    onReplay:(record:MainlineRecord)=>{setReplay({...record,line:0});closeArchives();},
    onPieces:()=>{closeArchives();setPiecesOpen(true);},
  };
  const activeMainline=screen==='season'&&!season.coldroom&&!season.config?.skipStory&&season.config?.playMode!=='pure'?season.mainline?.queue[0]:undefined;
  // Old-save story surfaces share the same reading-volume treatment as the coldroom book.
  const fate=screen==='season'&&!debugSession&&season.phase==='SEASON_END'&&!season.fate?.seen?season.fate:undefined;
  const storyDucked=Boolean(fate||showPotato&&potatoScene&&!debugState.open
    ||cinematic&&!season.backgroundPending&&!saveOpen&&!rulesOpen&&!archivesOpen&&!piecesOpen&&!eraseOpen
    ||(replay||activeMainline&&!archivesOpen&&!titleModal)&&!cinematic&&!season.backgroundPending&&!saveOpen&&!rulesOpen&&!piecesOpen&&!eraseOpen
    ||screen==='season'&&!season.coldroom&&!season.backgroundPending&&!cinematic&&!activeMainline&&!replay&&!season.config?.skipStory&&season.phase!=='OVERRIDE'&&season.m2?.storyQueue?.[0]&&!saveOpen&&!rulesOpen&&!archivesOpen&&!piecesOpen&&!eraseOpen);
  const beat=screen==='season'&&!debugSession?currentBeat(season):undefined;
  const banterAllowed=!fate&&!beat&&screen==='season'&&hasRun&&!debugSession&&!debugState.open&&!showPotato&&!cinematic&&!season.backgroundPending&&!season.config?.skipStory&&!titleModal&&!archivesOpen&&!piecesOpen&&!rulesOpen&&!saveOpen&&!eraseOpen&&!replay;
  useEffect(()=>{if(!banterAllowed)return;let frame=0;const attempt=()=>{frame=0;if(document.querySelector('[data-coldroom-explore]'))return;const slot=document.querySelector('[data-ingredient-banter-slot]');if(!slot?.getClientRects().length||document.querySelector('[role="dialog"][aria-modal="true"]'))return;const entry=useSeasonStore.getState().playIngredientBanter();if(entry)setLiveBanter({entry,sessionId:season.sessionId,day:season.day});};const schedule=()=>{if(!frame)frame=requestAnimationFrame(attempt);};schedule();const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});return()=>{observer.disconnect();cancelAnimationFrame(frame);};},[banterAllowed,season.sessionId,season.day,season.phase,loadEpoch]);
  const visibleBanter=banterAllowed&&liveBanter?.sessionId===season.sessionId&&liveBanter.day===season.day?liveBanter.entry:null;
  return <ChallengeContext.Provider value={screen==='season'?season:null}><StickerSessionContext.Provider value={{scope:screen==='season'?'season':screen==='custom'?'arena':screen==='endless'?'endless':'practice',instanceId:screen==='season'?(season.runInstanceId??season.sessionId):undefined,leaderId:screen==='season'?[...season.players].filter(p=>p.isAlive&&p.pieces.length>human.pieces.length).sort((a,b)=>b.pieces.length-a.pieces.length)[0]?.id:undefined}}><DebugPreviewContext.Provider value={debugSession}><IngredientBanterContext.Provider value={visibleBanter?{banter:visibleBanter,players:season.players,nominatedIds:season.eliminationPair,aiSpeed:presentationSettings.aiSpeed,reducedMotion:presentationSettings.reducedMotion,onDismiss:()=>setLiveBanter(null),onShown:()=>useColdroomLibrary.getState().collectBanter(visibleBanter.id)}:null}><PotatoAppearanceContext.Provider value={{stage:potatoStage,qualityId:season?.background?.id}}><div className="app-shell coldroom-shell" style={{'--cold-light-level':lightLevel} as React.CSSProperties} data-reduced-motion={presentationSettings.reducedMotion} onPointerDown={() => {
    if(sound) void unlockAudio();
  }} onKeyDown={(event) => {if(sound) void unlockAudio(); if(event.key === 'Escape') {setRulesOpen(false);setPiecesOpen(false);setArchivesOpen(false);setEraseOpen(false);setSaveOpen(false);}}}>
    <div className="coldroom-light-field" aria-hidden="true"/>
    {screen!=='menu'&&<><header className="masthead"><button className="brand v2-brand-button" aria-label="返回主菜单" onClick={goMenu}><span className="brand-icon" aria-hidden="true"><i /><i /></span><span>BLACKBOX<span className="brand-sub">特级食材筛选室 / NO.09</span></span></button><nav className="header-actions" aria-label="游戏设置">
      {<button className="text-button" onClick={goMenu}>主菜单</button>}
      <button className="text-button archive-entry" onClick={() => {setArchivesOpen(true);playSfx('click');}}>黑箱档案 {unlockedArchives.length}/4</button>
      {trueEndingUnlocked && <span className="permanent-badge" aria-label="永久徽章：打破黑箱">◇ 打破黑箱</span>}
      <button className="text-button" onClick={() => setRulesOpen(true)}>规则说明</button><button className={`text-button ${sound ? 'sound-on' : ''}`} aria-pressed={sound} onClick={() => void toggleSound()}>音效 {sound ? '开' : '关'}</button>
      {!activeBattle&&<AudioSettings/>}
    </nav></header>
    {screen==='season'&&!debugSession&&<MysteryReveal epoch={loadEpoch} revised={!!season.mystery?.revised} reduced={!!presentationSettings.reducedMotion}/>}
    {fate&&!showPotato&&!cinematic&&!debugState.open&&<Suspense fallback={null}>
      <FateTheatre key={loadEpoch+'-'+fate.ending} receipt={fate} onClose={()=>useSeasonStore.getState().closeFate(loadEpoch)}/>
    </Suspense>}
    {beat&&!showPotato&&!cinematic&&!debugState.open&&<Suspense fallback={null}>
      <ColdroomBeat key={loadEpoch+'-'+beat.card.id} season={season} {...beat}
        choose={index=>useSeasonStore.getState().answerPaper(beat.card.id,index,loadEpoch)}
        close={()=>useSeasonStore.getState().closePaper(beat.card.id,loadEpoch)}/>
    </Suspense>}
    <aside className="narrow-screen-note" aria-label="窄屏游玩提示"><b>▣ 窄幅信号接入</b><span>建议横屏或使用更宽的屏幕查看完整控制台。也可继续向下滚动游玩。</span></aside>
    <SkipStoryContext.Provider value={screen==='endless'||screen==='custom'||screen==='season'&&Boolean(season.config?.skipStory)}><main className={`console ${screen === 'season' ? 'season-console' : ''} ${getHonorFrameClass(honors)}`}>
      {screen === 'season' && !beat && <><div className="protocol-bar"><div className="protocol-day"><span className="muted">DAY</span> {String(season.day).padStart(2,'0')} <span className="mode-tag">{season.config?.playMode === 'pure' ? '纯净锦标赛 / ' : ''}{season.config ? SEASON_MODE_LABELS[season.config.mode] : '经典赛季'}</span></div><div className="phase-track"><span className="active-phase">{phase}</span></div><button className="piece-balance piece-tray-entry" aria-label={`鉴赏匹斯，余额 ${human.pieces.length}`} onClick={() => setPiecesOpen(true)}>◇ 匹斯 <b>{human.pieces.length}</b></button></div><div className="v2-run-tools"><span>{DIFFICULTY_LABELS[season.config?.difficulty ?? 'pro']} · 协议编号 {season.rngSeed ?? '经典'}{season.config?.difficulty === 'god' ? ' · 铁人自动覆盖' : ''}</span><span>{auto?.runId === (season.runInstanceId??season.sessionId) ? `自动保存 ${new Date(auto.savedAt).toLocaleTimeString('zh-CN',{hour12:false})}` : '正在建立存档'}</span><button className="text-button" onClick={() => {saveRun(); setSaveFeedback('');setSaveOpen(true);}}>存档管理</button></div><LedgerHistoryProvider frames={ledgerFrames}><ReadbackProvider runtimes={Object.values(runtimeSnapshots).filter(r=>r.matchId.startsWith(`${season.sessionId}-`))} players={season.players} scopeId={season.sessionId} difficulty={season.config?.difficulty}><SeasonView key={`${season.sessionId}-${loadEpoch}`} debugUnlocked={false} /></ReadbackProvider></LedgerHistoryProvider></>}

      {screen === 'practice' && <PracticeRoom onBack={goMenu} />}
      {screen === 'collection' && <CollectionHub onBack={goMenu} onArchives={() => setArchivesOpen(true)} onPieces={() => setPiecesOpen(true)} onErase={() => setEraseOpen(true)} />}
      {(screen==='endless'||screen==='custom')&&<ModesHub mode={screen} onBack={goMenu}/>}
      {screen !== 'season' && error && <p className="season-error" role="status">{error}</p>}
      <footer className="console-footer"><span><span className="live-dot" /> 清算终端 / 记录生效</span><span className="release-version">BLACK BOX PROTOCOL / <button className="version-trigger" aria-label="版本 v5.1.0" data-version-trigger>v5.1.0</button>{debugUnlocked && <small role="status">调试已解锁</small>}</span></footer>
    </main></SkipStoryContext.Provider></>}
    {screen!=='menu'&&<div className="below-console"><span>每一条规则，都有它的代价。</span></div>}
    {screen==='menu'&&<TitleMenu canContinue={Boolean(auto)} continueMeta={auto?{revised:slots.autosave?.snapshot.season.mystery?.revised,day:auto.day,pieces:auto.playerPieces,background:getSeasonBackgroundPresentation(slots.autosave?.snapshot.season)?.id}:undefined} reducedMotion={presentationSettings.reducedMotion} challenge={urlChallenge&&<div data-title-seed-challenge className="v46-title-challenge"><span>{urlChallenge.ok?'已载入挑战种子':urlChallenge.error}</span>{urlChallenge.ok&&<button onClick={()=>{setPendingConfig({...urlChallenge.value.config,skipStory});setPendingSeedCode(urlChallenge.code);setTitleModal(null);setScreen('dossier');}}>核对入库条件</button>}</div>} audio={<AudioSettings withMaster/>} install={<InstallControl compact/>} onContinue={()=>load('autosave')} onNew={()=>start('grand_5d','pro')} onSaves={()=>{setSaveFeedback('');setTitleModal('saves');}} onModes={()=>setTitleModal('modes')} onArchives={()=>setTitleModal('archives')} onSettings={()=>setTitleModal('settings')}/>}
    {((screen==='dossier'&&pendingConfig)||(screen==='season'&&season.backgroundPending))&&<DossierFolder seedCode={pendingSeedCode} chefUnlocked={chefUnlocked} config={pendingConfig??undefined} onConfigChange={setPendingConfig} allowSkipStory onStart={beginDossier} onBack={()=>{setPendingConfig(null);goMenu();}}/>}
    <PresentationDirector potatoStage={screen==='season'?bgmStage:potatoPreview?.potatoStage??0} storyOpen={storyDucked} storySceneId={potatoScene?.sceneId} storyCueId={potatoScene?.id} screen={screen} phase={screen==='season'?season.phase:undefined} event={cinematic} archive={archivesOpen||screen==='collection'} settings={presentationSettings} skipStory={screen==='endless'||screen==='custom'||Boolean(season.config?.skipStory&&screen==='season')}/>
    <RevealCurtain/>
    <GlobalDebugOverlay unlocked={debugUnlocked} open={debugState.open} debugSession={debugSession} reducedMotion={presentationSettings.reducedMotion} notice={debugNotice} pureUnlocked={pureUnlocked} loopholeCount={debugLoopholeCount} onOpen={()=>setDebugState(state=>reduceGlobalDebug(state,{type:'OPEN'}))} onClose={closeDebug} onHide={hideDebug} onMenu={debugMenu} onAction={runDebug} onStoryDay={previewDay} onStickerPreview={()=>{beginFoodPreview();setStickerPreview(true);closeDebug();}} onChefPreview={mods=>{beginFoodPreview();const state=useSeasonStore.getState();state.startSeason(createSeasonConfig({rngSeed:460046,chefModifiers:mods,skipStory:true,modifierMode:'off'}),true);const next=useSeasonStore.getState();next.beginBackground('forensic_auditor',next.loadEpoch);setScreen('season');setTitleModal(null);closeDebug();}} qualityValue={getSeasonBackgroundPresentation(hasRun?season:slots.autosave?.snapshot.season)?.id} onPotatoStory={previewPotato} onBanterPreview={previewBanter} onPotatoStage={stage=>{beginFoodPreview();setBanterPreview(null);setPotatoPreview(null);setStagePreview(stage);closeDebug();}}/>
    {cinematic&&!season.backgroundPending&&!saveOpen&&!rulesOpen&&!archivesOpen&&!piecesOpen&&!eraseOpen&&<CinematicOverlay key={cinematic.id} event={cinematic} progress={readPrologueProgress(season.prologue,season.presentation?.comic)} onProgressChange={progress=>useSeasonStore.getState().checkpointPrologue(progress,loadEpoch)} story={season.presentation?.comic} onStoryChange={story=>useSeasonStore.getState().checkpointComic(story,loadEpoch)} reducedMotion={presentationSettings.reducedMotion} onComplete={id=>useSeasonStore.getState().finishPresentation(id,loadEpoch)} onCue={cue=>playSfx(cue==='paper'?'card':cue==='collar'?'collar':cue==='impact'?'impact':'alarm')}/>}
    {rulesOpen && <RuleDialog close={() => setRulesOpen(false)} hidden={debugUnlocked || trueEndingUnlocked || season.phase === 'OVERRIDE'} />}
    {piecesOpen && <PieceTrayModal pieces={human.pieces} onClose={() => setPiecesOpen(false)} onPieceChange={(piece) => inspectPiece(piece.id)} />}
    {(archivesOpen||titleModal==='archives')&&<LaunchModal kind="archives" title={titleModal==='archives'?'冷库档案':'黑箱档案'} onClose={closeArchives}>
      {titleModal==='archives'?<Suspense fallback={<p role="status">正在调阅冷库档案…</p>}>
        <ArchiveDesk {...archiveProps} autoDay={auto?.day} chefUnlocked={chefUnlocked} trueEnding={trueEndingUnlocked||!!honors.true_clear}
          onSeason={()=>auto?load('autosave'):start('grand_5d','pro')} onModes={()=>setTitleModal('modes')} onChallenge={()=>start('grand_5d','god')}/>
      </Suspense>:<CaseArchive {...archiveProps}/>}
    </LaunchModal>}
    {eraseOpen && <EraseSaveDialog onCancel={() => setEraseOpen(false)} onConfirm={erase} />}
    {screen === 'season' && !season.coldroom && !season.backgroundPending && !cinematic && !activeMainline && !replay && !season.config?.skipStory && season.phase !== 'OVERRIDE' && season.m2?.storyQueue?.[0] && !saveOpen && !rulesOpen && !archivesOpen && !piecesOpen && !eraseOpen && <StoryOverlay key={season.m2.storyQueue[0].id} event={season.m2.storyQueue[0]} onComplete={(id) => finishStory(id, loadEpoch)} />}
    {saveOpen && <div className="modal-backdrop" onClick={() => setSaveOpen(false)}><section className="v2-save-dialog panel" role="dialog" aria-modal="true" aria-labelledby="save-title" onClick={(event) => event.stopPropagation()}><header className="meta-header"><h2 id="save-title">存档管理</h2><button className="text-button" onClick={() => setSaveOpen(false)}>关闭存档管理</button></header>{season.config?.difficulty === 'god' && <p className="v2-ironman-note">铁人模式仅使用自动槽，手动保存已锁定。终局会保留为归档。</p>}<SeasonSeedShare/><SaveSlots onLoad={load} onSave={season.config?.difficulty === 'god' ? undefined : (slot) => {if(saveRun(slot)) setSaveFeedback(`已保存到手动槽 ${slot.slice(-1)}。`);}} />{saveFeedback && <p className="v2-save-feedback" role="status">{saveFeedback}</p>}{error && <p className="season-error" role="status">{error}</p>}</section></div>}
    {titleModal==='saves'&&<LaunchModal kind="saves" title="读取存档" onClose={()=>setTitleModal(null)}><SaveManager onLoad={load} canSave={hasRun&&season.config?.difficulty!=='god'&&!debugSession} notice={saveFeedback||error} onSave={slot=>{if(saveRun(slot))setSaveFeedback('当前清算记录已留存。');}}/></LaunchModal>}
    {titleModal==='modes'&&<LaunchModal kind="modes" title="纯玩模式" onClose={()=>setTitleModal(null)}><PureMenu onPractice={()=>{setTitleModal(null);setScreen('practice');}} onEndless={()=>{setTitleModal(null);setScreen('endless');}} onCustom={()=>{setTitleModal(null);setScreen('custom');}} onTournament={(mode,difficulty,modifiers)=>start(mode,difficulty,modifiers,{pure:true})}/></LaunchModal>}
    {titleModal==='settings'&&<LaunchModal kind="settings" title="设置" onClose={()=>setTitleModal(null)}><div className="v33-settings"><label><input type="checkbox" aria-label="跳过剧情演出" checked={skipStory} onChange={e=>useCaseLibrary.getState().setSkipStory(e.target.checked)}/>跳过剧情演出</label><p>用于下一次清算登记。当前赛季仍按入场时确认的约定执行。</p><label><input type="checkbox" checked={sound} onChange={()=>void toggleSound()}/>总音效</label><AudioSettings embedded/><button className="button" onClick={()=>{setTitleModal(null);setEraseOpen(true);}}>彻底重置全部存档</button></div></LaunchModal>}
    {(replay||activeMainline&&!archivesOpen&&!titleModal)&&!cinematic&&!season.backgroundPending&&!saveOpen&&!rulesOpen&&!piecesOpen&&!eraseOpen&&<MainlineScene key={(replay??activeMainline)!.id} record={(replay??activeMainline)!} onNext={()=>advanceStory()} onSkip={()=>advanceStory(true)} reducedMotion={presentationSettings.reducedMotion}/>}
    {showPotato&&potatoScene&&!debugState.open&&<PotatoStoryOverlay season={potatoPreview?undefined:season} key={potatoScene.sceneId} scene={potatoScene} stage={potatoPreview?.potatoStage??potatoStage} opponentId={season.players.find(p=>p.isAlive&&!p.isHuman)?.id} opponentName={season.players.find(p=>p.isAlive&&!p.isHuman)?.name} reducedMotion={presentationSettings.reducedMotion} onNext={()=>advancePotato()} onSkip={()=>advancePotato(true)}/>}
    {stagePreview!==null&&!debugState.open&&<section className="coldroom-preview" role="dialog" aria-label="土豆阶段预览" style={{'--cold-light-level':lightLevel} as React.CSSProperties}><FoodPortrait actorId="human" stage={stagePreview}/><h2>NO.09 · 阶段 {stagePreview}</h2><p>顶灯强度 {lightLevel}</p><button className="button" onClick={()=>{setStagePreview(null);finishFoodPreview();}}>关闭预览</button></section>}
    {banterPreview&&!debugState.open&&<div className="ingredient-banter-preview-dock"><IngredientBanterStrip banter={banterPreview} preview aiSpeed={presentationSettings.aiSpeed} reducedMotion={presentationSettings.reducedMotion} onDismiss={dismissBanterPreview}/></div>}
    <Suspense fallback={null}>{stickerPreview?<StickerToast preview onDismiss={()=>{setStickerPreview(false);finishFoodPreview();}}/>:!debugSession&&<StickerToast/>}</Suspense>
  </div></PotatoAppearanceContext.Provider></IngredientBanterContext.Provider></DebugPreviewContext.Provider></StickerSessionContext.Provider></ChallengeContext.Provider>;
}
