export interface QuickLookStep {icon:'①'|'②'|'③';text:string}
export interface QuickLookExample {left:string;right:string;outcome:string}
export interface QuickLookCard {
  gameId:string;name:string;kind:'main'|'death';goal:string;
  steps:readonly [QuickLookStep,QuickLookStep,QuickLookStep];example:QuickLookExample;
}
const steps=(first:string,second:string,third:string):QuickLookCard['steps']=>[{icon:'①',text:first},{icon:'②',text:second},{icon:'③',text:third}];
/** Small authored diagrams, never a projection of live private match state. */
export const QUICK_LOOK_CARDS:readonly QuickLookCard[]=[
  {gameId:'blindAuction',name:'盲注竞拍',kind:'main',goal:'最高唯一暗标拿宝石，累计积分争第一。',steps:steps('看宝石','暗标下注，人人付费','揭价计分，保留筹码'),example:{left:'6／6',right:'4',outcome:'两个6抵消，4独得宝石；同价不共享。'}},
  {gameId:'minorityGame',name:'少数决',kind:'main',goal:'投进真实少数阵营，留到最后获胜。',steps:steps('公开表态','匿名投A或B','少数晋级；平票重投'),example:{left:'A：2人',right:'B：3人',outcome:'少数A方晋级，B方出局；空边不能赢。'}},
  {gameId:'commonsPlunder',name:'公地掠夺',kind:'main',goal:'选准独耕、共筑或掠夺，累计积分。',steps:steps('看公开旧账','暗选一项','揭晓计分'),example:{left:'1人掠夺',right:'2人掠夺',outcome:'单人拿未保护收益；多人掠夺各得0分。'}},
  {gameId:'goldenMean',name:'黄金均数',kind:'main',goal:'报数最接近均值八成得分。',steps:steps('看历轮目标','暗报0至100','算均值判最近'),example:{left:'10／20／30',right:'目标16',outcome:'20最近，得分；后续撞数会失效。'}},
  {gameId:'darkHorseRace',name:'暗股赛马',kind:'main',goal:'靠股份兑付与现金争第一。',steps:steps('看自有情报','买卖一笔并推马','揭晓推进后兑付'),example:{left:'首名2股',right:'尾名2股',outcome:'兑付28对4；加现金，扣交易费。'}},
  {gameId:'silentContact',name:'潜伏接触',kind:'main',goal:'争接触积分，优先保住健康。',steps:steps('邀约或独处','同意才接触','得分，状态后知'),example:{left:'健康6分',right:'感染9分',outcome:'有健康者时，健康排在前；拒绝不等于感染。'}},
  {gameId:'formulaRush',name:'公式竞逐',kind:'main',goal:'用手牌拼算式，靠近目标得分。',steps:steps('看目标手牌','暗标竞牌均付费','乘除优先再计分'),example:{left:'6×4＝24',right:'目标24',outcome:'命中得15分；除零无效。'}},
  {gameId:'blackAndWhite',name:'黑与白',kind:'death',goal:'各持0至8，先到5分或九轮领先者胜。',steps:steps('先手暗扣牌','后手看颜色','亮牌，大数得分'),example:{left:'8',right:'3',outcome:'8胜3得1分；平手不加，每张仅用一次。'}},
  {gameId:'indianPoker',name:'印第安扑克',kind:'death',goal:'只看敌牌下注，八局后筹码多者胜。',steps:steps('看明牌','下注或弃牌','亮牌结算'),example:{left:'弃10',right:'额外−3',outcome:'持10弃牌，最多另赔3筹码；已下注照输。'}},
  {gameId:'dualCipher',name:'双向密码战',kind:'death',goal:'从六种符号推断敌方四位不重复密码。',steps:steps('设己方密码','轮流猜看反馈','破译后手可追平'),example:{left:'4个全对',right:'0个仅符号',outcome:'同轮都解出，按有效线索裁决。'}},
  {gameId:'limitedRps',name:'限定卡片猜拳',kind:'death',goal:'记已出牌，用有限石剪布争筹码。',steps:steps('暗扣一张','下注或弃牌','亮牌收底池'),example:{left:'石头',right:'剪刀',outcome:'石头胜剪刀；平手退注，弃牌也耗牌。'}},
  {gameId:'liarsDice',name:'吹牛骰盅',kind:'death',goal:'叫价或质疑，保住己方骰子。',steps:steps('看己方骰','加码或开盅','输家减骰，1点不万能'),example:{left:'叫3个6',right:'实有2个6',outcome:'不足3个6，质疑成功；先归零者败。'}},
  {gameId:'twelveShogi',name:'十二将棋',kind:'death',goal:'吃敌将或安全突入底线，即刻获胜。',steps:steps('选棋子或俘虏','走子或打入','核对胜负'),example:{left:'将抵底线',right:'敌方吃不到',outcome:'下一手吃不到才算安全；兵到底线升侯。'}},
  {gameId:'nineGridFlip',name:'九宫翻色棋',kind:'death',goal:'九格染成己色，多占一格就能赢。',steps:steps('选四向数值牌','落入空格','比边翻色'),example:{left:'接边8',right:'接边6',outcome:'8翻6，数值相同不翻；九格填满占5格即胜。'}},
];
export const getQuickLookCard=(gameId:string):QuickLookCard|undefined=>QUICK_LOOK_CARDS.find(card=>card.gameId===gameId);
/** All copy within the three diagrams, including short headings, step icons, arrows and vs. */
export function quickLookCopyLength(card:QuickLookCard):number {
  return Array.from('目标三步例子'+card.goal+card.steps.map(step=>step.icon+step.text).join('→')+card.example.left+'vs'+card.example.right+card.example.outcome).length;
}
