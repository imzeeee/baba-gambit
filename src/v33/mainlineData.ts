export type MainlineMode='grand_5d'|'compact_3d';
export type MainlineArtId='coin'|'auditor'|'guarantee'|'mirror_off'|'invitation';
export interface MainlineLine {speaker:string;text:string}
export interface MainlineDefinition {id:string;mode:MainlineMode;day:number;title:string;location:string;artId:MainlineArtId;lines:readonly MainlineLine[]}

/** Authored case records. A witness token is resolved from the surviving public roster. */
export const MAINLINE_DEFINITIONS:readonly MainlineDefinition[]=[
  {id:'grand-d1-coin',mode:'grand_5d',day:1,title:'同一处缺口',location:'三号冷库 · 夜间监控室',artId:'coin',lines:[
    {speaker:'旁白',text:'23:40，陈砚把结算托盘移到台灯下，取出老周寄来的半枚金属币。'},
    {speaker:'陈砚',text:'内缘三道短槽，最右一道缺口。和这批匹斯是同一副模具。'},
    {speaker:'旁白',text:'翻到背面，半截铜线从缺口延伸到币沿；其他匹斯上也有方向不同的断线。'},
    {speaker:'陈砚',text:'先留拓印。四种暗纹放进鉴赏盘，逐枚旋转比对，线头应该能接成一条检修线路。'},
  ]},
  {id:'grand-d2-witness',mode:'grand_5d',day:2,title:'上一届 07 号',location:'三号冷库 · 赛前走廊',artId:'auditor',lines:[
    {speaker:'旁白',text:'第二天，规则公示前。陈砚在走廊把半枚金属币夹回审计底稿。'},
    {speaker:'$witness',text:'那是老周的东西？上一届07号，拿着账册进来的。'},
    {speaker:'$witness',text:'最后一天，他的核销额度已经足够。值班簿上却没有他的出库时间。'},
    {speaker:'陈砚',text:'我只核对一项：清算签字的人是谁。你见过的编号，给我写下来。'},
  ]},
  {id:'grand-d3-guarantee',mode:'grand_5d',day:3,title:'240 万的签发顺序',location:'三号冷库 · 中盘结算台',artId:'guarantee',lines:[
    {speaker:'旁白',text:'第三天，一轮结算结束。广播短断，回执机多吐出半张《担保标的转入单》。'},
    {speaker:'陈砚',text:'灰鲸保理，尾号4912。转入时间在我签担保函之前，金额240万元，一分不差。'},
    {speaker:'旁白',text:'附件写着：四笔坏账并入同一空壳账户；经手待筛选食材NO.09列为连带责任人，移交三号冷库。'},
    {speaker:'陈砚',text:'不是追偿，是先填人名再补担保。老周查到的也是这一笔。把回执留好。'},
  ]},
  {id:'grand-d4-mirror',mode:'grand_5d',day:4,title:'没有注销的样本',location:'三号冷库 · 夜间检修终端',artId:'mirror_off',lines:[
    {speaker:'旁白',text:'第四夜，终端检修摘要与广播结算单使用同一个档案索引：GW-07。'},
    {speaker:'陈砚',text:'老周没有出库记录，后面却多了几千次下注、弃牌和违约采样。'},
    {speaker:'旁白',text:'协议将历届落败者的绝境决策并入“镜像观测单元”；临场反制用于压住下一届的出线名额。'},
    {speaker:'陈砚',text:'监控留的不只是录像。四份加密备忘录能核对采样源，先把原始底账读全。'},
  ]},
  {id:'grand-d5-final',mode:'grand_5d',day:5,title:'两份清算结果',location:'三号冷库 · 决赛公示台',artId:'invitation',lines:[
    {speaker:'旁白',text:'第五天，决赛签送到桌边。冠军核销标的：240万元；生效时间：最后一局结算。'},
    {speaker:'陈砚',text:'照这张回执办，天亮能离场。灰鲸保理的底账还会留在里面。'},
    {speaker:'旁白',text:'老周的四份底账与闭合暗纹密钥需在决赛前同时核验；冠军结算时，检修后门才接受终端接管。'},
    {speaker:'陈砚',text:'证据齐了就接管，没齐先把核销单拿到。最后这局按牌桌规矩赢。'},
  ]},
  {id:'compact-d1-coin',mode:'compact_3d',day:1,title:'缺口与检修线',location:'三号冷库 · 第一夜',artId:'coin',lines:[
    {speaker:'旁白',text:'第一夜，陈砚把匹斯托盘移到台灯下，与老周寄来的半枚金属币并排。'},
    {speaker:'陈砚',text:'内缘缺口完全相同，背面都压着断开的铜线。是同一批检修币。'},
    {speaker:'旁白',text:'四种暗纹方向不同，拓印留下后可以反复比对，不必保留每枚原币。'},
    {speaker:'陈砚',text:'翻面，放进鉴赏盘，再旋转对位。老周给我的不是付款凭证，是检修线路的一半。'},
  ]},
  {id:'compact-d2-guarantee',mode:'compact_3d',day:2,title:'07 号的出库空栏',location:'三号冷库 · 第二天规则公示前',artId:'guarantee',lines:[
    {speaker:'$witness',text:'上一届07号是老周。最终日账面够格清算，值班簿的出库栏却一直空着。'},
    {speaker:'旁白',text:'陈砚从公示台的废回执里找到转入单：灰鲸保理，尾号4912，标的240万元。'},
    {speaker:'陈砚',text:'签发早于担保函。四笔空壳坏账先写了我的名字，再把我送进冷库。'},
    {speaker:'$witness',text:'回执别交回去。老周上次也是来找签发人的，后来连审计权限都被撤了。'},
  ]},
  {id:'compact-d3-final',mode:'compact_3d',day:3,title:'决赛前核验',location:'三号冷库 · 第三天决赛公示台',artId:'mirror_off',lines:[
    {speaker:'旁白',text:'第三天，检修摘要显示：老周与历届落败者的绝境决策已并入“镜像观测单元”，用于反制下一届参赛者。'},
    {speaker:'陈砚',text:'核销单只清240万元，采样和灰鲸保理的底账不会随我离场。'},
    {speaker:'旁白',text:'决赛前备齐四份老周备忘录与闭合暗纹密钥，冠军结算时可接管终端；缺一项，仍按常规协议核销离场。'},
    {speaker:'陈砚',text:'先核对证据，再打最后一局。能接管就把原账导出，不能就留住这枚币。'},
  ]},
];

export const mainlineDefinition=(id:string)=>MAINLINE_DEFINITIONS.find(node=>node.id===id);
export const mainlineForMode=(mode:MainlineMode)=>MAINLINE_DEFINITIONS.filter(node=>node.mode===mode);

/** External art remains optional and relative to a repository-hosted build. */
export const MAINLINE_ART_PATHS:Partial<Record<MainlineArtId,string>>={};
