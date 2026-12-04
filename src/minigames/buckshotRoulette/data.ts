import type {DeathGameMetadata} from '../catalog';
export const BUCKSHOT_RULES:readonly string[]=[
 '双方进行三局两胜，每局各4格电量。每次装填2–8发，实弹与空包各至少1发；装填前公开两类数量，按固定种子洗匀。每次装填各补2–4件随机道具，桌面上限8件；局间清空库存并恢复4电。',
 '当前执枪者可先依次使用任意件合法道具，再朝自己或对手开枪。实弹基础伤害1，空包不扣电；自射空包后继续执枪，其余开枪交接。击穿0电立即赢局；下一局由上局胜者先执枪。',
 '放大镜私看下一发；手锯令下一发实弹伤害2（自射也受影响，空包与退壳会清除）；手铐跳过对手下一次交接，不能叠加，须让对手实际行动后才能再铐；啤酒退掉当前一发并公开属性，不交接。',
 '香烟恢复1电，上限4，决胜局仍有效；逆转器秘密改变下一发极性，不公开改变前后属性，旧观察失效。红蓝数是公布装填量减已揭消耗的账面余弹，出现逆转后标记未校准，不借数值变化暴露下一发。',
 '一次性手机私密预告当前之后随机第N发（N≥2）的属性，余弹少于2时不可用；肾上腺素窃取对手一件非肾上腺素道具并立即执行，若效果当前非法则不消耗；过期药独立50%恢复最多2电、50%损失1电，归零同样判负。',
 '每个膛位最多一次烧1匹斯，读取当前下一发；禁烧、非己方行动、余额不足或已读不收费。仅展示本人有权获得的放大镜、手机和匹斯收据；对手私密观察与后续弹序不进入战报。',
 '每次开枪与道具动作均生成回执；确认后继续，回执确认不重复用道具。每小局最多96枪，若仍未断电按剩余电量、开局明示优先编号裁定；该安全界线不影响正常断电胜负。比赛不兑换电量或局内道具为匹斯。',
];
export const BUCKSHOT_META:DeathGameMetadata={id:'buckshotRoulette',name:'恶魔轮盘',title:'恶魔轮盘',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:3,rules:BUCKSHOT_RULES,
 quickLook:{gameId:'buckshotRoulette',name:'恶魔轮盘',kind:'death',goal:'算准实空概率，先赢两局电量对决。',steps:[{icon:'①',text:'看红蓝数用道具'},{icon:'②',text:'朝自己或对手开枪'},{icon:'③',text:'断电赢局，先取两胜'}],example:{left:'自射空包',right:'继续执枪',outcome:'实弹扣1电，手锯变2；窥探只给本人。'}},
 privileges:{BR_PEEK:{limit:288,description:'每膛位一次，私读下一发实空'}}};
export const quickLook=BUCKSHOT_META.quickLook!;
export const rulebook={gameId:'buckshotRoulette',name:'恶魔轮盘',kind:'death' as const,clauses:BUCKSHOT_RULES.map((text,index)=>({id:`buckshotRoulette:clause-${index+1}`,code:`条款 ${String(index+1).padStart(2,'0')}`,text,isLoopholeClause:false}))};
