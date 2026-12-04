import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CFR_GAME_IDS} from '../../src/ai/cfr/catalog';
import {trainCfrPlus,compileGame,assessStrategy,type CfrGame,type CfrStrategy} from './solver';
import {quantizeStrategy} from './quantize';
import type {CfrTable} from '../../src/ai/cfr/resolver';

interface Batch {id:string;game:CfrGame<unknown>;iterations:number;seed?:number;exportKeys?:readonly string[]}
interface ModelModule {batches?:Batch[];models?:Batch[];abstraction:string;actionIds?:string[];actions?:string[]}
const arg=(prefix:string)=>process.argv.find(a=>a.startsWith(prefix))?.slice(prefix.length),only=arg('--game='),override=arg('--iterations='),verify=process.argv.includes('--verify');
if(only&&!CFR_GAME_IDS.includes(only as typeof CFR_GAME_IDS[number]))throw Error(`Unknown CFR game: ${only}`);
const tablesDir=new URL('../../src/ai/cfr/tables/',import.meta.url),reportDir=new URL('../../artifacts/v4.1-m2-qa/',import.meta.url);mkdirSync(tablesDir,{recursive:true});mkdirSync(reportDir,{recursive:true});
const reports=[];
for(const gameId of CFR_GAME_IDS.filter(id=>!only||id===only)){
 const model=await import(new URL(`models/${gameId}.ts`,import.meta.url).href) as ModelModule,batches=model.batches??model.models,actions=model.actionIds??model.actions;
 if(!batches?.length||!actions?.length)throw Error(`${gameId}: empty model/action contract`);
 const rows:Record<string,number[]>={},models=[];let totalIterations=0,informationSets=0,maxQuantizationError=0;
 for(const batch of batches){
  const iterations=override===undefined?batch.iterations:Number(override),options={iterations,seed:batch.seed??(414200+batches.indexOf(batch)),checkpoints:[1,Math.max(2,Math.floor(iterations/10)),Math.max(3,Math.floor(iterations/2)),iterations]};
  const result=trainCfrPlus(batch.game,options),quantized:Record<string,CfrStrategy>={};
  for(const [key,strategy]of Object.entries(result.strategies)){
   const weights=quantizeStrategy(strategy.probabilities),probabilities=weights.map(w=>w/100);quantized[key]={actions:strategy.actions,probabilities};
   maxQuantizationError=Math.max(maxQuantizationError,strategy.probabilities.reduce((n,p,i)=>n+Math.abs(p-probabilities[i]!),0)/2);
   if(batch.exportKeys&&!batch.exportKeys.includes(key))continue;
   const row=actions.map(action=>{const index=strategy.actions.indexOf(action);return index<0?0:weights[index]!;});
   if(row.reduce((a,b)=>a+b,0)!==100)throw Error(`${gameId}/${key}: model exported action outside game schema`);
   if(rows[key]&&JSON.stringify(rows[key])!==JSON.stringify(row))throw Error(`${gameId}/${key}: distinct hidden contexts were incorrectly merged into one key`);
   rows[key]=row;
  }
  if(verify){const again=trainCfrPlus(batch.game,options);if(JSON.stringify(result)!==JSON.stringify(again))throw Error(`${gameId}/${batch.id}: seeded solve is not byte deterministic`);}
  const quantizedAssessment=assessStrategy(compileGame(batch.game),quantized);
  totalIterations+=iterations;informationSets+=result.informationSets;
  models.push({id:batch.id,iterations,seed:options.seed,informationSets:result.informationSets,treeNodes:result.treeNodes,checkpoints:result.checkpoints,quantizedExploitability:quantizedAssessment.exploitability});
 }
 const ordered=Object.fromEntries(Object.keys(rows).sort().map(key=>[key,rows[key]!]));let table:CfrTable={v:1,g:gameId,a:actions,s:ordered};
 // Intern identical quantized rows without discarding any legal information-set key.
 if(Buffer.byteLength(JSON.stringify(table))>=24000){const p:number[][]=[],lookup=new Map<string,number>(),r:Record<string,number>={};for(const[key,row]of Object.entries(ordered)){const bytes=JSON.stringify(row);let index=lookup.get(bytes);if(index===undefined){index=p.length;p.push(row);lookup.set(bytes,index);}r[key]=index;}table={v:1,g:gameId,a:actions,s:{},r,p};}
 const bytes=JSON.stringify(table)+'\n',size=Buffer.byteLength(bytes);
 if(!Object.keys(rows).length||size>=25000)throw Error(`${gameId}: policy table ${size} bytes must be nonempty and <25000`);
 const file=new URL(`${gameId}.cfr.json`,tablesDir);
 if(process.argv.includes('--check')&&readFileSync(file,'utf8')!==bytes)throw Error(`${gameId}: checked-in policy differs from deterministic training output`);
 if(!process.argv.includes('--check'))writeFileSync(file,bytes);
 const report={gameId,algorithm:'CFR+',scope:model.abstraction,iterations:totalIterations,models:models.length,informationSets,exportedRows:Object.keys(rows).length,bytes:size,sha256:createHash('sha256').update(bytes).digest('hex'),maxQuantizationError,meanExploitability:models.reduce((n,m)=>n+m.checkpoints.at(-1)!.exploitability,0)/models.length,details:models};
 reports.push(report);writeFileSync(new URL(`training-${gameId}.json`,reportDir),JSON.stringify(report,null,2));
 console.log(`${gameId}: ${totalIterations} alternating CFR+ iterations, ${informationSets} infosets (${report.exportedRows} exported), abstract exploitability=${report.meanExploitability.toFixed(6)}, ${size} bytes, sha256=${report.sha256}`);
}
writeFileSync(new URL(only?`training-report-${only}.json`:'training-report.json',reportDir),JSON.stringify({algorithm:'CFR+',deterministic:true,verified:verify,version:'4.0.0',games:reports},null,2));
