import type {EndingKind} from './visualData';

export const DEBT_MOTIVATIONS=['surgery','vindication','inheritance'] as const;
export type DebtMotivation=typeof DEBT_MOTIVATIONS[number];
export interface ComicStoryState {version:1;introStep:number;motivation:DebtMotivation|null;signed:boolean;endings:Partial<Record<EndingKind,number>>}
export type ComicAction={type:'NEXT'}|{type:'CHOOSE';motivation:DebtMotivation}|{type:'SIGN'}|{type:'FAST_FORWARD'}|{type:'SKIP'};
export const emptyComicStory=():ComicStoryState=>({version:1,introStep:0,motivation:null,signed:false,endings:{}});
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const step=(v:unknown,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)?Math.max(0,Math.min(max,v)):0;
export function readComicStory(value:unknown):ComicStoryState {
  if(!record(value)||value.version!==1)return emptyComicStory();
  const motivation=DEBT_MOTIVATIONS.includes(value.motivation as DebtMotivation)?value.motivation as DebtMotivation:null;
  const signed=value.signed===true&&motivation!==null,introStep=step(value.introStep,7),endings:ComicStoryState['endings']={};
  if(record(value.endings))for(const kind of ['NORMAL','TRUE','MIRROR_DEFEAT'] as const)if(typeof value.endings[kind]==='number')endings[kind]=step(value.endings[kind],3);
  return {version:1,introStep:introStep===7?7:introStep>4&&!signed?4:introStep,motivation,signed,endings};
}
/** No clock, resource or RNG is accepted. Progress moves only through explicit gestures. */
export function reduceComicStory(value:unknown,action:ComicAction):ComicStoryState {
  const state=readComicStory(value);
  if(action.type==='SKIP')return {...state,introStep:7};
  if(action.type==='CHOOSE')return state.introStep!==4||state.signed||!DEBT_MOTIVATIONS.includes(action.motivation)?state:{...state,motivation:action.motivation};
  if(action.type==='SIGN')return state.introStep!==4||!state.motivation||state.signed?state:{...state,signed:true,introStep:5};
  if(action.type==='FAST_FORWARD')return state.introStep<4?{...state,introStep:4}:state;
  if(state.introStep===4||state.introStep===7)return state;
  return {...state,introStep:state.introStep+1};
}
/** Persisted signatures and read pages cannot be rolled back by a stale UI callback. */
export function mergeComicStory(saved:unknown,incoming:unknown):ComicStoryState {
  const before=readComicStory(saved),next=readComicStory(incoming),endings={...before.endings};
  for(const kind of ['NORMAL','TRUE','MIRROR_DEFEAT'] as const)if(next.endings[kind]!==undefined)endings[kind]=Math.max(before.endings[kind]??0,next.endings[kind]!);
  return {...next,introStep:Math.max(before.introStep,next.introStep),motivation:before.signed?before.motivation:next.motivation,signed:before.signed||next.signed,endings};
}
export function advanceEnding(value:unknown,kind:EndingKind,skip=false):ComicStoryState {
  const state=readComicStory(value);return {...state,endings:{...state.endings,[kind]:skip?3:Math.min(3,(state.endings[kind]??0)+1)}};
}
export function motivationEcho(value:unknown,node:'entry'|'pressure'|'ending'='pressure'):string {
  const motivation=readComicStory(value).motivation;
  const text:Record<DebtMotivation,Record<typeof node,string>>={
    surgery:{entry:'那台手术不能再等。我把名字按了下去。',pressure:'手术单上的日期还在逼近。我不能在这里停下。',ending:'我记得那间等我缴费的病房。现在，我要回去。'},
    vindication:{entry:'账不是我做的。想把那页翻回来，我得先活着。',pressure:'那些签过假账的人还在外面。我得带着自己的名字回去。',ending:'账目可以抹掉，真相不能。出去后，还有人等我对质。'},
    inheritance:{entry:'父亲留下的门牌还没拆。我得把钥匙拿回来。',pressure:'旧厂房还等着一把钥匙。我不能连最后的筹码也丢了。',ending:'我终于能回那条老街，看看那扇门还在不在。'},
  };
  return motivation?text[motivation][node]:node==='ending'?'我带走清算单，也带走没说出口的那笔账。':'我还有一笔账，不能在这里结束。';
}
