export interface DebugUnlockState {
  count: number;
  lastClickAt: number | null;
  unlocked: boolean;
}

export const VERSION_CLICK_WINDOW_MS = 1500;
export const VERSION_UNLOCK_CLICKS = 5;

/** Legacy search-only parser. The global controller also accepts complete URLs and hash routes. */
export function debugEnabledFromSearch(search: string): boolean {
  return new URLSearchParams(search).get('debug') === '1';
}

/** A broken sequence starts again, while a successful unlock lasts for this page. */
export function registerVersionClick(state: DebugUnlockState, now: number): DebugUnlockState {
  if (state.unlocked || !Number.isFinite(now) || now < 0) return state;
  const consecutive = state.lastClickAt !== null && now >= state.lastClickAt
    && now - state.lastClickAt <= VERSION_CLICK_WINDOW_MS;
  const count = consecutive ? Math.min(VERSION_UNLOCK_CLICKS, state.count + 1) : 1;
  return { count, lastClickAt: now, unlocked: count >= VERSION_UNLOCK_CLICKS };
}
