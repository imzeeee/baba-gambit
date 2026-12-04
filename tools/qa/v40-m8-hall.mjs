import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectBattleLayout} from './battle-layout.mjs';

/** All navigation and storage below belongs to a new, isolated headless profile. */
const root=new URL('../../artifacts/v4.0-m8-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4177/';mkdirSync(root,{recursive:true});
const catalogue=JSON.parse(readFileSync(new URL('catalogue.json',root),'utf8')),fixture=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'))[0];
const legacy=JSON.parse(readFileSync(new URL('legacy.json',root),'utf8'));
const settings=Object.fromEntries(Object.entries(fixture.data).filter(([k])=>!k.includes('saves')&&!k.includes('modes')));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],sizeFilter=process.argv.find(x=>x.startsWith('--viewport='))?.slice(11);
const report={version:'3.4.1',milestone:'v4.0-M8',headless:true,isolatedStorage:true,checks:[],layouts:[],resources:[],failures:[],consoleErrors:[]};

function inspectHall(){
 const issues=[],doc=document.documentElement,desktop=innerWidth>=1000;
 const scope=document.querySelector('[data-title-modal]')??document.querySelector('.v2-practice-menu,.m6-mode-page:has(.v40-arena-layout),.v33-title-screen');
 const label=n=>(n.getAttribute('aria-label')??n.textContent??'').trim().replace(/\s+/g,' ').slice(0,90);
 const visible=n=>{if(!n.getClientRects().length||getComputedStyle(n).visibility==='hidden'||n.closest('[hidden],[inert],[aria-hidden="true"]'))return false;for(let p=n;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open&&!p.querySelector(':scope>summary')?.contains(n))return false;return true;};
 const scrolls=(n,axis)=>/auto|scroll/.test(getComputedStyle(n)[axis==='x'?'overflowX':'overflowY'])&&n[axis==='x'?'scrollWidth':'scrollHeight']>n[axis==='x'?'clientWidth':'clientHeight']+1;
 const reachable=(n,axis)=>{for(let p=n.parentElement;p;p=p.parentElement)if(scrolls(p,axis))return true;return !desktop&&axis==='y';};
 const inScrollClip=n=>{const r=n.getBoundingClientRect();for(let p=n.parentElement;p;p=p.parentElement){const b=p.getBoundingClientRect();if(scrolls(p,'x')&&(r.left<b.left||r.right>b.right)||scrolls(p,'y')&&(r.top<b.top||r.bottom>b.bottom))return true;}return false;};
 if(doc.scrollWidth>innerWidth)issues.push(`document horizontal overflow ${doc.scrollWidth}/${innerWidth}`);
 if(desktop&&doc.scrollHeight>innerHeight)issues.push(`document vertical overflow ${doc.scrollHeight}/${innerHeight}`);
 if(!scope)return{width:innerWidth,height:innerHeight,issues:[...issues,'hall scope missing']};
 const bounds=scope.getBoundingClientRect();if(desktop&&(bounds.top<-.5||bounds.bottom>innerHeight+.5))issues.push(`hall outside viewport ${bounds.top}/${bounds.bottom}`);
 let htmlTextCount=0,svgTextCount=0,hitTestCount=0,controlCount=0;
 for(const n of [scope,...scope.querySelectorAll('*')]){
  if(!visible(n))continue;const r=n.getBoundingClientRect(),s=getComputedStyle(n),html=n.namespaceURI==='http://www.w3.org/1999/xhtml';
  const ownText=html&&[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());
  if(ownText){htmlTextCount++;if(/hidden|clip/.test(s.overflowX)&&n.scrollWidth>n.clientWidth+1||/hidden|clip/.test(s.overflowY)&&n.scrollHeight>n.clientHeight+1)issues.push(`text clipped: ${label(n)}`);
   let scrollX=false,scrollY=false;for(let p=n.parentElement;p;p=p.parentElement){const b=p.getBoundingClientRect(),cs=getComputedStyle(p);if(!scrollX&&/hidden|clip/.test(cs.overflowX)&&(r.left<b.left-2||r.right>b.right+2))issues.push(`text outside x clip: ${label(n)}`);if(!scrollY&&/hidden|clip/.test(cs.overflowY)&&(r.top<b.top-2||r.bottom>b.bottom+2))issues.push(`text outside y clip: ${label(n)}`);scrollX||=scrolls(p,'x');scrollY||=scrolls(p,'y');if(p===scope)break;}}
  if(n.tagName.toLowerCase()==='text'&&n.ownerSVGElement){svgTextCount++;const b=n.ownerSVGElement.getBoundingClientRect();if(r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1)issues.push(`SVG text clipped: ${label(n)}`);}
  if(!html||!n.matches('button,input,select,summary,a[href]')||n.disabled)continue;controlCount++;
  if(r.width<1||r.height<1)issues.push(`zero size control: ${label(n)}`);
  if((r.left<-.5||r.right>innerWidth+.5)&&!reachable(n,'x'))issues.push(`control out of x bounds: ${label(n)}`);
  if((r.top<-.5||r.bottom>innerHeight+.5)&&!reachable(n,'y'))issues.push(`control out of y bounds: ${label(n)}`);
  if(r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&!inScrollClip(n)){hitTestCount++;const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(!hit||!n.contains(hit)&&!hit.contains(n))issues.push(`blocked control: ${label(n)} by ${hit?.tagName}.${hit?.className}`);}
 }
 return{width:innerWidth,height:innerHeight,document:{scrollHeight:doc.scrollHeight,scrollWidth:doc.scrollWidth},audited:{htmlTextCount,svgTextCount,controlCount,hitTestCount},issues:[...new Set(issues)]};
}

let b;
try{
 if(catalogue.length!==52||catalogue.filter(g=>g.kind==='main').length!==27||catalogue.filter(g=>g.kind==='knockout').length!==25)throw Error('Expected52 playable plugins,27 main and25 knockout.');
 report.checks.push({name:'52实际注册目录元数据',ok:true},{name:'27主赛元数据',ok:true},{name:'25淘汰赛元数据',ok:true});
 b=await headlessClient(root,Number(process.env.QA_PORT??9330));const{send,ev,wait,press,click,key,viewport,screenshot}=b;
 const check=async(name,expression)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const scenario=async(name,fn)=>{try{await fn();report.checks.push({name,ok:true});console.log('PASS',name);}catch(e){report.failures.push({name,error:String(e.stack??e),dom:await ev('document.body.innerText.slice(-2500)').catch(()=>null)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,e.message);}};
 const cold=async()=>{await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify(settings)}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await pause(120);};
 const resources=async(label,selected=null)=>{
  const entries=await ev('performance.getEntriesByType("resource").map(r=>r.name)'),gameBundles=entries.map(name=>new URL(name).pathname.split('/').at(-1)).filter(name=>/^game-.+[.]js$/.test(name)&&!/^game-(catalogue|lobby-views)-/.test(name));
  const allowed=name=>/^game-blackAndWhite-engine-/.test(name)||selected!==null&&name.startsWith(`game-${selected}-`);
  const disallowed=gameBundles.filter(name=>!allowed(name));report.resources.push({label,entries,gameBundles,allowedGame:selected,disallowed});
  await check(`${label}：全部52款运行包按需隔离`,JSON.stringify(disallowed.length===0));
  if(disallowed.length)throw Error(`Unexpected game runtime: ${disallowed.join(', ')}`);
  if(selected!==null)await check(`${label}：已请求选中游戏`,JSON.stringify(gameBundles.some(name=>name.startsWith(`game-${selected}-`))));
  return entries;
 };
 const noGameRuntime=async label=>{await resources(label);};
 const audit=async name=>{await ev('window.scrollTo(0,0)');await pause(80);const layout=await ev(`(${inspectHall.toString()})()`);report.layouts.push({name,...layout});if(layout.issues.length){console.error('LAYOUT',name,layout.issues);await screenshot(name+'-layout');}else if(layout.width===1280&&layout.height===720)await screenshot(name);};
 const fill=async(selector,value)=>{await press(selector);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});if(value)await send('Input.insertText',{text:value});await pause(90);};
 const select=async(selector,value)=>{const index=await ev(`[...document.querySelector(${JSON.stringify(selector)}).options].findIndex(o=>o.value===${JSON.stringify(value)})`);if(index<0)throw Error('No select choice '+value);await press(selector);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Home',code:'Home',windowsVirtualKeyCode:36});for(let i=0;i<index;i++){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});}await key('Enter');};
 const openMode=async kind=>{await press('[data-title-action="modes"]');await click(kind==='practice'?'全游戏练习室':'自定义擂台');await wait(kind==='practice'?'!!document.querySelector(".v2-practice-menu")':'!!document.querySelector(".v40-arena-layout")');};
 const all=async()=>{await press('.v40-kind-filter button:first-child');await click('全部原型');await fill('[aria-label="搜索赌局"]','');};
 const expected=(kind='all',archetype='all',q='')=>catalogue.filter(g=>(kind==='all'||g.kind===kind)&&(archetype==='all'||g.archetype===archetype)&&(!q||`${g.id} ${g.name} ${g.description} ${g.archetype}`.toLowerCase().includes(q.toLowerCase())));
 const verify=async(label,selector,games)=>{const ordered=selector.startsWith('.v2-practice-group')?[...games.filter(g=>g.kind==='main'),...games.filter(g=>g.kind==='knockout')]:games;await wait(`document.querySelectorAll(${JSON.stringify(selector)}).length===${ordered.length}`);await check(label,`[...document.querySelectorAll(${JSON.stringify(selector)})].every((n,i)=>n.textContent.includes(${JSON.stringify(ordered.map(g=>g.name))}[i]))`);};
 for(const[w,h]of sizes.filter(([w,h])=>!sizeFilter||`${w}x${h}`===sizeFilter)){
  const size=`${w}x${h}`;
  await scenario(`cold-practice-${size}`,async()=>{
   await viewport(w,h);await cold();await audit('title-'+size);await noGameRuntime(`冷启动只读目录-${size}`);await openMode('practice');
   await verify(`练习52项稳定排序-${size}`,'.v2-practice-group .v2-menu-button',expected());await check(`主27淘25项-${size}`,`document.querySelectorAll('.v2-practice-group')[0].querySelectorAll('.v2-menu-button').length===27&&document.querySelectorAll('.v2-practice-group')[1].querySelectorAll('.v2-menu-button').length===25`);await audit('practice-all-'+size);await noGameRuntime(`打开练习目录不预取运行时-${size}`);
   for(const[kind,index]of [['main',2],['knockout',3]]){await press(`.v40-kind-filter button:nth-child(${index})`);await verify(`练习类型${kind}-${size}`,'.v2-practice-group .v2-menu-button',expected(kind));}
   await press('.v40-kind-filter button:first-child');
   for(const archetype of ['信息盲赌','资源拍卖','社会困境','阵营推理','空间零和','心理读心']){await click(archetype);await verify(`练习原型${archetype}-${size}`,'.v2-practice-group .v2-menu-button',expected('all',archetype));}
   await click('信息盲赌');await press('.v40-kind-filter button:nth-child(3)');await fill('[aria-label="搜索赌局"]','扑克');await verify(`练习三条件组合-${size}`,'.v2-practice-group .v2-menu-button',expected('knockout','信息盲赌','扑克'));await audit('practice-combined-'+size);
   await fill('[aria-label="搜索赌局"]','不存在的赌局');await check(`无匹配安全空目录-${size}`,`document.querySelectorAll('.v2-practice-group .v2-menu-button').length===0`);await all();
   await noGameRuntime(`筛选和检索不加载游戏-${size}`);await fill('[aria-label="搜索赌局"]','农场');await click('练习《决战农场》');await wait('!!document.querySelector("[data-testid=farm-game]")');await check(`冷练习异步实际开局-${size}`,`!!document.querySelector('.battle-frame')&&!document.querySelector('.game-loading')`);await resources('farm-selected-'+size,'farmBattle');
  });
  await scenario(`arena-${size}`,async()=>{
   await cold();await openMode('arena');await verify(`擂台52项-${size}`,'[data-arena-game]',expected());await audit('arena-all-'+size);await noGameRuntime(`打开擂台配置不预取-${size}`);
   await press('.v40-kind-filter button:nth-child(2)');await click('信息盲赌');await fill('[aria-label="搜索赌局"]','骗子');await verify(`擂台三条件组合-${size}`,'[data-arena-game]',expected('main','信息盲赌','骗子'));await press('[data-arena-game="liarsDeck"]');await check(`卡片选择同步原配置-${size}`,`document.querySelector('select[aria-label="擂台游戏"]').value==='liarsDeck'&&Number(document.querySelector('select[aria-label="擂台人数"]').value)>=4`);await check(`骗子牌人数严格4至6-${size}`,`JSON.stringify([...document.querySelector('select[aria-label="擂台人数"]').options].map(o=>Number(o.value)))==='[4,5,6]'`);await audit('arena-combined-'+size);
   await all();await select('select[aria-label="擂台游戏"]','eCard');await check(`原选择器同步卡片-${size}`,`document.querySelector('[data-arena-game="eCard"]').getAttribute('aria-pressed')==='true'&&(document.querySelector('select[aria-label="擂台人数"]')?.value??'2')==='2'`);
   await noGameRuntime(`改擂台项目尚未加载运行时-${size}`);
  });
  await scenario(`archive-${size}`,async()=>{
   await cold();await press('[data-title-action="archives"]');await click('盲区破局记录');await wait('!!document.querySelector(".v40-rule-library")');await verify(`档案52项-${size}`,'[data-library-game]',expected());await audit('archive-all-'+size);await noGameRuntime(`打开规则目录不加载全池-${size}`);
   await press('.v40-kind-filter button:nth-child(2)');await click('社会困境');await fill('[aria-label="搜索赌局"]','农场');await verify(`档案三条件组合-${size}`,'[data-library-game]',expected('main','社会困境','农场'));await audit('archive-filtered-'+size);
   await press('[data-library-game="farmBattle"]');await wait('document.querySelectorAll(".v40-printed-scroll>section").length>=9');await check(`按需正式条款与封存漏洞-${size}`,`document.querySelector('.v40-printed-rules h3').textContent.includes('决战农场')&&document.querySelector('.v40-loophole-entry').textContent.includes('尚未留下破局记录')`);await audit('archive-farm-rules-'+size);await resources('farm-rules-selected-'+size,'farmBattle');await click('返回目录');await verify(`返回目录保留筛选-${size}`,'[data-library-game]',expected('main','社会困境','农场'));await press('[aria-label="关闭黑箱档案"]');await check(`关闭档案返回封面-${size}`,`!document.querySelector('[data-title-modal]')&&!!document.querySelector('.v33-title-screen')`);
  });
  await scenario(`historical-save-${size}`,async()=>{
   await cold();await ev(`(()=>{localStorage.clear();for(const[k,v]of Object.entries(${JSON.stringify({...legacy.data,...settings})}))localStorage.setItem(k,v);})()`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');
   const manualBefore=await ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([id])=>id!=='autosave')))`);
   await press('[data-title-action="continue"]');await wait('!!document.querySelector(".minority-plugin")');await pause(180);
   if(await ev('!!document.querySelector(".quicklook-overlay")'))await click('我懂了');
   if(await ev('!!document.querySelector(".reveal-curtain")'))await key('Escape');
   if(await ev('!!document.querySelector("[data-testid=round-recap-continue]")'))await press('[data-testid="round-recap-continue"]');
   await check(`历史少数决存档可继续-${size}`,`!!document.querySelector('.battle-frame')&&!document.querySelector('.game-loading')&&document.querySelector('.battle-frame').textContent.includes('少数决')`);
   await check(`读取旧档不覆盖三手动槽-${size}`,`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([id])=>id!=='autosave')))===${JSON.stringify(manualBefore)}`);
   const layout=await ev(`(${inspectBattleLayout.toString()})()`);report.layouts.push({name:'historical-minority-'+size,...layout});if(layout.issues.length)throw Error(layout.issues.join('; '));if(w===1280&&h===720)await screenshot('historical-minority-'+size);
  });
 }
 report.consoleErrors=[...b.errors];
}catch(e){report.failures.push({name:'suite',error:String(e.stack??e)});}
finally{b?.close();report.ok=!report.failures.length&&!report.consoleErrors.length&&!report.layouts.some(l=>l.issues.length);const suffix=sizeFilter?'-'+sizeFilter:'';writeFileSync(new URL(`hall-report${suffix}.json`,root),JSON.stringify(report,null,2));console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;}
