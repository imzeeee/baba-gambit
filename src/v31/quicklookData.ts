import {listMainMetadata,listDeathMetadata} from '../minigames/catalog';
export interface QuickLookStep {icon:'①'|'②'|'③';text:string}
export interface QuickLookExample {left:string;right:string;outcome:string}
export interface QuickLookCard {
  gameId:string;name:string;kind:'main'|'death';goal:string;
  steps:readonly [QuickLookStep,QuickLookStep,QuickLookStep];example:QuickLookExample;
}
const steps=(first:string,second:string,third:string):QuickLookCard['steps']=>[{icon:'①',text:first},{icon:'②',text:second},{icon:'③',text:third}];
/** Small authored diagrams, never a projection of live private match state. */
export const QUICK_LOOK_CARDS:readonly QuickLookCard[]=[
  {gameId:'blindAuction',name:'盲注竞拍',kind:'main',goal:'看私密线索估价，唯一高标拿盲盒。',steps:steps('估真值10至50','暗标人人付费','揭价累计积分'),example:{left:'6／6／4',right:'真值30',outcome:'4独得30分，赚差26；撞价相互抵消。'}},
  {gameId:'minorityGame',name:'少数决',kind:'main',goal:'五轮积分，赔率不同，少数才加分。',steps:steps('操盘或跳过','选A/B与1x/2x','按赔率计分'),example:{left:'A两人赔率2',right:'B三人',outcome:'A选2x得4分；B或平票选2x扣2分。'}},
  {gameId:'commonsPlunder',name:'公地掠夺',kind:'main',goal:'选准独耕、共筑或掠夺，累计积分。',steps:steps('看公开旧账','暗选一项','揭晓计分'),example:{left:'1人掠夺',right:'2人掠夺',outcome:'单人拿未保护收益；多人掠夺各得0分。'}},
  {gameId:'goldenMean',name:'黄金均数',kind:'main',goal:'报数最接近均值八成得分。',steps:steps('看历轮目标','暗报0至100','算均值判最近'),example:{left:'10／20／30',right:'目标16',outcome:'20最近，得分；后续撞数会失效。'}},
  {gameId:'darkHorseRace',name:'暗股赛马',kind:'main',goal:'靠股份兑付与现金争第一。',steps:steps('看自有情报','买卖一笔并推马','揭晓推进后兑付'),example:{left:'首名2股',right:'尾名2股',outcome:'兑付28对4；加现金，扣交易费。'}},
  {gameId:'silentContact',name:'潜伏接触',kind:'main',goal:'争接触积分，优先保住健康。',steps:steps('邀约或独处','同意才接触','得分，状态后知'),example:{left:'健康6分',right:'感染9分',outcome:'有健康者时，健康排在前；拒绝不等于感染。'}},
  {gameId:'formulaRush',name:'公式竞逐',kind:'main',goal:'抢公共牌卡位，用暗扣底牌逼近目标。',steps:steps('轮流抢牌','明牌拼式加底牌','封盘同步揭晓'),example:{left:'6×4＝24',right:'目标24',outcome:'精确命中得15分；先抢走×，对手无法再取。'}},
  {gameId:'blackAndWhite',name:'黑与白',kind:'death',goal:'各持0至8，先到5分或九轮领先者胜。',steps:steps('先手暗扣牌','后手看颜色','亮牌，大数得分'),example:{left:'8',right:'3',outcome:'8胜3得1分；平手不加，每张仅用一次。'}},
  {gameId:'indianPoker',name:'印第安扑克',kind:'death',goal:'只看敌牌下注，八局后筹码多者胜。',steps:steps('看明牌','下注或弃牌','亮牌结算'),example:{left:'弃10',right:'额外−3',outcome:'持10弃牌，最多另赔3筹码；已下注照输。'}},
  {gameId:'dualCipher',name:'双向密码战',kind:'death',goal:'推断四位密码，两次战术打乱对手。',steps:steps('设不重复密码','猜测或干扰施压','全对后手可追平'),example:{left:'信号受扰',right:'下轮恢复',outcome:'反馈暂封一轮；四位全对照常判破译。'}},
  {gameId:'limitedRps',name:'限定卡片猜拳',kind:'death',goal:'记已出牌，用有限石剪布争筹码。',steps:steps('暗扣一张','下注或弃牌','亮牌收底池'),example:{left:'石头',right:'剪刀',outcome:'石头胜剪刀；平手退注，弃牌也耗牌。'}},
  {gameId:'liarsDice',name:'吹牛骰盅',kind:'death',goal:'叫价或质疑，保住己方骰子。',steps:steps('看己方骰','加码或开盅','输家减骰，1点不万能'),example:{left:'叫3个6',right:'实有2个6',outcome:'不足3个6，质疑成功；先归零者败。'}},
  {gameId:'twelveShogi',name:'十二将棋',kind:'death',goal:'吃敌将或安全突入底线，即刻获胜。',steps:steps('选棋子或俘虏','走子或打入','核对胜负'),example:{left:'将抵底线',right:'敌方吃不到',outcome:'下一手吃不到才算安全；兵到底线升侯。'}},
  {gameId:'nineGridFlip',name:'九宫翻色棋',kind:'death',goal:'九格染成己色，多占一格就能赢。',steps:steps('选四向数值牌','落入空格','比边翻色'),example:{left:'接边8',right:'接边6',outcome:'8翻6，数值相同不翻；九格填满占5格即胜。'}},
];
export const getQuickLookCard=(gameId:string):QuickLookCard|undefined=>QUICK_LOOK_CARDS.find(card=>card.gameId===gameId)??[...listMainMetadata(),...listDeathMetadata()].find(g=>g.id===gameId)?.quickLook;
/** All copy within the three diagrams, including short headings, step icons, arrows and vs. */
export function quickLookCopyLength(card:QuickLookCard):number {
  return Array.from('目标三步例子'+card.goal+card.steps.map(step=>step.icon+step.text).join('→')+card.example.left+'vs'+card.example.right+card.example.outcome).length;
}
