export const PROLOGUE_QUOTE='“当一张账单大到你还不起的时候，牌桌就不再是娱乐，而是唯一被允许的出口。”';
export type StoryArtId='office'|'auditor'|'freeze'|'guarantee'|'envelope'|'invitation'|'coldroom'|'arrival'|'receipt'|'dawn'|'coin'|'mirror_off'|'ledger_export'|'zhou_record';
export interface StoryPanel {id:StoryArtId;page:1|2|3;label:string;narration?:string;dialogue?:string;warning?:string;portrait?:boolean;broadcast?:boolean}
export const PROLOGUE_PANELS:readonly StoryPanel[]=[
  {id:'office',page:1,label:'深夜，事务所工位',narration:'11 月 14 日 22:40，东区会计师事务所。你本该在今晚把“灰鲸保理”的异常平账报告交上去。'},
  {id:'auditor',page:1,label:'陈砚取出底稿和缺口金属币',dialogue:'“四笔烂账全指向同一个空壳账户……老周上个月查到这里，人就没了。”',portrait:true},
  {id:'freeze',page:1,label:'审计权限撤销，手机震动',warning:'审计权限已吊销 / 账户尾号 4912 已司法冻结',dialogue:'“……他们动作比我想的快。”'},
  {id:'guarantee',page:2,label:'封存工位，连带责任担保函',narration:'72 小时内，你的名字背上了两百四十万的违约担保。前合伙人失联，报警回执石沉大海。'},
  {id:'envelope',page:2,label:'出租屋门缝下，无署名信封'},
  {id:'invitation',page:2,label:'打印通知单与 NO.07 塑料牌',narration:'背面只有一行打印字：“封闭清算局。赢家全额代偿，输家抵债。明晚 23:00，东区三号冷库。”'},
  {id:'coldroom',page:3,label:'铁门合拢，七个背影',dialogue:'“07 号已到齐。交出通讯设备，第一日规则将在三分钟后公示。”',broadcast:true},
  {id:'arrival',page:3,label:'陈砚把 NO.07 扣在桌上',dialogue:'“行。先赢出去，再算老周那笔账。”',portrait:true},
];
export const EPILOGUE_PANELS:Readonly<Record<'NORMAL'|'TRUE'|'MIRROR_DEFEAT',readonly StoryPanel[]>>={
  NORMAL:[
    {id:'receipt',page:1,label:'清算回执',warning:'[ 标的 ¥2,400,000 连带担保已核销｜协议终结 ]',narration:'清算回执核验完毕。陈砚，编号 NO.07。'},
    {id:'dawn',page:2,label:'冷库后门，天亮',narration:'06:10，东区三号冷库后门。值班员核对编号，退还了通讯设备。'},
    {id:'coin',page:3,label:'口袋里的半枚缺口金属币',dialogue:'“担保函核销了。老周的底稿还没找到。”',portrait:true},
  ],
  TRUE:[
    {id:'mirror_off',page:1,label:'镜像观测单元宕机',warning:'OBSERVATION UNIT // MIRROR — OFFLINE',narration:'观测单元停止应答。清算所不再接收新的参赛指令。'},
    {id:'ledger_export',page:2,label:'底账导出，失踪记录恢复',warning:'黑箱底账：导出完成 / 前 07 号：老周',narration:'老周的失踪记录重新出现在底账中。担保链、空壳账户和签发人，全部留有原始凭证。'},
    {id:'zhou_record',page:3,label:'东区天明，陈砚带走底账',dialogue:'“账带出去了。现在，找人。”',portrait:true},
  ],
  MIRROR_DEFEAT:[
    {id:'receipt',page:1,label:'债务核销回执',warning:'[ 标的 ¥2,400,000 连带担保已核销｜协议终结 ]',narration:'常规冠军记录仍然有效。额外查账申请被驳回。'},
    {id:'mirror_off',page:2,label:'观测室重新封闭',narration:'观测单元恢复了运行。底账没有导出，老周的记录仍处于封存状态。'},
    {id:'coin',page:3,label:'缺口金属币留在口袋里',dialogue:'“缺的那半枚，总有人见过。”',portrait:true},
  ],
};
/** Relative paths can be filled later. Failed images always fall back to the authored SVG. */
export const STORY_ART_PATHS:Partial<Record<StoryArtId,string>>={};
export const PROTAGONIST={name:'黄皮土豆',number:'NO.09',profession:'入库品相待核验',debt:2400000,objective:'从破塑料袋滚进冷库，争取免烹金牌与重返泥土的资格。'} as const;
