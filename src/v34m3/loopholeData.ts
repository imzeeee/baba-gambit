import type {LoopholeDefinition} from '../v3/intrigue/rulebookData';
export const M3_LOOPHOLES:readonly LoopholeDefinition[]=[
  {id:'auditLedger',gameId:'auditLedger',name:'交叉对账',clauseId:'auditLedger:clause-3',clue:'“证词写的是同一条流水，两个人却报了相反的核验结果。把两张纸放一块，他们就不能都算没说过。”',operation:'用两次质询取得同条款的相反证词，在中央核验单公开标疑；自己押对且结算确认有伪证才得1分额外核查奖。',cost:'占用正常质询次数；每轮一次，空怀疑、标条款和未押对不加分。'},
  {id:'smuggling',gameId:'smuggling',name:'箱底密约',clauseId:'smuggling:clause-4',clue:'“阵营归阵营，条款只写了箱子怎么过。谁替谁留一道门，账上可没替你禁止。”',operation:'队友走私、自己旁观时，在中央暗线交易卡出售合法获得的区间，换返利或未来放行。只有实际兑现并获益才登记。',cost:'交易可被拒绝或背约；曝光后队友恐慌与仇恨上升。返利必须来自现有安全款。'},
];
