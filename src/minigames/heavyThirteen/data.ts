import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const HEAVY_RULES:readonly string[]=[
 '4–8人进行14轮。每人持0–6各一张岩石，红／绿／蓝筹码各2枚、彩虹1枚；每轮必须各用一张与一枚。第7轮结算后立即重置所有手牌和颜色筹码，三个托盘不重置。',
 '先秘密提交岩石与颜色；彩虹需指定红、绿或蓝。全部提交后同时公开，按岩石从小到大落石，同点按当轮公开顺位；首轮依编号，之后每轮轮转一席。未揭牌前只可读取本人的选择或合法透视目标。',
 '轮到首次落石前可过牌一次，不改变所选岩石或托盘。未过牌者先落，所有过牌者再按过牌先后逆序落石；进入延后队列后不能再次过牌。规则允许利用逆序让他人先清盘。',
 '落入后总重量≥13即引爆：只移除托盘原有全部岩石，当前落石者受罚等于移除张数，不是重量；0点岩石也算一张。新落下的岩石独自留盘，低于13则正常累积。',
 '14轮后按累计罚分由低到高排名；同罚分最近一次受罚较晚者靠后，再同依编号。每轮回执明确引爆托盘、受罚者及罚分变化，罚分增加为损失。',
 '统一亮牌前，每轮最多一次烧1枚匹斯读取一名已封存对手的岩石；其他对象不因此公开。亮牌后的过牌窗口可直接查公开点数，无需再付费。禁烧、余额不足、重复或揭牌后均不收费。',
 '零点埋雷与逆序诱爆都遵守原落石和引爆条款。登记本身不加分：只有自己无罚分，且零石所在托盘后来清掉至少2张旧石，或自己过牌后他人先爆盘，才计成功。',
 '本轮轻载约定要求双方岩石不超过2；延后约定要求双方各过牌一次。在约定轮次内实际背约会降低信任并增加记仇，公开暗语不保证对方最终守约。',
];
export const HEAVY_QUICK_LOOK:QuickLookCard={gameId:'heavyThirteen',name:'沉重 13',kind:'main',goal:'十四轮控制三盘，罚分越少越好。',steps:[{icon:'①',text:'暗交岩石和色筹'},{icon:'②',text:'小石先落，可过牌'},{icon:'③',text:'超重清旧石计罚'}],example:{left:'旧石6、6、0',right:'新石1',outcome:'达到13罚3分，新石留盘；第7轮后补牌。'}};
export const HEAVY_LOOPHOLE:LoopholeDefinition={id:'heavyThirteen',gameId:'heavyThirteen',name:'零点埋雷 / 逆序诱爆',clauseId:'heavyThirteen:clause-3',clue:'“零号没重量，可清盘的时候照样算一张。还有，最先过的人最后才落。”',operation:'在落石前登记计划，使用0点增厚旧石张数，或过牌让他人先触发超重；自己无罚且对手真实受罚才记破局。',cost:'不收匹斯；每轮登记一次，仍须消耗真实岩石与颜色筹码。'};
export const HEAVY_RULEBOOK:RulebookDefinition={gameId:'heavyThirteen',name:'沉重 13',kind:'main',clauses:HEAVY_RULES.map((text,i)=>({id:`heavyThirteen:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===2,...(i===2?{loopholeId:HEAVY_LOOPHOLE.id}:{})}))};
export const HEAVY_META:MainGameMetadata={id:'heavyThirteen',name:'沉重 13',title:'沉重 13',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:14,quickLook:HEAVY_QUICK_LOOK,rules:HEAVY_RULES,ruleSummary:'十四轮三色托盘，总重达到13清旧石按张数计罚；过牌者逆序后落，第7轮后手牌与色筹重置。',privileges:{HEAVY_PEEK:{limit:14,perRound:true,description:'提交前读取指定对手已封存岩石点数，每轮一次；过牌时明牌免费可查'}},proposalTemplates:[{id:'heavy_safe',type:'heavy_safe',label:'轻载互保',description:'约定轮次双方只提交0至2点轻石，限制超重风险。',scope:'NO_ATTACK',defaultRounds:3},{id:'heavy_delay',type:'heavy_delay',label:'逆序延后',description:'约定轮次双方都过牌一次，利用后落顺序争取避开爆盘。',scope:'NO_ATTACK',defaultRounds:3}]};
