import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';

export const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
/** A selector can still match the old document immediately after Page.reload. */
export function withNavigation(rawSend){
  let serial=0;
  return async(method,params={})=>{
    if(method!=='Page.navigate'&&method!=='Page.reload')return rawSend(method,params);
    const token=`qa-document-${++serial}-${Date.now()}`;
    await rawSend('Runtime.evaluate',{expression:`window.__qaDocumentToken=${JSON.stringify(token)}`});
    const result=await rawSend(method,params);
    for(let i=0;i<300;i++){
      try{const receipt=await rawSend('Runtime.evaluate',{expression:`window.__qaDocumentToken!==${JSON.stringify(token)}&&document.readyState==='complete'`,returnByValue:true});if(receipt.result?.value)return result;}catch{/* New document replaces the previous execution context. */}
      await pause(50);
    }
    throw Error(`Navigation did not finish: ${method}`);
  };
}
/** Each suite has a separate profile. This helper never connects to a visible browser. */
export async function headlessClient(root,port=9233){
  mkdirSync(new URL('screenshots/',root),{recursive:true});
  const profile=decodeURIComponent(new URL(`profile-${port}/`,root).pathname).replace(/^\//,'').replaceAll('/','\\');
  const chrome=spawn(process.env.BROWSER_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--mute-audio','--disable-gpu','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--no-first-run','--no-default-browser-check',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
  const errors=[];let ws;
  try{
    let pages;for(let i=0;i<100;i++){try{pages=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();if(pages.length)break;}catch{}await pause(100);}
    if(!pages?.length)throw Error('Headless browser did not start');
    ws=new WebSocket(pages.find(page=>page.type==='page').webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    let sequence=0;const pending=new Map();
    ws.onmessage=event=>{const message=JSON.parse(event.data);if(message.id){const receipt=pending.get(message.id);pending.delete(message.id);message.error?receipt?.reject(message.error):receipt?.resolve(message.result);}
      else if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description??message.params.exceptionDetails.text);
      else if(message.method==='Runtime.consoleAPICalled'&&message.params.type==='error')errors.push(message.params.args.map(arg=>arg.value??arg.description??'').join(' '));
      else if(message.method==='Log.entryAdded'&&message.params.entry.level==='error')errors.push(message.params.entry.text);};
    const send=withNavigation((method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));}));
    const ev=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);return result.result.value;};
    const wait=async expression=>{for(let i=0;i<160;i++){if(await ev(`Boolean(${expression})`))return;await pause(65);}throw Error(`Timeout: ${expression}\n${await ev('document.body.innerText.slice(-1500)')}`);};
    const press=async selector=>{await ev(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:'nearest'})`);await pause(80);const p=await ev(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});if(!node||node.disabled)throw Error('Missing control '+${JSON.stringify(selector)});node.scrollIntoView({block:'nearest'});const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);if(!hit||!node.contains(hit))throw Error('Blocked control '+${JSON.stringify(selector)}+' by '+hit?.tagName+'.'+hit?.className+' at '+x+','+y);return{x,y};})()`);await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});await pause(100);};
    const click=async text=>{text=await ev(`document.querySelector('[data-title-action]')?({"继续游戏":"继续清算","开始新赛季":"开始新局","黑箱档案与图鉴":"黑箱档案"}[${JSON.stringify(text)}]??${JSON.stringify(text)}):${JSON.stringify(text)}`);const mark=`qa32-${Date.now()}`;await ev(`(()=>{const node=[...document.querySelectorAll('button')].find(n=>!n.disabled&&n.getClientRects().length&&(n.textContent.trim()===${JSON.stringify(text)}||n.querySelector('b')?.textContent.trim()===${JSON.stringify(text)}||n.textContent.includes(${JSON.stringify(text)})));if(!node)throw Error('Missing button '+${JSON.stringify(text)});node.setAttribute('data-qa32',${JSON.stringify(mark)});})()`);await press(`[data-qa32="${mark}"]`);};
    const key=async key=>{const number=key===' '?32:key==='Enter'?13:key==='Escape'?27:39,code=key===' '?'Space':key;await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:number});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:number});await pause(100);};
    const viewport=async(width,height=width<400?844:800)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await pause(100);};
    const screenshot=async name=>{const data=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(new URL(`screenshots/${name}.png`,root),Buffer.from(data.data,'base64'));};
    await send('Runtime.enable');await send('Log.enable');await send('Page.enable');
    return {send,ev,wait,press,click,key,viewport,screenshot,errors,close:()=>{ws?.close();chrome.kill();}};
  }catch(error){ws?.close();chrome.kill();throw error;}
}

export function inspectStoryLayout(){
  const issues=[],visible=node=>node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'&&!node.closest('[hidden],[aria-hidden="true"]');
  if(document.documentElement.scrollWidth>innerWidth+1)issues.push('document horizontal overflow');
  const scope=document.querySelector('.v32-dossier-desk,.v32-prologue,.v32-ending-book,.v33-mainline,.v2-collection');
  if(!scope)return ['story surface missing'];
  const all=[scope,...scope.querySelectorAll('*')];
  for(const node of all){
    if(!visible(node)||node.namespaceURI!=='http://www.w3.org/1999/xhtml')continue;
    const style=getComputedStyle(node),r=node.getBoundingClientRect(),text=[...node.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
    if(text&&(/hidden|clip/.test(style.overflowX)&&node.scrollWidth>node.clientWidth+1||/hidden|clip/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1))issues.push(`text clipped: ${node.textContent.trim().slice(0,40)}`);
    if(text){for(let parent=node.parentElement;parent;parent=parent.parentElement){const boundary=parent.getBoundingClientRect(),clip=getComputedStyle(parent);if(/hidden|clip/.test(clip.overflowX)&&(r.left<boundary.left-1||r.right>boundary.right+1)||/hidden|clip/.test(clip.overflowY)&&(r.top<boundary.top-1||r.bottom>boundary.bottom+1)){issues.push(`text outside clipping parent: ${node.textContent.trim().slice(0,40)}`);break;}if(parent===scope)break;}}
    if(node.tagName==='BUTTON'&&!node.disabled&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth){const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(hit&&!node.contains(hit)&&!hit.contains(node))issues.push(`button obscured: ${node.textContent.trim()}`);}
  }
  // Scene SVGs are decorative for accessibility, but their drawn labels must remain readable.
  // `slice` may crop SVG <text> even though every HTML text box passes the checks above.
  for(const text of scope.querySelectorAll('.v32-story-scene.revealed svg.v32-scene-art text')){
    const svg=text.ownerSVGElement;if(!svg?.getClientRects().length||getComputedStyle(svg).visibility==='hidden')continue;
    const label=text.getBoundingClientRect(),viewport=svg.getBoundingClientRect();
    if(label.left<viewport.left-1||label.right>viewport.right+1||label.top<viewport.top-1||label.bottom>viewport.bottom+1)
      issues.push(`SVG label cropped by scene viewport: ${text.textContent.trim()}`);
  }
  const book=document.querySelector('.v32-comic-page');
  if(book&&book.scrollWidth>book.clientWidth+1)issues.push('comic frame creates a horizontal scrollbar');
  if(scope.classList.contains('v32-prologue')&&(scope.scrollHeight>scope.clientHeight+1||scope.scrollWidth>scope.clientWidth+1))issues.push('broken-frame art creates an outer scrollbar');
  return issues;
}
