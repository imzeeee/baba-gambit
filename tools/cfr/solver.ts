/** Offline full-tree CFR+. Browser bundles must never import this module. */
export type CfrPlayer=0|1;
export type CfrNode<S>=
 |{kind:'terminal';utility:number}
 |{kind:'chance';outcomes:readonly {probability:number;state:S}[]}
 |{kind:'decision';player:CfrPlayer;infoSet:string;actions:readonly {id:string;state:S}[]};
export interface CfrGame<S>{initial:S;node:(state:S)=>CfrNode<S>}
export interface CfrOptions {iterations:number;seed:number;checkpoints?:readonly number[];averageDelay?:number;maxNodes?:number}
export interface CfrStrategy {actions:string[];probabilities:number[]}
export interface CfrCheckpoint {iteration:number;value:number;bestResponse:[number,number];nashConv:number;exploitability:number;averagePositiveRegret:number;averageExternalRegret:number}
export interface CfrResult {algorithm:'CFR+';iterations:number;seed:number;informationSets:number;treeNodes:number;strategies:Record<string,CfrStrategy>;checkpoints:CfrCheckpoint[];regrets:Record<string,number[]>}
interface Info {key:string;player:CfrPlayer;actions:string[];regret:Float64Array;rawRegret:Float64Array;average:Float64Array;nodes:number[];depth:number}
type TreeNode={kind:'terminal';utility:number}|{kind:'chance';children:number[];probabilities:number[]}|{kind:'decision';player:CfrPlayer;info:number;children:number[]};
export interface CompiledGame {nodes:TreeNode[];infos:Info[];root:number}
const finite=(value:number,label:string)=>{if(!Number.isFinite(value))throw Error(`${label} must be finite.`);return value;};
const normalized=(values:readonly number[]):number[]=>{const total=values.reduce((a,b)=>a+b,0);return total>0?values.map(n=>n/total):values.map(()=>1/values.length);};

/** Perfect recall is a model obligation; an infoset may not distinguish hidden opponent actions. */
export function compileGame<S>(game:CfrGame<S>,maxNodes=1_000_000):CompiledGame {
 const nodes:TreeNode[]=[],infos:Info[]=[],lookup=new Map<string,number>();
 function add(state:S,depth:number):number {
  if(depth>256||nodes.length>=maxNodes)throw Error('CFR tree exceeded its finite depth/node budget.');
  const id=nodes.length,node=game.node(state);nodes.push({kind:'terminal',utility:0});
  if(node.kind==='terminal'){nodes[id]={kind:'terminal',utility:finite(node.utility,'Terminal utility')};return id;}
  if(node.kind==='chance'){
   if(!node.outcomes.length||node.outcomes.some(o=>!Number.isFinite(o.probability)||o.probability<0)||Math.abs(node.outcomes.reduce((n,o)=>n+o.probability,0)-1)>1e-9)throw Error('Chance probabilities must sum to one.');
   const positive=node.outcomes.filter(o=>o.probability>0);nodes[id]={kind:'chance',children:positive.map(o=>add(o.state,depth+1)),probabilities:positive.map(o=>o.probability)};return id;
  }
  if(![0,1].includes(node.player)||!node.infoSet||!node.actions.length||new Set(node.actions.map(a=>a.id)).size!==node.actions.length)throw Error('Decision needs a player, infoset and unique legal actions.');
  const key=`${node.player}:${node.infoSet}`;let index=lookup.get(key);
  if(index===undefined){index=infos.length;lookup.set(key,index);const actions=node.actions.map(a=>a.id);infos.push({key:node.infoSet,player:node.player,actions,regret:new Float64Array(actions.length),rawRegret:new Float64Array(actions.length),average:new Float64Array(actions.length),nodes:[],depth});}
  const info=infos[index]!;
  if(info.actions.length!==node.actions.length||info.actions.some((a,i)=>a!==node.actions[i]!.id))throw Error(`Inconsistent actions in infoset ${key}.`);
  if(info.nodes.some(parent=>parent===id))throw Error('Repeated decision node.');
  info.nodes.push(id);info.depth=Math.max(info.depth,depth);
  nodes[id]={kind:'decision',player:node.player,info:index,children:node.actions.map(a=>add(a.state,depth+1))};return id;
 }
 const root=add(game.initial,0);
 // A strategy export has one entry per key, so both seats must use distinct names.
 if(new Set(infos.map(i=>i.key)).size!==infos.length)throw Error('Use seat-qualified infoset names when both players share a schema.');
 return {nodes,infos,root};
}
const regretPolicy=(info:Info)=>normalized(Array.from(info.regret,n=>Math.max(0,n)));
const averagePolicies=(compiled:CompiledGame)=>compiled.infos.map(i=>normalized(Array.from(i.average)));

/** Expected P0 utility under a strategy profile, not an omniscient rollout. */
function evaluateTree(compiled:CompiledGame,policies:readonly (readonly number[])[],id=compiled.root):number {
 const node=compiled.nodes[id]!;if(node.kind==='terminal')return node.utility;
 const weights=node.kind==='chance'?node.probabilities:policies[node.info]!;
 return node.children.reduce((v,child,i)=>v+weights[i]!*evaluateTree(compiled,policies,child),0);
}

/** Exact infoset-constrained BR: a seat must choose the same action in indistinguishable histories. */
export function assessStrategy(compiled:CompiledGame,strategies:Record<string,CfrStrategy>):Omit<CfrCheckpoint,'iteration'|'averagePositiveRegret'|'averageExternalRegret'> {
 const policies=compiled.infos.map(info=>{
  const row=strategies[info.key];if(!row||row.actions.length!==info.actions.length||row.actions.some((a,i)=>a!==info.actions[i])||row.probabilities.some(v=>!Number.isFinite(v)||v<0)||Math.abs(row.probabilities.reduce((a,b)=>a+b,0)-1)>1e-9)throw Error(`Invalid policy for ${info.key}.`);
  return row.probabilities;
 });
 const value=evaluateTree(compiled,policies),bestResponse:[number,number]=[0,0];
 for(const player of [0,1] as const){
  const reaches=new Float64Array(compiled.nodes.length),chosen=new Map<number,number>();
  const visit=(id:number,reach:number)=>{reaches[id]=reach;const node=compiled.nodes[id]!;if(node.kind==='terminal')return;node.children.forEach((child,i)=>visit(child,reach*(node.kind==='chance'?node.probabilities[i]!:node.player===player?1:policies[node.info]![i]!)));};visit(compiled.root,1);
  const continuation=(id:number):number=>{const node=compiled.nodes[id]!;if(node.kind==='terminal')return player===0?node.utility:-node.utility;if(node.kind==='decision'&&node.player===player){const selected=chosen.get(node.info);if(selected===undefined)throw Error('Best response requires perfect recall and an acyclic infoset order.');return continuation(node.children[selected]!);}const weights=node.kind==='chance'?node.probabilities:policies[node.info]!;return node.children.reduce((v,child,i)=>v+weights[i]!*continuation(child),0);};
  // A single infoset can span paths with different lengths of unobserved waiting.
  // Raw maximum depth is not a valid topological order in that case.
  const dependencies=new Map<number,Set<number>>(),nextOwnMemo=new Map<number,Set<number>>();
  const nextOwn=(id:number):Set<number>=>{const cached=nextOwnMemo.get(id);if(cached)return cached;const node=compiled.nodes[id]!,result=new Set<number>();if(node.kind==='decision'&&node.player===player)result.add(node.info);else if(node.kind!=='terminal')for(const child of node.children)for(const info of nextOwn(child))result.add(info);nextOwnMemo.set(id,result);return result;};
  for(let i=0;i<compiled.infos.length;i++)if(compiled.infos[i]!.player===player){const successors=new Set<number>();for(const id of compiled.infos[i]!.nodes){const node=compiled.nodes[id]! as Extract<TreeNode,{kind:'decision'}>;for(const child of node.children)for(const successor of nextOwn(child))successors.add(successor);}dependencies.set(i,successors);}
  const ordered:number[]=[],visiting=new Set<number>(),visited=new Set<number>();
  const order=(index:number)=>{if(visiting.has(index))throw Error('Best response requires perfect recall and an acyclic infoset order.');if(visited.has(index))return;visiting.add(index);for(const dependency of dependencies.get(index)??[])order(dependency);visiting.delete(index);visited.add(index);ordered.push(index);};
  for(const index of dependencies.keys())order(index);
  for(const index of ordered){
   const info=compiled.infos[index]!,values=info.actions.map((_,action)=>info.nodes.reduce((v,id)=>{const node=compiled.nodes[id]!;return v+reaches[id]!*continuation((node as Extract<TreeNode,{kind:'decision'}>).children[action]!);},0));
   let selected=0;for(let i=1;i<values.length;i++)if(values[i]!>values[selected]!+1e-14)selected=i;chosen.set(index,selected);
  }
  bestResponse[player]=continuation(compiled.root);
 }
 const nashConv=Math.max(0,bestResponse[0]+bestResponse[1]);return {value,bestResponse,nashConv,exploitability:nashConv/2};
}
const exportPolicies=(compiled:CompiledGame,policies=averagePolicies(compiled)):Record<string,CfrStrategy>=>Object.fromEntries(compiled.infos.map((info,i)=>[info.key,{actions:[...info.actions],probabilities:[...policies[i]!]}]));

/** Full chance traversal has no sampling variance; seed is provenance, never global random state. */
function train<S>(game:CfrGame<S>,options:CfrOptions,compiledPass:boolean):CfrResult {
 const {iterations,seed,averageDelay=0}=options;
 if(!Number.isSafeInteger(iterations)||iterations<1||!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!Number.isSafeInteger(averageDelay)||averageDelay<0||averageDelay>=iterations)throw Error('CFR needs finite positive iterations, uint32 seed and a valid averaging delay.');
 const compiled=compileGame(game,options.maxNodes),{nodes,infos}=compiled,checkpoints:CfrCheckpoint[]=[],requested=new Set([...(options.checkpoints??[]),iterations].filter(n=>Number.isInteger(n)&&n>=1&&n<=iterations));
 const delta=infos.map(info=>new Float64Array(info.actions.length)),values=new Float64Array(nodes.length),reach0=new Float64Array(nodes.length),reach1=new Float64Array(nodes.length),chanceReach=new Float64Array(nodes.length);
 for(let iteration=1;iteration<=iterations;iteration++)for(const player of [0,1] as const){
  const policies=infos.map(regretPolicy),weight=Math.max(0,iteration-averageDelay);for(const row of delta)row.fill(0);
  function traverse(id:number,reach0:number,reach1:number,chanceReach:number):number {
   const node=nodes[id]!;if(node.kind==='terminal')return node.utility;
   if(node.kind==='chance')return node.children.reduce((sum,child,i)=>sum+node.probabilities[i]!*traverse(child,reach0,reach1,chanceReach*node.probabilities[i]!),0);
   const strategy=policies[node.info]!,values=node.children.map((child,i)=>traverse(child,node.player===0?reach0*strategy[i]!:reach0,node.player===1?reach1*strategy[i]!:reach1,chanceReach)),value=values.reduce((sum,n,i)=>sum+n*strategy[i]!,0);
   if(node.player===player){
    const info=infos[node.info]!,counterfactual=chanceReach*(player===0?reach1:reach0),ownReach=player===0?reach0:reach1;
    for(let i=0;i<strategy.length;i++){delta[node.info]![i]!+=counterfactual*(player===0?1:-1)*(values[i]!-value);info.average[i]!+=weight*ownReach*strategy[i]!;}
   }return value;
  }
  if(!compiledPass)traverse(compiled.root,1,1,1);
  else{
   // Children have larger preorder indices. Keep each child sum in its original
   // left-to-right order so IEEE754 results match the recursive reference.
   for(let id=nodes.length-1;id>=0;id--){const node=nodes[id]!;if(node.kind==='terminal'){values[id]=node.utility;continue;}const strategy=node.kind==='chance'?node.probabilities:policies[node.info]!;let value=0;for(let i=0;i<node.children.length;i++)value+=values[node.children[i]!]!*strategy[i]!;values[id]=value;}
   reach0[compiled.root]=1;reach1[compiled.root]=1;chanceReach[compiled.root]=1;
   for(let id=0;id<nodes.length;id++){
    const node=nodes[id]!;if(node.kind==='terminal')continue;
    if(node.kind==='chance'){for(let i=0;i<node.children.length;i++){const child=node.children[i]!;reach0[child]=reach0[id]!;reach1[child]=reach1[id]!;chanceReach[child]=chanceReach[id]!*node.probabilities[i]!;}continue;}
    const strategy=policies[node.info]!;
    if(node.player===player){const info=infos[node.info]!,counterfactual=chanceReach[id]!*(player===0?reach1[id]!:reach0[id]!),ownReach=player===0?reach0[id]!:reach1[id]!;for(let i=0;i<strategy.length;i++){delta[node.info]![i]!+=counterfactual*(player===0?1:-1)*(values[node.children[i]!]!-values[id]!);info.average[i]!+=weight*ownReach*strategy[i]!;}}
    for(let i=0;i<node.children.length;i++){const child=node.children[i]!;reach0[child]=node.player===0?reach0[id]!*strategy[i]!:reach0[id]!;reach1[child]=node.player===1?reach1[id]!*strategy[i]!:reach1[id]!;chanceReach[child]=chanceReach[id]!;}
   }
  }
  // Aggregate all indistinguishable histories before RM+ clips a negative regret.
  for(let i=0;i<infos.length;i++)if(infos[i]!.player===player)for(let a=0;a<infos[i]!.actions.length;a++){const change=delta[i]![a]!;infos[i]!.rawRegret[a]!+=change;infos[i]!.regret[a]=Math.max(0,infos[i]!.regret[a]!+change);}
  if(player===1&&requested.has(iteration)){const assessment=assessStrategy(compiled,exportPolicies(compiled)),averagePositiveRegret=infos.reduce((sum,info)=>sum+Math.max(0,...info.regret),0)/Math.max(1,infos.length)/iteration,averageExternalRegret=infos.reduce((sum,info)=>sum+Math.max(0,...info.rawRegret),0)/Math.max(1,infos.length)/iteration;checkpoints.push({iteration,...assessment,averagePositiveRegret,averageExternalRegret});}
 }
 return {algorithm:'CFR+',iterations,seed,informationSets:infos.length,treeNodes:nodes.length,strategies:exportPolicies(compiled),checkpoints,regrets:Object.fromEntries(infos.map(info=>[info.key,Array.from(info.regret)]))};
}

/** Allocation-free value/reach passes; identical updates to the recursive reference. */
export function trainCfrPlus<S>(game:CfrGame<S>,options:CfrOptions):CfrResult {return train(game,options,true);}
/** Offline numerical regression oracle, never part of a browser chunk. */
export function trainCfrPlusReference<S>(game:CfrGame<S>,options:CfrOptions):CfrResult {return train(game,options,false);}

/** Simultaneous zero-sum matrix encoded as an extensive game: P1 cannot see P0's row. */
export function matrixGame(payoffs:readonly (readonly number[])[],options:{rowKey?:string;columnKey?:string;rowActions?:string[];columnActions?:string[]}={}):CfrGame<{row?:number;column?:number}> {
 if(!payoffs.length||!payoffs[0]!.length||payoffs.some(row=>row.length!==payoffs[0]!.length||row.some(v=>!Number.isFinite(v))))throw Error('Payoff matrix must be rectangular and finite.');
 const rowActions=options.rowActions??payoffs.map((_,i)=>String(i)),columnActions=options.columnActions??payoffs[0]!.map((_,i)=>String(i));
 if(rowActions.length!==payoffs.length||columnActions.length!==payoffs[0]!.length)throw Error('Action names must match matrix dimensions.');
 return {initial:{},node:state=>state.row===undefined?{kind:'decision',player:0,infoSet:options.rowKey??'p0',actions:rowActions.map((id,row)=>({id,state:{row}}))}:state.column===undefined?{kind:'decision',player:1,infoSet:options.columnKey??'p1',actions:columnActions.map((id,column)=>({id,state:{row:state.row,column}}))}:{kind:'terminal',utility:payoffs[state.row]![state.column]!}};
}
