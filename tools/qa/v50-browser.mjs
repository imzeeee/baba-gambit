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
const report={version:'5.0.0',production:true,checks:[],screenshots:[],consoleErrors:[]};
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
      if(mobile&&r.height<43.99)issues.push(`short button ${node.dataset.zone||text} ${r.height}`);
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
    const trace=await ev(`(()=>{
      const svg=document.querySelector('${locator} .b1-trace');
      const points=Array.from(svg.querySelector('.b1-route').points,p=>[p.x,p.y]);
      return {points,zone:svg.querySelector('.b1-position').dataset.current,
        readOnly:!document.querySelector('${locator} button[data-zone]'),
        still:getComputedStyle(svg.querySelector('.b1-pulse')).animationName==='none'};
    })()`);
    const end=trace.points.at(-1);
    check('动线穿过实际门洞并抵达当前区块',trace.points.length>=3&&trace.zone===zone&&
      plan.doors.some(d=>Math.hypot(trace.points[1][0]-1200*d.center[0],trace.points[1][1]-740*d.center[1])<1)&&
      Math.hypot(end[0]-1200*room.label[0],end[1]+56-740*room.label[1])<1&&
      end[1]-24>740*room.bbox.y&&end[1]+24<740*room.label[1]-22,trace);
    check('只读且静态双圈',trace.readOnly&&trace.still);
    if(zone==='Z03_prep')await press('[data-b1-close]');else await key('Escape');
    await gone('[data-b1-dialog]');await exists(bar);
    check('打开与关闭后四槽逐字节不变',Boolean(before)&&before===await saved());
  };
  await send('Network.enable');
  await send('Storage.clearDataForOrigin',{origin:new URL(base).origin,storageTypes:'all'});
  await send('Page.navigate',{url:base+'?qa=1'});await title();
  for(const [w,h] of viewports) {
    context=`${w}×${h}`;console.log(context);
    await viewport(w,h);await install('season');
    const before=await saved();await open();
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
    await closeMap();await press('[data-title-action=continue]');
    await wait('document.querySelector("[data-pixel-canvas]")?.dataset.assetsLoaded==="23"');
    await location('Z02_screening',`roam-${w}x${h}`);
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
  await install('motion');await press('[data-title-action=continue]');await exists('[data-b1-open]');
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
  await press('[data-title-action=continue]');await location('Z02_screening');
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
  return `| ${w} × ${h} | ${w<768?'精简':'工程'} | ${Math.min(...targets.map(n=>n.height)).toFixed(2)} px | ${Math.max(...targets.map(n=>n.error)).toFixed(3)} px | ${checks.length} |`;
});
const summary=[
  '# v5.0.0 · B1 冷库平面验收','',
  `隔离 Chrome 无头巡检通过 ${report.checks.length} 项断言，控制台错误 ${report.consoleErrors.length} 条。使用 dist/ 生产构建，模拟 GitHub Pages 的 /baba-gambit/ 子路径。最大 JS 分包 ${(report.maxJs.bytes/1000).toFixed(2)} kB。`,'',
  '| 视口 | 蓝图 | 最小热区高度 | 最大定位偏差 | 断言 |','|---|---|---:|---:|---:|',...rows,'',
  '- 通过首页入口点击七区，实测方向键、1–7、Enter、空格、Esc、四个快捷标签及旧版手账。核对空档、已有存档、封存与通关档案的不同去向。',
  '- 使用游戏存档编解码器生成隔离检查点，验证日常漫游、经典大厅与风味处理幕间。展开只读定位、关闭后逐字节比对自动与三个手动槽，检查系统和游戏内减动效、门洞动线及剧情停留。',
  '- 检查桌面整页高度、移动端横向溢出、文本裁切、按钮命中、桌面内部滚动与热区坐标。手机检查触控目标高度至少 44 px。',
  '- 独立启用生产 Service Worker，核对预缓存的两版 SVG 与热区 JSON，真实断网重载并切换蓝图尺寸、继续赛季。',
  '','[逐项记录](browser-report.json)','', '## 实机截图','',
  ...report.screenshots.map(file=>`- [${file}](screenshots/${file})`),'',
  '复验命令为 `node --import tsx tools/qa/v50-browser.mjs`，请先执行 `npm run build`。','',
];
writeFileSync(new URL('summary.md',root),summary.join('\n'));
console.log(summary.slice(0,11).join('\n'));
