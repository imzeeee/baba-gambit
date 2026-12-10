/** Shared audit constants; these carry no rules or persisted game state. */
export const PAPER_PALETTE={canvas:'#F5EDE0',card:'#FBF7EF',recess:'#E9DFCB',ink:'#2B241E',muted:'#6A5C4E',red:'#C84B31',yellow:'#D69528',green:'#4D863C',poison:'#5BA834',blue:'#3E5C6E'} as const;
export function rgb(hex:string):[number,number,number]{const h=hex.replace('#','');if(!/^[\da-f]{6}$/i.test(h))throw Error('Expected opaque six-digit ink');return[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)) as [number,number,number];}
export function luminance(hex:string){const v=rgb(hex).map(n=>{const c=n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});return .2126*v[0]!+.7152*v[1]!+.0722*v[2]!;}
export function contrastRatio(a:string,b:string){const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function mixInk(a:string,b:string,portion:number){const p=Math.max(0,Math.min(1,portion)),x=rgb(a),y=rgb(b);return '#'+x.map((v,i)=>Math.round(v*p+y[i]!*(1-p)).toString(16).padStart(2,'0')).join('');}
/** The existing survivor-derived scalar is unchanged; only its paper presentation differs. */
export function paperLight(level:number){const n=Number.isFinite(level)?Math.max(0,Math.min(1,level)):0;return{level:n,bleach:n*.18,spotlight:n*.16,vignette:n*.13,poison:n>.65?(n-.65)/.35*.11:0,shadowY:3-n};}
