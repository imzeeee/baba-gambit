import type {PlayerProfile} from '../types/meta';

export interface GameReading {id:string;name:string;samples:number;ready:boolean;reading:string}
export interface CrossGameCounter {
  games:GameReading[];
  coveredGames:number;
  expandedSamples:number;
  calculation:number;
  aggression:number;
  deception:number;
  betrayal:number;
  boardPressure:number;
  informationSeeking:number;
}
export function validateCrossGameCounter(value:unknown):value is CrossGameCounter {
  if(!value||typeof value!=='object')return false;
  const v=value as Record<string,unknown>,ids=['blindAuction','minorityGame','commonsPlunder','goldenMean','darkHorseRace','silentContact','formulaRush','blackAndWhite','indianPoker','dualCipher','limitedRps','liarsDice','twelveShogi','nineGridFlip'];
  return Array.isArray(v.games)&&v.games.length===14&&v.games.every(g=>g&&typeof g==='object'&&typeof g.id==='string'&&ids.includes(g.id)&&typeof g.name==='string'&&g.name.length<=80&&typeof g.reading==='string'&&g.reading.length<=1000&&Number.isSafeInteger(g.samples)&&g.samples>=0&&typeof g.ready==='boolean')
    &&new Set(v.games.map(g=>g.id)).size===14&&Number.isSafeInteger(v.coveredGames)&&Number(v.coveredGames)>=0&&Number(v.coveredGames)<=14&&Number.isSafeInteger(v.expandedSamples)&&Number(v.expandedSamples)>=0
    &&['calculation','aggression','deception','betrayal','boardPressure','informationSeeking'].every(k=>typeof v[k]==='number'&&Number.isFinite(v[k])&&Number(v[k])>=0&&Number(v[k])<=1);
}
const n=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(v))):0;
const bounded=(v:number)=>Math.max(0,Math.min(1,Number.isFinite(v)?v:.5));
const rate=(a:unknown,b:unknown)=>n(b)>0?bounded(n(a)/n(b)):.5;
const pct=(v:number)=>`${Math.round(v*100)}%`;
type Metric='calculation'|'aggression'|'deception'|'betrayal'|'boardPressure'|'informationSeeking';
/** Aggregate telemetry only. No current hand, code, bid, infection state or roll enters this boundary. */
export function aggregateCrossGameProfile(p:Partial<PlayerProfile>,forceBaseline=false):CrossGameCounter {
  const values:Record<Metric,number[]>={calculation:[],aggression:[],deception:[],betrayal:[],boardPressure:[],informationSeeking:[]};
  const games:GameReading[]=[];
  const add=(id:string,name:string,samples:number,reading:string,metrics:Partial<Record<Metric,number>>)=>{
    const ready=!forceBaseline&&samples>=3;
    games.push({id,name,samples,ready,reading:forceBaseline?'开发者基准；未把测试入口当作真实惯性。':ready?reading:`仅${samples}次有效决策，未达到3次；此项采用高压基准。`});
    if(ready)for(const k of Object.keys(metrics) as Metric[])values[k].push(bounded(metrics[k]!));
  };
  add('blindAuction','盲注竞拍',n(p.bidsPlaced),`${n(p.bidsPlaced)}次报价，平均加注激进度${pct(n(p.bidsPlaced)?bounded((p.bidAggressionTotal??0)/n(p.bidsPlaced)):.5)}；抢分权重已校准。`,{aggression:n(p.bidsPlaced)?bounded((p.bidAggressionTotal??0)/n(p.bidsPlaced)):.5});
  add('minorityGame','少数决',n(p.votesCast),`${n(p.votesCast)}次匿名投票、${n(p.declarationsMade)}次公开表态；观察表态与实际提交的节奏。`,{informationSeeking:rate(p.declarationsMade,p.votesCast),deception:bounded(1-rate(p.declarationsMade,p.votesCast))});
  add('commonsPlunder','公地掠夺',n(p.commonsRounds),`${n(p.commonsRounds)}轮中掠夺${n(p.commonsRaids)}次（${pct(rate(p.commonsRaids,p.commonsRounds))}），${n(p.commonsBetrayals)}/${n(p.commonsPacts)}次违约；警惕收割转向。`,{aggression:rate(p.commonsRaids,p.commonsRounds),betrayal:rate(p.commonsBetrayals,p.commonsPacts)});
  add('goldenMean','黄金均数',n(p.meanGuesses),`${n(p.meanGuesses)}次迭代报数、${n(p.meanExactHits)}次精确命中；命中率${pct(rate(p.meanExactHits,p.meanGuesses))}。`,{calculation:rate(p.meanExactHits,p.meanGuesses)});
  add('darkHorseRace','暗股赛马',n(p.horseTrades),`${n(p.horseTrades)}次交易／${n(p.horseDumps)}次砸盘，${n(p.horseBetrayals)}/${n(p.horsePacts)}次违约，${n(p.horseIntelPeeks)}次窥探；已提高盘口变向警觉。`,{aggression:rate(p.horseDumps,p.horseTrades),betrayal:rate(p.horseBetrayals,p.horsePacts),informationSeeking:rate(p.horseIntelPeeks,p.horseTrades)});
  add('silentContact','潜伏接触',n(p.contactRounds),`${n(p.contactRounds)}轮内接触${n(p.contactAccepted)}次、检测${n(p.contactTests)}次，已记录${n(p.contactInfectedBetrayals)}次带毒违约。`,{aggression:rate(p.contactAccepted,p.contactRounds),informationSeeking:rate(p.contactTests,p.contactRounds),betrayal:rate(p.contactInfectedBetrayals,p.contactPacts)});
  add('formulaRush','公式竞逐',n(p.formulaRounds),`${n(p.formulaRounds)}轮／${n(p.formulaExactHits)}次精确命中，取牌／历史竞价${n(p.formulaBids)}次，历史支出${n(p.formulaBidSpent)}筹码，违约${n(p.formulaBetrayals)}次；组合算力与符号抢夺已合流。`,{calculation:rate(p.formulaExactHits,p.formulaRounds),aggression:n(p.formulaBids)?bounded(n(p.formulaBidSpent)/(n(p.formulaBids)*30)):.5,betrayal:rate(p.formulaBetrayals,p.formulaPacts)});
  add('blackAndWhite','黑与白',n(p.cardsPlayed),`${n(p.cardsPlayed)}张实际出牌，高牌比例${pct(rate(p.highCardsPlayed,p.cardsPlayed))}；仅使用已采样颜色，残局黑牌${n(p.lateBlackCardsPlayed)}/${n(p.lateCardsPlayed)}。`,{aggression:rate(p.highCardsPlayed,p.cardsPlayed)});
  add('indianPoker','印第安扑克',n(p.pokerHands),`${n(p.pokerHands)}局／加注${n(p.pokerRaises)}／弃牌${n(p.pokerFolds)}／诈唬${n(p.pokerBluffs)}；止损与诈唬频率已校准。`,{aggression:rate(p.pokerRaises,p.pokerHands),deception:rate(p.pokerBluffs,p.pokerHands)});
  add('dualCipher','双向密码战',n(p.cipherGuesses),`${n(p.cipherGuesses)}次猜测、${n(p.cipherSolved)}次破译；按每次破译的猜测成本建立逻辑风格先验。`,{calculation:bounded(n(p.cipherSolved)*5/Math.max(1,n(p.cipherGuesses)))});
  const rpsPreference=Math.max(n(p.rpsRock),n(p.rpsScissors),n(p.rpsPaper));
  add('limitedRps','限定卡片猜拳',n(p.rpsRounds),`${n(p.rpsRounds)}轮：石／剪／布${n(p.rpsRock)}/${n(p.rpsScissors)}/${n(p.rpsPaper)}，加注${n(p.rpsRaises)}／弃牌${n(p.rpsFolds)}；花色集中度${pct(rate(rpsPreference,p.rpsRounds))}。`,{aggression:rate(p.rpsRaises,p.rpsRounds),deception:rate(rpsPreference,p.rpsRounds)});
  add('liarsDice','吹牛骰盅',n(p.diceCalls)+n(p.diceChallenges),`${n(p.diceCalls)}次叫价中虚报${n(p.diceBluffs)}次；质疑${n(p.diceChallenges)}次命中${n(p.diceChallengeWins)}次，已加载反诈唬阈值。`,{aggression:rate(p.diceCalls,n(p.diceCalls)+n(p.diceChallenges)),deception:rate(p.diceBluffs,p.diceCalls),calculation:rate(p.diceChallengeWins,p.diceChallenges)});
  add('twelveShogi','十二将棋',n(p.shogiMoves),`${n(p.shogiMoves)}步／吃子${n(p.shogiCaptures)}／打入${n(p.shogiDrops)}／安全突入${n(p.shogiTryWins)}；捕将压力与保留资源倾向已合流。`,{boardPressure:rate(n(p.shogiCaptures)+n(p.shogiDrops),p.shogiMoves),informationSeeking:rate(p.shogiUndos,p.shogiMoves)});
  add('nineGridFlip','九宫翻色棋',n(p.flipMoves),`${n(p.flipMoves)}次落子／翻色${n(p.flipCaptured)}／角落${n(p.flipCornerMoves)}／透视${n(p.flipPeeks)}；角落保守度${pct(rate(p.flipCornerMoves,p.flipMoves))}。`,{boardPressure:bounded((1-rate(p.flipCornerMoves,p.flipMoves)+rate(p.flipCaptured,p.flipMoves))/2),informationSeeking:rate(p.flipPeeks,p.flipMoves)});
  const average=(metric:Metric)=>values[metric].length?values[metric].reduce((a,b)=>a+b,0)/values[metric].length:.5;
  const expandedSamples=games.filter(g=>!['blindAuction','minorityGame','blackAndWhite'].includes(g.id)).reduce((sum,g)=>Math.min(Number.MAX_SAFE_INTEGER,sum+g.samples),0);
  return {games,coveredGames:games.filter(g=>g.ready).length,expandedSamples,calculation:average('calculation'),aggression:average('aggression'),deception:average('deception'),betrayal:average('betrayal'),boardPressure:average('boardPressure'),informationSeeking:average('informationSeeking')};
}
