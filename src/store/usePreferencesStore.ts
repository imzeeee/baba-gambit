import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {DEFAULT_AUDIO_PREFERENCES,readAudioPreferences,type AudioPreferences} from '../v3/presentation/audioTypes';
import {readAiSpeed,type AiSpeed} from '../tempo/types';
import {setRuntimeAiSpeed} from '../tempo/runtime';

export const PREFERENCES_STORAGE_KEY = 'black-box-protocol-settings-v1';
export const PRESENTATION_SETTINGS_KEY = 'black-box-protocol-presentation-settings-v3';

export interface PreferencesStore extends AudioPreferences {
  aiSpeed:AiSpeed;
  setAiSpeed:(speed:AiSpeed)=>void;
  setSoundEnabled: (enabled: boolean) => void;
  setBgmEnabled: (enabled:boolean) => void;
  setSfxEnabled: (enabled:boolean) => void;
  setBgmVolume: (volume:number) => void;
  setSfxVolume: (volume:number) => void;
  setReducedMotion: (enabled:boolean) => void;
  resetPreferences: () => void;
}

export interface PreferencesStoreOptions {
  storage?: StateStorage | null;
  storageKey?: string;
}

/** Local storage is optional: privacy mode, corruption or a quota error must not stop play. */
function safeStorage(provided: StateStorage | null | undefined): StateStorage {
  const memory = new Map<string, string>();
  const resolve = () => provided === undefined ? typeof window === 'undefined' ? null : window.localStorage : provided;
  return {
    getItem: (name) => {
      try {
        const raw = resolve()?.getItem(name) ?? memory.get(name) ?? null;
        if (raw instanceof Promise) { void raw.catch(() => undefined); return memory.get(name) ?? null; }
        if (typeof raw !== 'string') return memory.get(name) ?? null;
        JSON.parse(raw);
        memory.set(name, raw);
        return raw;
      } catch { return memory.get(name) ?? null; }
    },
    setItem: (name, value) => {
      memory.set(name, value);
      try { const result = resolve()?.setItem(name, value); if (result instanceof Promise) void result.catch(() => undefined); } catch { /* Keep settings in memory. */ }
    },
    removeItem: (name) => {
      memory.delete(name);
      try { const result = resolve()?.removeItem(name); if (result instanceof Promise) void result.catch(() => undefined); } catch { /* Storage may be unavailable. */ }
    },
  };
}

export function createPreferencesStore(options: PreferencesStoreOptions = {}): UseBoundStore<StoreApi<PreferencesStore>> {
  const storage = safeStorage(options.storage);
  const extraKey=options.storageKey?`${options.storageKey}:presentation-v3`:PRESENTATION_SETTINGS_KEY;
  let extra:Partial<AudioPreferences>&{aiSpeed?:AiSpeed}={};
  try{const raw=storage.getItem(extraKey);if(typeof raw==='string'){const parsed=JSON.parse(raw) as {version?:number;state?:Record<string,unknown>};if(parsed?.version===1)extra={...readAudioPreferences(parsed.state),aiSpeed:readAiSpeed(parsed.state?.aiSpeed)};}}catch{/* The original total-mute preference remains independent. */}
  const readSettings=(saved:unknown)=>{const legacy=readAudioPreferences(saved),valid=saved&&typeof saved==='object'&&!Array.isArray(saved)?saved as Record<string,unknown>:{};return {...readAudioPreferences({...legacy,...extra,soundEnabled:typeof valid.soundEnabled==='boolean'?valid.soundEnabled:true}),aiSpeed:readAiSpeed(extra.aiSpeed)};};
  const writeExtra=(value:AudioPreferences&{aiSpeed?:AiSpeed})=>{const state={bgmEnabled:value.bgmEnabled,sfxEnabled:value.sfxEnabled,bgmVolume:value.bgmVolume,sfxVolume:value.sfxVolume,reducedMotion:value.reducedMotion,aiSpeed:readAiSpeed(value.aiSpeed)};extra=state;storage.setItem(extraKey,JSON.stringify({version:1,state}));};
  const initial=readSettings(undefined);
  const store = create<PreferencesStore>()(persist((set, get) => ({
    ...initial,
    setAiSpeed: speed=>{const next=readAiSpeed(speed);if(get().aiSpeed!==next){set({aiSpeed:next});writeExtra(get());}},
    setSoundEnabled: (enabled) => {
      if (typeof enabled !== 'boolean') throw new Error('音效设置必须为布尔值。');
      if (get().soundEnabled !== enabled) set({ soundEnabled: enabled });
    },
    setBgmEnabled: enabled=>{if(typeof enabled!=='boolean')throw new Error('BGM设置必须为布尔值。');if(get().bgmEnabled!==enabled){set({bgmEnabled:enabled});writeExtra(get());}},
    setSfxEnabled: enabled=>{if(typeof enabled!=='boolean')throw new Error('SFX设置必须为布尔值。');if(get().sfxEnabled!==enabled){set({sfxEnabled:enabled});writeExtra(get());}},
    setBgmVolume: volume=>{if(typeof volume!=='number'||!Number.isFinite(volume))throw new Error('BGM音量无效。');set({bgmVolume:Math.min(1,Math.max(0,volume))});writeExtra(get());},
    setSfxVolume: volume=>{if(typeof volume!=='number'||!Number.isFinite(volume))throw new Error('SFX音量无效。');set({sfxVolume:Math.min(1,Math.max(0,volume))});writeExtra(get());},
    setReducedMotion: enabled=>{if(typeof enabled!=='boolean')throw new Error('动态特效设置必须为布尔值。');if(get().reducedMotion!==enabled){set({reducedMotion:enabled});writeExtra(get());}},
    resetPreferences: () => {extra={};set({...DEFAULT_AUDIO_PREFERENCES,aiSpeed:'1x'});writeExtra(get());},
  }), {
    name: options.storageKey ?? PREFERENCES_STORAGE_KEY,
    version: 1,
    storage: createJSONStorage(() => storage),
    merge: (saved, current) => ({ ...current, ...readSettings(saved) }),
    migrate: (saved) => ({soundEnabled:readAudioPreferences(saved).soundEnabled}),
    partialize: (state) => ({soundEnabled:state.soundEnabled}),
  }));
  // Also repair malformed settings on first load, without touching any game save.
  store.setState(readAudioPreferences(store.getState()));
  return store;
}

export const usePreferencesStore = createPreferencesStore();
setRuntimeAiSpeed(usePreferencesStore.getState().aiSpeed);
usePreferencesStore.subscribe((state,previous)=>{if(state.aiSpeed!==previous.aiSpeed)setRuntimeAiSpeed(state.aiSpeed);});
