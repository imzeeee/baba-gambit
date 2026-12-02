import type {DeathGameMetadata} from '../catalog';
export const LAW_IDS=['EXILE','SWAP','REMOTE','EXTRA','DASH','BOUNCE'] as const;
export type LawId=typeof LAW_IDS[number];
export const LAW_DEFINITIONS:Readonly<Record<LawId,{name:string;text:string}>>={
 EXILE:{name:'放逐法则',text:'移动后顶面为白或落入白格，退回起点；被推入白格者同样放逐，姿态保留。起点被占时退到离起点最近的空外圈格。'},
 SWAP:{name:'强制变色',text:'落点周围8格没有顶面同色，顶底交换。'},
 REMOTE:{name:'遥控推子',text:'周围8格至少2格与顶面同色，或顶面黄色，将对手推离中心1格；等距优先上右下左，边界无效。'},
 EXTRA:{name:'连线再动',text:'经过落点的横竖斜连续3格与顶面同色，获额外1次行动；连续行动最多2次。'},
 DASH:{name:'同色加速',text:'落格颜色与顶面同色，下一次自己行动可直线前进2格；每格分别翻滚与处理碰撞，落点统一判法则。'},
 BOUNCE:{name:'镜像弹回',text:'从内圈（距中心最大坐标差不超过1）踏入红格，且最终顶面非红，退回行动前位置，保留新姿态。'},
};
export const UNKNOWN_RULES:readonly string[]=[
 '双方从外圈对称起点出发，7×7同心彩格，先在一次法则结算后留在中心黑格者胜。双方立方体朝向公开，双方起点及种子决胜优先编号开局可查。',
 '每次行动四向移动1格并真实翻滚90度；加速回合可同向2格，逐格翻滚。撞入对方格时沿同向推其1格，不能推出边界；被推方不翻滚。整步物理路径无效时不移动、不扣次数。',
 '每局从6条法则确定抽4条，开始仅显示编号。按放逐→换色→遥控→再动→加速→弹回执行，各条每次行动最多一次；每3次有效行动公开下一条未知全文，提前已解条目跳过。中心胜负在本次法则全部结束后判定。',
 '允许借刀放逐：推对手入白格，若本局放逐法则有效，对手返回起点并留下公开异动。可先标记该计划，只有实际推子并使对手放逐才登记破局，不改变基本胜负。',
 '放逐退起点保留朝向；起点被占时选距起点最近的空外圈格，同距按格号。遥控朝远离中心方向推1格，同距优先上右下左；边界或占用则该次推移无效，不递归触发遥控。被推白格只额外检查放逐一次。',
 '连线再动最多连续2次，之后必须换手；加速仅下一次自己行动有效。弹回原格被占时取消本次弹回，不交换或覆盖棋子。异常效果均有次数上限，不允许无限连动。',
 '己方行动前每步最多一次烧1匹斯，提前解密一条尚未公开的法则全文，全局最多4次；该条立即对双方公开。全已知、非己方回合、无币、禁烧或本步已付不能收费。',
 '最多30次有效行动；仍未到终点时比距中心曼哈顿距离近者，再比有效法则触发次数多者，仍同则按开局显示的种子优先编号裁定。每次有效移动算1步，额外行动也计入。',
];
export const UNKNOWN_META:DeathGameMetadata={id:'unknownLaw',name:'未知法则',title:'未知法则',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:30,
 rules:UNKNOWN_RULES,quickLook:{gameId:'unknownLaw',name:'未知法则',kind:'death',goal:'滚动六色方块，先到中心黑格。',steps:[{icon:'①',text:'看四向新顶色'},{icon:'②',text:'移动推子记异动'},{icon:'③',text:'解法则抢中心'}],example:{left:'向上滚一格',right:'侧面变顶面',outcome:'每三步公开一条；被推入白格可能退回起点。'}},
 privileges:{UNKNOWN_DECODE:{limit:4,description:'每己方行动一次，提前公开一条未知法则，全已知不收费'}}};
