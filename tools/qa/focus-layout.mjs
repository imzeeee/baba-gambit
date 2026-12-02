/** Strict focus-surface inspector shared by release sweeps. */
export function inspectFocusLayout(){
  const issues=[],doc=document.documentElement,desktop=innerWidth>=1000;
  const scope=document.querySelector('[data-title-modal],.presentation-ending[data-ending-reading="true"],.social-focus-frame .battle-drawer,.social-negotiation-overlay .battle-drawer,.social-intel-overlay .battle-drawer,.social-memory-overlay .battle-drawer,.phase-focus-drawer,.night-terminal-overlay [role="dialog"]')??document.querySelector('.v32-dossier-desk,.social-focus-frame,.phase-focus-frame,.v33-title-screen,.v32-comic-overlay,.v32-epilogue,.v32-comic-book,.ending-screen,.ov-ending,.release-ending-frame,.presentation-ending,.v32-ending-book');
  const label=node=>(node.getAttribute('aria-label')??node.textContent??'').trim().replace(/\s+/g,' ').slice(0,85);
  const visible=node=>{
    if(!node.getClientRects().length||getComputedStyle(node).visibility==='hidden'||node.closest('[hidden],[inert],[aria-hidden="true"]'))return false;
    for(let p=node;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(node))return false;
    return true;
  };
  const scrolls=(node,axis)=>/auto|scroll/.test(getComputedStyle(node)[axis==='x'?'overflowX':'overflowY'])&&node[axis==='x'?'scrollWidth':'scrollHeight']>node[axis==='x'?'clientWidth':'clientHeight']+1;
  const reachable=(node,axis)=>{for(let p=node.parentElement;p;p=p.parentElement)if(scrolls(p,axis))return true;return !desktop&&axis==='y';};
  const inScrollClip=node=>{const r=node.getBoundingClientRect();for(let p=node.parentElement;p;p=p.parentElement){const b=p.getBoundingClientRect();if(scrolls(p,'x')&&(r.right>b.right||r.left<b.left)||scrolls(p,'y')&&(r.top<b.top||r.bottom>b.bottom))return true;}return false;};
  if(doc.scrollWidth>innerWidth)issues.push(`document horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
  if(desktop&&doc.scrollHeight>innerHeight)issues.push(`document vertical overflow ${doc.scrollHeight}/${innerHeight}`);
  if(!scope)return{width:innerWidth,height:innerHeight,documentWidth:doc.scrollWidth,documentHeight:doc.scrollHeight,issues:[...issues,'focus surface missing']};
  const scopeRect=scope.getBoundingClientRect();
  if(desktop&&(scopeRect.top<-.5||scopeRect.bottom>innerHeight+.5))issues.push(`focus surface outside viewport ${scopeRect.top}/${scopeRect.bottom}`);
  if(scope.matches('[role="dialog"]')&&(scopeRect.left<0||scopeRect.right>innerWidth||scopeRect.top<0||scopeRect.bottom>innerHeight))issues.push('dialog outside viewport');
  let htmlTextCount=0,svgTextCount=0,controlCount=0;
  for(const node of [scope,...scope.querySelectorAll('*')]){
    if(!visible(node))continue;
    const r=node.getBoundingClientRect(),style=getComputedStyle(node),html=node.namespaceURI==='http://www.w3.org/1999/xhtml';
    const ownText=html&&[...node.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
    if(ownText){
      htmlTextCount++;
      if(/hidden|clip/.test(style.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1)issues.push(`HTML text clipped: ${label(node)}`);
      // A scroll container protects descendants that can be brought into view. A hidden clip does not.
      let scrollX=false,scrollY=false;
      for(let p=node.parentElement;p;p=p.parentElement){
        const b=p.getBoundingClientRect(),s=getComputedStyle(p);
        if(!scrollX&&/hidden|clip/.test(s.overflowX)&&(r.left<b.left-2||r.right>b.right+2))issues.push(`HTML text outside x clipping parent: ${label(node)}`);
        if(!scrollY&&/hidden|clip/.test(s.overflowY)&&(r.top<b.top-2||r.bottom>b.bottom+2))issues.push(`HTML text outside y clipping parent: ${label(node)}`);
        scrollX ||= scrolls(p,'x');scrollY ||= scrolls(p,'y');
        if(p===scope)break;
      }
    }
    if(node.tagName.toLowerCase()==='text'&&node.ownerSVGElement){
      svgTextCount++;const b=node.ownerSVGElement.getBoundingClientRect();
      if(r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1)issues.push(`SVG text clipped: ${label(node)}`);
    }
    if(!html||!node.matches('button,select,input,summary,a[href]')||node.disabled)continue;
    controlCount++;
    if(r.width<1||r.height<1)issues.push(`zero-size control: ${label(node)}`);
    if((r.left<-.5||r.right>innerWidth+.5)&&!reachable(node,'x'))issues.push(`control outside horizontal bounds: ${label(node)}`);
    if((r.top<-.5||r.bottom>innerHeight+.5)&&!reachable(node,'y'))issues.push(`control outside vertical bounds: ${label(node)}`);
    if(r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&!inScrollClip(node)){
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      if(!hit||!node.contains(hit)&&!hit.contains(node))issues.push(`blocked control: ${label(node)} by ${hit?.tagName}.${hit?.className}`);
    }
  }
  const core=document.querySelector('[data-core-actions]');
  if(desktop&&scope.matches('.social-focus-frame,.phase-focus-frame')&&core){const r=core.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight||r.left<0||r.right>innerWidth)issues.push('core actions outside viewport');}
  return{width:innerWidth,height:innerHeight,documentWidth:doc.scrollWidth,documentHeight:doc.scrollHeight,htmlTextCount,svgTextCount,controlCount,issues:[...new Set(issues)]};
}
