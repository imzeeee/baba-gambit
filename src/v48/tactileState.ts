import type {AiSpeed} from '../tempo/types';

/** Signed public receipts also include all-pay rounds where nobody receives chips. */
export function publicChipTransfers(rows:readonly {actorId:string;delta:number}[]):{actorId:string;direction:'to-pool'|'to-seat'}[]{
 return rows.filter(row=>Number.isFinite(row.delta)&&row.delta!==0).slice(0,3).map(row=>({actorId:row.actorId,direction:row.delta<0?'to-pool':'to-seat'}));
}

export const TABLE_SETTLEMENT_PHASES=['reveal','transfer','stamp','ready'] as const;
export type TableSettlementPhase=typeof TABLE_SETTLEMENT_PHASES[number];
export interface TactilePreferences {reducedMotion:boolean;systemReducedMotion:boolean;speed:AiSpeed}
/** This clock only decorates already public receipts. It never postpones a rules callback. */
export function settlementTimeline(preferences:TactilePreferences):readonly {phase:TableSettlementPhase;at:number}[]{
 if(preferences.reducedMotion||preferences.systemReducedMotion||preferences.speed==='fast')return [{phase:'ready',at:0}];
 const factor=preferences.speed==='2x'?.45:1;
 return [{phase:'reveal',at:0},{phase:'transfer',at:Math.round(90*factor)},{phase:'stamp',at:Math.round(230*factor)},{phase:'ready',at:Math.round(360*factor)}];
}
export function settlementPhaseAt(elapsed:number,preferences:TactilePreferences):TableSettlementPhase{
 const time=Number.isFinite(elapsed)?Math.max(0,elapsed):0;return [...settlementTimeline(preferences)].reverse().find(step=>time>=step.at)?.phase??'ready';
}
export interface StampState {phase:'idle'|'pressed'|'inked'|'border';serial:number}
export type StampAction={type:'PRESS'}|{type:'RELEASE';reducedMotion:boolean}|{type:'CANCEL'}|{type:'CLEAR';serial:number};
export function stampReducer(state:StampState,action:StampAction):StampState{
 if(action.type==='PRESS')return {phase:'pressed',serial:state.serial+1};
 if(action.type==='RELEASE')return {phase:action.reducedMotion?'border':'inked',serial:state.serial+1};
 if(action.type==='CLEAR'&&action.serial!==state.serial)return state;
 return {phase:'idle',serial:state.serial};
}
export interface KeyboardContext {key:string;repeat?:boolean;editable?:boolean;modal?:boolean;modifier?:boolean;nativeInteractive?:boolean;optionCount:number;hasConfirm:boolean}
export type TableKeyboardAction={kind:'option';index:number}|{kind:'confirm'}|{kind:'close'}|{kind:'tips'}|null;
export function tableKeyboardAction(context:KeyboardContext):TableKeyboardAction{
 if(context.modifier||context.repeat||context.editable||context.modal)return null;
 if(/^[1-9]$/.test(context.key)){const index=Number(context.key)-1;return index<context.optionCount?{kind:'option',index}:null;}
 if(context.key==='Escape')return {kind:'close'};
 if(context.key==='Tab'&&!context.nativeInteractive)return {kind:'tips'};
 if((context.key===' '||context.key==='Enter')&&!context.nativeInteractive&&context.hasConfirm)return {kind:'confirm'};
 return null;
}
// Currency spending is always explicit: whitespace, full-width digits and labels may vary.
const AUXILIARY=/匹斯|透视|窥|洞察|试探|规则|重置|清空|返回|离席|回看|模式|切换|登记|核对|建议|撤回|音效|放大镜|手锯|手铐|饮料|香烟|逆转器|肾上腺素|手机|过期药/;
export const isTableConfirmLabel=(label:string)=>!AUXILIARY.test(label)&&/确认|封存|封标|封袋|封定|从(?:室内|塔顶)报\s*\d|锁定|提交|出牌|下注|跟注|加注|押注|暗投|投票|打出|落子|开盅|质疑|揭晓|继续|下一|进入第|进入暗拍|进入资本竞价|换选中的|公开表态|开始本轮|取走|履行弃选|接受反条件|零币弃标|点亮第|槽布一子|整堆播撒|带入八张|递交所选牌|扣扳机|开战|裁决|封盘|\bHIT\b|\bSTAY\b/.test(label);
export const isTableStakeLabel=(label:string)=>/下注|跟注|加注|押注|暗标|封标|竞价|竞拍|出价|投入|筹码/.test(label)&&!/^出价\s*\d+\s*$/.test(label)&&!AUXILIARY.test(label);
/** Immediate alternatives are choices themselves, unlike a separate seal/submit button. */
export const isImmediateTableActionLabel=(label:string)=>/^(?:HIT\b|STAY\b|扣扳机|开枪|射向|过牌|跟注|加注|弃牌|开盅|质疑|放行|查扣|Pass\b|Doubt\b|收下|付.+拒收|竞叫|过叫)/i.test(label);
export const isTableAuxiliaryLabel=(label:string)=>AUXILIARY.test(label)||/^[-+＋−]\s*\d/.test(label)||/按住|蓄力|计时|松开/.test(label);
