import type {DeathGameMetadata} from '../catalog';
export const SIEGE_RULES:readonly string[]=[
 '双方各4子，7×7棋盘。甲在1、9格，乙在41、49格各预置2子；余下4子按甲乙乙甲顺序落在空格，随后甲先行动。',
 '每手选己子沿正交路径走0、1或2步，2步可折转；不可穿墙、穿子或落在其他棋子格。随后必须在落点一条尚无墙的内部边筑墙；移动和筑墙一并落账，不可只移不筑。',
 '原地0步也合法，但当前格必须有可筑的内部边。允许留子封口、让出混合地块；这不是额外行动。原地筑墙真实扩大独占领地或赢得终场时记为原地封喉。',
 '墙永久阻断两格之间通路，外边界不另筑墙。每步后按连通分量核对领地：仅含己方棋子的整块计己方格数，同块多子不重复计，无子空区不归任何方。',
 '所有含子连通块均只含单一阵营，或任一方已无合法可筑墙步时立即终局。比较独占总格数，再比最大单块，再同则后手乙胜；最多96手按同一尺度裁决。',
 '己方正常回合可烧1枚匹斯爆破紧邻己方任一棋子的1堵已存在内墙，每人每局限一次；拆墙不代替移动筑墙，不能拆外界、空边或终局后重开领地。禁烧及不足时不扣费。',
 '棋盘、墙、公开落子和领地比分均可核对；对手的人物记忆与心理精确值不列入战场。难度只改变公开棋盘搜索，不额外改变走法、拆墙额度或平局顺序。',
];
export const SIEGE_META:DeathGameMetadata={id:'siegeBlockade',name:'围城封锁',title:'围城封锁',kind:'DEATH_MATCH',minPlayers:2,maxPlayers:2,maxRounds:96,rules:SIEGE_RULES,
 quickLook:{gameId:'siegeBlockade',name:'围城封锁',kind:'death',goal:'移动筑墙，隔出更多独占格。',steps:[{icon:'①',text:'甲乙乙甲补齐四子'},{icon:'②',text:'走零至两步再砌墙'},{icon:'③',text:'隔开后数独占地'}],example:{left:'甲20格',right:'乙18格',outcome:'甲胜；同格比最大块，再同后手胜，空区不算。'}},
 privileges:{SIEGE_BLAST:{limit:1,description:'己方回合爆破邻接己子的已筑内墙，每局一次'}}};
