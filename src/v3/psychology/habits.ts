import type {HabitDefinition} from './types';

/** Kept separate from the engine so Vite can put characterization in its own chunk.
 * IDs stay aligned with the v1-compatible roster, not the current display names. */
export const SIGNATURE_HABITS:readonly HabitDefinition[]=[
  {id:'chen-first-loyal',actorId:'human',title:'不做第一个背叛者',hint:'只要盟友没有先失约，他会守住第一份承诺。',trigger:'FIRST_LOYAL'},
  {id:'chen-revenge',actorId:'human',title:'旧账优先',hint:'被盟友背刺后，他会把拖住背叛者放在夺冠之前。',trigger:'REVENGE'},
  {id:'lin-control',actorId:'lin-mo',title:'顺风控险',hint:'领先时他会收紧筹码，几乎不靠虚张声势争分。',trigger:'LEADER'},
  {id:'lin-double',actorId:'lin-mo',title:'倍投翻本',hint:'连续两轮失利且呼吸失稳后，他的报价反而会突然加倍。',trigger:'LOSS_CHASE'},
  {id:'k-loss-bluff',actorId:'lu-xiao',title:'连败重注',hint:'连输两轮后，他下一轮常用重注虚张声势。',trigger:'LOSS_BLUFF'},
  {id:'k-logic-leak',actorId:'lu-xiao',title:'算力局焦躁',hint:'面对公式或密码局时，他容易在等待中提前暴露焦躁。',trigger:'LOGIC_TENSION'},
  {id:'su-counterread',actorId:'xia-zhi',title:'证伪后反读',hint:'一旦亲自识破你的谎言，她会把后续承诺当成反向信号。',trigger:'LIAR_REJECT'},
  {id:'zhou-provoked',actorId:'zhou-mingyuan',title:'激将硬刚',hint:'遭到当面挑衅时，他常放弃稳妥方案，转向加码。',trigger:'PROVOKED'},
  {id:'bai-majority',actorId:'su-wan',title:'人数即筹码',hint:'她会优先靠向当前人数最多的小团伙。',trigger:'LARGEST_GROUP'},
  {id:'bai-turncoat',actorId:'su-wan',title:'逆风先撤',hint:'小队陷入劣势时，她比其他成员更早准备倒戈。',trigger:'LOSING_TEAM'},
  {id:'lu-honest',actorId:'chen-yu',title:'沉默实加',hint:'他极少虚报，主动加码通常对应自己真正确信的优势。',trigger:'HONEST_RAISE'},
  {id:'lu-blackmail',actorId:'chen-yu',title:'拒绝被拿捏',hint:'被拿秘密威胁时，他会立即拒绝交易并锁定施压者。',trigger:'BLACKMAIL_REVENGE'},
  {id:'gu-level',actorId:'gu-an',title:'固定推理节奏',hint:'前期保守试探，中后期会按更深的固定推理层级发力。',trigger:'LEVEL_K'},
  {id:'gu-pressure',actorId:'gu-an',title:'夹击失稳',hint:'同时受到两人以上施压时，他的紧张会明显加速。',trigger:'MULTI_PRESSURE'},
];
export function getSignatureHabits(actorId:string):readonly HabitDefinition[]{return SIGNATURE_HABITS.filter(h=>h.actorId===actorId);}
