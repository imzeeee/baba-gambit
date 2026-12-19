import {lazy,Suspense,useEffect,useRef} from 'react';
const StorySceneArt=lazy(()=>import('../story/StorySceneArt'));
import type {ActivePotatoScene,PotatoStage} from '../story/potatoStory';
import {playSfx,type SfxName} from '../utils/sfx';
import {SeasonLocation} from '../v50/SeasonLocation';
import type {SeasonState} from '../types/season';
import '../story/overlay.css';

const voices={narrator:'旁白',broadcast:'筛选室广播',potato:'NO.09 · 黄皮土豆',chef:'主厨',ingredients:'食材群像齐喊',direction:'',title:''};
export default function StoryOverlay({scene,stage,opponentId,opponentName,reducedMotion,onNext,onSkip,season}:{scene:ActivePotatoScene;stage:PotatoStage;opponentId?:string;opponentName?:string;reducedMotion?:boolean;onNext:()=>void;onSkip:()=>void;season?:SeasonState}) {
  const endCard=scene.currentLine.speaker==='title';
  const root=useRef<HTMLElement>(null),callbacks=useRef({onNext,onSkip});callbacks.current={onNext,onSkip};
  useEffect(()=>{const before=document.activeElement as HTMLElement|null;root.current?.focus();const key=(e:KeyboardEvent)=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.target instanceof Element&&e.target.closest('.global-debug-layer,[data-b1-dialog]'))return;
    if((e.key===' '||e.key==='Enter')&&e.target instanceof Element&&e.target.closest('[data-b1-open]'))return;
    if([' ','Enter','ArrowRight'].includes(e.key)){e.preventDefault();e.stopPropagation();callbacks.current.onNext();}
    else if(e.key==='Escape'){e.preventDefault();callbacks.current.onSkip();}
  };window.addEventListener('keydown',key);return()=>{window.removeEventListener('keydown',key);before?.isConnected&&before.focus();};},[]);
  useEffect(()=>{
    const cue:SfxName=scene.sceneId==='prologue_fall'?'plasticRustle':scene.sceneId.includes('first_blood')||scene.sceneId==='ending_eliminated'?'fryerBuzz':scene.sceneId==='ending_michelin'||scene.sceneId==='ending_solanine'?'cutleryClink':'coldLightHum';
    playSfx(cue);
  },[scene.id]);
  return <section ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={scene.title} className={`potato-story-overlay${endCard?' is-end-card':''}`} data-potato-scene={scene.sceneId} data-potato-stage={stage} data-reduced-motion={reducedMotion}>
    <header><span>特级食材筛选室 · NO.09</span>{season&&!endCard&&<SeasonLocation season={season} inStory/>}<button className="button" onClick={onSkip}>跳过本幕</button></header>
    <div className="potato-story-picture-stage"><button className="potato-story-picture" aria-label="继续本幕" onClick={onNext}><Suspense fallback={<span className="riso-art-loading" role="status">展开绘本…</span>}><StorySceneArt sceneId={scene.artId} potatoStage={stage} opponentId={opponentId} opponentName={opponentName}/></Suspense></button></div>
    <article className={`potato-story-text voice-${scene.currentLine.speaker}`} onClick={onNext} aria-live="polite"><small>{voices[scene.currentLine.speaker]}{voices[scene.currentLine.speaker]&&' / '}{scene.title}</small><p>{scene.currentLine.text}</p></article>
    <footer><span>第 {scene.sceneIndex+1} / {scene.sceneCount} 幕 · {scene.line+1}/{scene.lines.length}</span><button className="button primary" data-potato-next onClick={onNext}>{endCard?'收起尾声':'继续 →'}<small> 点击 / 空格</small></button></footer>
  </section>;
}
