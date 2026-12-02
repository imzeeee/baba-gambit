/** Shared strict viewport, clipping and control hit-test audit. */
export function inspectBattleLayout() {
  const issues=[], visible=node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'&&!node.closest('[hidden],[aria-hidden="true"]');
  const stage=document.querySelector('.battle-stage'), frame=document.querySelector('.battle-frame');
  if(!frame||!stage)return {width:innerWidth,height:innerHeight,issues:['battle frame missing']};
  const desktop=innerWidth>=1000,doc=document.documentElement;
  if(doc.scrollWidth>innerWidth)issues.push(`page horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
  if(desktop&&doc.scrollHeight>innerHeight)issues.push(`desktop page vertical scroll ${doc.scrollHeight}/${innerHeight}`);
  const frameBounds=frame.getBoundingClientRect();
  if(desktop&&(frameBounds.top<-.5||frameBounds.bottom>innerHeight+.5))issues.push(`battle frame outside viewport ${frameBounds.top}/${frameBounds.bottom}`);
  const bounds=stage.getBoundingClientRect(),controls=[],out=(r,b,axis)=>axis==='x'?r.left<b.left-1||r.right>b.right+1:r.top<b.top-1||r.bottom>b.bottom+1;
  const clipped=(node,r)=>{for(let parent=node.parentElement;parent&&stage.contains(parent);parent=parent.parentElement){const b=parent.getBoundingClientRect(),cs=getComputedStyle(parent);if(/hidden|clip/.test(cs.overflowX)&&out(r,b,'x')||/hidden|clip/.test(cs.overflowY)&&out(r,b,'y'))return true;}return false;};
  let htmlTextCount=0,svgTextCount=0,hitTestCount=0;
  for(const node of stage.querySelectorAll('*')){
    if(!visible(node))continue;
    const r=node.getBoundingClientRect(),cs=getComputedStyle(node);
    if(node.namespaceURI==='http://www.w3.org/1999/xhtml'){
      const textNodes=[...node.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim());
      if(r.width>1&&out(r,bounds,'x'))issues.push(`stage horizontal overflow: ${node.tagName}.${String(node.className).slice(0,35)}`);
      if(textNodes.length&&(/hidden|clip/.test(cs.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(cs.overflowY)&&node.scrollHeight>node.clientHeight+1))issues.push(`text clipped: ${node.textContent.trim().slice(0,45)}`);
      for(const textNode of textNodes){htmlTextCount++;const range=document.createRange();range.selectNodeContents(textNode);if([...range.getClientRects()].some(rect=>rect.width>0&&clipped(node,rect)))issues.push(`text outside clipping parent: ${textNode.textContent.trim().slice(0,45)}`);}
      if(['BUTTON','INPUT','SELECT'].includes(node.tagName)){
        if(desktop&&!node.disabled&&(r.top<bounds.top-1||r.bottom>innerHeight+1))issues.push(`desktop core control outside first screen: ${node.textContent.trim().slice(0,45)||node.ariaLabel}`);
        if(!node.disabled&&r.width&&r.height){controls.push(node);if(r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight){hitTestCount++;const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(!hit||!node.contains(hit))issues.push(`blocked core control: ${node.textContent.trim().slice(0,45)||node.ariaLabel}`);}}
      }
    }else if(node.tagName.toLowerCase()==='text'){
      svgTextCount++;const svg=node.ownerSVGElement,b=svg?.getBoundingClientRect();if(b&&(out(r,b,'x')||out(r,b,'y'))||clipped(node,r))issues.push(`SVG label clipped: ${node.textContent.trim().slice(0,45)}`);
    }
  }
  for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){
    const a=controls[i],b=controls[j];if(a.contains(b)||b.contains(a))continue;
    const x=a.getBoundingClientRect(),y=b.getBoundingClientRect(),w=Math.min(x.right,y.right)-Math.max(x.left,y.left),h=Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top);
    if(w>1&&h>1)issues.push(`overlapping core controls: ${a.textContent.trim().slice(0,24)||a.ariaLabel} / ${b.textContent.trim().slice(0,24)||b.ariaLabel}`);
  }
  return {width:innerWidth,height:innerHeight,document:{scrollHeight:doc.scrollHeight,scrollWidth:doc.scrollWidth},stage:{top:bounds.top,bottom:bounds.bottom,width:bounds.width},audited:{htmlTextCount,svgTextCount,hitTestCount},issues:[...new Set(issues)]};
}
