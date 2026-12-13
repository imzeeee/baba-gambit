import {usePreferencesStore} from '../../store/usePreferencesStore';
import {setSoundEnabled,unlockAudio} from '../../utils/sfx';
import {useEffect,useRef} from 'react';
import RoundRecapToggle from '../../v341/RoundRecapToggle';
import AiSpeedControl from '../../tempo/AiSpeedControl';
import InstallControl from '../../pwa/InstallControl';
export default function AudioSettings({embedded=false,withMaster=false}:{embedded?:boolean;withMaster?:boolean}={}){
  const p=usePreferencesStore();
  const element=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{const outside=(event:PointerEvent)=>{if(element.current&&!element.current.contains(event.target as Node))element.current.open=false;};const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&element.current)element.current.open=false;};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};},[]);
  const panel=<div className="presentation-settings-panel" aria-label="声音与动态设置">
    {withMaster&&<label><input aria-label="总音效开关" type="checkbox" checked={p.soundEnabled} onChange={e=>{p.setSoundEnabled(e.target.checked);setSoundEnabled(e.target.checked);if(e.target.checked)void unlockAudio();}}/>总音效</label>}
    <label data-game-tooltip="settings.bgm"><input aria-label="BGM开关" type="checkbox" checked={p.bgmEnabled} onChange={e=>{p.setBgmEnabled(e.target.checked);void unlockAudio();}}/>背景音乐 BGM</label>
    <label data-game-tooltip="settings.bgm">BGM 音量 <output>{Math.round(p.bgmVolume*100)}%</output><input aria-label="BGM音量" type="range" min="0" max="1" step=".01" value={p.bgmVolume} onChange={e=>p.setBgmVolume(Number(e.target.value))}/></label>
    <label data-game-tooltip="settings.sfx"><input aria-label="SFX开关" type="checkbox" checked={p.sfxEnabled} onChange={e=>{p.setSfxEnabled(e.target.checked);void unlockAudio();}}/>交互音效 SFX</label>
    <label data-game-tooltip="settings.sfx">SFX 音量 <output>{Math.round(p.sfxVolume*100)}%</output><input aria-label="SFX音量" type="range" min="0" max="1" step=".01" value={p.sfxVolume} onChange={e=>p.setSfxVolume(Number(e.target.value))}/></label>
    <label><input aria-label="减弱动态特效" type="checkbox" checked={p.reducedMotion} onChange={e=>p.setReducedMotion(e.target.checked)}/>减弱动态特效（护眼／无障碍）</label>
    <RoundRecapToggle/>
    <div className="settings-pace"><span>牌桌节奏</span><AiSpeedControl/></div>
    <InstallControl showStatus/>
    <small>总静音同时切断音乐与音效。终端会记住你的选择。</small>
  </div>;
  return embedded?<section className="presentation-settings presentation-settings-embedded">{panel}</section>:<details ref={element} className="presentation-settings"><summary data-game-tooltip="settings.bgm">声音与动态设置</summary>{panel}</details>;
}
