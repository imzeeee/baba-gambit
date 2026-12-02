import type {LoopholeDefinition} from '../v3/intrigue/rulebookData';
/** Authored text only; importing this catalogue never imports a game engine. */
export const M2_LOOPHOLES:readonly LoopholeDefinition[]=[
  {id:'uniqueMinimum',gameId:'uniqueMinimum',name:'定向护航',clauseId:'uniqueMinimum:clause-3',
    clue:'“一号撞掉就作废。要是两个人约好撞一号，剩下那张高的反倒能拿分。”',
    operation:'候选牌公开后，与信任至少35且亮出1号的盟友约定锁1。自己选较高唯一数，只有低位真的撞号且自己正常赢分，才记成功。',cost:'不增牌、不改分；每轮一次，承诺和最终锁牌仍受正式规则核对。'},
  {id:'lifetimeAuction',gameId:'lifetimeAuction',name:'零秒钓鱼',clauseId:'lifetimeAuction:clause-3',
    clue:'“他说这轮不出时间，条款又没说喊过零秒就得交零秒。你敢不敢真跟着收手？”',
    operation:'封标前公开声称零秒，引导观望；最终仍可独立提交。只有以1–10秒正常夺得胜点才记成功；冷静对手可能识破。',cost:'没有额外奖励或退款；实际投入照付，不能借发言读取他人的暗标或剩余秒数。'},
];
