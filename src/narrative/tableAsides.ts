import type {SeasonState} from '../types/season';
import type {LedgerFrame} from '../v3/ledger';
import type {TableUtterance} from '../v3/psychology/tableDialogue';
import type {RoundRecap} from '../v341/recapTypes';

const remarks:Record<string,readonly [string,string]>={
  'lin-mo':['这种小局赢了也没面子，让你们了。','哼，一个土豆突然给我抬轿子？'],
  'lu-xiao':['筹码太扎眼，这轮先退一步。','这手牌喂得太顺了……你图什么？'],
  'su-wan':['哎呀手滑点错了，头名让给大伙吧。','9 号突然这么大方，我可有点发毛。'],
  'frost-saury':['收益溢出，主动止损。','你的出牌期望为负，你在刻意送分。'],
  'red-lobster':['老子今天懒得抢风头，先过！','喂，少往我盆里塞筹码，我不缺！'],
  'soft-tofu':['人家胆子小，第一名坐不稳啦。','9 号哥哥今天怎么光往我碗里塞呀？'],
  'nine-lotus':['牌面太热，留点余地给明天。','先送匹斯再喂大牌，算盘打得挺响啊。'],
  'fresh-lemon':['啧，出头鸟最好打，我才不上赶着。','少拿好牌糊弄我，想推我挡刀？'],
};
const boasts:Record<string,string>={
  'lin-mo':'九号挺识货。烫金签给我留着。',
  'red-lobster':'九号给的！瞧，这摞都快赶上我钳子高了！',
  'golden-durian':'又涨价啦！九号都肯往我这儿添一枚。',
};
// Other games also log 'fold' for events such as a paid skip or a forced exit.
const foldGames=new Set(['indianPoker','onePoker','doubleSidedPoker','choiceHoldem','sniperPoker',
  'hitStay','airPoker','zeroNim']);

/** Keep the live season outside plugins. Only a display string and a spoken
 * sentence leave this module. No role, intention or hidden cards enter the HUD. */
export function tableCampaign(s:SeasonState|null,scopeId:string|undefined,debug:boolean){
  if(debug||!s?.coldroom||s.sessionId!==scopeId||s.config?.playMode==='pure'||
    s.developerSkipMain||s.developerOverridePreview||
    (s.phase!=='MAIN_MATCH'&&s.phase!=='DEATH_MATCH')||!s.players.some(p=>p.isHuman&&p.isAlive))return null;
  return s;
}

export function priceGauge(s:SeasonState|null):string|undefined{
  if(!s?.mystery?.revised)return;
  const me=s.players.find(p=>p.isHuman&&p.isAlive);
  if(!me)return;
  const leader=Math.max(...s.players.filter(p=>p.isAlive).map(p=>p.pieces.length));
  return leader===me.pieces.length?'已压线留晚市':'距头名差 '+(leader-me.pieces.length)+' 枚';
}

function gifted(s:SeasonState,id:string){
  const gifts=s.mystery?.giftedToday;
  return gifts?.day===s.day&&gifts.ids.includes(id);
}

function entry(s:SeasonState,seats:readonly string[]){
  if(!s.judas?.judasId)return;
  const actor=s.players.find(p=>!p.isHuman&&p.isAlive&&p.id!==s.judas?.judasId&&seats.includes(p.id)&&boasts[p.id]&&gifted(s,p.id));
  return actor&&{actorId:actor.id,line:boasts[actor.id]!};
}

/** Only a completed public receipt AND a public concession qualify. Neither
 * losing a normal hand nor privately seeing a low card proves deliberate play. */
function reaction(s:SeasonState,seats:readonly string[],frame:LedgerFrame,recap:RoundRecap){
  if(!s.judas?.judasId||s.judas.judasEliminatedEarly||frame.gameId!==recap.gameId)return;
  const id=s.judas.judasId,bank=remarks[id];
  const living=s.players.filter(p=>p.isAlive),actor=living.find(p=>p.id===id&&!p.isHuman);
  const me=living.find(p=>p.isHuman);
  if(!actor||!me||!bank||!seats.includes(id)||!seats.includes(me.id))return;
  const events=frame.events.filter(e=>e.round===recap.round);
  const actorGain=recap.highlights.find(r=>r.actorId===id);
  const humanGain=recap.highlights.find(r=>r.actorId===me.id);
  // Only a real, affordable bid counts. Formula Rush still publishes legacy
  // zero bid fields, and a player without chips cannot contest an auction.
  const auction=frame.gameId==='blindAuction';
  if(!auction&&!foldGames.has(frame.gameId))return;
  const passed=(seat:string)=>auction&&events.some(e=>e.actorId===seat&&e.kind==='bid'&&e.value===0)&&
    events.some(e=>e.actorId===seat&&e.kind==='chips'&&Number(e.value)>0);
  const freeFold=events.some(e=>e.actorId===me.id&&e.kind==='fold')&&
    !events.some(e=>e.actorId!==me.id&&(e.kind==='raise'||(e.kind==='bet'&&Number(e.value)>0)));
  // In an all-pay auction the winner gains points but pays chips.
  const won=actorGain?.winner&&(auction?actorGain.delta<0:actorGain.delta>0);
  if(gifted(s,id)&&(freeFold||passed(me.id))&&won&&humanGain&&humanGain.delta<=0&&
     recap.highlights.filter(r=>r.winner).length===1)return {actorId:id,line:bank[1]};

  // A zero balance or a flat field is not a brush with first place.
  const amount=actor.pieces.length;
  const ahead=living.filter(p=>p.pieces.length>amount);
  if(!amount||ahead.length>1||ahead.some(p=>p.pieces.length>amount+1)||
    !living.some(p=>p.pieces.length!==amount))return;
  const withdrew=passed(id)||events.some(e=>e.actorId===id&&e.kind==='fold');
  if(withdrew&&!actorGain?.winner)return {actorId:id,line:bank[0]};
}

interface AsideInput {
  seats:readonly string[];frame:LedgerFrame;recap:RoundRecap|null;
  opening:boolean;spoken:boolean;logs:TableUtterance[];
}

/** Opening chatter is independent of the single reaction receipt. Reuse the
 * ordinary two-speaker budget and its existing campaign-wide deduplication. */
export function tableAside(s:SeasonState|null,{seats,frame,recap,opening,spoken,logs}:AsideInput){
  if(!s)return;
  const cue=recap?!spoken&&reaction(s,seats,frame,recap):opening&&entry(s,seats);
  if(!cue||logs.some(l=>l.line===cue.line)||s.players.some(p=>p.psyche?.dialogue.spoken?.includes(cue.line)))return;
  const round=recap?.round??1;
  const line:TableUtterance={id:(recap?.id??frame.matchId)+':aside:'+cue.actorId,round,...cue,emotion:'CALM'};
  const sameRound=logs.filter(l=>l.round===round&&l.actorId!==cue.actorId);
  const next=[...logs.filter(l=>l.round!==round),...sameRound.slice(0,1),line].slice(-12);
  return {logs:next,spoken:!!recap};
}
