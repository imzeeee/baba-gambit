import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type { StateStorage } from 'zustand/middleware';
import type { SeasonState } from '../types/season';
import { applyDossierUnlocks, emptyDossierProgress, processDossierTransition, sanitizeDossierProgress, type DossierProgress, type DossierUnlock } from '../m2/dossiers';

export const DOSSIER_STORAGE_KEY = 'black-box-protocol-dossiers-v2';
export interface DossierStore extends DossierProgress {
  notice: string | null;
  unlock: (events: readonly DossierUnlock[]) => void;
  observe: (previous: SeasonState | null, next: SeasonState) => void;
  resetAllProgress: () => void;
}
export interface DossierStoreOptions { storage?: StateStorage | null; storageKey?: string }

export function createDossierStore(options: DossierStoreOptions = {}): UseBoundStore<StoreApi<DossierStore>> {
  const storageKey = options.storageKey ?? DOSSIER_STORAGE_KEY;
  let notice: string | null = null;
  let storage: StateStorage | null = null;
  let initial = emptyDossierProgress();
  try {
    storage = options.storage === undefined ? typeof window === 'undefined' ? null : window.localStorage : options.storage;
    const raw = storage?.getItem(storageKey);
    if (raw && typeof raw !== 'string') { void Promise.resolve(raw).catch(() => undefined); notice = '角色档案存储不可用，当前会话仍可继续收集。'; }
    else if (typeof raw === 'string' && raw) {
      if (raw.length > 1_000_000) throw new Error('角色档案超出大小限制。');
      const saved: unknown = JSON.parse(raw);
      if (saved && typeof saved === 'object' && 'version' in saved && saved.version === 1 && 'state' in saved) initial = sanitizeDossierProgress(saved.state);
      else notice = '角色档案格式无法识别，已保留其他存档并使用空白图鉴。';
    }
  } catch { notice = '角色档案读取失败，当前会话仍可继续收集；其他存档不受影响。'; }
  const persist = (progress: DossierProgress): boolean => {
    try {
      const result = storage?.setItem(storageKey, JSON.stringify({version: 1, state: progress}));
      if (result) { void Promise.resolve(result).catch(() => undefined); return false; }
      return true;
    } catch { return false; }
  };
  return create<DossierStore>()((set, get) => ({
    ...initial, notice,
    unlock: (events) => {
      const before = get(), next = applyDossierUnlocks(before, events);
      if (JSON.stringify({entries: before.entries, processedEventIds: before.processedEventIds}) === JSON.stringify(next)) return;
      set({...next, ...(persist(next) ? {} : {notice: '角色档案未能写入本机，已保留在当前会话。'})});
    },
    observe: (previous, next) => get().unlock(processDossierTransition(previous, next)),
    resetAllProgress: () => {
      try {
        const result = storage?.removeItem(storageKey);
        if (result) void Promise.resolve(result).catch(() => undefined);
      } catch { /* Only this game's dossier namespace is ever touched. */ }
      set({...emptyDossierProgress(), notice: null});
    },
  }));
}

export const useDossierStore = createDossierStore();
