import {ensureGameDocumentation} from './reading';
import {createElement,type ComponentType} from 'react';
import type {MainMatchPlugin,DeathMatchPlugin,MainMatchInitContext,DeathMatchInitContext} from '../v2/pluginTypes';
import {GAME_CATALOGUE,type GameDescriptor,type RuntimeModule} from './catalog';
import {legacyRegistry,selectLazyCatalogue} from './legacyBridge';
import {registerMainMetadata,registerDeathMetadata,getMainMetadata,getDeathMetadata,listMainMetadata} from '../minigames/catalog';
import {registerRuntimeContract} from '../v34/runtimeRegistry';
import {registerGameExtension} from './extensions';
import {mountMainModifier,mountDeathModifier} from '../m6/modifiers';
type Plugin=MainMatchPlugin|DeathMatchPlugin;
/** One promise per requested game; failures are retryable and never poison other entries. */
export class LazyRuntimeRegistry {
 private entries=new Map<string,GameDescriptor>();private loaded=new Map<string,RuntimeModule>();private pending=new Map<string,Promise<RuntimeModule>>();
 constructor(entries:readonly GameDescriptor[],private install?:(descriptor:GameDescriptor,module:RuntimeModule)=>void){for(const e of entries){if(this.entries.has(e.id))throw Error('重复的赌局编号。');this.entries.set(e.id,e);}}
 peek(id:string){return this.loaded.get(id);}
 async resolve(id:string):Promise<RuntimeModule>{const old=this.loaded.get(id);if(old)return old;const active=this.pending.get(id);if(active)return active;const descriptor=this.entries.get(id);if(!descriptor)throw Error('未收录的赌局编号。');const request=Promise.all([Promise.resolve().then(descriptor.loader),ensureGameDocumentation(id)]).then(([module])=>{if(!module?.plugin||module.plugin.id!==id||module.plugin.kind!==(descriptor.kind==='main'?'MAIN_MATCH':'DEATH_MATCH')||typeof module.plugin.createInitialState!=='function'||typeof module.plugin.validateRuntime!=='function'||typeof module.plugin.View!=='function'||typeof module.plugin.getAiDecision!=='function'||typeof module.plugin.getResult!=='function')throw Error('赌局档案未通过核验。');this.install?.(descriptor,module);this.loaded.set(id,module);return module;}).finally(()=>this.pending.delete(id));this.pending.set(id,request);return request;}
}
const unavailable=()=>{throw Error('本局档案尚在调取，请稍候。');};
const proxies=new Map<string,Plugin>();
for(const d of GAME_CATALOGUE){const common={id:d.id,name:d.name,title:d.name,subtitle:d.description,minPlayers:d.minPlayers,maxPlayers:d.maxPlayers,View:(props:any)=>{const loaded=lazyRuntimes.peek(d.id)?.plugin.View as ComponentType<any>|undefined;return loaded?createElement(loaded,props):createElement('div',{className:'game-loading',role:'status'},'正在调取本局卷宗…');},createInitialState:unavailable,getAiDecision:unavailable,getResult:unavailable,validateRuntime:()=>false};
 proxies.set(d.id,d.kind==='main'?{...common,kind:'MAIN_MATCH',archetype:d.aiArchetype,supportedProposals:[],proposalTemplates:[],ruleSummary:d.description,onModifierMount:(ctx,modifier)=>mountMainModifier(d.id,ctx,modifier)} as MainMatchPlugin:{...common,kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,archetype:d.aiArchetype,onModifierMount:(ctx,modifier)=>mountDeathModifier(d.id,ctx,modifier)} as DeathMatchPlugin);
}
function install(d:GameDescriptor,module:RuntimeModule){const plugin=module.plugin as Plugin;plugin.onModifierMount=plugin.kind==='MAIN_MATCH'?((ctx,modifier)=>mountMainModifier(d.id,ctx,modifier)) as MainMatchPlugin['onModifierMount']:((ctx,modifier)=>mountDeathModifier(d.id,ctx,modifier)) as DeathMatchPlugin['onModifierMount'];const stableView=proxies.get(d.id)!.View;Object.assign(proxies.get(d.id)!,plugin,{View:stableView});
 if(plugin.kind==='MAIN_MATCH')registerMainMetadata({...getMainMetadata(d.id),...plugin.metadata,ruleSummary:plugin.ruleSummary,proposalTemplates:plugin.proposalTemplates});else registerDeathMetadata({...getDeathMetadata(d.id),...plugin.metadata});
 registerRuntimeContract(d.id,{upgrade:plugin.upgradeRuntime,validate:(state,matchId)=>plugin.validateRuntime(state,{...(state as MainMatchInitContext),matchId} as never),ledger:plugin.getPublicLedger,replay:plugin.Replay?(runtime,viewerId)=>createElement(plugin.Replay!,{runtime,viewerId}):undefined});registerGameExtension(d.id,module);
}
export const lazyRuntimes=new LazyRuntimeRegistry(GAME_CATALOGUE,install);
export const ensureGameRuntime=(id:string)=>lazyRuntimes.resolve(id);
export const isGameReady=(id:string)=>!!legacyRegistry()||!!lazyRuntimes.peek(id);
export function enableLazyCatalogue(){selectLazyCatalogue();for(const d of GAME_CATALOGUE){if(d.kind==='main')registerMainMetadata({id:d.id,name:d.name,title:d.name,kind:'MAIN_MATCH',minPlayers:d.minPlayers,maxPlayers:d.maxPlayers,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:100,privileges:{},ruleSummary:d.description,proposalTemplates:[],...listMainMetadata().find(m=>m.id===d.id)});else registerDeathMetadata({id:d.id,name:d.name,title:d.name,kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2});}}
export function getMainPlugin(id:string):MainMatchPlugin{const old=legacyRegistry();if(old)return old.getMain(id);const p=proxies.get(id);if(!p||p.kind!=='MAIN_MATCH')throw Error('未收录的主赛。');return p;}
export function getDeathPlugin(id:string):DeathMatchPlugin{const old=legacyRegistry();if(old)return old.getDeath(id);const p=proxies.get(id);if(!p||p.kind!=='DEATH_MATCH')throw Error('未收录的淘汰赛。');return p;}
export const listMainPlugins=()=>legacyRegistry()?.listMain()??GAME_CATALOGUE.filter(d=>d.kind==='main').map(d=>getMainPlugin(d.id));
export const listDeathPlugins=()=>legacyRegistry()?.listDeath()??GAME_CATALOGUE.filter(d=>d.kind==='knockout').map(d=>getDeathPlugin(d.id));
export const initializeMainMatch=(id:string,ctx:MainMatchInitContext)=>{const old=legacyRegistry();if(old)return old.createMain(id,ctx);const p=getMainPlugin(id);return p.createInitialState(ctx.modifier?p.onModifierMount!(ctx,ctx.modifier):ctx);};
export const initializeDeathMatch=(id:string,ctx:DeathMatchInitContext)=>{const old=legacyRegistry();if(old)return old.createDeath(id,ctx);const p=getDeathPlugin(id);return p.createInitialState(ctx.modifier?p.onModifierMount!(ctx,ctx.modifier):ctx);};
