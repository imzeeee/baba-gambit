import {METRIC_NAMES,type MetricName,type ObservableAction,type ProfilerState,type ProfileMetrics} from './types';

export const PROFILE_WINDOW=12;
export const PROFILE_DECAY=.84;
const MAX_SEEN=2048;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const bounded=(v:unknown,max=240):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
export const neutralProfiler=():ProfilerState=>({version:1,events:[],seenIds:[]});
function cleanEvent(value:unknown):ObservableAction|null {
 if(!object(value)||!bounded(value.id)||!bounded(value.gameId,80)||!Number.isSafeInteger(value.round)||Number(value.round)<0||Number(value.round)>100000||!['public','revealed'].includes(String(value.visibility))||!object(value.values))return null;
 const values:ObservableAction['values']={};
 for(const metric of METRIC_NAMES){const v=value.values[metric];if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1||metric==='bluffRate'&&value.visibility!=='revealed')continue;values[metric]=v;}
 if(!Object.keys(values).length)return null;
 return {id:value.id,gameId:value.gameId,round:Number(value.round),visibility:value.visibility as ObservableAction['visibility'],values};
}
/** Whitelisting here also drops any smuggled raw cards, intentions or identities. */
export function readProfiler(value:unknown):ProfilerState {
 if(!object(value)||value.version!==1||!Array.isArray(value.events))return neutralProfiler();
 const events:ObservableAction[]=[];
 for(const raw of value.events){const event=cleanEvent(raw);if(!event)continue;const index=events.findIndex(e=>e.id===event.id);if(index>=0){const old=events[index]!;events[index]={...old,visibility:old.visibility==='revealed'?'revealed':event.visibility,values:{...old.values,...event.values}};}else events.push(event);}
 const seen=Array.isArray(value.seenIds)?value.seenIds.filter((v):v is string=>bounded(v)):[];
 return {version:1,events:events.slice(-PROFILE_WINDOW),seenIds:[...new Set([...seen,...events.map(e=>e.id)])].slice(-MAX_SEEN)};
}
export function observeAction(state:ProfilerState,event:ObservableAction):ProfilerState {
 const clean=cleanEvent(event);if(!clean)return state;
 const old=readProfiler(state),index=old.events.findIndex(e=>e.id===clean.id);
 if(index<0&&old.seenIds?.includes(clean.id))return state;
 const events=[...old.events];
 if(index>=0){const previous=events[index]!;const merged={...previous,visibility:previous.visibility==='revealed'?'revealed' as const:clean.visibility,values:{...previous.values,...clean.values}};if(JSON.stringify(previous)===JSON.stringify(merged))return state;events[index]=merged;}else events.push(clean);
 return {version:1,events:events.slice(-PROFILE_WINDOW),seenIds:[...new Set([...(old.seenIds??[]),clean.id])].slice(-MAX_SEEN)};
}
export function profileMetrics(value:ProfilerState|unknown):ProfileMetrics {
 const state=readProfiler(value),metrics=Object.fromEntries(METRIC_NAMES.map(metric=>[metric,.5])) as Record<MetricName,number>,metricSamples=Object.fromEntries(METRIC_NAMES.map(metric=>[metric,0])) as Record<MetricName,number>;
 for(const metric of METRIC_NAMES){let weighted=0,total=0;for(const[eventIndex,event]of state.events.entries()){const value=event.values[metric];if(value===undefined)continue;const weight=PROFILE_DECAY**(state.events.length-1-eventIndex);weighted+=value*weight;total+=weight;metricSamples[metric]++;}if(total){const confidence=Math.min(1,metricSamples[metric]/3);metrics[metric]=.5+(weighted/total-.5)*confidence;}}
 return {...metrics,sampleCount:state.events.length,metricSamples};
}
/** Aggregate metrics passed from a consumer still undergo the sparse-sample boundary. */
export function readProfileMetrics(value:ProfilerState|ProfileMetrics|undefined):ProfileMetrics {
 if(!value||'events'in value)return profileMetrics(value);
 const sampleCount=Number.isSafeInteger(value.sampleCount)?Math.max(0,Math.min(PROFILE_WINDOW,value.sampleCount)):0,confidence=Math.min(1,sampleCount/3),metricSamples=Object.fromEntries(METRIC_NAMES.map(metric=>[metric,Math.min(sampleCount,Math.max(0,Math.floor(value.metricSamples?.[metric]??sampleCount)))])) as Record<MetricName,number>;
 return {...Object.fromEntries(METRIC_NAMES.map(metric=>{const n=value[metric],v=typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(1,n)):.5;return [metric,.5+(v-.5)*confidence];})) as Record<MetricName,number>,sampleCount,metricSamples};
}
