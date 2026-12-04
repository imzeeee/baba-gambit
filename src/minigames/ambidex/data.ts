import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const AB_RULES=[
 '4至8人各以3BP入场，最多6轮。公开红、绿、蓝色门，每轮按固定种子与轮转顺位组成1对1隔离室；配对与所有手环BP公开，不使用隐含的双人队加权。',
 '每轮可作一次公开表态：承诺合作、保持沉默或警告背叛。表态不是强制投票；进入隔离室后各自秘密锁定合作或背叛，锁定后不可更改，也不向其他席公开当前暗选。',
 '双方合作各+2BP；一方背叛而另一方合作，背叛方+3BP、合作方−2BP；双方背叛各0BP。本轮所有色门同时揭晓结算，之后才统一检查出局与逃生。',
 '手环≤0BP者仅在本场退席，后续不再配对。存活人数为奇数时每轮一席轮空，轮空者不投票、不获得BP与诚信奖励，轮空顺位依存活编号轮转；只剩一席时直接结束。',
 '同轮有人达到≥9BP，9号逃生门开启，本场立即结束。达标者优先；多人达标按BP高低、历史诚信、入局编号排序。满6轮无人达标，存活者按BP、诚信、编号排名；退席者另按退席轮次晚者在前。',
 '诚信初始0：每次实际合作+1；公开承诺合作却投背叛−1；沉默或警告后背叛不加不减。6至8BP亮起陷阱警戒，因再背叛获利可抵9BP；对手仍可背叛封锁，警戒不泄露任何当前暗选。',
 '每轮锁票前可烧1枚匹斯扫描本轮配对者，给出高合作倾向、动摇摇摆或极高背叛风险，并指出其是否因你处于6至8BP而戒备。扫描是心理区间，不是确切投票；重复、轮空、禁烧、无币或已锁票均不扣费。',
 '条款未禁止卡在5BP时承诺合作以争取对手合作，再选择背叛。可先登记“5BP示弱诱合”，只有本轮自己实际得到+3BP才记真实获益；比双合多1BP，同时留下失信记忆与仇恨，且无法直接跨入9BP。',
] as const;
export const AB_QUICK:QuickLookCard={gameId:'ambidex',name:'AB 博弈',kind:'main',goal:'守住手环，先到九BP。',steps:[{icon:'①',text:'看色门配对并表态'},{icon:'②',text:'秘密按合作或背叛'},{icon:'③',text:'同轮揭晓，查生死线'}],example:{left:'你背叛，对方合作',right:'+3BP / −2BP',outcome:'双合各加二；双叛不加分。'}};
export const AB_LOOPHOLE:LoopholeDefinition={id:'ambidex',gameId:'ambidex',name:'5BP示弱诱合',clauseId:'ambidex:clause-8',clue:'“五分还没亮警戒灯。答应合作的人，也没被哪条规矩按住手。”',operation:'在5BP且未锁票时登记并承诺合作；若暗投背叛、配对者合作，实际多获1BP才留下记录。',cost:'不加发奖励、不改矩阵；被对手封锁则0BP，失信会累积仇恨与记忆。'};
export const AB_BOOK:RulebookDefinition={gameId:'ambidex',name:'AB 博弈',kind:'main',clauses:AB_RULES.map((text,i)=>({id:`ambidex:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===7,...(i===7?{loopholeId:'ambidex'}:{})}))};
export const AB_META:MainGameMetadata={id:'ambidex',name:'AB 博弈',title:'AB 博弈',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:6,privileges:{AB_SCAN:{limit:6,perRound:true,description:'本轮一次扫描配对者三档风险，不直接读取暗选'}},quickLook:AB_QUICK,rules:AB_RULES,ruleSummary:'3BP起步，六轮色门隔离投票；双合+2，单叛+3/−2，双叛0，≤0退席，≥9同轮开门。',proposalTemplates:[]};
