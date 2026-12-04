import type {MainGameMetadata} from '../catalog';
import type {QuickLookCard} from '../../v31/quicklookData';
import type {RulebookDefinition,LoopholeDefinition} from '../../v3/intrigue/rulebookData';
export const FARM_RULES=[
 '4至8人，每人严格参加6间三人屋，全场共2N间屋。6人每轮两间互不重叠；其他人数采用轮转与补局。玩家只操作自己的6间，纯NPC补局随结算完成，总分与参战次数公开，其他屋牌面不公开。',
 '各持兔、猴、松鼠、狐狸各一张，打出即耗掉；每人自己的第4间打完后立即恢复四张，随后再打两间。补牌按个人参战次数，不按全场轮次；交换仍保持四张总量，允许同类重复。',
 '三张不同小动物，各加2分；两张相同小动物加一张异种，同牌两席各3分、异牌1分；三张完全相同（含三狐）全屋0分。',
 '单狐加两小动物，狐狸独吞5分、其他0；双狐加单动物，双狐0分、唯一小动物反杀5分。五态互斥，纯整数计分，六间后按累计分排名，同分按公开号。',
 '每间准备时可向同屋一席提出一次互保表态，或一换一指定种类换牌。对方可拒绝或表面答应后暗中出狐；换牌仅在对方实际持有且接受时同时完成，不公开其余手牌。窥探后不能再协商，以免改动已核读的信号。',
 '互保承诺不强制限制出牌；承诺后出狐造成失约会提高对方记仇并留下具体回合记忆。条款允许预判双狐、以单动物取5分；登记后真实命中双狐反杀才记破局。普通换牌本身不算互保承诺。',
 '每间封牌前烧1枚匹斯，可探同屋一名对手已封意向是否为狐狸，只回狐狸／小动物，不公开动物种或剩余手牌。每间一次；重复、禁烧或无币不扣费。',
 '本屋三张结算牌向玩家公开，并列出积分与矩阵条款；背景补局只公布完成间数与最新积分。未亮牌屋、剩余手牌、其他对手当前封存意向继续封存，刷新不重抽。',
] as const;
export const FARM_QUICK:QuickLookCard={gameId:'farmBattle',name:'决战农场',kind:'main',goal:'六间三人屋，争累计高分。',steps:[{icon:'①',text:'观察同屋，协商换牌'},{icon:'②',text:'四牌择一，秘密出牌'},{icon:'③',text:'五态计分，第四间补牌'}],example:{left:'双狐＋兔',right:'0／0／5分',outcome:'狐狸互咬，兔独吞五分；各打六间。'}};
export const FARM_LOOPHOLE:LoopholeDefinition={id:'farmBattle',gameId:'farmBattle',name:'双狐互咬 / 单动物反杀',clauseId:'farmBattle:clause-6',clue:'“两个人都想拿那五分时，把狐狸留在口袋里。”',operation:'封牌前登记，预判同屋双狐，打出小动物并真实独得5分。',cost:'不改牌、不免失约后果；读错时仍按五态矩阵结算。'};
export const FARM_BOOK:RulebookDefinition={gameId:'farmBattle',name:'决战农场',kind:'main',clauses:FARM_RULES.map((text,i)=>({id:`farmBattle:clause-${i+1}`,code:`条款 ${String(i+1).padStart(2,'0')}`,text,isLoopholeClause:i===5,...(i===5?{loopholeId:'farmBattle'}:{})}))};
export const FARM_META:MainGameMetadata={id:'farmBattle',name:'决战农场',title:'决战农场',kind:'MAIN_MATCH',minPlayers:4,maxPlayers:8,initialTempChips:0,maxWinners:1,reward:'PODIUM',breachScope:'NO_ATTACK',maxRounds:6,privileges:{FARM_FOX:{limit:6,perRound:true,description:'本间一次，私读同屋一席是否准备出狐狸'}},quickLook:FARM_QUICK,rules:FARM_RULES,ruleSummary:'六间三人屋，五态整数矩阵；个人第四间补牌，双狐互咬反给单动物5分。',proposalTemplates:[]};


