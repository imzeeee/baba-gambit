import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type { StateStorage } from 'zustand/middleware';
import {
  SAVE_STORAGE_KEY, cloneRunSnapshot, createSaveRecord, emptySaveSlots, parseSaveSlots, serializeSaveSlots,
  type RunSnapshot, type SaveSlotId, type SaveSlots,
} from '../v2/saves';

export interface SaveStore {
  slots: SaveSlots;
  notice: string | null;
  save: (slotId: SaveSlotId, snapshot: RunSnapshot) => boolean;
  load: (slotId: SaveSlotId) => RunSnapshot | null;
  latest: () => RunSnapshot | null;
  clearAll: () => void;
  remove: (slotId:SaveSlotId) => boolean;
  refresh: () => void;
}
export interface SaveStoreOptions { storage?: StateStorage | null; storageKey?: string; now?: () => number }

/** Only the v2 run-save namespace is ever written; v1 meta and sound preferences are independent. */
export function createSaveStore(options: SaveStoreOptions = {}): UseBoundStore<StoreApi<SaveStore>> {
  const key = options.storageKey ?? SAVE_STORAGE_KEY;
  let memory: string | null = null;
  let memoryOnly = false;
  let storageNotice: string | null = null;
  const storage = () => options.storage === undefined ? typeof window === 'undefined' ? null : window.localStorage : options.storage;
  const read = (): string | null => {
    if (memoryOnly) return memory;
    try {
      const target = storage();
      if (!target) return memory;
      const raw = target.getItem(key);
      if (raw !== null && typeof raw !== 'string') { void Promise.resolve(raw).catch(() => undefined); throw new Error('async'); }
      memory = raw;
    } catch { storageNotice = '归档通道暂不可用，离席前请重试。'; memoryOnly = true; }
    return memory;
  };
  const write = (raw: string | null) => {
    memory = raw;
    try {
      const target = storage();
      const result = raw === null ? target?.removeItem(key) : target?.setItem(key, raw);
      if (result instanceof Promise) void result.catch(() => undefined);
    } catch { storageNotice = '进度归档失败，离席前请重试。'; memoryOnly = true; }
  };
  const initial = parseSaveSlots(read());
  return create<SaveStore>((set, get) => ({
    slots: initial.slots, notice: initial.notice ?? storageNotice,
    save: (slotId, snapshot) => {
      try {
        const record = createSaveRecord(slotId, snapshot, new Date(options.now?.() ?? Date.now()).toISOString());
        // Another tab may have advanced this ironman run after this store was created.
        const durable = parseSaveSlots(read());
        const previous = durable.slots.autosave;
        if (slotId === 'autosave' && previous?.meta.runId === record.meta.runId) {
          if (record.meta.revision < previous.meta.revision) throw new Error('较旧的赛季快照不能覆盖最新自动存档。');
          if (previous.meta.ironmanLocked && previous.meta.terminal && !record.meta.terminal) throw new Error('铁人赛季已终局归档，不能回退到先前阶段。');
          if (record.meta.revision === previous.meta.revision && JSON.stringify(previous.snapshot) !== JSON.stringify(record.snapshot)) throw new Error('同一版本的赛季快照发生冲突，未覆盖原存档。');
        }
        const slots = { ...durable.slots, [slotId]: record };
        write(serializeSaveSlots(slots));
        set({ slots, notice: storageNotice });
        return true;
      } catch (error) { set({ notice: error instanceof Error ? error.message : '保存失败，原存档已保留。' }); return false; }
    },
    load: (slotId) => {
      const durable = parseSaveSlots(read());
      set({slots: durable.slots, notice: durable.notice ?? storageNotice});
      const record = durable.slots[slotId];
      if (!record) { set({ notice: '该槽位没有可读取的存档。' }); return null; }
      if (record.meta.ironmanLocked && slotId !== 'autosave') { set({ notice: '铁人赛季只允许继续最新自动存档。' }); return null; }
      set({ notice: null });
      return cloneRunSnapshot(record.snapshot);
    },
    latest: () => {
      const records = Object.values(get().slots).filter((record) => record !== null);
      const selected = get().slots.autosave ?? records.sort((a, b) => Date.parse(b.meta.savedAt) - Date.parse(a.meta.savedAt))[0];
      return selected ? get().load(selected.meta.slotId) : null;
    },
    remove:slotId=>{
      if(!['slot_1','slot_2','slot_3'].includes(slotId))return false;
      const durable=parseSaveSlots(read()),slots={...durable.slots,[slotId]:null};write(serializeSaveSlots(slots));set({slots,notice:storageNotice});return true;
    },
    clearAll: () => { write(null); set({ slots: emptySaveSlots(), notice: storageNotice }); },
    refresh: () => { const result = parseSaveSlots(read()); set({ slots: result.slots, notice: result.notice ?? storageNotice }); },
  }));
}

export const useSaveStore = createSaveStore();
