import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const LIAR_RULES=[
 '4至6人共享20张：K、Q、A各6张与2张Joker。4人各5张、5人各4张、6人各3张；余牌封存。每小局随机公示主牌，主牌中恰有1张暗标恶魔，仅持有者看见标识。',
 '轮流背扣1至3张并宣称全为主牌，或质疑上一家。Joker视为真主牌，恶魔牌只能单张打出。空手席暂时跳过；只剩一席持牌时必须质疑上一堆，不得继续出牌。',
 '质疑只核验上一家最后打出的一堆。含假则出牌者扣枪，全真则质疑者扣枪；未被质疑的旧堆与其他手牌不公开。核验后公布当前牌堆，不公开未来发牌。',
 '单张恶魔被质疑：出牌者免枪，场上其余仍持有手牌的存活席同时各扣一枪，空手者免枪。条款未禁止故意以单张恶魔诱人质疑；仅真实造成他席退席且自己免枪时记破局。',
 '每席独立6弹巢，初始1实5空，实弹位置按种子固定且保密。空枪不重装，存活条件下死率依次1/6、1/5、1/4、1/3、1/2、100%；中弹本场退席，不直接改变赛季全局存活名单。',
 '每次核验后进入下一小局：牌堆重新洗发，保留各席已扣枪数。仅余一席时结束主赛；其余按退席时间晚者、核验得分高者及公开编号排序，仍由赛季按排名进行后续提名。',
 '每小局一次烧1枚匹斯，仅在本人可质疑的窗口核验当前上一堆是否含至少一张假牌，只返回全真/含假，不揭具体张数、点数或恶魔身份。换过牌堆后旧读数失效；无币、重复、禁烧不扣费。',
 '质疑方抓假或出牌方以真牌/恶魔成功反制，获1核验分。得分仅供同轮退席排序，不铸造匹斯；本场惩罚不是额外赛季淘汰。所有弹巢、发牌与回合均随存档保存，刷新不重抽。',
] as const;
export const LIAR_QUICK:QuickLookCard={gameId:'liarsDeck',name:'骗子牌',kind:'main',goal:'辨真假，活到最后一席。',steps:[{icon:'①',text:'认主牌，封一至三张'},{icon:'②',text:'接牌或质疑上一家'},{icon:'③',text:'核真假，扣枪再发'}],example:{left:'主牌K：Q为假',right:'单张恶魔K',outcome:'假牌罚作者；恶魔令持牌对手扣枪。'}};
export const LIAR_LOOPHOLE:LoopholeDefinition={id:'liarsDeck',gameId:'liarsDeck',name:'单张恶魔钓鱼',clauseId:'liarsDeck:clause-4',clue:'“一张也能算主牌。可那张缺口不同的，谁喊核验谁就得让全桌跟着扣枪。”',operation:'持恶魔时先登记，再单张封存；被质疑后自己免枪，且其他持牌者真实中弹退席才计成功。',cost:'不加分、不修改弹巢，只利用公开核验条款。'};
export const LIAR_BOOK:RulebookDefinition={gameId:'liarsDeck',name:'骗子牌',kind:'main',clauses:LIAR_RULES.map((text,i)=>({id:`liarsDeck:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===3,...(i===3?{loopholeId:'liarsDeck'}:{})}))};
export const LIAR_META:MainGameMetadata={id:'liarsDeck',name:'骗子牌',title:'骗子牌',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:6,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:36,privileges:{LIAR_CHECK:{limit:36,perRound:true,description:'本小局一次，私验上一堆是否含假'}},quickLook:LIAR_QUICK,rules:LIAR_RULES,ruleSummary:'20张真假牌与六孔弹巢；每次质疑后重发，恶魔单出反制其余持牌者，存活至最后。',proposalTemplates:[]};
