import {INTERACTION_LINES} from './eventDialogueData';
import {GAME_NAMES,readPsyche} from './engine';
import type {DialogueContext,DialogueSituation,EmotionBand,MemoryTag,ModularDialogue,PsycheActor} from './types';

function hash(value:string){let h=2166136261;for(const c of value)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
export function memoryLine(memory:MemoryTag|undefined):string{
  if(!memory)return '';
  const where=`第${memory.day}天《${memory.gameName}》`;
  switch(memory.kind){
    case 'betrayed_by_player':return `${where}你先撕了约，现在又想让我信你？`;
    case 'saved_by_player':return `${where}你留给我的退路，我还记得。`;
    case 'broken_alliance':return `${where}断掉的那份盟约，不是翻页就能消失。`;
    case 'humiliated_in_dm':return `${where}那次被逼到边缘的滋味，我没有忘。`;
    case 'pushed_under_pressure':return `${where}你一再逼问，这些停顿我也会记账。`;
    case 'false_testimony_exposed':return `${where}我那份证词被当场核对过，这回不会再把口供当底账。`;
    case 'caught_player_lying':return `${where}你说过的谎言，我已经核实过了。`;
    case 'blackmailed_by_player':return `${where}你拿我的秘密压我，这笔账不会随着命令结束。`;
    case 'secret_protected_by_player':case 'blood_pact_with_player':return `${where}你替我封存了那份秘密，我会替你留住退路。`;
    case 'framed_by_rumor':return `${where}送来的那份黑料，我还要逐笔追究。`;
    default:return `${where}那次越线，我会记住。`;
  }
}
/** Seeded language only; it neither receives nor reads any card, die, secret or sealed choice. */
export function generateModularDialogue(actor:PsycheActor,emotion:EmotionBand,situation:DialogueSituation,memoryTags:readonly MemoryTag[]=actor.psyche?.memoryTags??[],context:DialogueContext={day:1,round:0,seed:0}):ModularDialogue{
  const p=readPsyche(actor.psyche,actor);
  const memory=['NEGOTIATION','BETRAYED','PROBE'].includes(situation)?[...memoryTags].filter(m=>m.day<=context.day&&m.targetId===(context.targetId??'human')).sort((a,b)=>b.severity-a.severity||b.day-a.day||a.id.localeCompare(b.id))[0]:undefined;
  const game=context.gameName??GAME_NAMES[context.gameId??'']??'这一局',bank=INTERACTION_LINES[situation];
  const start=hash(`${context.seed}:${actor.id}:${emotion}:${situation}:${context.round}:${p.dialogue.cursor}`)%bank.length;
  const candidates=[...(memory?[memoryLine(memory)]:[]),...Array.from({length:bank.length},(_,i)=>bank[(start+i)%bank.length]!.replaceAll('{game}',game))];
  const line=candidates.find(text=>!p.dialogue.spoken?.includes(text))??'';
  const key=`${actor.id}:${situation}:${hash(line)}`;
  return {line,key,emotion,psyche:{...p,dialogue:{cursor:p.dialogue.cursor+1,recent:[...p.dialogue.recent,key].slice(-12),spoken:[...new Set([...(p.dialogue.spoken??[]),...(line?[line]:[])])]}}};
}
