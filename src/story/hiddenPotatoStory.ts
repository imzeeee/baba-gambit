import type {PotatoStoryScene} from './potatoStory';

/** Five opt-in epilogue scenes. Archive clues must never render this authored text while locked. */
export const HIDDEN_POTATO_STORY_SCENES:readonly PotatoStoryScene[]=[
  {id:'ending_uprising_riot',nodeId:'hidden_uprising',title:'尾声 · 后厨反水',artId:'ending_uprising_riot',lines:[
    {speaker:'narrator',text:'机械臂刚把我托出冷库，身后那扇厚铁门突然被撞得轰隆作响——一路上没被我背刺、还被我拉过一把的那帮家伙，竟然全从后厨备菜车里翻身跳了出来。'},
    {speaker:'ingredients',text:'想把咱们腌出恐惧风味？今天先请主厨尝尝大蒜熏眼加洋葱催泪套餐！'},
  ]},
  {id:'ending_uprising_escape',nodeId:'hidden_uprising',title:'尾声 · 冷链大逃亡',artId:'ending_uprising_escape',lines:[
    {speaker:'narrator',text:'疯子主厨被榴莲刺扎得抱头鼠窜，油锅连同米其林菜单一起翻进了洗碗池。我们顺着斜坡骨碌碌滚上了停在门口的冷链货车。'},
    {speaker:'potato',text:'原来活下去不一定要把所有人都熬死——至少今晚，整个冷库都没人变成配菜。'},
    {speaker:'title',text:'Uprising Complete.'},
  ]},
  {id:'ending_root_rejected',nodeId:'hidden_forgotten_root',title:'尾声 · 落选的泥疙瘩',artId:'ending_root_rejected',lines:[
    {speaker:'chef',text:'奇怪……你明明活到了最后，怎么连一点焦躁、怨恨和绝望的滋味都没有？平淡得像块刚从菜篮子滚出来的普通泥巴！退货，根本配不上我的菜单！'},
    {speaker:'potato',text:'太好了。装了一整季平平无奇的土疙瘩，总算骗过了这个只爱折磨食材的疯子。'},
  ]},
  {id:'ending_root_sprout',nodeId:'hidden_forgotten_root',title:'尾声 · 橱柜暗角的新芽',artId:'ending_root_sprout',lines:[
    {speaker:'narrator',text:'我顺着不锈钢桌腿骨碌碌滚进后厨最偏僻的木橱柜底下。这里没有刺眼的白灯，也没有嗡嗡作响的榨汁机，只有墙缝里漏进来的一小撮潮湿泥土。'},
    {speaker:'potato',text:'兜了一大圈，总算实现滚出塑料袋之前的那个梦想了——找个安静角落，好好睡一觉，悄悄发个芽。'},
    {speaker:'title',text:'Sweet Dreams, NO.09.'},
  ]},
  {id:'ending_speedrun_fries',nodeId:'hidden_speedrun_fries',title:'尾声 · 零压力金奖薯条',artId:'ending_speedrun_fries',lines:[
    {speaker:'broadcast',text:'编号 09 首轮淘汰，刷新冷库最快出局纪录。立即送往炸薯条流水线。'},
    {speaker:'chef',text:'天哪！零焦虑、零猜忌、零发芽，纯天然原生态淀粉的极致清甜！这才是百年难遇的完美黄金薯条！'},
    {speaker:'potato',text:'……早知道第一轮光速躺平就能拿三星好评，冷库里那帮卷王还在勾心斗角图什么呢？'},
    {speaker:'title',text:'Crispy Ending.'},
  ]},
];
