/** Exact minimax value for 1x1, 1x2, 2x1 and 2x2 zero-sum matrices. */
export function smallMatrixValue(matrix:readonly (readonly number[])[]):number {
 if(matrix.length===1)return Math.min(...matrix[0]!);
 if(matrix[0]!.length===1)return Math.max(...matrix.map(row=>row[0]!));
 if(matrix.length!==2||matrix[0]!.length!==2)throw Error('Continuation supports at most two remaining jar bands.');
 const [[a,b],[c,d]]=matrix as readonly [readonly [number,number],readonly [number,number]],lower=Math.max(Math.min(a,b),Math.min(c,d)),upper=Math.min(Math.max(a,c),Math.max(b,d));
 if(Math.abs(upper-lower)<1e-12)return (lower+upper)/2;
 const denominator=a-b-c+d,p=(d-c)/denominator,q=(d-b)/denominator;
 return p>=0&&p<=1&&q>=0&&q<=1?(a*d-b*c)/denominator:lower;
}
const cache=new Map<string,number>();
const outcome=(a:number,b:number)=>a===b?0:a>b?1:-1;
/** Exact two-ply resource depletion after a sampled hidden-type showdown.
 * A card cannot be reused. Both players optimize the remaining match, with the
 * printed lower-opened-sum tiebreak. It is an offline bucket model, not a browser search. */
export function gradationContinuation(own:readonly number[],enemy:readonly number[],difference=0,openedDifference=0):number {
 const key=`${own.join(',')}:${enemy.join(',')}:${difference}:${openedDifference}`,prior=cache.get(key);if(prior!==undefined)return prior;
 if(!own.length||!enemy.length){const result=difference!==0?Math.sign(difference):openedDifference!==0?-Math.sign(openedDifference):0;cache.set(key,result);return result;}
 const matrix=own.map((a,i)=>enemy.map((b,j)=>gradationContinuation(own.filter((_,k)=>k!==i),enemy.filter((_,k)=>k!==j),difference+outcome(a,b),openedDifference+a-b))),value=smallMatrixValue(matrix);cache.set(key,value);return value;
}
