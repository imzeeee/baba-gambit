import type {DeathGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const THREE_RULES=[
 '半径3六角三角点阵共37点，六邻接、三条直线主轴最长7格。双方各25子，每点最高3层；底层到顶层归属均公开，开局公示先手与终裁优先席。',
 '开局按先手1、后手2、先手2、后手1落满6子，须落空点，禁中央(0,0)，禁与己方已有棋子六邻接。开局消耗各3子；此后由先手进入常规回合。',
 '每手放一枚余子到任意空点，或移动己方暴露顶子。仅总高1/2层的顶子可移往相邻已占1/2层，且目标原高度不得低于来源高度，落后为目标高度+1；不可移三层顶子、不可落空点或降层。',
 '每步后立即检查：三主轴同色顶子连续5点且五点总高相同；或己顶三层塔达到5座；或3座己顶三层塔两两相邻成单位三角。三种任一即胜；同手双方同时成线时行动方先判。',
 '若下一方无合法步则自动略过，双方都无步或全局80步（含开局六子）终裁，依次比己顶三层塔数、己顶两层数、同层最长连；全同按开局公示种子优先席。',
 '常规回合行动前每手一次烧1匹斯开启立体雷达，标出对方连续1至2步可完成同层五连或三塔三角的致胜落点与关键顶子，假设中间不防守。只推演公开棋盘，不揭心理数值；重复、无币、禁烧或错窗口不收费。',
 '允许用平面同层线牵制后转向三塔。登记后真实形成五连与三角两类致胜落点，或以三塔联结获胜才记平塔双将破局；登记本身不改变任何落子。',
 '每次落子与叠塔保留公开战报、当前塔数和层高。雷达取得记录仅本人可查；其他席仍可凭公开盘面独立推演。刷新保留初始先手、原棋盘与已付凭据。',
]as const;
export const THREE_QUICK:QuickLookCard={gameId:'threeStoryOmok',name:'三层五子棋',kind:'death',goal:'同层连五，或用三层高塔决胜。',steps:[{icon:'①',text:'开局禁中禁邻落六子'},{icon:'②',text:'放新子或邻点向上叠'},{icon:'③',text:'五连、五塔或三角即胜'}],example:{left:'三座己顶3层塔',right:'彼此两两相邻',outcome:'三角联结，立即获胜。'}};
export const THREE_LOOPHOLE:LoopholeDefinition={id:'threeStoryOmok',gameId:'threeStoryOmok',name:'平塔双将',clauseId:'threeStoryOmok:clause-7',clue:'“别只盯那一排。旁边三座塔少一个顶子，就能换条胜线。”',operation:'登记后真实制造同层五连与三角两类致胜落点，或直接以三塔联结获胜。',cost:'叠塔只能向上或同级，三层顶子不能再动，佯攻不保证可撤回。'};
export const THREE_BOOK:RulebookDefinition={gameId:'threeStoryOmok',name:'三层五子棋',kind:'death',clauses:THREE_RULES.map((text,i)=>({id:`threeStoryOmok:clause-${i+1}`,code:`条款 ${i+1}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'threeStoryOmok'}:{})}))};
export const THREE_META:DeathGameMetadata={id:'threeStoryOmok',name:'三层五子棋',title:'三层五子棋',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:80,rules:THREE_RULES,quickLook:THREE_QUICK,privileges:{THREE_RADAR:{limit:80,description:'本回合行动前一次，公开盘面立体威胁雷达'}}};
