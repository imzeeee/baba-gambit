import {createSeededRng} from '../utils/rng';
import {deriveRngSeed} from '../v2/random';

export interface IngredientBanterLine {readonly speakerId:string;readonly text:string}
export interface IngredientBanterEntry {
 readonly id:string;
 /** Original persistent NPC IDs; NO.09 never participates. */
 readonly participants:readonly [string,string];
 readonly lines:readonly [IngredientBanterLine,IngredientBanterLine];
}

/** Fixed character performances, never interpolated with private cards or AI decisions. */
export const INGREDIENT_BANTER=[
 {id:'wagyu_radish',participants:['lin-mo','xia-zhi'],lines:[
  {speakerId:'lin-mo',text:'你一身清水炖汤味，别坐我上风口，串了我的雪花香。'},
  {speakerId:'xia-zhi',text:'慢炖三小时你照样得靠我解腻，急什么呢，牛肉老弟。'}]},
 {id:'wagyu_lobster',participants:['lin-mo','red-lobster'],lines:[
  {speakerId:'red-lobster',text:'全冷库数我壳最硬、标价最贵，这桌头名轮不到陆地货！'},
  {speakerId:'lin-mo',text:'清蒸十分钟就红透的脆壳，也敢跟 A5 霜降比身价？'}]},
 {id:'truffle_cheese',participants:['lu-xiao','blue-cheese'],lines:[
  {speakerId:'lu-xiao',text:'靠发霉博出位的疯子，别把你的蓝菌脉蹭到我衣角上。'},
  {speakerId:'blue-cheese',text:'彼此彼此，地底烂根长出来的贵族，装什么一尘不染呢？'}]},
 {id:'onion_lotus',participants:['su-wan','nine-lotus'],lines:[
  {speakerId:'su-wan',text:'莲藕兄，这局咱俩联手稳吃底池，我绝不背刺！'},
  {speakerId:'nine-lotus',text:'你刚眨那下左眼，我九个心眼里已经算好怎么把你切成洋葱圈了。'}]},
 {id:'chili_garlic',participants:['chen-yu','solo-garlic'],lines:[
  {speakerId:'solo-garlic',text:'离我三步远，呛人的红辣椒最容易引火烧身。'},
  {speakerId:'chen-yu',text:'一个自带十米隔离圈的蒜疙瘩，居然嫌我味儿冲？！'}]},
 {id:'chili_egg',participants:['chen-yu','gu-an'],lines:[
  {speakerId:'chen-yu',text:'别在桌边哆嗦了！再晃我把你连壳掀进热油锅！'},
  {speakerId:'gu-an',text:'救命啊——你声音小点！我脑门裂纹刚才又长了半厘米！'}]},
 {id:'ginger_onion',participants:['zhou-mingyuan','su-wan'],lines:[
  {speakerId:'zhou-mingyuan',text:'收起你那两滴鳄鱼泪吧，老夫看穿你偷鸡的时候你还在土里呢。'},
  {speakerId:'su-wan',text:'姜老哥何必拆台，大家留点体面不好吗……'}]},
 {id:'ginger_lotus',participants:['zhou-mingyuan','nine-lotus'],lines:[
  {speakerId:'nine-lotus',text:'姜前辈这把不出声，是手里攥着王牌，还是在钓鱼？'},
  {speakerId:'zhou-mingyuan',text:'九个眼儿还整天琢磨别人底牌，小心漏风呛着自己。'}]},
 {id:'egg_tofu',participants:['gu-an','soft-tofu'],lines:[
  {speakerId:'gu-an',text:'呜呜呜，全冷库就咱俩最容易碎，一会儿可别互殴啊……'},
  {speakerId:'soft-tofu',text:'放心啦，我这么软哪敢欺负你呀——（小声）只要你不挡我的底池。'}]},
 {id:'saury_cheese',participants:['frost-saury','blue-cheese'],lines:[
  {speakerId:'frost-saury',text:'你上一手期望值为负 42%，属于典型的非理性自毁行为。'},
  {speakerId:'blue-cheese',text:'死鱼眼懂什么？算准了赢多无聊，在悬崖边翻盘才够味！'}]},
 {id:'saury_lemon',participants:['frost-saury','fresh-lemon'],lines:[
  {speakerId:'fresh-lemon',text:'哟，冰鲜秋刀鱼？一会儿上了炭烤架，我第一个往你身上挤汁！'},
  {speakerId:'frost-saury',text:'检测到天敌化学威胁。已将编号 17 优先级上调至最高清除目标。'}]},
 {id:'lobster_tofu',participants:['red-lobster','soft-tofu'],lines:[
  {speakerId:'soft-tofu',text:'龙虾大哥钳子好威风呀，我吓得手抖，这手就先让给你啦……'},
  {speakerId:'red-lobster',text:'哼，算你识相——等等，为什么我底池里的筹码少了一半？！'}]},
 {id:'bitter_radish',participants:['bitter-melon','xia-zhi'],lines:[
  {speakerId:'bitter-melon',text:'这么拼命守成有什么用？出了冷库还不是一碗清汤寡水。'},
  {speakerId:'xia-zhi',text:'能多活一轮晒晒太阳，就算进汤锅也是块体面萝卜嘛。'}]},
 {id:'bitter_lemon',participants:['bitter-melon','fresh-lemon'],lines:[
  {speakerId:'fresh-lemon',text:'这桌谁赢都行，就是看不得领跑那家伙得意！'},
  {speakerId:'bitter-melon',text:'难得意见一致。我负责搅黄他，你负责把他拉下马。'}]},
 {id:'garlic_durian',participants:['solo-garlic','golden-durian'],lines:[
  {speakerId:'golden-durian',text:'哈哈哈哈！全屋就你这颗蒜敢跟我坐邻座，有胆量！'},
  {speakerId:'solo-garlic',text:'闭嘴。我不是有胆量，是我根本闻不到你那股味道。'}]},
 {id:'durian_truffle',participants:['golden-durian','lu-xiao'],lines:[
  {speakerId:'lu-xiao',text:'冷库通风系统坏了吗？这股粗鲁的气味简直是对嗅觉的冒犯。'},
  {speakerId:'golden-durian',text:'少装洋蒜！待会儿我拿刺把你那副单片眼镜顶飞！'}]},
 {id:'lemon_wagyu',participants:['fresh-lemon','lin-mo'],lines:[
  {speakerId:'fresh-lemon',text:'榜一霜降大爷威风够了吗？这局我什么都不干，专盯你放冷枪。'},
  {speakerId:'lin-mo',text:'酸掉牙的配角，你连进我餐盘当装饰的资格都没有。'}]},
 {id:'tofu_onion',participants:['soft-tofu','su-wan'],lines:[
  {speakerId:'su-wan',text:'豆腐妹妹，看你这么柔弱，不如把票投给我保你过关？'},
  {speakerId:'soft-tofu',text:'洋葱哥哥真体贴呢，可是我刚刚已经把你的底细告诉老姜了呀。'}]},
] as const satisfies readonly IngredientBanterEntry[];

export type IngredientBanterId=typeof INGREDIENT_BANTER[number]['id'];
const validIds=new Set<string>(INGREDIENT_BANTER.map(entry=>entry.id));
export function getIngredientBanter(id:unknown):IngredientBanterEntry|undefined {
 return typeof id==='string'?INGREDIENT_BANTER.find(entry=>entry.id===id):undefined;
}
/** Durable archive migration: unknown IDs, duplicates and malformed values are discarded. */
export function normalizeBanterIds(value:unknown):IngredientBanterId[] {
 return Array.isArray(value)?[...new Set(value.filter((id):id is IngredientBanterId=>typeof id==='string'&&validIds.has(id)))]:[];
}
/** A preview must never add an archive receipt. Both single IDs and whole season receipts are accepted. */
export function collectBanterIds(unlocked:unknown,played:unknown,preview=false):IngredientBanterId[] {
 return normalizeBanterIds([...normalizeBanterIds(unlocked),...(!preview?normalizeBanterIds(typeof played==='string'?[played]:played):[])]);
}

export interface IngredientBanterProgress {seenIds:IngredientBanterId[];lastTriggeredRound:number|null}
export function readIngredientBanterProgress(value:unknown):IngredientBanterProgress {
 const raw=value&&typeof value==='object'?value as Partial<IngredientBanterProgress>:{};
 return {seenIds:normalizeBanterIds(raw.seenIds),lastTriggeredRound:Number.isSafeInteger(raw.lastTriggeredRound)&&raw.lastTriggeredRound!>0?raw.lastTriggeredRound!:null};
}
export interface IngredientBanterContext {
 rngSeed:number;
 /** The existing season day is the round; duel IDs must not create extra opportunities. */
 round:number;
 aliveIds:readonly string[];
 nominatedIds?:readonly string[]|null;
}
/** No tracked RNG, season mutation, runtime state, private cards or AI observations enter this selector. */
export function selectIngredientBanter(context:IngredientBanterContext,rawProgress:unknown):IngredientBanterEntry|undefined {
 const progress=readIngredientBanterProgress(rawProgress);
 if(!Number.isSafeInteger(context.round)||context.round<1||(progress.lastTriggeredRound??0)>=context.round)return undefined;
 const alive=new Set(context.aliveIds),seen=new Set<string>(progress.seenIds);
 const eligible=INGREDIENT_BANTER.filter(entry=>!seen.has(entry.id)&&entry.participants.every(id=>alive.has(id)));
 if(!eligible.length)return undefined;
 const nominated=new Set(context.nominatedIds??[]);
 const preferred=nominated.size===2?eligible.filter(entry=>entry.participants.every(id=>nominated.has(id))):[];
 const pool=preferred.length?preferred:eligible;
 const rng=createSeededRng(deriveRngSeed(context.rngSeed,`ingredient-banter:v1:round:${context.round}`));
 return pool[Math.floor(rng()*pool.length)];
}
export function triggerIngredientBanter(context:IngredientBanterContext,rawProgress:unknown):{banter:IngredientBanterEntry|undefined;progress:IngredientBanterProgress} {
 const progress=readIngredientBanterProgress(rawProgress),banter=selectIngredientBanter(context,progress);
 return {banter,progress:banter?{seenIds:collectBanterIds(progress.seenIds,banter.id),lastTriggeredRound:context.round}:progress};
}
