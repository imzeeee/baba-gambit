import type {LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const LOOPHOLE_DEFINITIONS:readonly LoopholeDefinition[]=[
  {id:'blindAuction',gameId:'blindAuction',name:'暗标互亮',clauseId:'blindAuction:clause-3',clue:'“临时筹码不能送人。可拟好的报价，谁说不能给盟友看一眼？”',operation:'在出价截止前与本轮盟友交换拟价，再独立提交暗标。拟价不是系统担保，准备背约的人可能谎报。',cost:'不转移筹码；每轮一次，必须有有效盟友。'},
  {id:'darkHorseRace',gameId:'darkHorseRace',name:'公开喊单',clauseId:'darkHorseRace:clause-2',clue:'“系统不公开那张纸，可没说拿到纸的人不许开口。只怕喊得太响，最后对不上账。”',operation:'交易期把自己合法取得的一条赛道消息公开喊成利好或利空，利用跟风盘调整自己的仓位。',cost:'每轮一次；假消息在事件揭晓后可能损失全场信任。'},
  {id:'minorityGame',gameId:'minorityGame',name:'交叉对冲',clauseId:'minorityGame:clause-1',clue:'“两个人总往一边挤，才怕站错。要是约好分开站，赢的人再分账呢？”',operation:'与高信任盟友订立反向投票与分红约定，本轮分别投A/B；仍按真实少数规则判定，平票不保胜。',cost:'需要有效高信任盟友；只平分实际赚得的奖励，不凭空增发匹斯。'},
  {id:'commonsPlunder',gameId:'commonsPlunder',name:'雇佣拆台',clauseId:'commonsPlunder:clause-4',clue:'“一个人抢才叫独吞。找个已经追不上榜首的，再添一双手，抢的人可就全空了。”',operation:'出资雇佣落后者本轮也选掠夺，用规则中原本存在的多人掠夺冲突压制独吞者。',cost:'转交1枚真实匹斯；每轮一次，落后者和领先者必须不同。'},
  {id:'silentContact',gameId:'silentContact',name:'公开点名排雷',clauseId:'silentContact:clause-3',clue:'“变化是两个人的秘密。可把邀约喊给所有人听，拒绝的人总得留下一句话。”',operation:'邀约阶段公开点名目标。拒绝会引起公开怀疑；接受仅建立接触，不能证明健康或感染，仍需合法检测。',cost:'每轮一次；拒绝是行为线索，绝非身份铁证。'},
  {id:'formulaRush',gameId:'formulaRush',name:'弃选顺延垄断',clauseId:'formulaRush:clause-2',clue:'“这一轮少抽一张，下一轮的顺位能不能一起记着？先把乘除牌拿走，再慢慢算。”',operation:'放弃本轮下一次选牌，将名额顺延：下一轮优先领取两张可用符号，其余正常选牌轮次照常继续。',cost:'仅放弃下一次选牌；最后一轮无法顺延，不创造额外匹斯。'},
];
