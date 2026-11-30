import type {DialogueSituation,EmotionBand} from './types';

/** Vocabulary only: isolate this file with habits.ts in the characterization chunk. */
export const CHARACTER_VOICES:Readonly<Record<string,{name:string;prefix:readonly string[]}>>={
  human:{name:'陈默',prefix:['我听见了。','先把话说清楚。','还有人等我回去。']},
  'lin-mo':{name:'林晚',prefix:['先算机会成本。','样本还没结束。','别把波动当结论。']},
  'lu-xiao':{name:'老K',prefix:['呵，牌桌还热着。','手别抖，朋友。','这点动静就慌了？']},
  'su-wan':{name:'白露',prefix:['我们可以慢慢谈。','条件总是能改的。','别让场面太难看。']},
  'chen-yu':{name:'陆沉',prefix:['话我只说一次。','账要一笔一笔算。','别越过那条线。']},
  'xia-zhi':{name:'苏晴',prefix:['我只信能核实的事。','这句话我记下了。','别急，我还在听。']},
  'zhou-mingyuan':{name:'周明远',prefix:['欠的账我来担。','你是在看不起谁？','有话就摆在桌上。']},
  'gu-an':{name:'顾安',prefix:['让我再推一层。','顺序不该乱。','等一下，线索还没对齐。']},
};
export const EMOTION_FRAGMENTS:Readonly<Record<EmotionBand,readonly string[]>>={
  CALM:['呼吸还稳，先看结果。','节奏没有变。','我会把这一步走完。'],
  TENSE:['……别催。','手指只是有点冷。','先让我把呼吸稳住。'],
  PANIC:['……不，等一下。','别再重复那个问题了。','我知道，我都知道……'],
  EUPHORIC:['局面开始有意思了。','这一刻还轮不到我退。','看来账面终于转过来了。'],
};
export const SITUATION_FRAGMENTS:Readonly<Record<DialogueSituation,readonly string[]>>={
  LEADING:['领先只是暂时的，我会守住该守的。','你盯着我的位置，我也在看你的耐心。','账面好看不代表可以乱来。'],
  TRAILING:['落后不能替我做决定。','别替我写好退场顺序。','还没到最后的结算。'],
  BLUFFING:['你听见的声音，不一定是你想象的东西。','盯着我的手，也别忘了看自己的余地。','你可以继续猜，我不会替你确认。'],
  BETRAYED:['承诺一旦断了，就不是原来的价。','这件事我会算进下一次选择。','别指望一句话就把旧账抹掉。'],
  REVEAL:['现在，看看谁把局面想错了。','结果已经摆在这里，别再改口。','刚才那份笃定，现在还站得住吗？'],
  NEGOTIATION:['条件能不能谈，先看你肯付出什么。','你给的好处，我会和你的旧账一起算。','想要我签字，就别只谈眼前这点利益。'],
  PROBE:['你想从我的停顿里听到什么？','你的问题，也会留下记录。','别把一次沉默当成你已经赢了。'],
  RAISE:['筹码落下去，就没有替我收回的手。','你可以继续跟，也可以重新想一遍。','我知道这一步有多重。'],
  FOLD:['止损也是选择，不用替我解释。','这一轮不争，后面的账还在。','把空间留给下一步。'],
};
