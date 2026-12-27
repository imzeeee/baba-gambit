import {getFoodPreset} from '../story/foodRoster';

/** Both halves follow one seat. The archive may replay a different cast from today's roster. */
const exchanges:Record<string,readonly [share:string,ditch:string]>={
  'lin-mo':['弄脏我的雪花纹……算了，总比配红酒端上去强！','别看我，回菜市场洗洗还是顶级的！'],
  'lu-xiao':['（摘下单片眼镜）行吧，本来就是从土里刨出来的。','泥里闻着，倒比冷库那股消毒水舒服。'],
  'su-wan':['抹就抹，要是沾不牢，明天我再哭两滴帮你和泥。','这次真不是装哭，雨灌进皮缝里啦！'],
  'chen-yu':['谁怕脏！往脸上糊厚点，熏死那帮装模作样的！','爽！比在里面看那帮阴比脸色痛快多了！'],
  'xia-zhi':['9 号你放心，我多抹两把，保证比你看着还像坏的。','外头真宽敞啊，就是这泥巴有点凉根。'],
  'zhou-mingyuan':['活了这么大岁数，头一回靠装烂货逃命，倒也新鲜。','姜还是老的辣，抹了泥照样滚得动！'],
  'gu-an':['轻、轻点抹！我壳薄，千万别给我糊裂了……','没碎！我滚下台阶居然一颗缝都没裂！'],
  'frost-saury':['沾泥可使入厨估值归零，可行。给我抹满背鳍。','算了五天期望，不如在泥坑里打个滚。'],
  'red-lobster':['大钳子全沾泥多掉价……等等，后厨烧水了？快给我多糊点！','咳咳，今天这事谁也不准往海鲜区传！'],
  'bitter-melon':['早就想把那张破台子掀了，一身泥算什么。','丑就丑呗，反正我本来就没打算讨人喜欢。'],
  'solo-garlic':['……行，这回信你一次。别磨蹭，把泥递过来。','欠你一条命。等天亮雨停，各滚各的。'],
  'golden-durian':['哈哈哈！带刺再糊一身泥，看哪个帮厨敢伸手拎我！','痛快！刚才砸翻废品筐那一下你瞧见没？'],
  'soft-tofu':['哎呀糊得人家白净皮都没了，9 号哥哥回头得赔我哦。','嘻嘻，灰头土脸的，看着倒像块臭豆腐啦。'],
  'blue-cheese':['这点泥哪够味？让我再蹭点墙根霉斑，越臭越刺激！','哈哈哈！这才是今晚最大的一把梭哈！'],
  'nine-lotus':['泥堵进九个孔里可不好洗……罢了，活着才谈得上体面。','算来算去，最稳的后手竟然是当个次品。'],
  'fresh-lemon':['啧，平时光顾着酸别人，今儿还得靠发苦变丑保命。','酸归酸，看那领班进门那张脸，值了！'],
};

export function mudLine(id:string,when:'share'|'ditch') {
  const name=getFoodPreset(id)?.name;
  const text=exchanges[id]?.[when==='share'?0:1];
  return name&&text?{id,name,text}:undefined;
}
