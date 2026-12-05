import type {Player,PersonalityVector} from '../types/game';
import {shuffle,type RandomSource} from '../utils/rng';

export interface FoodPreset {
 id:string; number:string; name:string; foodKind:string; archetype:string; description:string; accent:string;
 personality:PersonalityVector; persona:NonNullable<Player['foodPersona']>;
 taunts:readonly [string,string]; lastWords:readonly [string,string];
}
const vector=(logic:number,risk:number,loyalty:number,vengeance:number):PersonalityVector=>({logic,risk,loyalty,vengeance});
const persona=(offense:number,bluff:number,defense:number,callBluff:number,cooperate:number,retaliate:number,profileSensitivity=1,panicSensitivity=1,temperatureScale=1):NonNullable<Player['foodPersona']>=>({offense,bluff,defense,callBluff,cooperate,retaliate,profileSensitivity,panicSensitivity,temperatureScale});
/** v4.1 contained seven NPC IDs plus human, not eight NPCs. Preserve all seven;
 * NO.08 receives a new stable ID, never the human save identity. */
export const FOOD_NPC_PRESETS:readonly FoodPreset[]=[
 {id:'lin-mo',number:'01',name:'霜降和牛',foodKind:'wagyu',archetype:'激进赌徒',description:'傲慢顶级主菜；深红肉色，白色雪花脂纹。',accent:'#cf6767',personality:vector(.65,.95,.3,.65),persona:persona(1.6,1.15,.7,1,.65,1.1,.9,.8),taunts:['一块两块钱一斤的土疙瘩，也配跟 A5 霜降同桌加注？','我光这身雪花纹的身价，就能把你连皮带泥买空。'],lastWords:['慢着！至少用黑胡椒配黄油煎五分熟……别把我扔进炸薯条的脏油锅！','我可是顶配主菜……怎么会栽在一堆廉价配菜手里……']},
 {id:'lu-xiao',number:'02',name:'黑松露',foodKind:'blackTruffle',archetype:'冷静老阴比',description:'优雅冷漠的地下贵族，褶皱黑皮下藏着算盘。',accent:'#9a8b9c',personality:vector(.97,.3,.22,.65),persona:persona(.95,1.2,1.45,1.4,.65,1.15,1.45,.35,.65),taunts:['越廉价的食材，出牌前越喜欢虚张声势。','你的小动作在冷库白灯下太粗糙了，像没洗干净的泥巴。'],lastWords:['切薄一点吧……别浪费了这整个冷库里最贵的香气。','算漏了半步……也好，至少不用再闻你们身上的菜市场味了。']},
 {id:'su-wan',number:'03',name:'紫皮洋葱',foodKind:'onion',archetype:'伪善背刺派',description:'满嘴结盟的背刺影帝，层层紫皮包着另一份报价。',accent:'#bb83c9',personality:vector(.8,.6,.12,.65),persona:persona(1,1.8,.85,1.1,1.2,1.35,1.2,.8),taunts:['别急着翻脸嘛，我们蔬菜之间可是天然盟友——信我这一次？','放心，我绝不会背刺你……除非底池刚好够肥。'],lastWords:['剥吧！谁先对我下刀，我就熏得谁眼泪流成河！','演了一辈子苦情戏，临了居然被你们合起伙来切了丝……']},
 {id:'chen-yu',number:'04',name:'朝天椒',foodKind:'chili',archetype:'暴躁记仇派',description:'一点就炸的复仇狂，宁可进油锅也要拖走欠账者。',accent:'#e95a47',personality:vector(.4,.88,.6,1),persona:persona(1.4,1.1,.65,1.25,.85,2,.9,1.3),taunts:['敢阴我一次试试？我就算不赢，也要拉你一起进油锅！','加注！有种别缩回角落当缩头土豆！'],lastWords:['炸我啊！等会儿炼成红油，老子辣穿那疯子主厨的喉咙！','记住你欠我的那一刀——我在榨汁机底等着看你下来！']},
 {id:'xia-zhi',number:'05',name:'白萝卜',foodKind:'radish',archetype:'稳健守成派',description:'老实敦厚的根茎老派，先守住下一顿，再谈赢多少。',accent:'#dce6bc',personality:vector(.8,.15,.96,.35),persona:persona(.65,.65,1.8,1,1.7,.75,.75,.8),taunts:['稳扎稳打才能活到明天，火气别那么大。','这局大家各退一步不好吗？非要闹到两败俱伤。'],lastWords:['炖汤也好、腌菜也罢……在地里长够一季，也不算白来。','唉，终究还是没熬过这帮心黑的家伙……']},
 {id:'zhou-mingyuan',number:'06',name:'老姜',foodKind:'ginger',archetype:'毒辣抓鸡派',description:'阅历极深的冷库老油条，专挑对手第二次重复的把戏。',accent:'#d0ae65',personality:vector(.92,.45,.4,.7),persona:persona(1,1.1,1.15,1.9,.8,1.25,1.8,.5,.75),taunts:['姜还是老的辣，你那点偷鸡伎俩我十年前就看腻了。','手在抖了，编号09——你这把根本没底牌吧？'],lastWords:['呵，到头来我这把老骨头，也只配去腥炝锅了……','眼睛放亮些，活着的那几个可比榨汁机还毒辣。']},
 {id:'gu-an',number:'07',name:'土鸡蛋',foodKind:'egg',archetype:'神经质混沌派',description:'壳薄易碎的神经质，恐慌会把保守试探变成孤注一掷。',accent:'#ecd7a3',personality:vector(.35,.85,.5,.6),persona:persona(1.2,1.35,.8,1,.9,1.1,.65,1.8,1.5),taunts:['别逼我！大不了我原地碎给你们看，谁也别想好过！','反正壳已经裂了，这把全压，你敢不敢接？！'],lastWords:['轻点拖！轻点——咔嚓……完了，我要变溏心蛋了……','我就知道早晚得碎……至少别把我打成蛋花汤啊！']},
 {id:'frost-saury',number:'08',name:'冰鲜秋刀鱼',foodKind:'saury',archetype:'死鱼眼精算派',description:'零情绪的冷血精算机，银蓝鱼皮下只剩期望值。',accent:'#8eb7cc',personality:vector(1,.25,.3,.4),persona:persona(.95,.8,1.5,1.7,.7,1.05,1.7,.15,.45),taunts:['你的虚张声势频率偏高，从期望值看，我必须抓你。','恐惧会让淀粉氧化，冷静点，这只是道数学题。'],lastWords:['计算完毕，我的存活概率正式归零。请开始炭烤。','有趣，小概率事件居然落在了我头上……这双死鱼眼更合不上了。']},
 {id:'red-lobster',number:'10',name:'澳洲龙虾',foodKind:'lobster',archetype:'虚张豪赌派',description:'虚张声势的红壳豪门，亏损时钳子比平时抖得更响。',accent:'#e8755b',personality:vector(.5,.95,.25,.65),persona:persona(1.55,1.7,.7,1,.65,1.15,.85,1.6,1.15),taunts:['看清楚我这双钳子再跟注，别连壳都夹不碎！','全冷库数我最贵重，你拿什么跟我叫板？'],lastWords:['等等！清蒸要放葱姜蒜，别直接把我扔进滚水啊——！','好硬的壳……终究还是输给了这帮不讲武德的蔬菜……']},
 {id:'bitter-melon',number:'11',name:'苦瓜',foodKind:'bitterMelon',archetype:'厌世搅局派',description:'厌世的冷库哲学家，比起独赢更喜欢把领先者拉回桌边。',accent:'#91aa64',personality:vector(.75,.5,.2,.95),persona:persona(1,.95,1.25,1.1,.5,1.85,1.2,.6),taunts:['赢了又怎样？出了冷库还不是一嘴苦味，不如一起烂在这。','看你算得这么开心，我偏要搅黄你这一手。'],lastWords:['切片吧，记得留点白瓤，好让吃我的人也尝尝这世道的苦。','终于解脱了……祝剩下的人越赢越苦。']},
 {id:'solo-garlic',number:'12',name:'独头大蒜',foodKind:'garlic',archetype:'零信孤狼派',description:'自带隔离气场的冷酷孤狼，不把承诺列入自己的安全储备。',accent:'#e4dbc7',personality:vector(.88,.3,.05,.75),persona:persona(.9,1,1.8,1.4,.25,1.4,1.25,.5,.8),taunts:['少凑过来谈合作，离我三步远，我不信冷库里任何东西。','抱团取暖？待会儿被队友卖去炝锅时别哭。'],lastWords:['拍扁就拍扁吧，反正这满屋子的腥膻味我早就闻够了。','哼，至少到最后也没人敢跟我套近乎。']},
 {id:'golden-durian',number:'13',name:'金枕榴莲',foodKind:'durian',archetype:'霸道推土机',description:'浑身是刺的霸道推土机，盯住缩手的对手连续施压。',accent:'#d1bc52',personality:vector(.65,.98,.2,.75),persona:persona(1.9,1.3,.65,1.15,.55,1.3,1.55,.65),taunts:['缩手缩脚的软蛋，滚出底池！这块地盘我包圆了。','有本事直接碰一碰，看扎的是我的刺还是你的皮！'],lastWords:['拿刀劈我？小心崩断主厨的刀刃！','臭归臭、刺归刺，老子这把输得轰轰烈烈！']},
 {id:'soft-tofu',number:'14',name:'嫩豆腐',foodKind:'tofu',archetype:'扮猪吃虎派',description:'扮猪吃虎的弱气影帝，藏好反抓筹码再把声音压低。',accent:'#ede6d2',personality:vector(.9,.55,.3,.6),persona:persona(.8,1.9,1.3,1.6,.85,1.2,1.5,1.1,.8),taunts:['哎呀我这么脆弱，你肯定不会欺负我吧……嗯？你真信了？','不好意思呢，看起来最软的那块，往往最不好吞。'],lastWords:['轻点端……别晃……碎成豆腐脑就不好看了……','演技还是差了半毫，居然被你看穿装弱了……']},
 {id:'blue-cheese',number:'15',name:'蓝纹奶酪',foodKind:'cheese',archetype:'疯批赌徒派',description:'痴迷极端博弈的疯批鉴赏家，越接近崩盘越想抓一次大诈唬。',accent:'#a8bcaf',personality:vector(.6,1,.25,.65),persona:persona(1.45,1.3,.6,1.65,.6,1.2,1.1,.35,1.2),taunts:['多么迷人的恐惧气息！再来加一注，让我看看你崩溃的表情。','平凡的新鲜食材根本不懂，在腐败边缘博弈才是艺术！'],lastWords:['配红酒！一定要配年份红酒，别糟蹋了这身蓝脉！','哈哈哈哈，真是一场风味绝佳的败局！']},
 {id:'nine-lotus',number:'16',name:'九孔莲藕',foodKind:'lotus',archetype:'千层心眼派',description:'八百个心眼的长线算计家，下一轮的卡位总比这一轮的叫价重要。',accent:'#dbbdab',personality:vector(.99,.45,.25,.75),persona:persona(1.1,1.45,1.4,1.7,.7,1.4,2,.3,.55),taunts:['你以为看透了我第一层？不好意思，我这儿还有八个心眼等着你。','你刚才那个小动作，已经把未来三轮的底牌全卖给我了。'],lastWords:['藕断丝连……就算进了汤锅，我也会牵着你们一起下水。','算尽九孔，唯独没算到你连逻辑都不讲……']},
 {id:'fresh-lemon',number:'17',name:'鲜柠檬',foodKind:'lemon',archetype:'酸味狙击派',description:'专盯榜一放冷枪的酸味狙击手，领先者每多一分就多一份敌意。',accent:'#e8d761',personality:vector(.85,.6,.25,.98),persona:persona(1.15,1.05,1.1,1.65,.6,1.9,1.55,.8,.8),taunts:['哟，榜一大哥挺风光啊？这轮我什么都不干，专盯你一个。','酸？等我把你从头名拉下来，看看是谁酸得牙软！'],lastWords:['挤吧挤吧，最好溅进那疯子主厨的眼睛里！','便宜你了，编号09……下一个被全桌盯上的就是你！']},
];
export const FOOD_PROTAGONIST={id:'human',number:'09',name:'黄皮土豆',foodKind:'potato',accent:'#c4a166',archetype:'待筛选食材'} as const;
export function getFoodPreset(idOrNumber:string):FoodPreset|undefined{return FOOD_NPC_PRESETS.find(p=>p.id===idOrNumber||p.number===idOrNumber);}
export function isFoodNpcId(id:string):boolean{return FOOD_NPC_PRESETS.some(p=>p.id===id);}
/** Stable seeded draw. Explicit choices have priority; no duplicate or unknown seat is admitted. */
export function selectFoodOpponentIds(count:number,rng:RandomSource,preferredIds:readonly string[]=[]):string[]{
 if(!Number.isInteger(count)||count<1||count>7)throw Error('食材对手人数须为1至7名。');
 if(new Set(preferredIds).size!==preferredIds.length||preferredIds.some(id=>!isFoodNpcId(id))||preferredIds.length>count)throw Error('点将名单含重复、未知或过量食材。');
 return [...preferredIds,...shuffle(FOOD_NPC_PRESETS.filter(p=>!preferredIds.includes(p.id)),rng).slice(0,count-preferredIds.length).map(p=>p.id)];
}
export function createFoodSeasonPlayers(count:number,rng:RandomSource,preferredIds:readonly string[]=[]):Player[]{
 const ids=selectFoodOpponentIds(count-1,rng,preferredIds),human:Player={id:'human',name:FOOD_PROTAGONIST.name,codename:'09',roleTitle:'待筛选食材',isHuman:true,isAlive:true,hasImmunity:false,isDetained:false,pieces:[],tempChips:0,emotion:'calm',isTilted:false,personality:vector(.7,.5,.5,.3),memory:{observedPlayerBluffs:0,observedPlayerBetrayals:0,trustTowardPlayer:0,grudgeByTarget:{}},avatarSeed:'food-potato-09',foodNumber:'09',foodKind:'potato',debtLabel:'NO.09 · 黄皮土豆'};
 return [human,...ids.map(id=>{const p=getFoodPreset(id)!;return {...human,id:p.id,name:p.name,codename:p.number,roleTitle:p.archetype,isHuman:false,personality:{...p.personality},foodNumber:p.number,foodKind:p.foodKind,foodPersona:{...p.persona},memory:{...human.memory,grudgeByTarget:{}},pieces:[],avatarSeed:`food-${p.foodKind}-${p.number}`,debtLabel:`NO.${p.number} · ${p.name}`,profileStages:{surface:p.description,weakness:`${p.archetype}：观察其加注、守约与恐慌后的变化。`,relic:p.lastWords[0]}};} )];
}
