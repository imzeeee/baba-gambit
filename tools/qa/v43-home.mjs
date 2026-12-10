import {appendFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {headlessClient,pause} from './headless-client.mjs';

/** Invisible, isolated browser evidence for the v4.3 title-only composition repair. */
export const HOME_VIEWPORTS=[[1280,720],[1440,900],[1920,1080],[320,844],[390,844]];
export const HOME_ACTIONS=['continue','new','saves','modes','archives'];
export const HOME_SCENES=['prologue_fall','prologue_coldroom','intermission_first_blood','intermission_mid_pressure','intermission_final_eve','ending_false_victory','ending_michelin','ending_solanine','ending_dealer','ending_eliminated'];
export const HOME_QUALITIES={forensic_auditor:'mud',debt_broker:'price',insolvency_risk:'bruise'};

/** Browser-side glyph and viewport audit. Reading scroll inside a dialog/gallery is legal. */
export function inspectHomeSurface(selector='.v33-title-screen'){
 const scope=document.querySelector(selector),d=document.documentElement,issues=[];
 const rect=n=>{const r=n?.getBoundingClientRect();return r?{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;};
 const out=(r,q,axis)=>axis==='x'?r.left<q.left-1||r.right>q.right+1:r.top<q.top-1||r.bottom>q.bottom+1;
 const intersects=(a,b)=>a&&b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
 if(d.scrollWidth>innerWidth)issues.push('document horizontal overflow');
 if(selector==='.v33-title-screen'&&d.scrollHeight>innerHeight)issues.push('document vertical scroll');
 if(!scope)return{issues:['missing surface '+selector]};
 let html=0,svg=0,controls=0;
 for(const n of [scope,...scope.querySelectorAll('*')]){
  if(!n.getClientRects().length||getComputedStyle(n).visibility==='hidden'||n.closest('[hidden],defs'))continue;
  let hidden=false;for(let p=n;p&&scope.contains(p);p=p.parentElement){if(getComputedStyle(p).display==='none'){hidden=true;break;}if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(n)){hidden=true;break;}}if(hidden)continue;
  const s=getComputedStyle(n),r=n.getBoundingClientRect();
  if(n.namespaceURI==='http://www.w3.org/1999/xhtml'){
   if(['OPTION','SCRIPT','STYLE'].includes(n.tagName))continue;
   const texts=[...n.childNodes].filter(t=>t.nodeType===3&&t.textContent.trim());html+=texts.length;
   if(texts.length&&(/hidden|clip/.test(s.overflowX)&&n.scrollWidth>n.clientWidth+1||/hidden|clip/.test(s.overflowY)&&n.scrollHeight>n.clientHeight+1))issues.push('clipped HTML '+n.textContent.trim().slice(0,45));
   for(const t of texts){const range=document.createRange();range.selectNodeContents(t);for(const tr of range.getClientRects()){
    let readingY=false;for(let p=n;p;p=p.parentElement){const ps=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll/.test(ps.overflowY)&&p.scrollHeight>p.clientHeight+1)readingY=true;
     if(/hidden|clip/.test(ps.overflowX)&&out(tr,q,'x')||!readingY&&/hidden|clip/.test(ps.overflowY)&&out(tr,q,'y')){issues.push('text outside clip '+t.textContent.trim().slice(0,45));break;}}
   }}
   if(n.tagName==='BUTTON'&&!n.disabled&&r.width&&r.height&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight){
    const x=r.x+r.width/2,y=r.y+r.height/2;let clipped=false;for(let p=n.parentElement;p;p=p.parentElement){const ps=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(ps.overflowY)&&(y<q.top||y>q.bottom)||/auto|scroll|hidden|clip/.test(ps.overflowX)&&(x<q.left||x>q.right)){clipped=true;break;}}
    if(!clipped){controls++;const hit=document.elementFromPoint(x,y);if(!hit||!n.contains(hit))issues.push('blocked button '+n.textContent.trim().slice(0,35));}
   }
  }else if(n.tagName.toLowerCase()==='text'){
   svg++;const q=n.ownerSVGElement?.getBoundingClientRect();if(q&&(out(r,q,'x')||out(r,q,'y')))issues.push('clipped SVG '+n.textContent.trim().slice(0,45));
  }
 }
 const stage=scope.querySelector('.v33-title-art'),art=stage?.querySelector('svg'),roles={};
 for(const role of ['protagonist','wagyu','onion']){const n=scope.querySelector('[data-title-role="'+role+'"]');if(!n)continue;let opacity=1;const effects=[];
  for(let p=n;p&&scope.contains(p);p=p.parentElement){const s=getComputedStyle(p);opacity*=Number(s.opacity);if(s.maskImage!=='none'&&s.maskImage)effects.push('mask:'+s.maskImage);if(s.filter!=='none')effects.push('filter:'+s.filter);}
  roles[role]={...rect(n),opacity,effects};
 }
 const safety={stage:rect(stage),menu:rect(scope.querySelector('.v33-title-content')),tools:rect(scope.querySelector('.v33-title-tools')),version:rect(scope.querySelector('.v33-title-version'))};
 return{width:innerWidth,height:innerHeight,document:{width:d.scrollWidth,height:d.scrollHeight},audited:{html,svg,controls},art:art?{viewBox:art.getAttribute('viewBox'),preserveAspectRatio:art.getAttribute('preserveAspectRatio'),opacity:Number(getComputedStyle(art).opacity),shadowCount:scope.querySelectorAll('.v33-title-shadow').length}:null,roles,safety,collisions:{tools:intersects(safety.stage,safety.tools),version:intersects(safety.stage,safety.version),menu:intersects(safety.stage,safety.menu)},issues:[...new Set(issues)]};
}

/** Native SVG viewport, opacity and masking receipt for the existing gallery assets. */
export function inspectGraphic(selector){
 const svg=document.querySelector(selector);if(!svg)return{issues:['missing graphic '+selector]};
 const r=svg.getBoundingClientRect(),issues=[],texts=[];let opacity=1;
 for(let p=svg;p;p=p.parentElement)opacity*=Number(getComputedStyle(p).opacity);
 for(const text of svg.querySelectorAll('text')){const t=text.getBoundingClientRect();texts.push(text.textContent.trim());if(t.left<r.left-1||t.right>r.right+1||t.top<r.top-1||t.bottom>r.bottom+1)issues.push('SVG label cropped '+text.textContent.trim());}
 const vb=svg.viewBox.baseVal,box=svg.getBBox(),bleed=box.x<vb.x-1||box.y<vb.y-1||box.x+box.width>vb.x+vb.width+1||box.y+box.height>vb.y+vb.height+1;
 // The authored story walls, rain and table legs deliberately bleed at page edges.
 // Audit the food and all printed labels; do not turn background bleed into a false crop.
 for(const food of svg.querySelectorAll('.food-glyph,.food-barcode')){const f=food.getBoundingClientRect();if(f.left<r.left-1||f.right>r.right+1||f.top<r.top-1||f.bottom>r.bottom+1)issues.push('food or ticket cropped by SVG viewport '+(food.dataset.foodNumber??''));}
 if(!svg.dataset.storyArt&&bleed)issues.push('portrait outside viewBox');
 if(opacity!==1)issues.push('graphic effective opacity '+opacity);
 if(getComputedStyle(svg).maskImage!=='none'||svg.hasAttribute('mask'))issues.push('graphic root mask');
 return{width:r.width,height:r.height,viewBox:svg.getAttribute('viewBox'),preserveAspectRatio:svg.getAttribute('preserveAspectRatio')??'xMidYMid meet (default)',bounds:{x:box.x,y:box.y,width:box.width,height:box.height},authoredBackgroundBleed:Boolean(svg.dataset.storyArt&&bleed),opacity,texts,masks:svg.querySelectorAll('[mask]').length,issues};
}

async function main(){
 const root=new URL('../../artifacts/v4.3-home-fix/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/',mode=process.argv.includes('--before')?'before':'after',galleryOnly=process.argv.includes('--gallery-only'),j=JSON.stringify;
 mkdirSync(root,{recursive:true});
 const fixtureFile=process.env.QA_STORY_FIXTURES??new URL('../../artifacts/v4.3-qa/story-fixtures.json',import.meta.url);
 const {fixtures}=JSON.parse(readFileSync(fixtureFile,'utf8')),data=fixtures[0].data;
 const only=process.argv.find(a=>a.startsWith('--viewport='))?.slice(11),sizes=HOME_VIEWPORTS.filter(([w,h])=>!only||only===w+'x'+h);
 const report={version:'4.3.0',mode,galleryOnly,headless:true,isolatedStorage:true,base,scope:'Title composition, five real menu actions, official narrative save checkpoint, real debug gallery ten scenes and three quality marks; not a natural season playthrough.',checks:[],layouts:[],graphics:[],actions:[],failures:[],consoleErrors:[]};
 let b;
 try{
  b=await headlessClient(root,Number(process.env.QA_PORT??10435));const {send,ev,wait,press,key,viewport,screenshot:rawScreenshot}=b;
  const screenshot=name=>rawScreenshot((galleryOnly?'gallery-final-':'')+name);
  const check=(name,ok,details)=>{report.checks.push({name,ok:Boolean(ok),...(details?{details}:{})});if(!ok)throw Error(name);};
  const fingerprint=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k])=>/black-box-protocol-(saves|meta|profile|library|case|coldroom|psych|participant|honor|progress)/.test(k)).sort(([a],[b])=>a.localeCompare(b))))`);
  const install=async()=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(data)}))localStorage.setItem(k,v)`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await pause(200);};
  const scenario=async(name,run)=>{try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error)});console.error('FAIL',name,error.message);await screenshot(name+'-failure').catch(()=>{});}};
  const audit=async(name,selector='.v33-title-screen')=>{const layout=await ev(`(${inspectHomeSurface})(${j(selector)})`);report.layouts.push({name,...layout});return layout;};
  const nativeKey=async(k,code,num)=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:k,code,windowsVirtualKeyCode:num,...(type==='keyDown'&&k==='Enter'?{text:'\r'}:{})});};
  const select=async(selector,value)=>{const n=await ev(`(()=>{const s=document.querySelector(${j(selector)});return{index:[...s.options].findIndex(o=>o.value===${j(value)}),value:s.value}})()`);if(n.index<0)throw Error('missing option '+value);if(n.value===value)return;await press(selector);await nativeKey('Home','Home',36);for(let i=0;i<n.index;i++)await nativeKey('ArrowDown','ArrowDown',40);await nativeKey('Enter','Enter',13);await wait(`document.querySelector(${j(selector)}).value===${j(value)}`);};
  for(const[w,h]of sizes){const size=w+'x'+h;await viewport(w,h);
   if(!galleryOnly)await scenario('home-'+mode+'-'+size,async()=>{
    await install();const before=await fingerprint();const layout=await audit('home-'+mode+'-'+size);await screenshot('home-'+mode+'-'+size);
    if(mode==='before')return;
    check('zero document scroll and glyph clipping '+size,!layout.issues.length,layout.issues);
    check('complete native SVG viewport '+size,layout.art?.viewBox==='0 0 800 680'&&layout.art.preserveAspectRatio==='xMidYMid meet',layout.art);
    check('art stage clear of tools/version/menu '+size,!Object.values(layout.collisions).some(Boolean),layout.safety);
    check('independent desktop right stage '+size,w<761||layout.safety.stage.left>=w*.38&&layout.safety.menu.right<=w*.38+1,layout.safety);
    const hero=layout.roles.protagonist,extras=[layout.roles.wagyu,layout.roles.onion];
    check('protagonist larger than both midground roles '+size,hero&&extras.every(n=>n&&hero.height>n.height*1.2&&hero.width*hero.height>n.width*n.height*1.4),layout.roles);
    check('full opacity and no fading veil '+size,layout.art?.opacity===1&&layout.art.shadowCount===0&&Object.values(layout.roles).length===3&&Object.values(layout.roles).every(n=>n.opacity===1&&!n.effects.length),layout.roles);
    check('title load preserves official save fingerprint '+size,before===await fingerprint());
    await press('[data-title-action=new]');await wait('!!document.querySelector(".v32-dossier-desk")');report.actions.push({size,action:'new',type:'dossier-open'});
    check('new opens quality dossier '+size,await ev('document.querySelectorAll(".v32-background-card").length===3'));
    await press('.v32-dossier-footer .secondary');await wait('!!document.querySelector(".v33-title-screen")');check('new can return without saving '+size,before===await fingerprint());
    for(const action of ['saves','modes','archives']){
     await press(`[data-title-action="${action}"]`);await wait(`!!document.querySelector('[data-title-modal="${action}"]')`);report.actions.push({size,action,type:'menu-open'});
     const modal=await audit('modal-'+action+'-'+size,`[data-title-modal="${action}"]`);check('modal glyphs and controls '+action+' '+size,!modal.issues.length,modal.issues);
     await key('Escape');await wait(`!document.querySelector('[data-title-modal="${action}"]')`);check('modal closes '+action+' '+size,await ev('!!document.querySelector(".v33-title-screen")'));
    }
    await press('.v33-title-tools [aria-label="设置"]');await wait('!!document.querySelector("[data-title-modal=settings]")');await key('Escape');await wait('!document.querySelector("[data-title-modal=settings]")');report.actions.push({size,action:'settings',type:'open-close'});
    await press('.v33-title-audio summary');await wait('!!document.querySelector(".v33-title-audio details[open]")');await press('.v33-title-audio summary');await wait('!document.querySelector(".v33-title-audio details[open]")');report.actions.push({size,action:'audio',type:'open-close'});
    for(let i=0;i<5;i++)await press('.v33-title-version');await wait('!!document.querySelector("[data-debug-art]")');check('version five clicks opens debug '+size,true);report.actions.push({size,action:'version-five-clicks',type:'debug-open'});
    await press('[aria-label="收起调试控制台"]');await wait('!document.querySelector(".global-debug-panel")');
    check('menus and debug preserve save fingerprint '+size,before===await fingerprint());
    await press('[data-title-action=continue]');await wait('!!document.querySelector("[data-potato-scene]")');check('continue opens official checkpoint '+size,await ev('document.querySelector("[data-potato-scene]").dataset.potatoScene==="prologue_fall"'));report.actions.push({size,action:'continue',type:'checkpoint-open'});
   });
   if(mode==='after'&&!process.argv.includes('--home-only'))await scenario('art-quick-'+size,async()=>{
    await install();const before=await fingerprint();
    if(!galleryOnly){await press('[data-title-action=new]');await wait('!!document.querySelector(".v32-dossier-desk")');
    for(const quality of Object.keys(HOME_QUALITIES)){
     const selector=`.v32-background-card[data-background-id="${quality}"]>svg.quality-potato-portrait`;await ev(`document.querySelector(${j(selector)}).scrollIntoView({block:'nearest'})`);await pause(60);
     const graphic=await ev(`(${inspectGraphic})(${j(selector)})`);report.graphics.push({name:'intake-'+quality,size,...graphic});check('intake quality full viewport '+quality+' '+size,!graphic.issues.length,graphic.issues);await screenshot('intake-'+quality+'-'+size);
    }
    await press('.v32-dossier-footer .secondary');await wait('!!document.querySelector(".v33-title-screen")');}
    for(let i=0;i<5;i++)await press('.v33-title-version');await wait('!!document.querySelector("[data-debug-art]")');await press('[data-debug-art]');await wait('!!document.querySelector("[data-art-gallery=debug]")');
    await select('[data-art-food]','human');
    for(const[quality,mark]of Object.entries(HOME_QUALITIES)){
     await select('[data-art-quality]',quality);const selector='[data-art-gallery=debug] .riso-art-character>svg';await wait(`!!document.querySelector('${selector} [data-quality-mark="${mark}"]')`);await ev(`document.querySelector(${j(selector)}).scrollIntoView({block:'nearest'})`);await pause(60);
     const graphic=await ev(`(${inspectGraphic})(${j(selector)})`);report.graphics.push({name:quality,size,...graphic});check('quality full viewport '+quality+' '+size,!graphic.issues.length,graphic.issues);await screenshot('quality-'+quality+'-'+size);
    }
    for(const scene of HOME_SCENES){
     await press(`[data-art-scene="${scene}"]`);const selector=`[data-art-proof=scene] svg[data-story-art="${scene}"]`;await wait(`!!document.querySelector(${j(selector)})`);await ev(`document.querySelector(${j(selector)}).scrollIntoView({block:'nearest'})`);await pause(60);
     const graphic=await ev(`(${inspectGraphic})(${j(selector)})`);report.graphics.push({name:scene,size,...graphic});check('story full viewport '+scene+' '+size,!graphic.issues.length,graphic.issues);await screenshot('scene-'+scene+'-'+size);
    }
    check('debug art preserves every official save '+size,before===await fingerprint());await press('[data-art-close]');await press('[aria-label="收起调试控制台"]');
   });
  }
 }catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
 finally{
  if(b){report.consoleErrors=[...b.errors];b.close();}report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(n=>n.ok);
  const suffix=only?'-'+only:'',file=(galleryOnly?'gallery-final':mode)+suffix+'.json';writeFileSync(new URL(file,root),j(report,null,2));
  let before;try{before=JSON.parse(readFileSync(new URL('before.json',root),'utf8'));}catch{}
  const lines=['# v4.3 首页视觉修复验收','',`阶段：${mode}；通过：${report.ok}；隔离 headless：true；地址：${base}`,'',`- 首页视口：${sizes.map(s=>s.join('×')).join('、')}`,`- 检查 ${report.checks.length} 项；布局 ${report.layouts.length} 项；图形 ${report.graphics.length} 幅；失败 ${report.failures.length} 项；控制台错误 ${report.consoleErrors.length} 项。`, '- 原有 v43-story-fixtures 的官方剧情存档，不触碰前景浏览器与用户存档。','', '## 首页截图','', '| 视口 | 修改前 | 修改后 |','| --- | --- | --- |',...sizes.map(([w,h])=>`| ${w}×${h} | [before](screenshots/home-before-${w}x${h}.png) | [after](screenshots/home-after-${w}x${h}.png) |`),'','## 检查范围','','文档零滚动与横溢、HTML/SVG 文字裁切、主角相对中景尺寸、整体透明度与遮罩、菜单/工具/版本安全区、五菜单入口、弹窗关闭、版本五连击、存档字节指纹；真实 debug gallery 的十幅剧情分镜及三品相。','',...(before?['## 修改前观察','',...before.layouts.map(l=>`- ${l.width}×${l.height}：遮雾层 ${l.art?.shadowCount??0}，问题 ${l.issues.length} 项；角色分组 ${Object.keys(l.roles??{}).length}。`),'']:[]),'## 失败记录','',...(report.failures.length?report.failures.map(f=>'- '+f.name+': '+f.error):['无。'])];
  if(galleryOnly)appendFileSync(new URL('summary.md',root),`\n## 最终绘本图形复检\n\n[${file}](${file})：通过 ${report.ok}；检查 ${report.checks.length} 项；图形 ${report.graphics.length} 幅；失败 ${report.failures.length} 项。\n`);
  else writeFileSync(new URL('summary.md',root),lines.join('\n')+'\n');
  console.log(j({ok:report.ok,mode,checks:report.checks.length,layouts:report.layouts.length,graphics:report.graphics.length,failures:report.failures.length,file}));if(!report.ok)process.exitCode=1;
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
