/** Physical card IDs are identical in the two independent packs. A is 1 for metal sums. */
export const AIR_PACK=Array.from({length:52},(_,i)=>i);
export const airRank=(card:number)=>card%13+1;
export const airSuit=(card:number)=>Math.floor(card/13);
export const airCardName=(card:number)=>['♠','♥','♣','♦'][airSuit(card)]+(['','A','2','3','4','5','6','7','8','9','10','J','Q','K'][airRank(card)]??'?');
export const airSum=(cards:readonly number[])=>cards.reduce((n,c)=>n+airRank(c),0);
export const AIR_CATEGORIES=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺']as const;
export function rankAirHand(cards:readonly number[]){
 if(cards.length!==5||new Set(cards).size!==5||cards.some(c=>!Number.isInteger(c)||c<0||c>51))throw Error('须选五张不同的实体牌。');
 const ranks=cards.map(c=>airRank(c)===1?14:airRank(c)).sort((a,b)=>b-a),groups=[...new Set(ranks)].map(r=>({r,n:ranks.filter(v=>v===r).length})).sort((a,b)=>b.n-a.n||b.r-a.r),flush=cards.every(c=>airSuit(c)===airSuit(cards[0]!)),unique=[...new Set(ranks)];
 const straight=unique.length===5?(unique[0]!-unique[4]===4?unique[0]!:unique.join(',')==='14,5,4,3,2'?5:0):0;
 let category=0,tie=ranks;
 if(flush&&straight){category=8;tie=[straight];}else if(groups[0]!.n===4){category=7;tie=groups.map(g=>g.r);}else if(groups[0]!.n===3&&groups[1]!.n===2){category=6;tie=groups.map(g=>g.r);}else if(flush){category=5;}else if(straight){category=4;tie=[straight];}else if(groups[0]!.n===3){category=3;tie=groups.map(g=>g.r);}else if(groups[0]!.n===2&&groups[1]!.n===2){category=2;tie=groups.map(g=>g.r);}else if(groups[0]!.n===2){category=1;tie=groups.map(g=>g.r);}
 const score=[category,...tie,...Array(5-tie.length).fill(0)].reduce((n,r)=>n*15+r,0);return {category,name:AIR_CATEGORIES[category]!,tie,score};
}
const countsOf=(pool:readonly number[])=>Array.from({length:13},(_,i)=>pool.filter(c=>airRank(c)===i+1).length);
function bound(counts:readonly number[],need:number,high=false,start=0){let total=0,left=need;for(let n=0;n<13&&left;n++){const i=high?12-n:n;if(i<start)continue;const take=Math.min(left,counts[i]!);total+=(i+1)*take;left-=take;}return left?null:total;}
const patternsCache=new Map<string,number[][]>();
/** Rank multiset search: at most 6,188 five-rank patterns, not 52 choose 5. */
function rankPatterns(counts:readonly number[],target:number):number[][]{
 const key=counts.join('')+':'+target,cached=patternsCache.get(key);if(cached)return cached;
 const result:number[][]=[],c=[...counts],path:number[]=[];
 const visit=(start:number,left:number,sum:number)=>{if(!left){if(!sum)result.push([...path]);return;}const low=bound(c,left,false,start),high=bound(c,left,true,start);if(low===null||high===null||sum<low||sum>high)return;for(let i=start;i<13;i++){if(!c[i]||i+1>sum)continue;c[i]!--;path.push(i);visit(i,left-1,sum-i-1);path.pop();c[i]!++;}};visit(0,5,target);
 if(patternsCache.size>512)patternsCache.clear();patternsCache.set(key,result);return result;
}
const feasibilityCache=new Map<string,boolean>();
export function canCompleteAir(pool:readonly number[],targets:readonly number[]):boolean{
 if(pool.length<targets.length*5||new Set(pool).size!==pool.length)return false;const counts=countsOf(pool);
 const solve=(c:number[],ts:number[]):boolean=>{if(!ts.length)return true;const key=c.join('')+':'+ts.join(','),cached=feasibilityCache.get(key);if(cached!==undefined)return cached;
  const low=bound(c,5),high=bound(c,5,true);if(low===null||high===null||ts[0]!<low||ts.at(-1)!>high){feasibilityCache.set(key,false);return false;}
  // The extreme target has the fewest degrees of freedom; inspect both ends before branching.
  const first=rankPatterns(c,ts[0]!),last=ts.length>1?rankPatterns(c,ts.at(-1)!):first,index=last.length<first.length?ts.length-1:0,patterns=index?last:first,rest=ts.filter((_,i)=>i!==index);
  for(const pattern of patterns){for(const rank of pattern)c[rank]!--;const ok=solve(c,rest);for(const rank of pattern)c[rank]!++;if(ok){if(feasibilityCache.size>10000)feasibilityCache.clear();feasibilityCache.set(key,true);return true;}}
  feasibilityCache.set(key,false);return false;
 };return solve(counts,[...targets].sort((a,b)=>a-b));
}
export function airSafeSelection(pool:readonly number[],selected:readonly number[],target:number,future:readonly number[]){return selected.length===5&&new Set(selected).size===5&&selected.every(c=>pool.includes(c))&&airSum(selected)===target&&canCompleteAir(pool.filter(c=>!selected.includes(c)),future);}
/** Enumerate all rank patterns; suits only affect flush and collision risk, not rank tie-breaks. */
const combinationCache=new Map<string,number[][]>();
export function airCombinations(pool:readonly number[],target:number,future:readonly number[]=[],avoid:readonly number[]=[]):number[][]{
 const cacheKey=[...pool].sort((a,b)=>a-b).join(',')+':'+target+':'+[...future].sort((a,b)=>a-b).join(',')+':'+[...avoid].sort((a,b)=>a-b).join(','),cached=combinationCache.get(cacheKey);if(cached)return cached.map(c=>[...c]);
 const rows:{cards:number[];score:number;hits:number}[]=[],byRank=Array.from({length:13},(_,r)=>pool.filter(c=>airRank(c)===r+1));
 for(const pattern of rankPatterns(countsOf(pool),target)){
  const canonical:number[]=[],used=new Set<number>();for(const rank of pattern){const card=byRank[rank]!.find(c=>!used.has(c))!;used.add(card);canonical.push(card);}if(!canCompleteAir(pool.filter(c=>!canonical.includes(c)),future))continue;
  const candidates:number[][]=[canonical];
  for(let shift=1;shift<4;shift++){const chosen:number[]=[];for(const rank of pattern){const cards=[...byRank[rank]!].sort((a,b)=>(Number(avoid.includes(a))-Number(avoid.includes(b)))||((airSuit(a)+shift)%4-(airSuit(b)+shift)%4));chosen.push(cards.find(c=>!chosen.includes(c))!);}candidates.push(chosen);}
  if(new Set(pattern).size===5)for(let suit=0;suit<4;suit++){const suited=pattern.map(r=>byRank[r]!.find(c=>airSuit(c)===suit));if(suited.every(c=>c!==undefined))candidates.push(suited as number[]);}
  for(const cards of candidates)rows.push({cards,score:rankAirHand(cards).score,hits:cards.filter(c=>avoid.includes(c)).length});
 }
 rows.sort((a,b)=>b.score-a.score||a.hits-b.hits||a.cards.join(',').localeCompare(b.cards.join(',')));const seen=new Set<string>(),result:number[][]=[];for(const r of rows){const key=[...r.cards].sort((a,b)=>a-b).join(',');if(seen.has(key))continue;seen.add(key);result.push(r.cards);if(result.length===32)break;}if(combinationCache.size>=64)combinationCache.clear();combinationCache.set(cacheKey,result);return result.map(c=>[...c]);
}
export const airHighestCategory=(pool:readonly number[],target:number)=>{const options=airCombinations(pool,target);return options.length?rankAirHand(options[0]!).name:'无合法五牌';};

/** Search-only shortlist: bounded rank patterns, with the same exact future-solvability guard. */
export function airSearchCombinations(pool:readonly number[],target:number,future:readonly number[]):number[][] {
 const byRank=Array.from({length:13},(_,r)=>pool.filter(c=>airRank(c)===r+1));
 const patterns=rankPatterns(countsOf(pool),target).map(pattern=>{const used=new Set<number>(),cards=pattern.map(r=>{const c=byRank[r]!.find(v=>!used.has(v))!;used.add(c);return c;});return {pattern,cards,score:rankAirHand(cards).score};}).sort((a,b)=>b.score-a.score);
 const result:{cards:number[];score:number}[]=[];let accepted=0;
 for(const row of patterns){if(!canCompleteAir(pool.filter(c=>!row.cards.includes(c)),future))continue;accepted++;const variants=[row.cards];
  for(let shift=1;shift<4;shift++){const used=new Set<number>();variants.push(row.pattern.map(r=>{const cards=byRank[r]!,card=[...cards].sort((a,b)=>(airSuit(a)+shift)%4-(airSuit(b)+shift)%4).find(c=>!used.has(c))!;used.add(card);return card;}));}
  for(const cards of variants)result.push({cards,score:rankAirHand(cards).score});if(accepted>=8)break;
 }
 result.sort((a,b)=>b.score-a.score);const seen=new Set<string>();return result.filter(r=>{const key=r.cards.join(',');if(seen.has(key))return false;seen.add(key);return true;}).slice(0,12).map(r=>r.cards);
}
