/** Fixed membership. The season draw picks one culprit, not an entire guilty class. */
export const TRACE_GROUPS = {
  TRACE_SOIL: {
    label: '块茎菌类',
    clue: '镜框崩口处蹭着干硬的泥渣、炭黑菌土或细根藕丝，比你身上的潮土干得多。',
    candidates: ['lu-xiao', 'nine-lotus'],
    innocent: ['xia-zhi', 'zhou-mingyuan'],
  },
  TRACE_SHELL: {
    label: '壳甲水产',
    clue: '条码翘角粘着极细的硬甲碎屑、冷银鱼鳞或薄壳碴，摸着硌手。',
    candidates: ['frost-saury', 'red-lobster'],
    innocent: ['gu-an', 'golden-durian'],
  },
  TRACE_CREAM: {
    label: '切块脂乳',
    clue: '镜面裂缝沾着一道冷腻的动物油印或发白脂浆抹痕，擦都擦不清爽。',
    candidates: ['lin-mo', 'soft-tofu'],
    innocent: ['blue-cheese'],
  },
  TRACE_ZEST: {
    label: '辛酸果蔬',
    clue: '残胶上印着呛人的辛辣油点、脆干紫皮衣或发酸的果皮油孔味。',
    candidates: ['su-wan', 'fresh-lemon'],
    innocent: ['chen-yu', 'bitter-melon', 'solo-garlic'],
  },
} as const;

export type TraceId = keyof typeof TRACE_GROUPS;
type Group = (typeof TRACE_GROUPS)[TraceId];
type Candidate = Group['candidates'][number];
type Opponent = Candidate | Group['innocent'][number];

const traceByActor = new Map<string, TraceId>();
for (const trace of Object.keys(TRACE_GROUPS) as TraceId[]) {
  const group = TRACE_GROUPS[trace];
  for (const id of [...group.candidates, ...group.innocent]) traceByActor.set(id, trace);
}

export const JUDAS_CANDIDATES: readonly string[] = Object.values(TRACE_GROUPS).flatMap(group => group.candidates);

export function traceFor(id: string): TraceId | undefined {
  return traceByActor.get(id);
}

// Each question deliberately omits the detail the culprit will volunteer.
export const TRAP_PROMPTS = {
  A: '把《入库须知》中间脏东西擦掉了。',
  B: '镜子裂了，秤底焊着刻有 09 的铁片。',
  C: '死斗屋门里头全是抓痕。',
} as const;
export type TrapId = keyof typeof TRAP_PROMPTS;
type Replies = Readonly<Record<TrapId, string>>;

export const JUDAS_SLIPS: Readonly<Record<string, Replies>> = {
  'lin-mo': {
    A: '哼，拿餐巾纸就想唬我？那层冷猪油冻得比我的雪花纹还结实，哪蹭得掉——我是说，冷库这么低的气温，油污早结死块了。',
    B: '刚滚出塑料袋就爱往秤盘底下乱摸的次品，活不过第一晚怪谁？……看我干嘛，我是说上届那些不懂规矩的土豆。',
    C: '败者闹腾什么？门外那根铁插销往下压死就彻底消停了——呃，我猜后厨的隔音门肯定都是外锁的吧。',
  },
  'lu-xiao': {
    A: '（扶了扶单片眼镜）有意思。可抹平了的凝固冷猪油，光靠纸擦可留不下干净字迹……失言了，我只是按常识推算冷库的低温。',
    B: '赛前两小时就急着在纸箱里动手脚，镜子撞碎也不奇怪。……嗯？你刚才没提时间吗？那大概是我记成上一季的旧闻了。',
    C: '抓痕都在门内，说明里面的人很清楚门外插销已经锈卡死了，撞不开才用指甲挠的。这不难推断，对吧？',
  },
  'su-wan': {
    A: '哎呀别急嘛，其实海报上那块冷猪油是我——咳，是冷气冻硬的，擦破纸面多不好看，咱们还是专心商量今晚怎么结盟吧。',
    B: '呜，真可怜，那颗土豆开赛前明明藏得挺隐蔽的，怎么镜子还是裂了……啊，我是说前几届住 9 号箱的菜肯定都很倒霉！',
    C: '别吓自己了亲爱的，进了小黑屋，外面铁插销一扣紧，谁在里头哭都听不见的——哎呀我瞎猜的，我哪敢往小黑屋门口凑呀。',
  },
  'frost-saury': {
    A: '从低温固化角度看，涂抹均匀的冷猪油摩擦系数极低，你擦干净的概率不足三成。……你说过不是油烟？那就是我算错了样本。',
    B: '秤盘下焊 12 克铁片，说明原 09 号在点名前就测过台秤误差。……哦，我是指历代 9 号里大概率有过这种样本。',
    C: '门内抓痕分布在下沿，对应门外插销卡死时的施力盲区，逃脱期望值为零。……只是结构力学目测，别多想。',
  },
  'red-lobster': {
    A: '吹什么牛！我大钳子都没敢碰那块冻死的冷猪油，你拿破纸一擦就掉了？……滚蛋！我是说那种陈年老油渍肯定硬得像石板！',
    B: '少拿块破铁片装神弄鬼！刚进库那会儿它自己手欠碰碎镜子关我屁事——喂！我说的是你！你自己毛手毛脚别赖前任！',
    C: '里面抓破天又怎样？门外那破锈插销我——呃，帮厨一推就锁死，输进小黑屋就认命吧，别来烦老子！',
  },
  'soft-tofu': {
    A: '呀，真的擦掉啦？人家还以为抹上去的冷猪油冻得硬邦邦，怎么搓都搓不开呢……嘻嘻，冷库这么冷，什么油不都一样嘛。',
    B: '哎呀好吓人哦，进库才一会儿就急着翻箱倒柜，怪不得连条码都粘不牢呢……咦，我乱讲的啦，9 号哥哥别这么瞪着我嘛。',
    C: '小黑屋里黑漆漆的，门外铁栓又生了锈拔不动，人家路过听见挠门声都吓得直哆嗦呢……才不是我扣上的哦。',
  },
  'nine-lotus': {
    A: '慢着，那张纸上压着的是故意抹平的冷猪油，你没用去油剂擦，怎么可能——哦，看来你手里已经拿到货架暗角那张纸了。',
    B: '原来那块 09 号铁片藏在秤底下，难怪昨晚翻箱清场的时候没搜出来……咳，我是说帮厨清场向来粗心，常漏东西。',
    C: '门里抓得越狠，越说明门外插销压得够死。这种冷库老门，不懂发力点的人从外面都推不严实呢。',
  },
  'fresh-lemon': {
    A: '啧，装什么侦探，那层冷猪油糊得严严实实，你擦得再勤快还能把“免粗烹”擦没了不成？……少套我话，谁知道海报原话写什么！',
    B: '才滚进冷库几个钟头就想动台秤，活该镜子都撞稀碎。……瞪我干嘛？我最讨厌爱耍小聪明的家伙，不管哪一届都一样。',
    C: '管它里头抓不抓门，反正门外那根锈插销一落下来，谁冲太猛输进去都得老实等后厨收货——你离榜首远点就用不着操心。',
  },
} satisfies Record<Candidate, Replies>;

// The same candidate can be innocent in another season. No innocent reply
// mentions what the stain is, when the mirror broke or how the door locks.
const innocentReplies: Record<Opponent, Replies> = {
  'lin-mo': {
    A: '你给冷库擦墙，他们付你几枚匹斯？',
    B: '铁片也算净重？我的秤单拿来。',
    C: '啧，别让那帮家伙碰我的雪花纹。',
  },
  'lu-xiao': {
    A: '很好。那一行原来写着什么？',
    B: '先拿同一只空盘，换台秤再称一次。',
    C: '数过几道？最好别把旧漆裂缝也算进去。',
  },
  'su-wan': {
    A: '亲爱的，下次擦之前喊我，我替你望风。',
    B: '碎镜子扎手，我帮你收着那块铁片吧？',
    C: '唉，听得我眼泪又要掉了。今晚咱俩一队好不好？',
  },
  'chen-yu': {
    A: '擦完就念！磨磨蹭蹭急死个椒！',
    B: '谁敢给我缺斤短两？把秤搬过来！',
    C: '换我进去，门板都给它拆了！',
  },
  'xia-zhi': {
    A: '手脏了吧？我给你留了半盆水。',
    B: '先把碎片扫干净，别扎着谁的根须。',
    C: '那得多害怕啊。咱们还是少结点怨吧。',
  },
  'zhou-mingyuan': {
    A: '嘿，小子，擦出来的字你就全信？',
    B: '铁片翻过来瞧过没有？别光盯着那俩数字。',
    C: '瞧瞧刮下的漆屑还在不在，再来跟我讲。',
  },
  'gu-an': {
    A: '擦干净以后……有写轻拿轻放吗？',
    B: '裂、裂了？吓我一跳，还以为你说的是我的壳。',
    C: '你别往下说了，我听着就想裂。',
  },
  'frost-saury': {
    A: '把原句念一遍。别加你自己的猜测。',
    B: '没有空盘读数，算不出偏差。',
    C: '一条抓痕不一定只抓过一次，没法估人数。',
  },
  'red-lobster': {
    A: '让开，我倒要看他们拿多大字号写我的身价！',
    B: '铁片想撬下来？借我这把钳子可得另算钱。',
    C: '先说好，我的钳子印可比那宽多了！',
  },
  'bitter-melon': {
    A: '墙倒是干净了，咱们的账可没干净。',
    B: '镜子好好的时候，我也不爱照。',
    C: '好歹还给人家留了块写遗言的地方。',
  },
  'solo-garlic': {
    A: '你念你的。我自己过去看。',
    B: '你的号码，你自己收着。别往我这儿放。',
    C: '离我远点。我还没打算跟你挤一间屋。',
  },
  'golden-durian': {
    A: '挪个地儿，挡着我看头一行了。',
    B: '那台小秤连我半边壳都搁不下。',
    C: '我蹭一下就能留一排。还有别的线索吗？',
  },
  'soft-tofu': {
    A: '能帮我念念最上面那行吗？我踮脚就要散啦。',
    B: '呀，碎玻璃可别掉进我这盘水里。',
    C: '人家连指甲都没有，进去可怎么办呀？',
  },
  'blue-cheese': {
    A: '赌一枚，你擦出来的字比遮住的更吓人。',
    B: '碎镜子配铁片？有意思，你押哪样值钱？',
    C: '你猜最深那道是谁抓的？随你开价。',
  },
  'nine-lotus': {
    A: '把上下两行连起来念。中间那句可能有两种读法。',
    B: '秤刻着你的号。别的号码也各有一台秤吗？',
    C: '那些痕迹交叠的地方，哪一道在上头？',
  },
  'fresh-lemon': {
    A: '哟，擦得这么勤，榜首给你发工钱吗？',
    B: '你的秤底有铁片，第一名的秤底呢？',
    C: '榜首也该去摸摸那扇门，省得笑得太早。',
  },
};

export function trapReply(id: string, trap: TrapId, guilty: boolean): string {
  if (!traceFor(id)) return '';
  const reply = guilty ? JUDAS_SLIPS[id] : undefined;
  return (reply ?? innocentReplies[id as Opponent])[trap];
}
