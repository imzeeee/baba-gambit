import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export const PREFERENCES_STORAGE_KEY = 'black-box-protocol-settings-v1';

export interface PreferencesStore {
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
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

function soundFromSaved(value: unknown): boolean {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return true;
  const saved = value as Record<string, unknown>;
  return typeof saved.soundEnabled === 'boolean' ? saved.soundEnabled : true;
}

export function createPreferencesStore(options: PreferencesStoreOptions = {}): UseBoundStore<StoreApi<PreferencesStore>> {
  const storage = safeStorage(options.storage);
  const store = create<PreferencesStore>()(persist((set, get) => ({
    soundEnabled: true,
    setSoundEnabled: (enabled) => {
      if (typeof enabled !== 'boolean') throw new Error('音效设置必须为布尔值。');
      if (get().soundEnabled !== enabled) set({ soundEnabled: enabled });
    },
    resetPreferences: () => set({ soundEnabled: true }),
  }), {
    name: options.storageKey ?? PREFERENCES_STORAGE_KEY,
    version: 1,
    storage: createJSONStorage(() => storage),
    merge: (saved, current) => ({ ...current, soundEnabled: soundFromSaved(saved) }),
    migrate: (saved) => ({ soundEnabled: soundFromSaved(saved) }),
    partialize: (state) => ({ soundEnabled: state.soundEnabled }),
  }));
  // Also repair malformed settings on first load, without touching any game save.
  store.setState({ soundEnabled: store.getState().soundEnabled });
  return store;
}

export const usePreferencesStore = createPreferencesStore();
