import {normalizeDifficulty} from '../kernel/persona';
import {ISMCTS_PRESETS,availabilityUcb,checkedDraw,pickWeighted,rolloutAction,rootPolicy} from './policy';
import type {IsmctsAdapter,IsmctsOptions,IsmctsResult,IsmctsRoot} from './types';

interface Node<Action> {key:string;action:Action|null;visits:number;totalReward:number;availability:number;children:Map<string,Node<Action>>}
const node=<Action>(key:string,action:Action|null):Node<Action>=>({key,action,visits:0,totalReward:0,availability:0,children:new Map()});
function hash(text:string,start=2166136261):number {let value=start;for(let i=0;i<text.length;i++)value=Math.imul(value^text.charCodeAt(i),16777619);return value>>>0;}
const hex=(n:number)=>n.toString(16).padStart(8,'0');
const reward=(value:number)=>{if(!Number.isFinite(value)||value<0||value>1)throw Error('Search evaluation must be finite and normalized to [0,1].');return value;};
function legalMap<Obs,State,Action>(adapter:IsmctsAdapter<Obs,State,Action>,state:State,actor:string):Map<string,Action>{
 const actions=adapter.getLegalActions(state,actor),map=new Map<string,Action>();for(const action of actions){const key=adapter.actionKey(action);if(typeof key!=='string'||!key||key.length>1000)throw Error('Search actions need bounded stable keys.');if(!map.has(key))map.set(key,action);}return map;
}
/** Single-observer information-set MCTS. Fresh legal worlds; no real checkpoint or wall-clock budget. */
export function searchIsmcts<Obs,State,Action>(obs:Obs,adapter:IsmctsAdapter<Obs,State,Action>,options:IsmctsOptions<Action>):IsmctsResult<Action> {
 const tier=normalizeDifficulty(options.difficulty),preset=ISMCTS_PRESETS[tier],iterations=options.iterations??preset.iterations,maxDepth=options.maxDepth??preset.maxDepth,exploration=options.exploration??Math.SQRT2;
 if(!options.actorId||!Number.isSafeInteger(iterations)||iterations<1||iterations>10000||!Number.isSafeInteger(maxDepth)||maxDepth<1||maxDepth>32||!Number.isFinite(exploration)||exploration<0)throw Error('Search requires a bounded fixed iteration/depth budget and a root actor.');
 const tree=node<Action>('',null),informationSets=new Map<string,Node<Action>>(),roots=new Map<string,Action>(),worldFingerprints:string[]=[],profile=tier==='rookie'?undefined:options.profile;let digest=2166136261,nodes=1;
 if(options.rootActions)for(const action of options.rootActions){const key=adapter.actionKey(action);if(!key)throw Error('Immediate legal actions need stable keys.');roots.set(key,action);}
 let fixedRoot:Map<string,Action>|undefined;
 for(let iteration=0;iteration<iterations;iteration++){
  let state=adapter.determinize(obs,options.rng),current=tree,depth=0,expanded=false;const path=[tree];
  const signature=adapter.worldKey?adapter.worldKey(state):JSON.stringify(state);if(typeof signature!=='string')throw Error('Generated worlds need deterministic signatures.');const fingerprint=hex(hash(signature));digest=hash(fingerprint,digest);if(options.collectWorlds)worldFingerprints.push(fingerprint);
  if(adapter.currentActor(state)!==options.actorId)throw Error('An ISMCTS observation must describe the acting seat.');
  const firstLegal=fixedRoot??legalMap(adapter,state,options.actorId);
  if(iteration===0&&!options.rootActions)for(const [key,action]of firstLegal)roots.set(key,action);
  if(!fixedRoot){
   for(const key of firstLegal.keys())if(!roots.has(key))firstLegal.delete(key);
   if(adapter.fixedRootLegalSet)fixedRoot=firstLegal;
  }
  while(depth<maxDepth&&!(adapter.isTerminal?.(state)??false)){
   if(depth>0&&adapter.informationKey){
    const observerKey=adapter.informationKey(state,options.actorId);if(typeof observerKey!=='string'||observerKey.length>2000)throw Error('Observer information keys must be bounded strings.');
    // A concealed opposing action must not create a private future strategy branch.
    // Equal observer information converges across sampled action paths. Depth and
    // acting seat prevent cycles or mixing decisions at distinct horizons.
    const key=JSON.stringify([depth,adapter.currentActor(state),observerKey]);let information=informationSets.get(key);if(!information){information=node<Action>(key,null);informationSets.set(key,information);nodes++;}current=information;path.push(current);
   }
   const actor=adapter.currentActor(state),legal=depth===0?firstLegal:legalMap(adapter,state,actor);
   if(!legal.size)break;
   const available:Node<Action>[]=[],unexpanded:{key:string;action:Action}[]=[];
   for(const [key,action]of legal){const child=current.children.get(key);if(child){child.availability++;available.push(child);}else unexpanded.push({key,action});}
   let selected:Node<Action>,action:Action;
   if(unexpanded.length){const row=unexpanded[Math.floor(checkedDraw(options.rng)*unexpanded.length)]!;selected=node(row.key,row.action);selected.availability=1;current.children.set(row.key,selected);nodes++;action=row.action;expanded=true;}
   else{
    const opponent=actor!==options.actorId;let best=-Infinity;const ties:Node<Action>[]=[];
    for(const child of available){const score=availabilityUcb(child.visits,child.totalReward,child.availability,exploration,opponent);if(score>best+1e-12){best=score;ties.length=0;ties.push(child);}else if(Math.abs(score-best)<=1e-12)ties.push(child);}
    selected=ties.length===1?ties[0]!:ties[Math.floor(checkedDraw(options.rng)*ties.length)]!;action=legal.get(selected.key)!;
   }
   state=adapter.step(state,action,options.rng);current=selected;path.push(current);depth++;
   if(expanded)break;
  }
  while(depth<maxDepth&&!(adapter.isTerminal?.(state)??false)){
   const actor=adapter.currentActor(state);
   const actions=adapter.uniqueLegalActions?adapter.getLegalActions(state,actor):[...legalMap(adapter,state,actor).values()];
   if(!actions.length)break;
   const action=actor!==options.actorId&&adapter.opponentPolicy?adapter.opponentPolicy(state,actions,options.rng,options.actorId,profile):rolloutAction(actions,options.rng,options.difficulty,adapter.actionTags,profile,actor!==options.actorId);
   if(!actions.includes(action)){
    const key=adapter.actionKey(action);
    if(!actions.some(a=>adapter.actionKey(a)===key))throw Error('Rollout policy returned an unavailable action.');
   }
   state=adapter.step(state,action,options.rng);depth++;
  }
  const value=reward(adapter.evaluate(state,options.actorId));for(const visited of path){visited.visits++;visited.totalReward+=value;}
 }
 const resultRoots:IsmctsRoot<Action>[]=[...roots].map(([key,action])=>{const child=tree.children.get(key);return {action,key,visits:child?.visits??0,totalReward:child?.totalReward??0,availability:child?.availability??0,winRate:child?.visits?child.totalReward/child.visits:.5,probability:0};});
 if(!resultRoots.length)throw Error('No immediate legal search action.');
 const probabilities=rootPolicy(resultRoots,options.difficulty,adapter.actionTags,profile,options.persona);resultRoots.forEach((root,i)=>{root.probability=probabilities[i]!;});
 const selected=pickWeighted(resultRoots.map(root=>({value:root.action,weight:root.probability})),options.rng);
 return {action:selected,roots:resultRoots,iterations,worlds:iterations,worldDigest:hex(digest),...(options.collectWorlds?{worldFingerprints}:{}),maxDepth,nodes};
}
