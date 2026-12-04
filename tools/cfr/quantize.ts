/** Largest-remainder quantization; dropping a small tail never leaves a zero-sum row. */
export function quantizeStrategy(probabilities:readonly number[],scale=100,minimum=.01):number[]{
 if(!probabilities.length||!Number.isSafeInteger(scale)||scale<1||!Number.isFinite(minimum)||minimum<0||minimum>=1||probabilities.some(v=>!Number.isFinite(v)||v<0))throw Error('Invalid quantization input.');
 const sum=probabilities.reduce((a,b)=>a+b,0);if(sum<=0)throw Error('A strategy must have positive probability.');
 const normalized=probabilities.map(p=>p/sum),kept=normalized.map(p=>p+1e-15>=minimum?p:0);
 if(!kept.some(p=>p>0)){let best=0;normalized.forEach((p,i)=>{if(p>normalized[best]!)best=i;});kept[best]=1;}
 const total=kept.reduce((a,b)=>a+b,0),exact=kept.map(p=>p/total*scale),result=exact.map(Math.floor),remaining=scale-result.reduce((a,b)=>a+b,0),order=exact.map((value,index)=>({index,fraction:value-result[index]!})).sort((a,b)=>b.fraction-a.fraction||a.index-b.index);
 for(let i=0;i<remaining;i++)result[order[i]!.index]!++;return result;
}
