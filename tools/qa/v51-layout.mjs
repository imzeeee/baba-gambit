// Executed in the isolated Chromium page. Only the ledger rail can scroll horizontally.
export function audit(selector){
  const root=document.querySelector(selector),doc=document.documentElement,issues=[];
  if(doc.scrollWidth>innerWidth||innerWidth>=768&&doc.scrollHeight>innerHeight)issues.push('document');
  const frame=root.getBoundingClientRect();
  if(frame.x<-.5||frame.y<-.5||frame.right>innerWidth+.5||frame.bottom>innerHeight+.5)issues.push('offscreen '+selector);
  for(const n of [root,...root.querySelectorAll('*')]){
    if(!n.getClientRects().length||n.closest('.sr-only,[hidden]')||getComputedStyle(n).visibility==='hidden')continue;
    if(!n.matches("[data-pcs-rail]")&&n instanceof HTMLElement&&n.clientWidth&&/auto|scroll/.test(getComputedStyle(n).overflowX)&&n.scrollWidth>n.clientWidth+1)issues.push('scroll '+n.className);
    if(n.matches('[data-paper] text,[data-beat] text')){
      const r=n.getBoundingClientRect(),svg=n.ownerSVGElement.getBoundingClientRect();
      if(r.left<svg.left-1||r.top<svg.top-1||r.right>svg.right+1||r.bottom>svg.bottom+1)issues.push('paper clipping '+n.textContent);
    }
    if(!(n instanceof HTMLElement))continue;
    for(const t of n.childNodes){
      if(t.nodeType!==3||!t.textContent.trim())continue;
      const range=document.createRange();range.selectNodeContents(t);
      for(const r of range.getClientRects()){
        for(let p=n;p;p=p.parentElement){
          const cs=getComputedStyle(p),box=p.getBoundingClientRect();
          if(/hidden|clip/.test(cs.overflowX)&&(r.left<box.left-2||r.right>box.right+2)||
             /hidden|clip/.test(cs.overflowY)&&(r.top<box.top-2||r.bottom>box.bottom+2)){
             issues.push('clipped '+t.textContent.slice(0,15)+' in '+p.className);break;
          }
          if(p===root||/auto|scroll/.test(cs.overflowY))break;
        }
      }
    }
  }
  return [...new Set(issues)];
}
