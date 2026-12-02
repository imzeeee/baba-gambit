/** Public event utterances. No resource, card or sealed bid is interpolated. */
export type M2TableEvent='COLLISION'|'UPSET'|'TIME_WIN';
type Bank=Record<M2TableEvent,readonly string[]>;
const LINES:Readonly<Record<string,Bank>>={
  human:{COLLISION:['两张一号一起作废，后面的数才有位置。','撞号这一步，我已经算进去了。'],UPSET:['低位全撞掉了，这张高牌就能收账。','没撞的那张，才是本轮最低。'],TIME_WIN:['胜点记下，余量我自己核对。','名字上墙就够了，别替我翻账。']},
  'lin-mo':{COLLISION:['一号撞在一起，最低值也成了废账。','你把碰撞本身算成了收益。'],UPSET:['低位都归零，这个大数反倒能兑分。','我漏算了空出来的那一档。'],TIME_WIN:['记一胜点，其余账目不公开。','这轮先收下，后面仍得留余量。']},
  'lu-xiao':{COLLISION:['又是一号？咱俩这回谁也别拿。','好，一起撞掉，后面的人捡便宜。'],UPSET:['高的反倒捡着了，这桌真会挤。','小牌全废，大牌倒成了漏网的。'],TIME_WIN:['名字总算挂上去了。','先记这一轮，别急着叫下一口。']},
  'su-wan':{COLLISION:['两个人都想占最低，谁也站不住。','一号的位置，没有我想的宽。'],UPSET:['你等的原来是我们自己挤掉。','这个位置，倒被你留到了最后。'],TIME_WIN:['这一格先记我的名字。','多一句都不说，按墙上的结算来。']},
  'chen-yu':{COLLISION:['一起撞号，我认这条。','一号归零，后面的账另算。'],UPSET:['低位不算了，你这张就算。','规则写着唯一，我没话说。'],TIME_WIN:['这一轮有了。','先拿胜点，别替我报别的数。']},
  'xia-zhi':{COLLISION:['两张一号，记录上都划掉。','公开候选摆在那儿，是我没信。'],UPSET:['较大的数字反而唯一，证据就在这。','这回我把撞号的后果记全了。'],TIME_WIN:['姓名与胜点，公布这些就够了。','先核对本轮回执。']},
  'zhou-mingyuan':{COLLISION:['撞成一堆，谁也拿不走。','一号都没了，后头那个真会等。'],UPSET:['小的全废，你倒拿高的进账。','这口便宜，确实让你捡着了。'],TIME_WIN:['总算把名字留下了。','记上这一胜，后面的还得打。']},
  'gu-an':{COLLISION:['两个一号同时消去，剩下的顺序得重算。','我预测了低数，没算到你也不换。'],UPSET:['最小和最小唯一，原来差在这里。','碰撞把目标推到了高位。'],TIME_WIN:['这一格对上了。','只看已公布的胜点，别猜我的余量。']},
};
export function m2EventLines(actorId:string,kind:string):readonly string[]|undefined{
  return kind==='COLLISION'||kind==='UPSET'||kind==='TIME_WIN'?(LINES[actorId]??LINES.human)![kind]:undefined;
}
