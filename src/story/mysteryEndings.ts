import type {PotatoStoryScene} from './potatoStory';

/** A receipt has its own save/replay id even when it shares a plate with an older chapter. */
export const MYSTERY_NODES=['mystery_plated','mystery_inspector','mystery_exit','mystery_exit_ally'] as const;
export type MysteryNode=typeof MYSTERY_NODES[number];
export function isMysteryNode(id:unknown):id is MysteryNode {
  return MYSTERY_NODES.some(node=>node===id);
}
export function mysteryNode(ending:'A'|'B'|'C',sharedWith?:string):MysteryNode {
  return ending==='A'?'mystery_plated':ending==='B'?'mystery_inspector':sharedWith?'mystery_exit_ally':'mystery_exit';
}
export function dockReplay(nodes:readonly string[]):'mystery_exit_ally'|'mystery_exit'|undefined{
  return nodes.includes('mystery_exit_ally')?'mystery_exit_ally':nodes.includes('mystery_exit')?'mystery_exit':undefined;
}

type Receipt=Omit<PotatoStoryScene,'id'|'nodeId'>&{id:MysteryNode;nodeId:MysteryNode;notice:string};
const exit:Receipt={
  id:'mystery_exit',nodeId:'mystery_exit',title:'暗局 C · 毒芽滚出冷链',artId:'ending_dealer',
  notice:'Z-07 · SOL-12 阳性强制退仓。D08 出库许可永久留档。',
  lines:[
    {speaker:'broadcast',text:'Z-07 冷链卸货区。NO.09，芽眼复检。SOL-12 阳性强制退仓。'},
    {speaker:'narrator',text:'D08 卷帘门升起一掌高。门外那辆冷链车还没熄火，司机正低头签退货单。'},
    {speaker:'potato',text:'昨晚那撮湿泥还粘在芽尖上。我缩了缩肚子，顺着卸货坡滚出了冷链。'},
  ]
};

export const MYSTERY_FRAMES:readonly Receipt[]=[
  {
    id:'mystery_plated',nodeId:'mystery_plated',title:'暗局 A · 荣耀端盘',artId:'ending_michelin',
    notice:'Z-06 · 冠军回执已兑付。免粗烹，改送六号桌。',
    lines:[
      {speaker:'broadcast',text:'Z-06 主厨品鉴室。NO.09，冠军。按今日最高席价结算，免粗烹。'},
      {speaker:'narrator',text:'白手套捧着我穿过后厨。我在银勺里看清了领花上的小字。六号桌。'},
      {speaker:'chef',text:'这么贵的土豆，谁让你们切条的？整颗端上来。'},
      {speaker:'potato',text:'盘沿有一道缺口。照片墙上每一届冠军，脚边都有这道缺口。'},
    ]
  },
  {
    id:'mystery_inspector',nodeId:'mystery_inspector',title:'暗局 B · 规则共谋',artId:'prologue_coldroom',
    notice:'Z-02 · NO.09 转岗留任。永久质检员，负责新批次条码。',
    lines:[
      {speaker:'narrator',text:'我把证物塞进门缝，又在背面画了货架暗角的冷风口。老芽薯就睡在第二片扇叶下面。'},
      {speaker:'broadcast',text:'Z-02 特级食材筛选室。NO.09 注销参赛条码，永久留任质检员。'},
      {speaker:'narrator',text:'一早，风口外多了两颗新螺丝。门房递给我一卷贴纸和一只印泥盒。'},
      {speaker:'potato',text:'又有一颗土豆滚进来了。我把九号撕下来，替它贴正了。'},
    ]
  },
  exit,
  {
    ...exit,id:'mystery_exit_ally',nodeId:'mystery_exit_ally',
    notice:'Z-07 · SOL-12 阳性强制退仓。D08 出库许可永久留档，另附同逃回执。',
    lines:[...exit.lines,
      {speaker:'narrator',text:'身后又响了一声。昨晚分过那张条款的盟友也滚了出来，身上贴着我的退仓单副联。'},
      {speaker:'potato',text:'司机数了两遍，在「一件」旁边添了个「套」字。'},
    ]
  }
];

export function archivedMystery(nodes:readonly string[]|undefined){
  return MYSTERY_FRAMES.find(frame=>nodes?.includes(frame.nodeId));
}
