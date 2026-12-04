import {mkdirSync,writeFileSync} from 'node:fs';
import '../../src/v40/bootstrap';
import {GAME_CATALOGUE} from '../../src/v40/catalog';
import {ensureGameRuntime} from '../../src/v40/registry';
import {createV2SeasonPlayers} from '../../src/data/npcs';
import {createRelationshipMatrix} from '../../src/ai/relationships';
import {createSeededRng} from '../../src/utils/rng';
import {attachBrain} from '../../src/ai/kernel/bridge';
import type {MainMatchInitContext,PluginRuntimeSnapshot} from '../../src/v2/pluginTypes';

// Legacy checkpoints deliberately have no aiBrain/ui.aiKernel metadata.
const checks=[];
for(const game of GAME_CATALOGUE){
 const plugin=(await ensureGameRuntime(game.id)).plugin,count=game.kind==='main'?Math.max(game.minPlayers,Math.min(game.maxPlayers,6)):2;
 const players=createV2SeasonPlayers(8,createSeededRng(71001)).slice(0,count);
 const context:MainMatchInitContext={players,relationships:createRelationshipMatrix(players),contracts:[],socialSignals:[],day:1,matchId:`legacy-${game.id}`,rngSeed:71001,difficulty:'pro'};
 const old=plugin.createInitialState(context as never),bytes=JSON.stringify(old);
 const runtime:PluginRuntimeSnapshot={pluginId:game.id,matchId:context.matchId,state:JSON.parse(bytes),rngStep:0,profileDelta:{}};
 const migrated=attachBrain(runtime,players);
 const ok=plugin.validateRuntime(old,context as never)&&plugin.validateRuntime(migrated.state,context as never)&&JSON.stringify(old)===bytes;
 checks.push({gameId:game.id,ok});
 if(!ok)console.error('Legacy migration failed',game.id);
}
const root=new URL('../../artifacts/v4.1-m2-qa/',import.meta.url);mkdirSync(root,{recursive:true});
const report={ok:checks.length===60&&checks.every(c=>c.ok),scope:'60 legacy initial checkpoints; sealed midgame replay additionally covered by v41Bridge.test.ts',checks};
writeFileSync(new URL('legacy-report.json',root),JSON.stringify(report,null,2));
console.log(JSON.stringify({ok:report.ok,passed:checks.filter(c=>c.ok).length,total:checks.length}));
if(!report.ok)process.exitCode=1;
