import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const POINT_RULES=[
 '4至8人按抽签1至N位顺时针，N格弹巢，4/5人装1实、6/7人2实、8人3实，其余为空。每席16点私有行动点，1号先行，零点跳过；装填后不重转弹序。',
 '公开检查耗1点，选环上相邻两格，向全场公布总实弹数0/1/2；私查耗2点，仅本人知位置与总数。首尾格相邻。检查不揭单格，不读任何其他私查。',
 '耗3点转枪口顺时针一席，耗4点转两席。弹巢不重洗。终局从枪口正对座位开始依次顺时针，每人一枪，弹巢从公开编号1格起逐格击发；转的是目标座位，不是弹序。',
 '每次秘密投入1至3点至公共篡改槽，个人出资不播报。凑到或跨过6点者私换任意相邻两格，溢额作废，槽清零；同值也可交换。交换后全部旧检查标过期，其他席不知交换位置。',
 '全场floor(N/2)席点数耗尽即终止行动；若恰触发篡改先完成已付费互换，再开枪。全员各射一次，不可避枪。未中弹组全部先于中弹组；组内余点多者先，再按抽签座位。只公开最终顺位，不公开他席余点。',
 '本人行动前可烧1匹斯查一名对手当时精确余点；同一行动窗口最多一次。读数标明取得步数，其他行动后不会自动更新。无币、禁烧、重查同窗口或错回合不收费。',
 '条款允许卡4至5点抢凑第6点，秘密互换实空格影响目标。本人登记后实际完成实空互换，终局自己生还且其他席中弹才记录暗换嫁祸；只登记、不换或换同值不记收益。',
 '每步给公开回执与顶条；私查只给本人读数，换位只报发生过。终局逐枪公布空实结果。剩余行动点、他人私查与秘密换位始终不公开，刷新保持全部弹序与已付凭据。',
] as const;
export const POINT_QUICK:QuickLookCard={gameId:'pointRoulette',name:'点数俄罗斯轮盘',kind:'main',goal:'隐点查弹转枪，避开终局实弹。',steps:[{icon:'①',text:'检查两格或转向邻席'},{icon:'②',text:'凑六点秘密交换弹巢'},{icon:'③',text:'半数耗尽，全桌各一枪'}],example:{left:'6席：2实4空',right:'你余4点',outcome:'三席归零开枪；生还者先排名。'}};
export const POINT_LOOPHOLE:LoopholeDefinition={id:'pointRoulette',gameId:'pointRoulette',name:'卡点暗换嫁祸',clauseId:'pointRoulette:clause-7',clue:'“槽里五点了。谁添最后一点，谁碰那两格。”',operation:'公共槽4或5点时登记，抢第6点并交换不同弹性两格；终局自己生还、他席中弹才算获益。',cost:'照付行动点，不改实弹总数，不公开交换位置。'};
export const POINT_BOOK:RulebookDefinition={gameId:'pointRoulette',name:'点数俄罗斯轮盘',kind:'main',clauses:POINT_RULES.map((text,i)=>({id:`pointRoulette:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===6,...(i===6?{loopholeId:'pointRoulette'}:{})}))};
export const POINT_META:MainGameMetadata={id:'pointRoulette',name:'点数俄罗斯轮盘',title:'点数俄罗斯轮盘',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:300,privileges:{POINT_CREDIT:{limit:128,perRound:true,description:'本人行动前一次，只查目标当时余点'}},quickLook:POINT_QUICK,rules:POINT_RULES,ruleSummary:'每席16隐点，检查相邻弹巢、转枪或凑六暗换；半数耗尽后全桌各射一枪。',proposalTemplates:[]};

