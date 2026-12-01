import type {Player} from '../types/game';
export const BACKGROUND_IDS=['forensic_auditor','debt_broker','insolvency_risk'] as const;
export type BackgroundId=typeof BACKGROUND_IDS[number];
type IdentityRecord=Pick<Player,'isHuman'|'name'|'codename'|'roleTitle'>;
/** Display identity is independent of statistics, unlocked dossier receipts and legacy tie-order data. */
export function protagonistRoster<T extends IdentityRecord>(players:readonly T[]):T[] {
  const used=new Set(players.filter(p=>!p.isHuman&&p.codename!=='07').map(p=>p.codename));
  const available=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')).find(code=>code!=='07'&&!used.has(code))??'09';
  return players.map(p=>p.isHuman?{...p,name:'陈砚',codename:'07',roleTitle:'前商业财务清算审计员',debtLabel:'¥2,400,000 伪造连带担保',profileStages:{surface:'陈砚，前商业财务清算审计员。编号NO.07。核销240万元伪造连带担保，追查前搭档老周与清算所底账。',weakness:'灰鲸保理的四笔坏账指向同一空壳账户。陈砚的审计权限在提交报告前被吊销。',relic:'一只旧档案袋，和半枚带缺口的金属币。'}}:p.codename==='07'?{...p,codename:available}:p);
}
export interface BackgroundState {version:1;id:BackgroundId;active:boolean;applied:boolean;brokerWaiverUsed:boolean;refundUsed:boolean;burnMatchIds:string[];clueDays:number[];eventIds:string[];clues?:{day:number;actorIds:string[];roomId:string;text:string}[]}
export const BACKGROUNDS=[
  {id:'forensic_auditor',title:'法务审计员',summary:'你查过担保链、空壳账户和被撤销的审计底稿。灰鲸保理的四笔坏账，是这次入局的起点。',positive:['每场比赛初始洞察 +1','质询盲区邻近条款时获得核验提示'],negative:['开局其他参赛者对你的信任 −8'],specialty:'异常流水',specialtyText:'每天赛前免费标出一组暗中结盟或异常异动线索。'},
  {id:'debt_broker',title:'债务调解掮客',summary:'你替破产企业谈过展期，也处理过债权人之间的交换条件。哪一份承诺值钱，你有自己的估价。',positive:['谈判基础成交权重 +12%','每赛季首次免除1枚匹斯保证金反条件'],negative:['首日有筹码的主赛初始筹码 −10%'],specialty:'桌下筹码',specialtyText:'勒索新增仇恨 −35%；每轮首次公开造势不耗操盘余量。'},
  {id:'insolvency_risk',title:'破产清算风控',summary:'你做过债务回收和资产处置，见过账面盈利如何变成坏账。任何一次加码，都得先算清退出成本。',positive:['洞察和试探崩溃者时获得额外风险提示','每场淘汰赛首次语言试探不计次数'],negative:['主动背刺或拒绝合作使对方额外记仇 +10','领先时更易受到围剿'],specialty:'止损底线',specialtyText:'每赛季首次在烧匹斯后获胜，赛后追回1枚匹斯。'},
] as const;
export const isBackgroundId=(value:unknown):value is BackgroundId=>BACKGROUND_IDS.includes(value as BackgroundId);
export const LEGACY_BACKGROUND_MAP={surgery:'insolvency_risk',vindication:'forensic_auditor',inheritance:'debt_broker'} as const;
export function createBackground(id:BackgroundId):BackgroundState{return {version:1,id,active:true,applied:false,brokerWaiverUsed:false,refundUsed:false,burnMatchIds:[],clueDays:[],eventIds:[]};}
export function readBackground(value:unknown):BackgroundState|undefined {
  if(!value||typeof value!=='object'||!isBackgroundId((value as {id?:unknown}).id))return undefined;
  const raw=value as Record<string,unknown>,base=createBackground(raw.id as BackgroundId),strings=(v:unknown)=>Array.isArray(v)?[...new Set(v.filter((x):x is string=>typeof x==='string'&&x.length<500))].slice(-512):[];
  const clues:NonNullable<BackgroundState['clues']>=[];for(const item of Array.isArray(raw.clues)?raw.clues:[]){if(item&&typeof item==='object'&&Number.isSafeInteger(item.day)&&item.day>0&&item.day<=6&&typeof item.roomId==='string'&&typeof item.text==='string'&&item.text.length<=500)clues.push({day:item.day,actorIds:strings(item.actorIds),roomId:item.roomId,text:item.text});}
  return {...base,active:raw.active===true,applied:raw.applied===true,brokerWaiverUsed:raw.brokerWaiverUsed===true,refundUsed:raw.refundUsed===true,burnMatchIds:strings(raw.burnMatchIds),eventIds:strings(raw.eventIds),clueDays:Array.isArray(raw.clueDays)?[...new Set(raw.clueDays.filter((x):x is number=>Number.isSafeInteger(x)&&x>0&&x<=6))]:[],...(clues.length?{clues}:{})};
}
export function activeBackground(input:readonly Player[]|Player|undefined):BackgroundState|undefined {
  const actor=Array.isArray(input)?input.find(p=>p.isHuman):input as Player|undefined,state=readBackground(actor?.background);return state?.active?state:undefined;
}
export const backgroundId=(input:readonly Player[]|Player|undefined)=>activeBackground(input)?.id;
export function backgroundInitialResource(player:Player,base:number,day:number):number{return player.isHuman&&backgroundId(player)==='debt_broker'&&day===1?Math.floor(base*.9):base;}
