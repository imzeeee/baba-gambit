/** Public rule explanations only; never consume a game state or private observation. */
export const TOOLTIP_GAMES_A = {
  "blindAuction.interest": {
    "title": "公开争夺表态",
    "tag": "特殊动作",
    "effect": "选择本轮是否公开争夺拍品；表态会影响其他席位的估价与盟约判断。",
    "tip": "表态不等于暗标，不揭示任何人的真实出价。"
  },
  "blindAuction.bid": {
    "title": "暗标出价",
    "tag": "特殊动作",
    "effect": "从本场临时筹码中报出整数；所有人的有效暗标都要支付，唯一最高价中标。",
    "tip": "拍品真值只在结算时揭晓，撞价按本局规则处理。"
  },
  "blindAuction.chips": {
    "title": "筹码应急兑换",
    "tag": "烧匹斯特权",
    "effect": "烧掉1枚局外匹斯，换入10枚本场临时筹码。",
    "tip": "遵守本局兑换次数上限，离场时临时筹码不会变成匹斯。"
  },
  "blindAuction.peek": {
    "title": "读取出价区间",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，取得所选对手本轮出价的区间线索。",
    "tip": "只揭示已付费授权的区间，不显示其他私有碎片。"
  },
  "minorityGame.declare": {
    "title": "公开喊边",
    "tag": "特殊动作",
    "effect": "先公开表态A或B，真实暗票仍可另选。",
    "tip": "喊边会进入对手判断，不能据此认定最终投票。"
  },
  "minorityGame.target": {
    "title": "操盘对象与阵营",
    "tag": "特殊动作",
    "effect": "选择本轮想交涉的对手，以及希望约定或买入的投向。",
    "tip": "仅调整提案草稿，不会提前显示对手暗票。"
  },
  "minorityGame.hedge": {
    "title": "交叉对冲分流",
    "tag": "特殊动作",
    "effect": "提议双方分投两侧；成交后由得分一方按协议提供保底。",
    "tip": "对手可能要求反条件，也可能暗中违约。"
  },
  "minorityGame.bribe": {
    "title": "秘密买票",
    "tag": "特殊动作",
    "effect": "付出1枚匹斯购买指定投向，成交后该席本轮投票被锁定。",
    "tip": "拒绝不扣匹斯；先核对钱包和操盘余量。"
  },
  "minorityGame.bluff": {
    "title": "公开造势",
    "tag": "特殊动作",
    "effect": "向全场发布压力表态，使部分动摇的席位重新考虑投向。",
    "tip": "理性或高难度对手可能识破；菜场特价薯每轮首次免费。"
  },
  "minorityGame.counter": {
    "title": "谈判反条件",
    "tag": "特殊动作",
    "effect": "决定是否接受本轮对冲的反条件。",
    "tip": "接受才继续成交，终止不会强迫对方配合。"
  },
  "minorityGame.vote": {
    "title": "匿名暗票",
    "tag": "特殊动作",
    "effect": "秘密选择A或B；少数方按本轮该侧赔率得分。",
    "tip": "多数方或平票会按所选倍率扣分，五轮总分排名。"
  },
  "minorityGame.confidence": {
    "title": "信心倍率",
    "tag": "特殊动作",
    "effect": "选择1倍或2倍：少数方收益和多数／平票损失同时放大。",
    "tip": "加倍不是额外一票，不能改变阵营人数。"
  },
  "minorityGame.ghost": {
    "title": "幽灵票",
    "tag": "特殊动作",
    "effect": "烧1匹斯，向指定阵营加入本轮幽灵票，改变少数方人数判定。",
    "tip": "幽灵票不对应额外参赛者，遵守本局限次。"
  },
  "minorityGame.lock": {
    "title": "封存本轮投票",
    "tag": "特殊动作",
    "effect": "确认当前暗票与倍率，随后统一计算少数方和本轮积分。",
    "tip": "封存前仍可检查盘面公开表态与买票锁。"
  },
  "commonsPlunder.start": {
    "title": "本轮秘密决策",
    "tag": "特殊动作",
    "effect": "进入本轮独耕／共筑／掠夺选择，所有席位封存后再统一揭晓。",
    "tip": "选择尚未公开时，不从对手位置读取真实动作。"
  },
  "commonsPlunder.FARM": {
    "title": "独耕",
    "tag": "特殊卡牌／棋格",
    "effect": "放弃公共池争夺，取得稳定的低额收益。",
    "tip": "不会瓜分共筑池，也不参与掠夺冲突。"
  },
  "commonsPlunder.BUILD": {
    "title": "共筑",
    "tag": "特殊卡牌／棋格",
    "effect": "为公共池增加收益，并与其他共筑者平分。",
    "tip": "单个掠夺者能夺走未保护份额；多人掠夺会互相冲突。"
  },
  "commonsPlunder.RAID": {
    "title": "掠夺",
    "tag": "特殊卡牌／棋格",
    "effect": "只有你一人掠夺时，收走共筑者未保护的收益。",
    "tip": "两人或更多人同时掠夺，所有掠夺者本轮归零。"
  },
  "commonsPlunder.burn": {
    "title": "共筑保护",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，将自己本轮共筑收益锁定，抵御单人掠夺。",
    "tip": "本轮限一次；没有共筑收益时不会凭空生钱。"
  },
  "commonsPlunder.lock": {
    "title": "最终封存",
    "tag": "特殊动作",
    "effect": "把当前资源策略暗中锁定，等待全场揭晓与契约核验。",
    "tip": "共筑协议却改选掠夺，可能构成背刺。"
  },
  "goldenMean.start": {
    "title": "本轮秘密报数",
    "tag": "特殊动作",
    "effect": "开始本轮0至100整数选择，全员封存后计算平均值的八成。",
    "tip": "不是最接近其他席位报数，而是最接近最终目标。"
  },
  "goldenMean.number": {
    "title": "秘密整数",
    "tag": "特殊动作",
    "effect": "提交0至100的整数，最接近全场平均值×0.8者得分。",
    "tip": "第二轮起撞数无效，第三轮起精确命中可加倍得分。"
  },
  "goldenMean.target": {
    "title": "窥探对象",
    "tag": "特殊动作",
    "effect": "选择一名对手作为本轮已付费区间线索的对象。",
    "tip": "选择目标本身不消耗匹斯，也不展示其数字。"
  },
  "goldenMean.burn": {
    "title": "窥探区间并改价",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，在结算前获知目标本轮数字的高／中／低区间。",
    "tip": "仅能在允许窗口改价一次，不公开精确数字。"
  },
  "goldenMean.lock": {
    "title": "最终封存",
    "tag": "特殊动作",
    "effect": "确认自己的秘密整数；按本轮附加规则统一结算。",
    "tip": "封存前先检查撞数风险与精确命中收益。"
  },
  "darkHorseRace.lie": {
    "title": "赛道情报表态",
    "tag": "特殊动作",
    "effect": "选择是否向其他席位散布假赛道情报。",
    "tip": "你合法获知的记录与实际隐藏事件不是同一件事，虚报可能损害盟约。"
  },
  "darkHorseRace.trade": {
    "title": "赛道股份买卖",
    "tag": "特殊动作",
    "effect": "选择赛道、方向和股数；成交净买盘会推动股价变化。",
    "tip": "同轮不能靠反复买卖无损套利，买卖有本轮限制。"
  },
  "darkHorseRace.push": {
    "title": "投筹推马",
    "tag": "特殊动作",
    "effect": "花本场筹码推动指定赛道，可能改变赛道终局名次。",
    "tip": "推马投入不是持股，只有对应股份按最终名次兑付。"
  },
  "darkHorseRace.peek": {
    "title": "偷看隐藏事件",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，秘密读取一条尚未公开的赛道事件。",
    "tip": "每轮限一次，只给出该条合法授权情报。"
  },
  "darkHorseRace.lock": {
    "title": "封存交易与推马",
    "tag": "特殊动作",
    "effect": "一起锁定本轮股份交易与推动指令，再揭晓公开推进结果。",
    "tip": "未公开事件仍封存，别把盘口动向当成确定消息。"
  },
  "silentContact.invite": {
    "title": "邀约接触或独处",
    "tag": "特殊动作",
    "effect": "选择本轮希望接触的对象，也可选择独处。",
    "tip": "接触须得到接受；连续独处受限制，不能一直靠旁观保分。"
  },
  "silentContact.accept": {
    "title": "接受接触",
    "tag": "特殊动作",
    "effect": "同意本轮邀约，双方获得接触收益。",
    "tip": "若任一方已有感染，接触后另一方也会被秘密感染。"
  },
  "silentContact.detect": {
    "title": "秘密检测",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，检测规则允许的本轮对象或上轮接触者。",
    "tip": "每轮限一次；未检测的人物不能据此判定感染。"
  },
  "silentContact.start": {
    "title": "本轮接触准备",
    "tag": "特殊动作",
    "effect": "进入新一轮邀约，先检查公开接触链与自己的状态通知。",
    "tip": "其他席位未公开的感染状态不会显示。"
  },
  "formulaRush.pool": {
    "title": "公共牌池抢牌",
    "tag": "特殊动作",
    "effect": "从公共数字或运算符中取走一张，公开加入自己的手牌。",
    "tip": "取走即独占，既能补足算式也能卡住对手所需牌。"
  },
  "formulaRush.compose": {
    "title": "算式手牌",
    "tag": "特殊动作",
    "effect": "交替选择数字与运算符，组成最多7张不同牌的合法算式。",
    "tip": "乘除优先，禁止除以零；未公开终极牌仅本人可见。"
  },
  "formulaRush.lock": {
    "title": "封存算式",
    "tag": "特殊动作",
    "effect": "锁定合法算式，按与目标的距离计分。",
    "tip": "精确命中15分；各席封存后才同步亮出终极牌。"
  },
  "formulaRush.burn": {
    "title": "改写运算符",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，当轮反转或重抽一张自己的运算符。",
    "tip": "加减互换、乘除互换；每轮限一次，不改别人的牌。"
  },
  "formulaRush.ultimate": {
    "title": "暗扣终极牌",
    "tag": "特殊卡牌／棋格",
    "effect": "每人保留一张终极牌，直到本轮封盘结算才公开。",
    "tip": "这里只解释暗扣机制，不显示对手未公开牌面。"
  },
  "uniqueMinimum.offer": {
    "title": "公开亮二",
    "tag": "特殊动作",
    "effect": "从当前可用的1至8号手牌中选两张，待全场同时公开。",
    "tip": "已消耗或本轮冻结的牌不能入选。"
  },
  "uniqueMinimum.lock": {
    "title": "二选一暗锁",
    "tag": "特殊动作",
    "effect": "从自己本轮亮出的两张牌中秘密锁定一张打出。",
    "tip": "撞号全作废；剩余唯一数字中最小者获得其牌面分数。"
  },
  "uniqueMinimum.peek": {
    "title": "透视最终锁定项",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，读取一名指定对手本轮二选一的最终锁定牌。",
    "tip": "只授权该目标，本轮不能重复支付。"
  },
  "uniqueMinimum.escort": {
    "title": "定向护航",
    "tag": "特殊动作",
    "effect": "选择愿意配合的盟友，利用合法撞号为目标争取高分窗口。",
    "tip": "需要当轮真实配合并实际获益，登记本身不保证成功。"
  },
  "uniqueMinimum.freeze": {
    "title": "消耗与冻结",
    "tag": "特殊卡牌／棋格",
    "effect": "真正打出的牌消耗，亮出但没打出的牌下轮冻结一回合。",
    "tip": "第5轮结算后全员恢复1至8号牌。"
  },
  "lifetimeAuction.hold": {
    "title": "按住投入寿命",
    "tag": "特殊动作",
    "effect": "按住时以现实1秒换5秒游戏投入，松手封存本轮秒数。",
    "tip": "无论中标与否，投入秒数均永久扣除。"
  },
  "lifetimeAuction.bid": {
    "title": "精确寿命暗标",
    "tag": "特殊动作",
    "effect": "直接填写或微调本轮投入秒数，最高有效暗标取得本轮胜点。",
    "tip": "只公开胜点归属；对手出价和余额保持封存。"
  },
  "lifetimeAuction.peek": {
    "title": "读取剩余寿命",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，秘密读取一名指定对手当前精确剩余秒数。",
    "tip": "这是付费授权窗口，不能因此公开其他席位余额。"
  },
  "lifetimeAuction.trap": {
    "title": "零秒钓鱼",
    "tag": "特殊动作",
    "effect": "登记以零秒观察、保存寿命的节奏战术。",
    "tip": "需要真实结算获益才登记盲区破局，不凭登记加分。"
  },
  "lifetimeAuction.time": {
    "title": "个人寿命槽",
    "tag": "特殊动作",
    "effect": "600秒是本局唯一筹码，归零后只能投0秒。",
    "tip": "十轮结束先比胜点，再比剩余时间；本说明不显示敌方余额。"
  },
  "auditLedger.question": {
    "title": "质询证词",
    "tag": "特殊动作",
    "effect": "花1次本轮质询行动，要求目标就指定条款给出证词。",
    "tip": "证词可能保留或造假，不能单凭一句话确认身份。"
  },
  "auditLedger.exchange": {
    "title": "交换碎片线索",
    "tag": "特殊动作",
    "effect": "花1次质询行动交换条款线索，尝试与自己的记录交叉印证。",
    "tip": "每轮总共2次质询／交换机会，内鬼可以给伪证。"
  },
  "auditLedger.check": {
    "title": "调取内鬼身份",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，只核验指定NPC本轮是不是做账内鬼。",
    "tip": "不显示其余内鬼，也不直接告诉整份简报的真伪。"
  },
  "auditLedger.cross": {
    "title": "交叉对账",
    "tag": "特殊动作",
    "effect": "利用同一条款的矛盾证词公开标疑，动摇盲从判断。",
    "tip": "必须先取得实际冲突证词，登记不等于已经识破。"
  },
  "auditLedger.bet": {
    "title": "真伪与信心押注",
    "tag": "特殊动作",
    "effect": "选择整份简报真／假以及1倍或2倍；押对加分，押错按倍率扣分。",
    "tip": "多数核查方押错会让内鬼分红；四轮总分排名。"
  },
  "smuggling.load": {
    "title": "装箱金额",
    "tag": "特殊动作",
    "effect": "选择0至100万、以10万步进的本轮暗箱金额。",
    "tip": "不能超过自己在敌方的待运余额；空箱可制造误查赔偿。"
  },
  "smuggling.scan": {
    "title": "重量扫描",
    "tag": "烧匹斯特权",
    "effect": "担任稽查官时烧1匹斯，只查当前箱子的空／轻／重区间。",
    "tip": "每轮限一次，不显示精确装箱额或未来计划。"
  },
  "smuggling.pass": {
    "title": "放行",
    "tag": "特殊动作",
    "effect": "不预缴误查风险，允许当前箱内金额运入走私方安全账户。",
    "tip": "已成交的放行承诺也可能涉及后续背刺。"
  },
  "smuggling.doubt": {
    "title": "查扣与怀疑额",
    "tag": "特殊动作",
    "effect": "报出怀疑额B，承担0.5B的误查赔偿风险。",
    "tip": "A>0且B≥A时没收A；空箱或B<A时对方带走A并获0.5B。"
  },
  "smuggling.tip": {
    "title": "暗线出卖队友",
    "tag": "特殊动作",
    "effect": "旁观己方队友走私时，可把箱内大致区间卖给敌方稽查官。",
    "tip": "可换下次放行或个人返利；被发现会引起重度记仇。"
  },
  "smuggling.resolve": {
    "title": "旁观交接",
    "tag": "特殊动作",
    "effect": "让本轮当值食材按其既定判断完成走私与稽查。",
    "tip": "只公布已完成的一轮，不提前显示后续装箱计划。"
  },
  "heavyThirteen.rock": {
    "title": "暗选石牌",
    "tag": "特殊动作",
    "effect": "选择本轮要投入的承重石牌；其重量会累加到所选托盘。",
    "tip": "托盘达到或超过13时触发清盘罚分，先看当前公开承重。"
  },
  "heavyThirteen.red": {
    "title": "红色托盘令牌",
    "tag": "特殊卡牌／棋格",
    "effect": "将这轮石牌送往红色承重盘。",
    "tip": "令牌库存有限，封存后依本轮顺序执行。"
  },
  "heavyThirteen.green": {
    "title": "绿色托盘令牌",
    "tag": "特殊卡牌／棋格",
    "effect": "将这轮石牌送往绿色承重盘。",
    "tip": "令牌库存有限，不会改变石牌原有重量。"
  },
  "heavyThirteen.blue": {
    "title": "蓝色托盘令牌",
    "tag": "特殊卡牌／棋格",
    "effect": "将这轮石牌送往蓝色承重盘。",
    "tip": "托盘旧石仍计入13点承重线。"
  },
  "heavyThirteen.wild": {
    "title": "彩虹托盘令牌",
    "tag": "特殊卡牌／棋格",
    "effect": "可以指定红、绿、蓝任一托盘投入石牌。",
    "tip": "先选目标颜色，再封存；不是清除已有石牌。"
  },
  "heavyThirteen.submit": {
    "title": "封存石牌与令牌",
    "tag": "特殊动作",
    "effect": "同时锁定本轮石牌、托盘令牌及彩虹指定色。",
    "tip": "确认前先核对两个选择，所有人封存后确定放置顺序。"
  },
  "heavyThirteen.place": {
    "title": "落石",
    "tag": "特殊动作",
    "effect": "按当前顺位把已封存石牌放入指定盘，核对超重与罚分。",
    "tip": "不能在落石时更换此前暗选的牌。"
  },
  "heavyThirteen.pass": {
    "title": "逆序过牌",
    "tag": "特殊动作",
    "effect": "在允许窗口延后自己放置，尝试让别人先承担超重风险。",
    "tip": "同轮不能无限连续过牌，顺位和已过牌记录公开。"
  },
  "heavyThirteen.peek": {
    "title": "读取暗选岩石",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，在统一亮牌前读取一名已封存对手的岩石点数。",
    "tip": "每轮一次；其他对象的岩石与颜色不因此公开。"
  },
  "heavyThirteen.trap": {
    "title": "逆序压盘计划",
    "tag": "特殊动作",
    "effect": "登记利用过牌顺序与承重线的合法战术。",
    "tip": "只有实际结算获益才计破局。"
  },
  "blackAndWhite.card": {
    "title": "黑白数字牌",
    "tag": "特殊卡牌／棋格",
    "effect": "0至8每张只能用一次；奇数黑、偶数白，大者赢本轮。",
    "tip": "后手只见先手颜色，不能靠提示读取未亮数字。"
  },
  "blackAndWhite.burn": {
    "title": "烧匹斯探测",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯：先手看对手剩余最大牌，后手看对手本轮已扣精确点数。",
    "tip": "每局仅一次；先手的最大牌线索不等于对方本轮出牌。"
  },
  "blackAndWhite.lock": {
    "title": "封存出牌",
    "tag": "特殊动作",
    "effect": "确认所选的未使用数字牌，按本轮公开规则揭晓胜负。",
    "tip": "平局不计分，九轮后仍平分则进入独立加赛。"
  },
  "blackAndWhite.tie": {
    "title": "独立加赛",
    "tag": "特殊动作",
    "effect": "双方使用新抽取的加赛牌决定最终胜者。",
    "tip": "加赛不恢复九轮中已经消耗的牌。"
  },
  "indianPoker.check": {
    "title": "过牌",
    "tag": "特殊动作",
    "effect": "没有待跟金额时，不追加筹码把行动交给对手。",
    "tip": "只看对手额头牌，不因提示看见自己的暗牌。"
  },
  "indianPoker.call": {
    "title": "跟注",
    "tag": "特殊动作",
    "effect": "支付当前待跟金额，继续争取本手底池。",
    "tip": "付出不能超过剩余筹码，摊牌前仍不知己方点数。"
  },
  "indianPoker.fold": {
    "title": "弃牌止损",
    "tag": "特殊动作",
    "effect": "放弃当前底池，把本手胜利让给对方。",
    "tip": "若自己持有10号牌，弃牌还会触发额外重罚。"
  },
  "indianPoker.raise": {
    "title": "加注施压",
    "tag": "特殊动作",
    "effect": "在合法额度内追加筹码，提高对手继续跟注的成本。",
    "tip": "每手加注次数与剩余筹码均有限。"
  },
  "indianPoker.parity": {
    "title": "奇偶探测",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，秘密获知自己当前盲牌的奇偶性。",
    "tip": "每手限一次探测，不能同时购买另一种线索。"
  },
  "indianPoker.band": {
    "title": "大小区间探测",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，秘密获知自己盲牌处于1–5或6–10。",
    "tip": "不直接显示精确牌面，与奇偶探测共用本手次数。"
  },
  "dualCipher.jam": {
    "title": "信号干扰",
    "tag": "特殊动作",
    "effect": "消耗1点战术次数，让对手本轮得到的黑白反馈暂时封存一轮。",
    "tip": "全局2次战术额度；不会改写真实密码或反馈数。"
  },
  "dualCipher.bluff": {
    "title": "诈称破译",
    "tag": "特殊动作",
    "effect": "消耗1点战术次数，向对手发出已逼近密码的压力信号。",
    "tip": "可能提升焦躁，也可能被冷静对手识破。"
  },
  "dualCipher.code": {
    "title": "四符号密码",
    "tag": "特殊动作",
    "effect": "从6种符号中选四位且不重复，作为本场秘密密码。",
    "tip": "只显示本方输入，不从提示读取对手密码。"
  },
  "dualCipher.guess": {
    "title": "提交猜测",
    "tag": "特殊动作",
    "effect": "提交四位不重复符号，获取位置全对与仅符号对的反馈。",
    "tip": "先手破解后，后手仍有同轮追平机会。"
  },
  "dualCipher.burn": {
    "title": "锁定包含符号",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，取得对手密码真实包含的一个符号。",
    "tip": "只确认包含，不给位置；遵守本局限次。"
  },
  "dualCipher.tie": {
    "title": "破译加赛",
    "tag": "特殊动作",
    "effect": "在双方等权追平后，以公开线索量与既定加赛规则裁决。",
    "tip": "不会提前泄露下一场密码。"
  },
  "limitedRps.ban": {
    "title": "封锁一种花色",
    "tag": "特殊动作",
    "effect": "烧1匹斯，让对手本轮不能选择一种尚有替代牌的花色。",
    "tip": "若对手只剩该花色，操作无效且不扣费。"
  },
  "limitedRps.card": {
    "title": "限定猜拳手牌",
    "tag": "特殊卡牌／棋格",
    "effect": "石头克剪刀、剪刀克布、布克石头，打出的牌会消耗。",
    "tip": "只根据公开已出牌和己方手牌推断，不能读对手暗扣牌。"
  },
  "limitedRps.check": {
    "title": "过牌",
    "tag": "特殊动作",
    "effect": "无待跟金额时不加注，等待下一步。",
    "tip": "暗扣牌保持隐藏，下注不能越过当前行动权。"
  },
  "limitedRps.call": {
    "title": "跟注",
    "tag": "特殊动作",
    "effect": "支付待跟金额继续本手猜拳，争取底池。",
    "tip": "平局按规则退还／平分本手底池。"
  },
  "limitedRps.fold": {
    "title": "弃牌止损",
    "tag": "特殊动作",
    "effect": "放弃本手底池，避免继续承担加注风险。",
    "tip": "不会借弃牌提示公开赢家暗扣花色。"
  },
  "limitedRps.raise": {
    "title": "加注",
    "tag": "特殊动作",
    "effect": "增加本手下注额度，对对手施压。",
    "tip": "受本手加注次数、余额和合法额度限制。"
  },
  "liarsDice.bid": {
    "title": "抬高叫价",
    "tag": "特殊动作",
    "effect": "声称全场至少有某数量的某点骰子；下一口必须严格提高。",
    "tip": "本作按纯点数统计，1点不是万能点；只见自己的骰面。"
  },
  "liarsDice.challenge": {
    "title": "开盅质疑",
    "tag": "特殊动作",
    "effect": "质疑上一口叫价，公开核对该点骰子总数。",
    "tip": "叫价成立则质疑者少1骰；不成立则叫价者少1骰。"
  },
  "liarsDice.burn": {
    "title": "窥看一颗骰子",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，秘密看见对手当前盅中一颗尚未看过的骰子。",
    "tip": "每轮一次；不会重复为同一颗已看骰子收费。"
  },
  "twelveShogi.KING": {
    "title": "将",
    "tag": "特殊卡牌／棋格",
    "effect": "可向周围八方向走一格；吃掉敌将立即获胜。",
    "tip": "进入敌方底线且对方下一手不能吃到，才可安全突入获胜。"
  },
  "twelveShogi.ROOK": {
    "title": "车",
    "tag": "特殊卡牌／棋格",
    "effect": "可沿上下左右走一格；被俘后可作为俘虏打入空格。",
    "tip": "不能跳过棋子，也不能使己将下一手被吃。"
  },
  "twelveShogi.BISHOP": {
    "title": "相",
    "tag": "特殊卡牌／棋格",
    "effect": "可向四个斜角走一格，俘获后能打入空格。",
    "tip": "只走一格，不是无限斜线。"
  },
  "twelveShogi.PAWN": {
    "title": "兵",
    "tag": "特殊卡牌／棋格",
    "effect": "向己方正前方走一格，抵达敌方底线升为侯。",
    "tip": "被俘的侯还原为兵。"
  },
  "twelveShogi.HEN": {
    "title": "侯",
    "tag": "特殊卡牌／棋格",
    "effect": "可走前后左右及前方两斜，共六方向一格。",
    "tip": "被俘后还原为兵，不能以升变形态打入。"
  },
  "twelveShogi.square": {
    "title": "落子与安全突入格",
    "tag": "特殊卡牌／棋格",
    "effect": "先选己方棋子或俘虏，再点合法高亮格，最后确认。",
    "tip": "底线不自动等于获胜，必须通过敌方下一手能否吃将的检查。"
  },
  "twelveShogi.drop": {
    "title": "俘虏打入",
    "tag": "特殊动作",
    "effect": "从己方俘虏区选一种棋子，放到合法空格。",
    "tip": "只在己方回合使用现有俘虏，不会凭空生成棋子。"
  },
  "twelveShogi.confirm": {
    "title": "确认棋步",
    "tag": "特殊动作",
    "effect": "提交当前预选的移动或打入。",
    "tip": "只有确认才更改棋盘；未选落点时不能提交。"
  },
  "twelveShogi.burn": {
    "title": "重演上次棋步",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，回到自己上次落子前，对手的响应也撤销。",
    "tip": "每局一次，只限己方回合且未分胜负，不退匹斯或重置既定随机流。"
  },
  "nineGridFlip.square": {
    "title": "四向数值翻色",
    "tag": "特殊卡牌／棋格",
    "effect": "把手牌落入空格，严格大于邻接敌牌对应边就把它翻成己方。",
    "tip": "相等不会翻色；九格填满后按归属格数决胜。"
  },
  "nineGridFlip.card": {
    "title": "四向数字卡",
    "tag": "特殊卡牌／棋格",
    "effect": "上／右／下／左四个数字分别与接触边比较。",
    "tip": "只能用己方还没打出的手牌，对手未打暗牌不在提示里出现。"
  },
  "nineGridFlip.burn": {
    "title": "透视最高总值暗牌",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，合法公开对手剩余暗牌中四边总值最高的一张。",
    "tip": "已全部公开时不能再付费；其余未透视牌仍隐藏。"
  },
  "sniperPoker.check": {
    "title": "过牌",
    "tag": "特殊动作",
    "effect": "没有待跟金额时让出行动，不增加本手投入。",
    "tip": "两暗四公六选五，10不与1连成顺子。"
  },
  "sniperPoker.call": {
    "title": "跟注",
    "tag": "特殊动作",
    "effect": "支付当前待跟金额继续争底池。",
    "tip": "弃牌局不公开赢家未摊暗牌。"
  },
  "sniperPoker.fold": {
    "title": "弃牌",
    "tag": "特殊动作",
    "effect": "退出当前手牌，底池交给对方。",
    "tip": "放弃后不参与本手狙击与摊牌。"
  },
  "sniperPoker.raise": {
    "title": "加注",
    "tag": "特殊动作",
    "effect": "在本手额度内追加筹码，增加对手跟注成本。",
    "tip": "受加注次数与剩余筹码限制。"
  },
  "sniperPoker.target": {
    "title": "狙击宣告",
    "tag": "特殊动作",
    "effect": "指定一个牌型和主点数；命中对方最佳成牌时使其作废。",
    "tip": "只靠公开牌和下注推理，未透视暗牌不会显示在说明里。"
  },
  "sniperPoker.peek": {
    "title": "看一张对手暗牌",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，秘密读取所选暗牌槽中的一张牌。",
    "tip": "每手限一次；只授权该槽，不展示另一张暗牌。"
  },
  "sniperPoker.lure": {
    "title": "狙击诱饵声明",
    "tag": "特殊动作",
    "effect": "登记用公开信号诱导对手误判狙击目标的计划。",
    "tip": "只有实际躲开／反制狙击并获益才算成功。"
  },
  "siegeBlockade.square": {
    "title": "移子与领地",
    "tag": "特殊卡牌／棋格",
    "effect": "己方每步正交移动0至2格，不穿墙或棋子，随后必须砌墙。",
    "tip": "只有完全属于同阵营棋子的封闭连通区计独占格，无子空区不计。"
  },
  "siegeBlockade.wall": {
    "title": "砌墙边",
    "tag": "特殊卡牌／棋格",
    "effect": "选定棋子落点后，在该格四边之一砌一面合法内部墙。",
    "tip": "筑墙后才把本步移子与砌墙一起提交。"
  },
  "siegeBlockade.reset": {
    "title": "重新选子",
    "tag": "特殊动作",
    "effect": "清除当前移子、落点及爆破预览，重新规划。",
    "tip": "仅改变操作草稿，不重置本局棋盘。"
  },
  "siegeBlockade.choke": {
    "title": "原地封喉",
    "tag": "特殊动作",
    "effect": "合法选择原地不移动，再筑一墙来收紧通路。",
    "tip": "仍须有合法可筑的边；登记不直接增加领地。"
  },
  "siegeBlockade.burn": {
    "title": "爆破拆墙",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，拆除紧邻己方棋子的已筑内部墙。",
    "tip": "每人每局一次，不能拆棋盘外边界。"
  },
  "unknownLaw.move": {
    "title": "立方体翻滚",
    "tag": "特殊动作",
    "effect": "按方向实际滚动立方体，顶面颜色随朝向改变。",
    "tip": "撞到敌子时可沿同方向推一格；隐藏法则仍须观察或解密。"
  },
  "unknownLaw.dash": {
    "title": "直线冲刺距离",
    "tag": "特殊动作",
    "effect": "在已公开允许冲刺时选择走一格或连续两格。",
    "tip": "可选距离不等于任意跳跃，仍须符合合法落点。"
  },
  "unknownLaw.decode": {
    "title": "提前解密法则",
    "tag": "特殊动作",
    "effect": "烧1匹斯，提前阅读一条本局生效的隐藏法则全文。",
    "tip": "只开启一条，其余未解密法则继续封存。"
  },
  "unknownLaw.exile": {
    "title": "借刀放逐计划",
    "tag": "特殊动作",
    "effect": "登记利用推子与已知法则让对手回到起点的计划。",
    "tip": "必须实际触发并获益才计破局；不提前透露隐藏法则。"
  },
  "unknownLaw.square": {
    "title": "同心棋格与黑色中心",
    "tag": "特殊卡牌／棋格",
    "effect": "向黑色中心竞速；颜色可能与当前顶面及已公开法则发生交互。",
    "tip": "未公开条款只显示已发生的异动，不借悬停揭密。"
  },
  "buckshotRoulette.MAGNIFIER": {
    "title": "放大镜",
    "tag": "局内道具",
    "effect": "秘密查看当前枪膛的下一发是实弹还是空包弹。",
    "tip": "只给使用者一份当发收据，不向对手公开。"
  },
  "buckshotRoulette.SAW": {
    "title": "手锯",
    "tag": "局内道具",
    "effect": "下一次击发若为实弹，伤害变为2格电量。",
    "tip": "自射实弹同样扣2格；击发或啤酒退壳会清除挂载。"
  },
  "buckshotRoulette.CUFFS": {
    "title": "手铐",
    "tag": "局内道具",
    "effect": "跳过对手下一次交接，让你多保留一次执枪机会。",
    "tip": "不能重复锁住同一次交接，也不能连续无限上铐。"
  },
  "buckshotRoulette.BEER": {
    "title": "啤酒",
    "tag": "局内道具",
    "effect": "把当前一发直接退壳并公开实空，不造成枪击伤害。",
    "tip": "消耗这一发并清掉手锯挂载，不等于朝自己打空枪。"
  },
  "buckshotRoulette.CIGARETTE": {
    "title": "香烟",
    "tag": "局内道具",
    "effect": "恢复1格电量，电量上限为4。",
    "tip": "满电时不可使用；决胜局仍可恢复。"
  },
  "buckshotRoulette.INVERTER": {
    "title": "逆转器",
    "tag": "局内道具",
    "effect": "把当前下一发实弹变空包、空包变实弹。",
    "tip": "不公开原值；账面实空数进入未校准状态，当发旧收据失效。"
  },
  "buckshotRoulette.PHONE": {
    "title": "一次性手机",
    "tag": "局内道具",
    "effect": "秘密获得当前一发之后某一发的实空及相对位置。",
    "tip": "至少还剩两发才可用；不告诉当前下一发。"
  },
  "buckshotRoulette.ADRENALINE": {
    "title": "肾上腺素",
    "tag": "局内道具",
    "effect": "偷取对手一件非肾上腺素道具并立即使用。",
    "tip": "必须先选合法可用的目标道具；同时消耗双方相应库存。"
  },
  "buckshotRoulette.MEDICINE": {
    "title": "过期药",
    "tag": "局内道具",
    "effect": "一半概率恢复至多2格电量，一半概率损失1格。",
    "tip": "可能因此断电败局；恢复仍不超过4格。"
  },
  "buckshotRoulette.shootEnemy": {
    "title": "朝对手开枪",
    "tag": "特殊动作",
    "effect": "击发当前一发；实弹扣对手电量，空包不造成伤害。",
    "tip": "通常交给对手执枪，手铐等公开状态可能改变交接。"
  },
  "buckshotRoulette.shootSelf": {
    "title": "朝自己开枪",
    "tag": "特殊动作",
    "effect": "击发当前一发朝自己；空包可继续执枪，实弹扣己方电量。",
    "tip": "不能借提示读取这发真值，先核对公开退壳或合法收据。"
  },
  "buckshotRoulette.burn": {
    "title": "私看下一发",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，秘密查看当前下一发的实空。",
    "tip": "同一装填同一未移动膛位只可支付一次。"
  },
  "buckshotRoulette.steal": {
    "title": "肾上腺素目标",
    "tag": "特殊动作",
    "effect": "选择对手桌面的一件非肾上腺素道具作为窃取目标。",
    "tip": "选目标本身不使用道具；该目标还须满足实际使用条件。"
  },
  "choiceHoldem.check": {
    "title": "过牌",
    "tag": "特殊动作",
    "effect": "无待跟金额时不加筹码，让出本轮行动。",
    "tip": "保留暗牌，不能从提示读取对手底牌。"
  },
  "choiceHoldem.call": {
    "title": "跟注",
    "tag": "特殊动作",
    "effect": "支付待跟金额，继续争取本手底池。",
    "tip": "受剩余筹码和当前行动阶段限制。"
  },
  "choiceHoldem.fold": {
    "title": "弃牌",
    "tag": "特殊动作",
    "effect": "放弃本手底池，避免继续下注。",
    "tip": "赢家未摊开的暗牌仍不会公开。"
  },
  "choiceHoldem.raise": {
    "title": "加注",
    "tag": "特殊动作",
    "effect": "在合法额度内增加本手筹码压力。",
    "tip": "底注、加注次数和筹码上限按当前手生效。"
  },
  "choiceHoldem.arrange": {
    "title": "一明一暗分牌",
    "tag": "特殊动作",
    "effect": "先手决定哪张候选牌明置、哪张暗置，让后手再选一张。",
    "tip": "明牌是公开诱饵，暗置牌不能通过悬停被提前读出。"
  },
  "choiceHoldem.pick": {
    "title": "后手选明牌或暗牌",
    "tag": "特殊动作",
    "effect": "从先手给出的一明一暗中选择一张作为第二张私牌。",
    "tip": "选择暗牌前并不知道牌面，除非已合法付费获得。"
  },
  "choiceHoldem.peek": {
    "title": "授权读取台面暗牌",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，按当前先／后手窗口读取一张获授权暗牌。",
    "tip": "每手一次，不把其余私牌一并公开。"
  },
  "liarsDeck.card": {
    "title": "暗扣牌与恶魔牌",
    "tag": "特殊卡牌／棋格",
    "effect": "选1至3张牌并声称符合本轮主牌；Joker按主牌计。",
    "tip": "恶魔牌只能单独打，真假须等质疑公开揭晓。"
  },
  "liarsDeck.play": {
    "title": "打出暗扣牌",
    "tag": "特殊动作",
    "effect": "提交所选暗牌，由下家决定接着出牌还是质疑。",
    "tip": "最后一张不免质疑；必须质疑时不能继续跟出。"
  },
  "liarsDeck.challenge": {
    "title": "喊骗子",
    "tag": "特殊动作",
    "effect": "质疑上家暗扣的牌，公开核对声明真伪并进行左轮惩罚。",
    "tip": "若单张恶魔被质疑，改按恶魔牌的群体惩罚规则执行。"
  },
  "liarsDeck.burn": {
    "title": "读取最近暗扣线索",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，取得本局允许的上家暗扣授权线索。",
    "tip": "只读该次允许的线索，不展示他人剩余暗手。"
  },
  "liarsDeck.trap": {
    "title": "单恶魔钓鱼",
    "tag": "特殊动作",
    "effect": "登记以单张恶魔引诱质疑的合法战术。",
    "tip": "需要持有恶魔、符合出牌窗口，并实际触发才算获益。"
  },
  "doubleSidedPoker.face": {
    "title": "宣告对决面",
    "tag": "特殊动作",
    "effect": "先手决定本手比正面还是背面，随后进入下注。",
    "tip": "正面公开、背面仅本人及合法透视者可读。"
  },
  "doubleSidedPoker.check": {
    "title": "过牌",
    "tag": "特殊动作",
    "effect": "没有待跟金额时不追加筹码，把行动交给对方。",
    "tip": "已经宣告双面下注后不再使用普通过牌。"
  },
  "doubleSidedPoker.call": {
    "title": "跟注",
    "tag": "特殊动作",
    "effect": "支付当前待跟金额，继续本手对决。",
    "tip": "跟注按公开对决面结算，双面宣告另有特殊赔付。"
  },
  "doubleSidedPoker.fold": {
    "title": "弃牌",
    "tag": "特殊动作",
    "effect": "放弃当前底池，赢家未摊背面仍保持隐藏。",
    "tip": "双面下注宣告者不能用弃牌撤销自己的豪赌。"
  },
  "doubleSidedPoker.raise": {
    "title": "普通加注",
    "tag": "特殊动作",
    "effect": "在本手上限内提高底池和对手跟注成本。",
    "tip": "已有双面宣告或加注额度不足时不可继续普通加注。"
  },
  "doubleSidedPoker.double": {
    "title": "双面下注",
    "tag": "特殊动作",
    "effect": "自己的正面、背面均须严格大于对方所选对决面，才赢底池及10筹码赏金。",
    "tip": "任一面不胜即向对方赔双池；需预留赔款，每手仅一人宣告。"
  },
  "doubleSidedPoker.peek": {
    "title": "看对方背面",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，秘密读取对手本手背面牌。",
    "tip": "每手限一次，其他手或暗牌仍封存。"
  },
  "doubleSidedPoker.trap": {
    "title": "双面钓弃",
    "tag": "特殊动作",
    "effect": "登记利用双面宣告压力诱导对方弃牌的计划。",
    "tip": "登记不改变实际牌面或直接收走底池。"
  },
  "onePoker.card": {
    "title": "单张对决与2反杀A",
    "tag": "特殊卡牌／棋格",
    "effect": "从两张私牌中暗扣一张出战，另一张留到后手。",
    "tip": "通常点数大者胜，但2克A；公开Up/Down只表示强弱档。"
  },
  "onePoker.check": {
    "title": "过牌",
    "tag": "特殊动作",
    "effect": "无待跟金额时不追加筹码，让出行动。",
    "tip": "灯牌不是精确点数，不能由悬停读暗扣牌。"
  },
  "onePoker.call": {
    "title": "跟注",
    "tag": "特殊动作",
    "effect": "支付当前待跟金额继续争底池。",
    "tip": "只在轮到自己且有待跟金额时可用。"
  },
  "onePoker.fold": {
    "title": "弃牌止损",
    "tag": "特殊动作",
    "effect": "放弃本手底池，不再继续加注。",
    "tip": "未摊开的赢家牌继续隐藏。"
  },
  "onePoker.raise": {
    "title": "加注施压",
    "tag": "特殊动作",
    "effect": "在额度与次数上限内提高对手的跟注成本。",
    "tip": "小牌或Down也能诈唬，但不改变2克A规则。"
  },
  "onePoker.peek": {
    "title": "细分暗牌档位",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，随机细分对手一张暗牌所处的强弱区间。",
    "tip": "不指向出战槽，也不公开精确点数。"
  },
  "onePoker.trap": {
    "title": "双Down钓A",
    "tag": "特殊动作",
    "effect": "两张都显示Down时，可登记留2钓A的声明。",
    "tip": "声明不保证真有2，需真实对局结算后核验。"
  },
  "eCard.card": {
    "title": "帝民奴克制",
    "tag": "特殊卡牌／棋格",
    "effect": "皇帝胜市民、市民胜奴隶、奴隶反杀皇帝；同种平局继续封槽。",
    "tip": "只解释牌种规则，不透露未亮出的对手手牌。"
  },
  "eCard.stake": {
    "title": "奴隶方押注",
    "tag": "特殊动作",
    "effect": "奴隶方选择1至5筹码的本轮押注；成功按五倍回报规则结算。",
    "tip": "不超过剩余筹码，普通市民平局不转筹码。"
  },
  "eCard.reveal": {
    "title": "统一亮牌",
    "tag": "特殊动作",
    "effect": "双方封槽完成后统一揭晓帝民奴胜负。",
    "tip": "合法改槽窗口结束前可先检查已购线索。"
  },
  "eCard.peek": {
    "title": "探测当槽王牌",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，核验对手当前封槽是否为其阵营王牌。",
    "tip": "不公开其他封槽或剩余手牌位置。"
  },
  "eCard.trap": {
    "title": "市民延迟钓王",
    "tag": "特殊动作",
    "effect": "在允许的首局窗口登记延迟使用王牌的计划。",
    "tip": "只有实际完成相应对局获益才记破局。"
  },
  "mysteryStock.trade": {
    "title": "股票净买卖",
    "tag": "特殊动作",
    "effect": "调整本轮各股净买卖量，提交后一起结算。",
    "tip": "只能按当前已公开价格和公式阶段交易，不能透视未来买盘。"
  },
  "mysteryStock.secret": {
    "title": "隐匿股价",
    "tag": "特殊动作",
    "effect": "消耗整局一次隐匿机会，把所选股票的公开价格遮蔽至下一轮结束。",
    "tip": "真实价格与账面资产照常计算，不修改成交结果。"
  },
  "mysteryStock.formula": {
    "title": "推进公式核验",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，令所选股票的个人公式核验进度提前一阶段。",
    "tip": "仅前9轮每轮一次；公式已全知时不重复购买。"
  },
  "mysteryStock.fund": {
    "title": "应急入金",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，增加10000本场交易资金。",
    "tip": "仅前9轮可用，与推进公式核验共享本轮次数。"
  },
  "mysteryStock.trap": {
    "title": "联手建仓计划",
    "tag": "特殊动作",
    "effect": "登记用公开持仓／价格节奏制造对手误判的计划。",
    "tip": "需真实交易和实际获益，单纯登记不增加资金。"
  },
  "mysteryStock.resolve": {
    "title": "收盘结算",
    "tag": "特殊动作",
    "effect": "封存本轮净买卖并揭晓当轮公开价格变化。",
    "tip": "尚未公开的公式或未来盘口不会提前显示。"
  },
  "zoo.group": {
    "title": "组队暗标",
    "tag": "特殊动作",
    "effect": "选择入场组别并秘密出价；总价较低的组获得入场机会。",
    "tip": "入场组内由单价较高者先摆放，需兼顾分组与顺位。"
  },
  "zoo.place": {
    "title": "重力落子",
    "tag": "特殊动作",
    "effect": "选择未满的一列，让当前动物棋子落到该列最低空位。",
    "tip": "不能悬空或落入满列，连线／动物目标按本局规则核算。"
  },
  "zoo.peek": {
    "title": "窥探组别",
    "tag": "烧匹斯特权",
    "effect": "烧1匹斯，读取指定对手本轮允许授权的入场组线索。",
    "tip": "不公开其精确暗标或秘密动物目标。"
  },
  "zoo.plan": {
    "title": "压价入场计划",
    "tag": "特殊动作",
    "effect": "登记利用分组总价和组内高价顺位的合法策略。",
    "tip": "需要真实入场／摆放获益才算破局。"
  }
} as const;

export const TOOLTIP_COVERAGE_A = [
  {
    "gameId": "blindAuction",
    "tooltipKeys": [
      "blindAuction.interest",
      "blindAuction.bid",
      "blindAuction.chips",
      "blindAuction.peek"
    ],
    "elements": [
      "公开争夺表态",
      "暗标出价",
      "筹码应急兑换",
      "读取出价区间"
    ],
    "sourceFiles": [
      "src/minigames/blindAuction/View.tsx"
    ]
  },
  {
    "gameId": "minorityGame",
    "tooltipKeys": [
      "minorityGame.declare",
      "minorityGame.target",
      "minorityGame.hedge",
      "minorityGame.bribe",
      "minorityGame.bluff",
      "minorityGame.counter",
      "minorityGame.vote",
      "minorityGame.confidence",
      "minorityGame.ghost",
      "minorityGame.lock"
    ],
    "elements": [
      "公开喊边",
      "操盘对象与阵营",
      "交叉对冲分流",
      "秘密买票",
      "公开造势",
      "谈判反条件",
      "匿名暗票",
      "信心倍率",
      "幽灵票",
      "封存本轮投票"
    ],
    "sourceFiles": [
      "src/minigames/minorityGame/View.tsx"
    ]
  },
  {
    "gameId": "commonsPlunder",
    "tooltipKeys": [
      "commonsPlunder.start",
      "commonsPlunder.FARM",
      "commonsPlunder.BUILD",
      "commonsPlunder.RAID",
      "commonsPlunder.burn",
      "commonsPlunder.lock"
    ],
    "elements": [
      "本轮秘密决策",
      "独耕",
      "共筑",
      "掠夺",
      "共筑保护",
      "最终封存"
    ],
    "sourceFiles": [
      "src/m3/MainGameView.tsx"
    ]
  },
  {
    "gameId": "goldenMean",
    "tooltipKeys": [
      "goldenMean.start",
      "goldenMean.number",
      "goldenMean.target",
      "goldenMean.burn",
      "goldenMean.lock"
    ],
    "elements": [
      "本轮秘密报数",
      "秘密整数",
      "窥探对象",
      "窥探区间并改价",
      "最终封存"
    ],
    "sourceFiles": [
      "src/m3/MainGameView.tsx"
    ]
  },
  {
    "gameId": "darkHorseRace",
    "tooltipKeys": [
      "darkHorseRace.lie",
      "darkHorseRace.trade",
      "darkHorseRace.push",
      "darkHorseRace.peek",
      "darkHorseRace.lock"
    ],
    "elements": [
      "赛道情报表态",
      "赛道股份买卖",
      "投筹推马",
      "偷看隐藏事件",
      "封存交易与推马"
    ],
    "sourceFiles": [
      "src/minigames/darkHorseRace/View.tsx"
    ]
  },
  {
    "gameId": "silentContact",
    "tooltipKeys": [
      "silentContact.invite",
      "silentContact.accept",
      "silentContact.detect",
      "silentContact.start"
    ],
    "elements": [
      "邀约接触或独处",
      "接受接触",
      "秘密检测",
      "本轮接触准备"
    ],
    "sourceFiles": [
      "src/minigames/silentContact/View.tsx"
    ]
  },
  {
    "gameId": "formulaRush",
    "tooltipKeys": [
      "formulaRush.pool",
      "formulaRush.compose",
      "formulaRush.lock",
      "formulaRush.burn",
      "formulaRush.ultimate"
    ],
    "elements": [
      "公共牌池抢牌",
      "算式手牌",
      "封存算式",
      "改写运算符",
      "暗扣终极牌"
    ],
    "sourceFiles": [
      "src/minigames/formulaRush/View.tsx"
    ]
  },
  {
    "gameId": "uniqueMinimum",
    "tooltipKeys": [
      "uniqueMinimum.offer",
      "uniqueMinimum.lock",
      "uniqueMinimum.peek",
      "uniqueMinimum.escort",
      "uniqueMinimum.freeze"
    ],
    "elements": [
      "公开亮二",
      "二选一暗锁",
      "透视最终锁定项",
      "定向护航",
      "消耗与冻结"
    ],
    "sourceFiles": [
      "src/minigames/uniqueMinimum/View.tsx"
    ]
  },
  {
    "gameId": "lifetimeAuction",
    "tooltipKeys": [
      "lifetimeAuction.hold",
      "lifetimeAuction.bid",
      "lifetimeAuction.peek",
      "lifetimeAuction.trap",
      "lifetimeAuction.time"
    ],
    "elements": [
      "按住投入寿命",
      "精确寿命暗标",
      "读取剩余寿命",
      "零秒钓鱼",
      "个人寿命槽"
    ],
    "sourceFiles": [
      "src/minigames/lifetimeAuction/View.tsx"
    ]
  },
  {
    "gameId": "auditLedger",
    "tooltipKeys": [
      "auditLedger.question",
      "auditLedger.exchange",
      "auditLedger.check",
      "auditLedger.cross",
      "auditLedger.bet"
    ],
    "elements": [
      "质询证词",
      "交换碎片线索",
      "调取内鬼身份",
      "交叉对账",
      "真伪与信心押注"
    ],
    "sourceFiles": [
      "src/minigames/auditLedger/View.tsx"
    ]
  },
  {
    "gameId": "smuggling",
    "tooltipKeys": [
      "smuggling.load",
      "smuggling.scan",
      "smuggling.pass",
      "smuggling.doubt",
      "smuggling.tip",
      "smuggling.resolve"
    ],
    "elements": [
      "装箱金额",
      "重量扫描",
      "放行",
      "查扣与怀疑额",
      "暗线出卖队友",
      "旁观交接"
    ],
    "sourceFiles": [
      "src/minigames/smuggling/View.tsx"
    ]
  },
  {
    "gameId": "heavyThirteen",
    "tooltipKeys": [
      "heavyThirteen.rock",
      "heavyThirteen.red",
      "heavyThirteen.green",
      "heavyThirteen.blue",
      "heavyThirteen.wild",
      "heavyThirteen.submit",
      "heavyThirteen.place",
      "heavyThirteen.pass",
      "heavyThirteen.peek",
      "heavyThirteen.trap"
    ],
    "elements": [
      "暗选石牌",
      "红色托盘令牌",
      "绿色托盘令牌",
      "蓝色托盘令牌",
      "彩虹托盘令牌",
      "封存石牌与令牌",
      "落石",
      "逆序过牌",
      "读取暗选岩石",
      "逆序压盘计划"
    ],
    "sourceFiles": [
      "src/minigames/heavyThirteen/View.tsx"
    ]
  },
  {
    "gameId": "blackAndWhite",
    "tooltipKeys": [
      "blackAndWhite.card",
      "blackAndWhite.burn",
      "blackAndWhite.lock",
      "blackAndWhite.tie"
    ],
    "elements": [
      "黑白数字牌",
      "烧匹斯探测",
      "封存出牌",
      "独立加赛"
    ],
    "sourceFiles": [
      "src/minigames/blackAndWhite/View.tsx"
    ]
  },
  {
    "gameId": "indianPoker",
    "tooltipKeys": [
      "indianPoker.check",
      "indianPoker.call",
      "indianPoker.fold",
      "indianPoker.raise",
      "indianPoker.parity",
      "indianPoker.band"
    ],
    "elements": [
      "过牌",
      "跟注",
      "弃牌止损",
      "加注施压",
      "奇偶探测",
      "大小区间探测"
    ],
    "sourceFiles": [
      "src/minigames/indianPoker/View.tsx"
    ]
  },
  {
    "gameId": "dualCipher",
    "tooltipKeys": [
      "dualCipher.jam",
      "dualCipher.bluff",
      "dualCipher.code",
      "dualCipher.guess",
      "dualCipher.burn",
      "dualCipher.tie"
    ],
    "elements": [
      "信号干扰",
      "诈称破译",
      "四符号密码",
      "提交猜测",
      "锁定包含符号",
      "破译加赛"
    ],
    "sourceFiles": [
      "src/minigames/dualCipher/View.tsx"
    ]
  },
  {
    "gameId": "limitedRps",
    "tooltipKeys": [
      "limitedRps.ban",
      "limitedRps.card",
      "limitedRps.check",
      "limitedRps.call",
      "limitedRps.fold",
      "limitedRps.raise"
    ],
    "elements": [
      "封锁一种花色",
      "限定猜拳手牌",
      "过牌",
      "跟注",
      "弃牌止损",
      "加注"
    ],
    "sourceFiles": [
      "src/minigames/limitedRps/View.tsx"
    ]
  },
  {
    "gameId": "liarsDice",
    "tooltipKeys": [
      "liarsDice.bid",
      "liarsDice.challenge",
      "liarsDice.burn"
    ],
    "elements": [
      "抬高叫价",
      "开盅质疑",
      "窥看一颗骰子"
    ],
    "sourceFiles": [
      "src/minigames/liarsDice/View.tsx"
    ]
  },
  {
    "gameId": "twelveShogi",
    "tooltipKeys": [
      "twelveShogi.KING",
      "twelveShogi.ROOK",
      "twelveShogi.BISHOP",
      "twelveShogi.PAWN",
      "twelveShogi.HEN",
      "twelveShogi.square",
      "twelveShogi.drop",
      "twelveShogi.confirm",
      "twelveShogi.burn"
    ],
    "elements": [
      "将",
      "车",
      "相",
      "兵",
      "侯",
      "落子与安全突入格",
      "俘虏打入",
      "确认棋步",
      "重演上次棋步"
    ],
    "sourceFiles": [
      "src/minigames/twelveShogi/View.tsx"
    ]
  },
  {
    "gameId": "nineGridFlip",
    "tooltipKeys": [
      "nineGridFlip.square",
      "nineGridFlip.card",
      "nineGridFlip.burn"
    ],
    "elements": [
      "四向数值翻色",
      "四向数字卡",
      "透视最高总值暗牌"
    ],
    "sourceFiles": [
      "src/minigames/nineGridFlip/View.tsx"
    ]
  },
  {
    "gameId": "sniperPoker",
    "tooltipKeys": [
      "sniperPoker.check",
      "sniperPoker.call",
      "sniperPoker.fold",
      "sniperPoker.raise",
      "sniperPoker.target",
      "sniperPoker.peek",
      "sniperPoker.lure"
    ],
    "elements": [
      "过牌",
      "跟注",
      "弃牌",
      "加注",
      "狙击宣告",
      "看一张对手暗牌",
      "狙击诱饵声明"
    ],
    "sourceFiles": [
      "src/minigames/sniperPoker/View.tsx"
    ]
  },
  {
    "gameId": "siegeBlockade",
    "tooltipKeys": [
      "siegeBlockade.square",
      "siegeBlockade.wall",
      "siegeBlockade.reset",
      "siegeBlockade.choke",
      "siegeBlockade.burn"
    ],
    "elements": [
      "移子与领地",
      "砌墙边",
      "重新选子",
      "原地封喉",
      "爆破拆墙"
    ],
    "sourceFiles": [
      "src/minigames/siegeBlockade/View.tsx"
    ]
  },
  {
    "gameId": "unknownLaw",
    "tooltipKeys": [
      "unknownLaw.move",
      "unknownLaw.dash",
      "unknownLaw.decode",
      "unknownLaw.exile",
      "unknownLaw.square"
    ],
    "elements": [
      "立方体翻滚",
      "直线冲刺距离",
      "提前解密法则",
      "借刀放逐计划",
      "同心棋格与黑色中心"
    ],
    "sourceFiles": [
      "src/minigames/unknownLaw/View.tsx"
    ]
  },
  {
    "gameId": "buckshotRoulette",
    "tooltipKeys": [
      "buckshotRoulette.MAGNIFIER",
      "buckshotRoulette.SAW",
      "buckshotRoulette.CUFFS",
      "buckshotRoulette.BEER",
      "buckshotRoulette.CIGARETTE",
      "buckshotRoulette.INVERTER",
      "buckshotRoulette.PHONE",
      "buckshotRoulette.ADRENALINE",
      "buckshotRoulette.MEDICINE",
      "buckshotRoulette.shootEnemy",
      "buckshotRoulette.shootSelf",
      "buckshotRoulette.burn",
      "buckshotRoulette.steal"
    ],
    "elements": [
      "放大镜",
      "手锯",
      "手铐",
      "啤酒",
      "香烟",
      "逆转器",
      "一次性手机",
      "肾上腺素",
      "过期药",
      "朝对手开枪",
      "朝自己开枪",
      "私看下一发",
      "肾上腺素目标"
    ],
    "sourceFiles": [
      "src/minigames/buckshotRoulette/View.tsx"
    ]
  },
  {
    "gameId": "choiceHoldem",
    "tooltipKeys": [
      "choiceHoldem.check",
      "choiceHoldem.call",
      "choiceHoldem.fold",
      "choiceHoldem.raise",
      "choiceHoldem.arrange",
      "choiceHoldem.pick",
      "choiceHoldem.peek"
    ],
    "elements": [
      "过牌",
      "跟注",
      "弃牌",
      "加注",
      "一明一暗分牌",
      "后手选明牌或暗牌",
      "授权读取台面暗牌"
    ],
    "sourceFiles": [
      "src/minigames/choiceHoldem/View.tsx"
    ]
  },
  {
    "gameId": "liarsDeck",
    "tooltipKeys": [
      "liarsDeck.card",
      "liarsDeck.play",
      "liarsDeck.challenge",
      "liarsDeck.burn",
      "liarsDeck.trap"
    ],
    "elements": [
      "暗扣牌与恶魔牌",
      "打出暗扣牌",
      "喊骗子",
      "读取最近暗扣线索",
      "单恶魔钓鱼"
    ],
    "sourceFiles": [
      "src/minigames/liarsDeck/View.tsx"
    ]
  },
  {
    "gameId": "doubleSidedPoker",
    "tooltipKeys": [
      "doubleSidedPoker.face",
      "doubleSidedPoker.check",
      "doubleSidedPoker.call",
      "doubleSidedPoker.fold",
      "doubleSidedPoker.raise",
      "doubleSidedPoker.double",
      "doubleSidedPoker.peek",
      "doubleSidedPoker.trap"
    ],
    "elements": [
      "宣告对决面",
      "过牌",
      "跟注",
      "弃牌",
      "普通加注",
      "双面下注",
      "看对方背面",
      "双面钓弃"
    ],
    "sourceFiles": [
      "src/minigames/doubleSidedPoker/View.tsx"
    ]
  },
  {
    "gameId": "onePoker",
    "tooltipKeys": [
      "onePoker.card",
      "onePoker.check",
      "onePoker.call",
      "onePoker.fold",
      "onePoker.raise",
      "onePoker.peek",
      "onePoker.trap"
    ],
    "elements": [
      "单张对决与2反杀A",
      "过牌",
      "跟注",
      "弃牌止损",
      "加注施压",
      "细分暗牌档位",
      "双Down钓A"
    ],
    "sourceFiles": [
      "src/minigames/onePoker/View.tsx"
    ]
  },
  {
    "gameId": "eCard",
    "tooltipKeys": [
      "eCard.card",
      "eCard.stake",
      "eCard.reveal",
      "eCard.peek",
      "eCard.trap"
    ],
    "elements": [
      "帝民奴克制",
      "奴隶方押注",
      "统一亮牌",
      "探测当槽王牌",
      "市民延迟钓王"
    ],
    "sourceFiles": [
      "src/minigames/eCard/View.tsx"
    ]
  },
  {
    "gameId": "mysteryStock",
    "tooltipKeys": [
      "mysteryStock.trade",
      "mysteryStock.secret",
      "mysteryStock.formula",
      "mysteryStock.fund",
      "mysteryStock.trap",
      "mysteryStock.resolve"
    ],
    "elements": [
      "股票净买卖",
      "隐匿股价",
      "推进公式核验",
      "应急入金",
      "联手建仓计划",
      "收盘结算"
    ],
    "sourceFiles": [
      "src/minigames/mysteryStock/View.tsx"
    ]
  },
  {
    "gameId": "zoo",
    "tooltipKeys": [
      "zoo.group",
      "zoo.place",
      "zoo.peek",
      "zoo.plan"
    ],
    "elements": [
      "组队暗标",
      "重力落子",
      "窥探组别",
      "压价入场计划"
    ],
    "sourceFiles": [
      "src/minigames/zoo/View.tsx"
    ]
  }
] as const;
