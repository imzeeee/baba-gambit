import type {Player} from '../types/game';
export const BACKGROUND_IDS=['forensic_auditor','debt_broker','insolvency_risk'] as const;
export type BackgroundId=typeof BACKGROUND_IDS[number];
type IdentityRecord=Pick<Player,'isHuman'|'name'|'codename'|'roleTitle'>&{background?:unknown};
/** Display identity is independent of statistics, unlocked dossier receipts and legacy tie-order data. */
export function protagonistRoster<T extends IdentityRecord>(players:readonly T[]):T[] {
  const used=new Set(players.filter(p=>!p.isHuman&&p.codename!=='07').map(p=>p.codename));
  const available=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')).find(code=>code!=='07'&&!used.has(code))??'09';
  return players.map(p=>{
    if(!p.isHuman)return p.codename==='07'?{...p,codename:available}:p;
    const quality=getBackgroundPresentation(p.background);
    return {...p,name:'黄皮土豆',codename:'07',roleTitle:quality?.title??'品相待核验',debtLabel:quality?.debtLabel??'冷库入场登记 · 等待品质核验',profileStages:quality?.profileStages??{
      surface:'黄皮土豆，误入冷库的参赛食材。品相尚未核验，正等待冷库入场登记。',
      weakness:'沾泥的外皮遮不住对传送带的戒备；你必须读懂其他食材的报价与破绽。',
      relic:'一张白色条码贴纸，和一枚尚未兑现的免烹承诺。',
    }};
  });
}
export interface BackgroundState {version:1;id:BackgroundId;active:boolean;applied:boolean;brokerWaiverUsed:boolean;refundUsed:boolean;burnMatchIds:string[];clueDays:number[];eventIds:string[];clues?:{day:number;actorIds:string[];roomId:string;text:string}[]}
export const BACKGROUNDS=[
  {
    id:'forensic_auditor',title:'高山带泥薯',subtitle:'高山冷土 · 原皮带泥',markName:'原产泥印',badge:'mud',
    summary:'你从高山冷土里被挖出，外皮还裹着没有洗净的泥。一路辗转的分拣与装箱，让你学会从细微痕迹里辨认异常。',
    positive:['每场比赛初始洞察 +1','质询盲区邻近条款时获得核验提示'],negative:['开局其他参赛者对你的信任 −8'],
    specialty:'异常流水',specialtyText:'每天赛前免费标出一组暗中结盟或异常异动线索。',
    debtLabel:'高山带泥薯 · 冷库入场登记',
    profileStages:{surface:'黄皮土豆，品质为高山带泥薯。高山冷土出身，外皮保留原产泥印。',weakness:'泥土留住了流转痕迹，也让其他食材对你多了几分戒备。',relic:'一块干结的山泥，压在白色条码贴纸的边角。'},
  },
  {
    id:'debt_broker',title:'菜场特价薯',subtitle:'菜场尾货 · 特价出清',markName:'特价贴纸',badge:'price',
    summary:'你在菜场的特价筐里待过，听惯了讨价还价，也见过承诺转眼作废。你知道怎样拿一份眼前的便宜，换下一轮的活路。',
    positive:['谈判基础成交权重 +12%','每赛季首次免除1枚匹斯保证金反条件'],negative:['首日有筹码的主赛初始筹码 −10%'],
    specialty:'桌下筹码',specialtyText:'勒索新增仇恨 −35%；每轮首次公开造势不耗操盘余量。',
    debtLabel:'菜场特价薯 · 冷库入场登记',
    profileStages:{surface:'黄皮土豆，品质为菜场特价薯。菜场尾货出身，外皮还贴着特价出清标签。',weakness:'你熟悉讨价还价，却也带着尾货筐留下的资源短缺。',relic:'一张卷边的特价贴纸，背面记着没能兑现的交换。'},
  },
  {
    id:'insolvency_risk',title:'货架磕碰薯',subtitle:'货架跌落 · 磕碰留痕',markName:'磕碰瘀斑',badge:'bruise',
    summary:'你从货架上滚落过，外皮留下几块磕碰的瘀斑。挤压与跌落让你更留意其他食材失去镇定的征兆，也学会计算每次冒险的代价。',
    positive:['洞察和试探崩溃者时获得额外风险提示','每场淘汰赛首次语言试探不计次数'],negative:['主动背刺或拒绝合作使对方额外记仇 +10','领先时更易受到围剿'],
    specialty:'止损底线',specialtyText:'每赛季首次在烧匹斯后获胜，赛后追回1枚匹斯。',
    debtLabel:'货架磕碰薯 · 冷库入场登记',
    profileStages:{surface:'黄皮土豆，品质为货架磕碰薯。外皮的磕碰瘀斑记录着一次次跌落与挤压。',weakness:'你能辨认对手慌乱的征兆；背刺、拒绝合作和领先也会招来更深的敌意。',relic:'一道浅浅的货架擦痕，绕过仍未脱落的白色条码贴纸。'},
  },
] as const;
export type BackgroundPresentation=typeof BACKGROUNDS[number];
export const BACKGROUND_PUBLIC_PRESENTATION:Readonly<Record<BackgroundId,BackgroundPresentation>>={
  forensic_auditor:BACKGROUNDS[0],debt_broker:BACKGROUNDS[1],insolvency_risk:BACKGROUNDS[2],
};
export const isBackgroundId=(value:unknown):value is BackgroundId=>BACKGROUND_IDS.includes(value as BackgroundId);
export const LEGACY_BACKGROUND_MAP={surgery:'insolvency_risk',vindication:'forensic_auditor',inheritance:'debt_broker'} as const;
/** Resolve display metadata only; reading a legacy motivation never activates or spends a build. */
export function getBackgroundPresentation(value:unknown):BackgroundPresentation|undefined {
  const raw=value&&typeof value==='object'?(value as {id?:unknown}).id:value;
  if(isBackgroundId(raw))return BACKGROUND_PUBLIC_PRESENTATION[raw];
  if(typeof raw==='string'&&Object.hasOwn(LEGACY_BACKGROUND_MAP,raw))return BACKGROUND_PUBLIC_PRESENTATION[LEGACY_BACKGROUND_MAP[raw as keyof typeof LEGACY_BACKGROUND_MAP]];
  return undefined;
}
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
