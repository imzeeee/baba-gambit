import type { ComponentType } from 'react';
import type { AllianceContract, Player } from '../types/game';
import type { PlayerProfile } from '../types/meta';
import type { MainMatchPluginProps, MainMatchResult } from '../types/mainMatch';
import type { MinigamePluginProps, MinigameResult } from '../types/minigame';
import type { RelationshipMatrix, SecretContract, MainSocialSignal } from '../types/social';
import type { RandomSource } from '../utils/rng';
import type { DifficultyLevel, MatchModifier } from './types';
export type {MatchModifier} from './types';
import type { MainGameMetadata, DeathGameMetadata } from '../minigames/catalog';
import type {LedgerFrame} from '../v3/ledger';
import type { ProposalTemplate } from '../m2/types';

export interface PluginRuntimeSnapshot {
  pluginId: string; matchId: string; state: unknown; rngStep: number;
  profileDelta: Partial<PlayerProfile>; ui?: Record<string, unknown>;
}
export interface DeathMatchInitContext {
  chefModifiers?: import('../season/chefModifiers').ChefModifierId[];
  players: Player[]; contracts: AllianceContract[]; day: number; matchId: string;
  difficulty?: DifficultyLevel; rngSeed?: number; modifier?: MatchModifier;
  profileSnapshot?: Partial<PlayerProfile>;
}
export interface MainMatchInitContext extends Omit<DeathMatchInitContext, 'contracts'> {
  relationships: RelationshipMatrix; contracts: SecretContract[]; socialSignals: MainSocialSignal[];
  profileSnapshot?: Partial<PlayerProfile>; initialChips?: number;
  m2Enabled?: boolean;
}
export interface MainMatchPlugin<TState = unknown> {
  /** Public projections only: never expose a raw checkpoint to a generic renderer. */
  Replay?: ComponentType<{runtime:PluginRuntimeSnapshot;viewerId:string}>;
  getPublicLedger?: (state:TState,viewerId:string)=>LedgerFrame;
  /** Validate accepts current and explicitly migratable versions before upgrade runs. */
  upgradeRuntime?: (state:unknown)=>unknown;
  id: string; name: string; title: string; subtitle: string; kind: 'MAIN_MATCH';
  archetype: 'math' | 'bluff' | 'social'; minPlayers: number; maxPlayers: number;
  supportedProposals: string[]; View: ComponentType<MainMatchPluginProps>;
  proposalTemplates: readonly ProposalTemplate[];
  ruleSummary: string;
  metadata?: MainGameMetadata;
  createInitialState: (ctx: MainMatchInitContext) => TState;
  getAiDecision: (state: TState, actorId: string, difficulty: DifficultyLevel, rng?: RandomSource) => unknown;
  getResult: (state: TState) => MainMatchResult;
  validateRuntime: (state: unknown, ctx: MainMatchInitContext) => boolean;
  onModifierMount?: (ctx: MainMatchInitContext, modifier: MatchModifier) => MainMatchInitContext;
}
export interface DeathMatchPlugin<TState = unknown> {
  /** Public projections only: never expose a raw checkpoint to a generic renderer. */
  Replay?: ComponentType<{runtime:PluginRuntimeSnapshot;viewerId:string}>;
  getPublicLedger?: (state:TState,viewerId:string)=>LedgerFrame;
  /** Validate accepts current and explicitly migratable versions before upgrade runs. */
  upgradeRuntime?: (state:unknown)=>unknown;
  id: string; name: string; title: string; subtitle: string; kind: 'DEATH_MATCH';
  archetype: 'math' | 'bluff' | 'board'; minPlayers: number; maxPlayers: number;
  View: ComponentType<MinigamePluginProps>;
  metadata?: DeathGameMetadata;
  createInitialState: (ctx: DeathMatchInitContext) => TState;
  getAiDecision: (state: TState, actorId: string, difficulty: DifficultyLevel, rng?: RandomSource) => unknown;
  getResult: (state: TState) => MinigameResult;
  validateRuntime: (state: unknown, ctx: DeathMatchInitContext) => boolean;
  onModifierMount?: (ctx: DeathMatchInitContext, modifier: MatchModifier) => DeathMatchInitContext;
  simulate?: (ctx: DeathMatchInitContext, rng: RandomSource) => MinigameResult;
}

/** Registrations preserve typed engine adapters while callers use opaque serializable snapshots. */
export class GameRegistry {
  constructor(private hooks: { main?: (plugin: MainMatchPlugin) => void; death?: (plugin: DeathMatchPlugin) => void } = {}) {}
  private main = new Map<string, MainMatchPlugin>();
  private death = new Map<string, DeathMatchPlugin>();
  registerMain<T>(plugin: MainMatchPlugin<T>): void {
    if (this.main.has(plugin.id) || this.death.has(plugin.id)) throw new Error('插件 ID 不能重复。');
    if (!plugin.id || !Number.isInteger(plugin.minPlayers) || !Number.isInteger(plugin.maxPlayers) || plugin.minPlayers < 3 || plugin.minPlayers > 8 || plugin.maxPlayers !== 8) throw new Error('主赛人数必须在三至八人范围内，并支持八人。');
    this.main.set(plugin.id, plugin as unknown as MainMatchPlugin);
    this.hooks.main?.(plugin as unknown as MainMatchPlugin);
  }
  registerDeath<T>(plugin: DeathMatchPlugin<T>): void {
    if (this.main.has(plugin.id) || this.death.has(plugin.id)) throw new Error('插件 ID 不能重复。');
    if (!plugin.id || plugin.minPlayers !== 2 || plugin.maxPlayers !== 2) throw new Error('淘汰赛必须支持两人。');
    this.death.set(plugin.id, plugin as unknown as DeathMatchPlugin);
    this.hooks.death?.(plugin as unknown as DeathMatchPlugin);
  }
  getMain(id: string): MainMatchPlugin { const plugin = this.main.get(id); if (!plugin) throw new Error('主赛插件未注册。'); return plugin; }
  getDeath(id: string): DeathMatchPlugin { const plugin = this.death.get(id); if (!plugin) throw new Error('淘汰赛插件未注册。'); return plugin; }
  listMain(): MainMatchPlugin[] { return [...this.main.values()]; }
  listDeath(): DeathMatchPlugin[] { return [...this.death.values()]; }
  createMain(id: string, ctx: MainMatchInitContext): unknown {
    const plugin = this.getMain(id);
    if(ctx.players.length<plugin.minPlayers||ctx.players.length>plugin.maxPlayers)throw new Error('当前人数不符合本场入席条件。');
    if (ctx.modifier && ctx.modifier.appliesTo === 'death') throw new Error('淘汰赛词条不能挂载到主赛。');
    if (ctx.modifier && !plugin.onModifierMount) throw new Error('本插件尚未启用规则词条。');
    return plugin.createInitialState(ctx.modifier ? plugin.onModifierMount!(ctx, ctx.modifier) : ctx);
  }
  createDeath(id: string, ctx: DeathMatchInitContext): unknown {
    const plugin = this.getDeath(id);
    if (ctx.modifier && ctx.modifier.appliesTo === 'main') throw new Error('主赛词条不能挂载到淘汰赛。');
    if (ctx.modifier && !plugin.onModifierMount) throw new Error('本插件尚未启用规则词条。');
    return plugin.createInitialState(ctx.modifier ? plugin.onModifierMount!(ctx, ctx.modifier) : ctx);
  }
}
