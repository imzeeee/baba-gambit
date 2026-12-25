// Run after npm run build: node --import tsx tools/qa/v50-browser.mjs
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {preview} from 'vite';
import {headlessClient,pause} from './headless-client.mjs';
import {b1Fixture,SAVE_STORAGE_KEY} from './v50-fixtures.ts';

const prefix='/baba-gambit/';
const root=new URL('../../artifacts/v5.0-qa/',import.meta.url);
mkdirSync(root,{recursive:true});
const j=JSON.stringify;
const plan=JSON.parse(readFileSync(new URL('../../public/art/map/map-hotspots.json',import.meta.url),'utf8'));
const files=[plan.image,plan.compactImage,'map-hotspots.json'].map(name=>'art/map/'+name);
const viewports=[[1440,900],[1280,720],[1280,800],[390,844],[320,844]];
const report={version:'5.1.0',production:true,checks:[],screenshots:[],consoleErrors:[]};
let browser,server,base,context='准备';
function check(name,ok,details) {
  report.checks.push({context,name,ok,...(details!==undefined?{details}:{})});
  if(!ok)throw Error(`${context} · ${name} ${j(details??'')}`);
}

// Run in the inspected page. Measure the actual image, not the dialog.
// Verify target surface, clip parents, scroll boxes and the seven DOM hit regions.
function measure(selector,rooms) {
  const issues=[],scope=document.querySelector(selector),mobile=innerWidth<768;
  const doc=document.documentElement;
  if(doc.scrollWidth>innerWidth||(!mobile&&doc.scrollHeight>innerHeight))issues.push(`document ${doc.scrollWidth}×${doc.scrollHeight}`);
  const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility==='visible';
  const bounds=scope.getBoundingClientRect();
  if(bounds.left<-.5||bounds.right>innerWidth+.5||bounds.top<-.5||bounds.bottom>innerHeight+.5)issues.push('outside viewport '+selector);
  const img=scope.querySelector('.b1-map img')?.getBoundingClientRect();
  if(img&&Math.abs(img.height-img.width*740/1200)>1)issues.push('wrong image ratio');
  const sizes=[];
  for(const node of [scope,...scope.querySelectorAll('*')]){
    if(!visible(node))continue;
    const r=node.getBoundingClientRect(),css=getComputedStyle(node);
    const text=node.textContent.trim().slice(0,24);
    if(node instanceof HTMLButtonElement) {
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      if(!node.contains(hit))issues.push('covered button '+(node.dataset.zone||text));
      if(mobile&&r.height<44-.01)issues.push(`short button ${node.dataset.zone||text} ${r.height}`);
      if(node.matches('.b1-map button[data-zone]')){
        const {x,y,width,height}=rooms.find(room=>room.id===node.dataset.zone).bbox;
        const error=Math.max(Math.abs(x*img.width+img.x-r.x),Math.abs(y*img.height+img.y-r.y),Math.abs(width*img.width-r.width),Math.abs(height*img.height-r.height));
        sizes.push({zone:node.dataset.zone,height:r.height,error});
        if(error>1||!css.clipPath.startsWith('polygon('))issues.push('misaligned hotspot '+node.dataset.zone);
      }
    }
    if(node instanceof HTMLElement&&node.clientWidth) {
      if(/scroll|auto/.test(css.overflowX)&&node.scrollWidth>node.clientWidth+1)issues.push('horizontal scroll '+node.className);
      if(!mobile&&/scroll|auto/.test(css.overflowY)&&node.scrollHeight>node.clientHeight+1)issues.push('vertical scroll '+node.className);
    }
    for(const child of node.childNodes){
      if(child.nodeType!==3||!child.textContent.trim())continue;
      const range=document.createRange();range.selectNodeContents(child);
      for(const rect of range.getClientRects()){
        if(rect.left<-1||rect.right>innerWidth+1||rect.top<-1||rect.bottom>innerHeight+1)issues.push('offscreen '+text);
        for(let p=node;p;p=p.parentElement){
          const box=p.getBoundingClientRect(),s=getComputedStyle(p);
          if(/clip|hidden/.test(s.overflowX)&&(rect.left<box.left-2||rect.right>box.right+2)||
             /clip|hidden/.test(s.overflowY)&&(rect.top<box.top-2||rect.bottom>box.bottom+2)){
            issues.push('clipped '+text+' by '+p.className); break;
          }
          if(p===scope)break;
        }
      }
    }
  }
  return {issues:[...new Set(issues)],sizes,width:doc.scrollWidth,height:doc.scrollHeight};
}

async function inspect(){
  const {ev,send,wait,press,key,click,viewport,screenshot}=browser;
  const exists=selector=>wait(`document.querySelector(${j(selector)})`);
  const gone=selector=>wait(`!document.querySelector(${j(selector)})`);
  const title=()=>exists('.v33-title-screen');
  const install=async fixture=>{
    // Leave any live run first: its pagehide flush must finish before replacing QA slots.
    await send('Page.navigate',{url:base+'?qa=1'});await title();
    await ev(`localStorage.clear();for(const [k,v] of Object.entries(${j(b1Fixture(fixture))}))localStorage.setItem(k,v)`);
    await send('Page.reload');await title();await pause(120);
  };
  const saved=()=>ev(`localStorage.getItem(${j(SAVE_STORAGE_KEY)})`);
  const shot=async name=>{
    await ev('document.fonts.ready.then(()=>true)');
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await pause(160);
    await screenshot(name);report.screenshots.push(name+'.png');
  };
  const layout=async(selector,name)=>{
    const result=await ev(`(${measure.toString()})(${j(selector)},${j(plan.rooms)})`);
    check(name,!result.issues.length&&(!selector.includes('archives')||result.sizes.length===7),result);
  };
  const interactive='.b1-map[data-mode=interactive]',locator='.b1-map[data-mode=locator]';
  const modal='[data-title-modal=archives]';
  const select=id=>press(`${interactive} button[data-zone="${id}"]`);
  const selected=async id=>{
    await exists(`.b1-card[data-zone="${id}"]`);
    check('选中 '+id,await ev(`document.querySelector('${interactive} button[aria-pressed=true]')?.dataset.zone===${j(id)}`));
  };
  const ready=async mode=>{
    await wait(`(()=>{const img=document.querySelector('${mode} img');return img?.complete&&img.naturalWidth===1200&&img.naturalHeight===740&&img.currentSrc.endsWith(innerWidth<768?'${plan.compactImage}':'${plan.image}');})()`);
    await ev('document.fonts.ready.then(()=>true)');await pause(120);
  };
  const open=async()=>{
    await press('[data-title-action=archives]');await ready(interactive);await selected('Z02_screening');
  };
  const digit=async n=>{
    for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:String(n),code:'Digit'+n,windowsVirtualKeyCode:48+n});
    await pause(65);
  };
  const closeMap=async()=>{await key('Escape');await gone(modal);};
  const back=async()=>{await key('Escape');await ready(interactive);};
  const enter=async(id,target)=>{
    await select(id);await selected(id);await press('.b1-action');await exists(target);
  };
  const location=async(zone,shotName)=>{
    const bar=`[data-b1-location][data-zone="${zone}"]`;
    await exists(bar);await pause(240);
    if(shotName)await shot(shotName+'-bar');
    await layout(bar,'位置条');
    const before=await saved();
    await press(bar+' [data-b1-open]');await ready(locator);
    if(shotName)await shot(shotName+'-locator');
    await layout('[data-b1-dialog]','只读蓝图');
    const room=plan.rooms.find(r=>r.id===zone);
    const marker=await ev(`(()=>{
      const svg=document.querySelector('${locator} .b1-trace');
      const pin=svg.querySelector('.b1-position'),{e:x,f:y}=pin.transform.baseVal.getItem(0).matrix;
      const dialog=document.querySelector('[data-b1-dialog]');
      return {x,y,zone:pin.dataset.current,single:svg.querySelectorAll('.b1-position').length===1,
        macro:dialog.innerText.includes('当前剧情区位')&&!dialog.innerText.includes('本局动线'),
        noRoute:!dialog.querySelector('polyline,.b1-route,.b1-route-key,[data-map-pin]'),
        readOnly:!document.querySelector('${locator} button[data-zone]'),
        still:getComputedStyle(svg.querySelector('.b1-pulse')).animationName==='none'};
    })()`);
    check('剧情区位只有单点，无推测动线',marker.zone===zone&&marker.macro&&marker.noRoute&&marker.single&&
      Math.hypot(marker.x-1200*room.label[0],marker.y+56-740*room.label[1])<1&&
      marker.y-24>740*room.bbox.y&&marker.y+24<740*room.label[1]-22,marker);
    check('只读且静态双圈',marker.readOnly&&marker.still);
    if(zone==='Z03_prep')await press('[data-b1-close]');else await key('Escape');
    await gone('[data-b1-dialog]');await exists(bar);
    check('打开与关闭后四槽逐字节不变',Boolean(before)&&before===await saved());
  };
  const mini='[data-pixel-minimap]';
  const resume='[data-title-action=continue]';
  const continueRoam=async()=>{
    await title();await press(resume);
    await wait('document.querySelector("[data-pixel-canvas]")?.dataset.assetsLoaded==="23"');
    await exists('[data-map-pin]');await pause(350);
  };
  const inspectFoot=()=>{
    const shell=document.querySelector('[data-pixel-explore]');
    const {room,x,y,facing}=shell.dataset;
    const pin=shell.querySelector('[data-map-pin]');
    const center=pin.querySelector('circle').getBoundingClientRect();
    const arrow=pin.querySelector('path').getBoundingClientRect();
    const svg=pin.ownerSVGElement;
    const foot=new DOMPoint(+x,+y).matrixTransform(svg.getScreenCTM());
    const dx=center.x+center.width/2-foot.x,dy=center.y+center.height/2-foot.y;
    const {e,f}=pin.transform.baseVal.getItem(0).matrix;
    const r=svg.getBoundingClientRect();
    return {room,x:+x,y:+y,facing,marker:pin.dataset.room,heading:arrow.x+arrow.width/2<foot.x?'left':'right',
      error:Math.hypot(e-x,f-y),screenError:Math.hypot(dx,dy),inside:center.left>=r.left&&center.right<=r.right&&
      center.top>=r.top&&center.bottom<=r.bottom&&arrow.left>=r.left-.2&&arrow.right<=r.right+.2,
      count:shell.querySelectorAll('[data-map-pin]').length,
      macro:!!shell.querySelector('[data-b1-location],.b1-route,polyline,[role=dialog]')};
  };
  const pinAt=async(name,room)=>{
    const pose=await ev('('+inspectFoot.toString()+')()');
    check(name,pose.room===room&&pose.marker===room&&pose.facing===pose.heading&&pose.error<.02&&
      pose.screenError<.1&&pose.inside&&pose.count===1&&!pose.macro,pose);
    return pose;
  };
  const roam=async(w,h)=>{
    const mobile=w<768, portrait=w===320||w===1440,tag=w+'x'+h;
    await continueRoam();
    const initial=await pinAt('实景初始脚点','potato_box');
    const manual=async()=>JSON.stringify(Object.entries(JSON.parse(await saved()).slots).filter(([k])=>k!=='autosave'));
    const baseline=await manual(),before=await saved();
    const opened=()=>ev('document.querySelector("[data-pixel-minimap]").dataset.open==="true"');
    check('移动端默认紧凑，桌面展开',await opened()===!mobile);
    await layout(mini,'首屏小地图');
    if(mobile)await shot('live-'+tag+'-potato-compact');
    if(!mobile)await press(mini+'>button');
    await press(mini+'>button');
    check('展开不改存档',await opened()&&before===await saved());
    await layout(mini,'五房展开');
    check('展开含五房、圆桌与九个出口',await ev(`(()=>{
      const map=document.querySelector('[data-pixel-minimap]');
      return new Set([...map.querySelectorAll('[data-map-floor]')].map(n=>n.dataset.mapFloor)).size===5&&
       new Set([...map.querySelectorAll('[data-map-door]')].map(n=>n.dataset.mapDoor)).size===9&&
       map.querySelector('[data-map-floor="central_hall"] ellipse')?.getAttribute('rx')==='102';
    })()`));
    if(portrait)await shot('live-'+tag+'-potato-before');
    const keyEvent=(key,down)=>send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key,code:'Key'+key.toUpperCase(),windowsVirtualKeyCode:key.toUpperCase().charCodeAt(0)});
    const move=async(key,test)=>{
      await keyEvent(key,true);
      try{await wait("(()=>{const {room,x,y}=document.querySelector('[data-pixel-explore]').dataset;return "+test+"})()");}
      finally{await keyEvent(key,false);}
      await pause(320);
    };
    await ev(`(()=>{
      document.querySelector('[data-pixel-minimap]>button').focus();
      const pin=document.querySelector('[data-map-pin]');
      const sample=(${inspectFoot.toString()});
      const frames={count:0,max:0,consistent:true};
      const observer=new MutationObserver(()=>{
        const p=sample();
        frames.count++;
        frames.max=Math.max(frames.max,p.screenError);
        frames.consistent&&=p.room===p.marker&&p.facing===p.heading&&p.inside;
      });
      observer.observe(pin,{attributes:true,attributeFilter:['transform']});
      window.finishWalkSample=()=>{
        observer.disconnect();
        return {...frames,sameNode:pin===document.querySelector('[data-map-pin]'),
          canvasFocus:document.activeElement.matches('[data-pixel-canvas]')};
      };
    })()`);
    await move('a','+x<302');
    const samples=await ev('window.finishWalkSample()');
    check('连续移动时复用同一标点，逐帧匹配脚点与朝向，焦点回到画布',
      samples.count>10&&samples.sameNode&&samples.consistent&&samples.max<.1&&samples.canvasFocus,samples);
    const left=await pinAt('展开时左行','potato_box');
    check('左移与箭头同步',left.x<initial.x-160&&left.facing==='left');
    if(portrait)await shot('live-'+tag+'-potato-after');
    const floor=await ev(`(()=>{
      const canvas=document.querySelector('[data-pixel-canvas]'),b=canvas.getBoundingClientRect();
      const {cameraX,cameraWidth}=canvas.parentElement.dataset;
      const x=b.x+(${left.x+72}-Number(cameraX))*b.width/Number(cameraWidth),y=b.y+370*b.height/540;
      return {x,y,ok:document.elementFromPoint(x,y)===canvas};
    })()`);
    check('寻路地面未遮挡',floor.ok,floor);
    const point={x:floor.x,y:floor.y};
    if(mobile){
      await send('Emulation.setTouchEmulationEnabled',{enabled:true});
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await send('Emulation.setTouchEmulationEnabled',{enabled:false});
    }else for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    await wait('Number(document.querySelector("[data-pixel-explore]").dataset.x)>'+ (left.x+65));
    await pause(410);
    const right=await pinAt(mobile?'触屏自动寻路':'鼠标自动寻路','potato_box');
    check('右行准确停步',Math.abs(right.x-left.x-72)<1&&right.facing==='right',right);
    await move('w','+y<=303');
    const wall=await pinAt('抵达墙边后保持朝向','potato_box');
    check('沿墙脚点有效',wall.facing==='right'&&wall.y>=300&&wall.y<304,wall);
    await send('Page.reload');await continueRoam();
    const restored=await pinAt('刷新继续后脚点恢复','potato_box');
    check('存档坐标逐点一致',restored.x===wall.x&&restored.y===wall.y);
    if(!await opened())await press(mini+'>button');
    const travel=async (id,capture=portrait)=>{
      await press('[data-minimap-room="'+id+'"]');
      await wait('document.querySelector("[data-pixel-explore]").dataset.room==='+j(id));
      await pause(320);
      const p=await pinAt('快传 '+id,id);
      await layout(mini,'切房后布局 '+id);
      if(capture&&['central_hall','kitchen_door'].includes(id))await shot('live-'+tag+'-'+id);
      return p;
    };
    await travel('central_hall');
    await travel('shelf_alcove');
    await travel('waiting_room');
    await travel('kitchen_door');
    if(portrait){
      await move('d','+x>=867');
      const edge=await pinAt('后厨右墙箭头完整可见','kitchen_door');
      check('脚点抵墙且朝外',edge.x>=867&&edge.x<=870&&edge.facing==='right');
      await travel('central_hall',false);
      await travel('kitchen_door',false);
    }
    // Actual south exit of the kitchen, not another navigation button.
    await move('s','room==="central_hall"');
    const landing=await pinAt('穿门后到达大厅后厨入口','central_hall');
    check('真实门落点与开放状态正确',landing.x===700&&landing.y===290&&await opened(),landing);
    await press(mini+'>button');
    await pinAt('紧凑模式仍然跟随','central_hall');
    await layout(mini,'收起后布局');
    if(mobile&&portrait)await shot('live-'+tag+'-hall-compact');
    check('全程不改手动槽',baseline===await manual());
  };
  await send('Network.enable');
  await send('Storage.clearDataForOrigin',{origin:new URL(base).origin,storageTypes:'all'});
  await send('Page.navigate',{url:base+'?qa=1'});await title();
  for(const [w,h] of viewports) {
    context=`${w}×${h}`;console.log(context);
    await viewport(w,h);await install('season');
    const before=await saved();await open();
    check('档案只提供七区入口',await ev(`!document.querySelector('${modal} .b1-position,${modal} [data-map-pin],${modal} .b1-route')`));
    await shot(`archive-${w}x${h}-z02`);
    await layout(modal,'总平面默认选区');
    check('封存印章可见',await ev(`document.querySelector('.b1-seal')?.innerText==='封存待检'`));
    for(const {id} of plan.rooms) {
      await select(id);await selected(id);
      if(id==='Z07_dock')await shot(`archive-${w}x${h}-z07`);
      if(id!=='Z02_screening')await layout(modal,'区块 '+id);
    }
    check('封存区提供解锁线索',await ev(`/真结局|通关|终局/.test(document.querySelector('.b1-card').innerText)`));
    await press('.b1-action');
    check('封存时只说明条件',await ev(`document.querySelector('.b1-card').innerText.includes('核验未通过')`)&&before===await saved());
    if(w>=1100){
      await press('.b1-passages [data-zone=Z06_tasting]');await selected('Z06_tasting');
      await press('.b1-passages [data-zone=Z07_dock]');await selected('Z07_dock');
    }else{
      await press('.b1-index [data-zone=Z03_prep]');await selected('Z03_prep');
      await press('.b1-index [data-zone=Z07_dock]');await selected('Z07_dock');
    }
    await key('ArrowLeft');
    check('方向键切换区块',await ev(`document.querySelector('.b1-card').dataset.zone!=='Z07_dock'`));
    for(let n=1;n<=7;n++){await digit(n);await selected(plan.rooms[n-1].id);}
    await digit(5);await key('Enter');await exists('[data-b1-receipts]');await back();
    await digit(6);await key(' ');await wait('document.querySelectorAll(".b1-seals [data-ingredient]").length===17');await back();
    await enter('Z01_alley','.coldroom-archive [data-food-chapter=prologue]:not(:disabled)');
    await press('[data-food-chapter=prologue]');
    await exists('[data-potato-scene=prologue_fall]');await key('Escape');
    await exists('[data-potato-scene=prologue_coldroom]');await key('Escape');
    await gone('[data-potato-scene]');await exists('.coldroom-archive');
    await press('button[data-archive-tab=receipts]');await exists('[data-b1-receipts]');
    await press('button[data-archive-tab=stickers]');await exists('.b1-seals [data-ingredient]');
    await press('button[data-archive-tab=stories]');await exists('.coldroom-archive');
    await press('button[data-archive-tab=map]');await ready(interactive);
    await click('手账贴纸簿');await exists('[data-sticker-book]');await back();
    check('快捷页签与旧手账均可打开，四槽不变',before===await saved());
    await closeMap();
    await roam(w,h);
    await install('intermission');await press('[data-title-action=continue]');
    await exists('[data-potato-scene=intermission_first_blood]');
    await location('Z03_prep',`intermission-${w}x${h}`);
    check('查看位置未推进剧情',await ev('!!document.querySelector("[data-potato-scene=intermission_first_blood]")'));
    check('控制台无错误',browser.errors.length===0,browser.errors.slice());
  }
  context='直达与解锁';console.log(context);
  await viewport(1280,720);await install('empty');await open();
  await press('.b1-action');await exists('.v49-origin-dossier');
  check('无档开新局',await saved()===null||!JSON.parse(await saved()).slots.autosave);
  await install('classic');await open();await press('.b1-action');await exists('.social-focus-frame');await location('Z02_screening');
  await install('season');await open();await enter('Z03_prep','[data-title-modal=modes]');
  await install('season');await open();await enter('Z04_duel','.v49-origin-dossier .v33-ironman-note');
  await install('motion');await press('[data-title-action=continue]');await exists('[data-coldroom-switch]');
  await press('[data-coldroom-switch]');await exists('[data-b1-open]');
  await press('[data-b1-open]');await ready(locator);
  for(const value of ['no-preference','reduce']){
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value}]});
    await pause(120);
    const pulse=await ev(`getComputedStyle(document.querySelector('.b1-pulse')).animationName`);
    check('系统动效 '+value,pulse===(value==='reduce'?'none':'b1-signal'),pulse);
  }
  await send('Emulation.setEmulatedMedia',{features:[]});await key('Escape');
  await install('cleared');await open();await select('Z07_dock');
  check('通关后解封',await ev(`!document.querySelector('.b1-seal')&&!document.querySelector('.b1-action').disabled`));
  await press('.b1-action');await exists('[data-potato-scene]');
  context='生产离线';console.log(context);
  check('隔离测试默认不注册 SW',await ev('navigator.serviceWorker.getRegistrations().then(r=>!r.length)'));
  await send('Page.navigate',{url:base+'?qaPwa=1'});await title();await wait('navigator.serviceWorker.controller');
  check('子路径作用域',await ev(`navigator.serviceWorker.ready.then(reg=>reg.scope===${j(base)}&&navigator.serviceWorker.controller.scriptURL===${j(base+'sw.js')})`));
  const build=await ev('fetch("./pwa-build.json").then(r=>r.json())');
  const largest=build.files.filter(f=>f.file.endsWith('.js')).sort((a,b)=>b.bytes-a.bytes)[0];
  check('最大 JS 小于 500 kB',largest?.bytes<500000,largest);
  report.maxJs=largest;
  const list=build.files.filter(({file})=>files.includes(file));
  check('版本与预缓存清单',build.version===report.version&&list.length===files.length&&!build.files.some(({file})=>/cold-storage-studio|\.glb$/i.test(file)),list);
  const cache=`baba-gambit-v${report.version}-${build.build}-scope-${encodeURIComponent(prefix)}`;
  check('离线就绪且三份蓝图已预缓存',await ev(`(async()=>{
    if(!(await caches.keys()).includes(${j(cache)}))return false;
    const store=await caches.open(${j(cache)});
    for(const path of ['__offline-release-ready',...${j(files)}])if(!await store.match(new URL(path,location.href)))return false;
    return true;
  })()`),cache);
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await send('Page.reload');await title();
  check('实际断网重载',await ev('!navigator.onLine'));
  const responses=await ev(`Promise.all(${j(list)}.map(async({file,bytes})=>{const r=await fetch(file);return {file,status:r.status,bytes,received:(await r.arrayBuffer()).byteLength};}))`);
  check('离线资源均返回 200 且长度一致',responses.every(r=>r.status===200&&r.bytes===r.received),responses);
  await open();await viewport(390,844);await ready(interactive);await closeMap();
  await continueRoam();await pinAt('离线恢复实景','potato_box');
  await press('[data-coldroom-switch]');await location('Z02_screening');
  check('离线完整图与精简图均可用，无控制台错误',browser.errors.length===0,browser.errors.slice());
}

try {
  const options={host:'127.0.0.1',port:Number(process.env.QA_PWA_PORT??4250),strictPort:true};
  server=await preview({configFile:false,base:prefix,preview:options});
  base=server.resolvedUrls.local[0];
  if(new URL(base).hostname!=='127.0.0.1')throw Error('QA only accepts local loopback');
  browser=await headlessClient(root,Number(process.env.QA_PORT??10650));
  await inspect();
} catch(error) {
  report.failure=String(error);
  if(browser)await browser.screenshot('failure').catch(()=>{});
  throw error;
} finally {
  if(browser){report.consoleErrors=browser.errors;browser.close();}
  if(server){server.httpServer.closeAllConnections();server.httpServer.close();}
  writeFileSync(new URL('browser-report.json',root),j(report,null,2));
}

const rows=viewports.map(([w,h])=>{
  const checks=report.checks.filter(x=>x.context===`${w}×${h}`),targets=checks.flatMap(x=>x.details?.sizes??[]);
  const walk=checks.find(x=>x.details?.sameNode)?.details;
  const error=Math.max(walk.max,...checks.map(x=>x.details?.screenError??0));
  return `| ${w} × ${h} | ${w<768?'精简':'工程'} | ${Math.min(...targets.map(n=>n.height)).toFixed(2)} px | ${Math.max(...targets.map(n=>n.error)).toFixed(3)} px | ${walk.count} | ${error.toFixed(4)} px | ${checks.length} |`;
});
const summary=[
  '# v5.1.0 · 五房实时定位与 B1 档案验收','',
  `隔离 Chrome 无头巡检通过 ${report.checks.length} 项断言，控制台错误 ${report.consoleErrors.length} 条。使用 dist/ 生产构建，模拟 GitHub Pages 的 /baba-gambit/ 子路径。最大 JS 分包 ${(report.maxJs.bytes/1000).toFixed(2)} kB。`,'',
  '| 视口 | 蓝图 | 最小热区高度 | 蓝图热区最大偏差 | 连续移动采样帧 | 红点最大偏差 | 断言 |','|---|---|---:|---:|---:|---:|---:|',...rows,'',
  '- 通过首页入口点击七区，实测方向键、1–7、Enter、空格、Esc、四个快捷标签及旧版手账。核对空档、已有存档、封存与通关档案的不同去向。',
  '- 漫游时在五间房逐一对照真实脚点和标点位置，检查九处有向门。覆盖键盘、鼠标、触屏、贴墙、穿门、快传和刷新续档，并逐字节比对三个手动槽。',
  '- 经典大厅与风味处理幕间只显示当前剧情区位。展开和关闭后比对四个存档槽，验证无静态动线、减弱动效生效且不会推进剧情。',
  '- 检查桌面整页高度、移动端横向溢出、文本裁切、按钮命中、桌面内部滚动与热区坐标。手机端档案触控目标高度至少 44 px。',
  '- 独立启用生产 Service Worker，核对预缓存的两版 SVG 与热区 JSON，真实断网重载并切换蓝图尺寸、继续赛季。',
  '','[逐项记录](browser-report.json)','', '## 实机截图','',
  ...report.screenshots.map(file=>`- [${file}](screenshots/${file})`),'',
  '复验命令为 `node --import tsx tools/qa/v50-browser.mjs`，请先执行 `npm run build`。','',
];
writeFileSync(new URL('summary.md',root),summary.join('\n'));
console.log(summary.slice(0,11).join('\n'));
