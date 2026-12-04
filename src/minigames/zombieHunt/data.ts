import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const ZOMBIE_RULES=[
 '4至8席，共8轮1v1。各7张四花色1至10数字牌；按人数用足量40张标准鞋洗混，卡有独立编号。4至5席随机1名、6至8席随机2名初始僵尸，真人也参与抽取；每人一张霰弹枪，两名随机人类另持疫苗。',
 '每轮公开匹配。真人只要生还且尚有对手就必出战，奇数席由其他NPC轮换轮空；只剩一席时保底空轮。各席同时封存出招，只有本人对决双方揭行动；其他密室只公示死亡与总存活，不公布阵营比例和手牌数。',
 '常规出招指定花色，并亮出该色全部数字牌，总点数大者夺走败者最高点一张，同点按卡编号；败者零牌即退场。总点相同不夺牌。僵尸卡可重复用，遇常规花色无条件胜并感染对手，双方数字牌不变；双僵尸卡和平平局。',
 '霰弹枪与疫苗各仅一张，使用即消耗；疫苗不能指定自己。冲突按本轮起始阵营同时判枪：射中僵尸立刻击杀，尸体牌弃置；射到人类为空枪，射者弃最高点一张。双空枪各弃一张，双中枪双方死亡，不复活。',
 '枪击后尚存活的双方再判疫苗：对僵尸目标强制治愈、收回僵尸卡，本轮阻止其传播；目标原为人类则浪费。涉及疫苗时不另做拼点或夺牌。没有枪击或疫苗阻断时，才判僵尸感染和花色拼点。',
 '8轮后揭全员最终阵营。存活多数阵营整体优先，阵营内比数字牌张数、总点数、公示座次。人数相同无多数，生还席直接比手牌；局内退场者排后、较晚退场者优先。局内死亡不提前改写赛季的全局存活状态。',
 '若所有幸存者全为僵尸，触发全员僵尸和平解，幸存者免受阵营清算，比手牌张数、感染贡献、公示座次；已经击杀者不复活。可自愿接招感染求和平，也可留枪反杀；真实感染后达成和平或真击杀才计条款获益。',
 '本人封招前每轮可烧1匹斯扫描当轮匹配对手，仅知此刻人类或僵尸；不知其手牌、疫苗、枪或出招。禁烧、无币、轮空、重复扫描均不收费。感染或治愈可令旧扫描失效，档案明确标注轮次；未涉及密室的身份仍封存。',
]as const;
export const ZOMBIE_QUICK:QuickLookCard={gameId:'zombieHunt',name:'僵尸狩猎',kind:'main',goal:'八轮后让己方成为多数。',steps:[{icon:'①',text:'匹配对手，秘密出招'},{icon:'②',text:'花色夺牌，僵尸感染'},{icon:'③',text:'枪杀或救他，终盘揭营'}],example:{left:'僵尸卡遇霰弹枪',right:'僵尸被击杀',outcome:'全员感染亦可和平；疫苗不能自救。'}};
export const ZOMBIE_LOOPHOLE:LoopholeDefinition={id:'zombieHunt',gameId:'zombieHunt',name:'接种和平／留枪反杀',clauseId:'zombieHunt:clause-7',clue:'“条款判的是最后谁还站着，没写人类必须一直是人类。枪也只剩这一发。”',operation:'登记后自愿接下感染并促成全员僵尸，或留住霰弹枪真击杀僵尸；只点按钮不记获益。',cost:'感染不可自行逆转；疫苗只能救对手，空枪要弃一张数字牌。'};
export const ZOMBIE_BOOK:RulebookDefinition={gameId:'zombieHunt',name:'僵尸狩猎',kind:'main',clauses:ZOMBIE_RULES.map((text,i)=>({id:`zombieHunt:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'zombieHunt'}:{})}))};
export const ZOMBIE_META:MainGameMetadata={id:'zombieHunt',name:'僵尸狩猎',title:'僵尸狩猎',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:8,privileges:{ZOMBIE_SCAN:{limit:8,perRound:true,description:'本人出招前，每轮一次扫描当前对手阵营'}},quickLook:ZOMBIE_QUICK,rules:ZOMBIE_RULES,ruleSummary:'八轮密室匹配，花色夺牌、僵尸感染，枪杀或疫苗救他；终局多数阵营与数字牌排名。',proposalTemplates:[]};
