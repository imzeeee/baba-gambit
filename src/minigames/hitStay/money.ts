/** Exact rational chips. BigInt is temporary; persisted values are canonical JSON strings. */
export type HitMoney=string;
const gcd=(a:bigint,b:bigint):bigint=>b===0n?(a<0n?-a:a):gcd(b,a%b);
export function hitMoney(n:number|bigint,d:number|bigint=1):HitMoney{let a=BigInt(n),b=BigInt(d);if(!b)throw Error('筹码分母不能为零。');if(b<0n){a=-a;b=-b;}const g=gcd(a,b);return `${a/g}/${b/g}`;}
const parts=(a:HitMoney)=>{if(typeof a!=='string'||a.length>100||!/^[-]?\d+\/[1-9]\d*$/.test(a))throw Error('筹码凭据无效。');const [n,d]=a.split('/');return [BigInt(n!),BigInt(d!)] as const;};
export const addHit=(a:HitMoney,b:HitMoney):HitMoney=>{const [x,y]=parts(a),[u,v]=parts(b);return hitMoney(x*v+u*y,y*v);};
export const subHit=(a:HitMoney,b:HitMoney):HitMoney=>{const [x,y]=parts(a),[u,v]=parts(b);return hitMoney(x*v-u*y,y*v);};
export const compareHit=(a:HitMoney,b:HitMoney):number=>{const[x,y]=parts(a),[u,v]=parts(b),z=x*v-u*y;return z<0n?-1:z>0n?1:0;};
export const minHit=(...v:HitMoney[])=>v.reduce((a,b)=>compareHit(a,b)<0?a:b);
export const shareHit=(a:HitMoney,n:number)=>{const[x,y]=parts(a);return hitMoney(x,y*BigInt(n));};
export const numberHit=(a:HitMoney)=>{const[x,y]=parts(a);return Number(x)/Number(y);};
export const formatHitMoney=(a:HitMoney)=>{const[x,y]=parts(a);return y===1n?String(x):`${x}/${y}`;};
export const validHitMoney=(a:unknown):a is HitMoney=>{try{return typeof a==='string'&&hitMoney(...parts(a))===a;}catch{return false;}};
