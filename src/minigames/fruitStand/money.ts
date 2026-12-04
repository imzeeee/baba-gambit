/** Exact, JSON-safe market receipts. BigInts never enter a persisted checkpoint. */
export type FruitMoney=string;
const gcd=(a:bigint,b:bigint):bigint=>b===0n?(a<0n?-a:a):gcd(b,a%b);
export function fruitMoney(n:number|bigint,d:number|bigint=1):FruitMoney {let a=BigInt(n),b=BigInt(d);if(!b)throw Error('账款分母不能为零。');if(b<0n){a=-a;b=-b;}const g=gcd(a,b);return `${a/g}/${b/g}`;}
const parts=(a:FruitMoney)=>{if(typeof a!=='string'||a.length>100||!/^[-]?\d+\/[1-9]\d*$/.test(a))throw Error('账款凭据无效。');const[n,d]=a.split('/');return[BigInt(n!),BigInt(d!)]as const;};
export const addFruit=(a:FruitMoney,b:FruitMoney)=>{const[x,y]=parts(a),[u,v]=parts(b);return fruitMoney(x*v+u*y,y*v);};
export const compareFruit=(a:FruitMoney,b:FruitMoney)=>{const[x,y]=parts(a),[u,v]=parts(b),z=x*v-u*y;return z<0n?-1:z>0n?1:0;};
export const numberFruit=(a:FruitMoney)=>{const[x,y]=parts(a);return Number(x)/Number(y);};
export const formatFruitMoney=(a:FruitMoney)=>{const[x,y]=parts(a);return y===1n?String(x):`${x}/${y}`;};
export const validFruitMoney=(a:unknown):a is FruitMoney=>{try{return typeof a==='string'&&fruitMoney(...parts(a))===a;}catch{return false;}};
