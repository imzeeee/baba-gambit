import type {LoopholeDefinition} from '../v3/intrigue/rulebookData';
export const M4_LOOPHOLES:readonly LoopholeDefinition[]=[
 {id:'sniperPoker',gameId:'sniperPoker',name:'反直觉诱狙',clauseId:'sniperPoker:clause-5',clue:'“准星认的是牌型和主点数。桌上喊得最大的，未必真拿着最大的。”',operation:'下注前声明诱狙，仍按实际最佳牌型结算；让对手误狙而自己未中且赢池才记成功。',cost:'宣言不是验真，对手可以识破；自己的最佳牌型也会被自己的准星命中。'},
 {id:'siegeBlockade',gameId:'siegeBlockade',name:'原地封喉',clauseId:'siegeBlockade:clause-3',clue:'“移动零格也算一步。脚不用动，墙可以把最后一道口子封上。”',operation:'选择当前己子格作为零步落点，依法筑墙增加独占地或锁定胜局；只落标记不算获益。',cost:'仍占完整回合，必须有合法内部墙边；不能跳过筑墙。'},
 {id:'unknownLaw',gameId:'unknownLaw',name:'借刀放逐',clauseId:'unknownLaw:clause-4',clue:'“被推走的人不翻面，可格子的颜色仍然算数。白格不是只有自己走进去才危险。”',operation:'声明借刀放逐计划后依法推动对手，实际使对方落白格触发已生效放逐才点亮。',cost:'法则可能尚未生效或已被对手反推，失败不改普通移动与终局判定。'},
];
