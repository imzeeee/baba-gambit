import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient} from './headless-client.mjs';
import {inspectHomeSurface} from './v43-home.mjs';

const root=new URL('../../artifacts/v4.9-qa/',import.meta.url);
const base=process.env.QA_BASE_URL??'http://127.0.0.1:4199/baba-gambit/',j=JSON.stringify;
const defaultViewports=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]];
const requestedViewports=process.env.QA_VIEWPORTS??process.argv.find(a=>a.startsWith('--viewports='))?.slice(12);
const viewports=requestedViewports?requestedViewports.split(',').map(size=>{
 const match=/^(\d+)x(\d+)$/.exec(size.trim());if(!match)throw Error('Invalid QA viewport '+size);
 return[Number(match[1]),Number(match[2])];
}):[...defaultViewports,...(process.argv.includes('--boundaries')?[[767,844],[768,844]]:[])];
const origins=[
 {id:'forensic_auditor',index:'01',title:'高山带泥薯',positive:['每场比赛初始洞察 +1','质询盲区邻近条款时获得核验提示'],negative:['开局其他参赛者对你的信任 −8'],specialty:'异常流水',specialtyText:'每天赛前免费标出一组暗中结盟或异常异动线索。'},
 {id:'debt_broker',index:'02',title:'菜场特价薯',positive:['谈判基础成交权重 +12%','每赛季首次免除1枚匹斯保证金反条件'],negative:['首日有筹码的主赛初始筹码 −10%'],specialty:'桌下筹码',specialtyText:'勒索新增仇恨 −35%；每轮首次公开造势不耗操盘余量。'},
 {id:'insolvency_risk',index:'03',title:'货架磕碰薯',positive:['洞察和试探崩溃者时获得额外风险提示','每场淘汰赛首次语言试探不计次数'],negative:['主动背刺或拒绝合作使对方额外记仇 +10','领先时更易受到围剿'],specialty:'止损底线',specialtyText:'每赛季首次在烧匹斯后获胜，赛后追回1枚匹斯。'},
];
mkdirSync(root,{recursive:true});
const {fixtures}=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const report={version:'4.9.0',viewports,checks:[],layouts:[],covers:[],dossiers:[],failures:[],consoleErrors:[]};

/** Cover source coordinates are measured on the supplied 2688×1512 plate. */
function inspectCover(){
 const image=document.querySelector('img.v48-title-pixel'),stage=document.querySelector('.v33-title-art');
 if(!image||!stage)return{issues:['missing cover image or stage']};
 const issues=[],rect=n=>{const r=n.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
 const inside=(a,b)=>a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1;
 const intersection=(a,b)=>{const width=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),height=Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));return{width,height,area:width*height};};
 const ir=rect(image),sr=rect(stage),s=getComputedStyle(image),num=v=>parseFloat(v)||0;
 const content={left:ir.left+num(s.borderLeftWidth)+num(s.paddingLeft),top:ir.top+num(s.borderTopWidth)+num(s.paddingTop),width:ir.width-num(s.borderLeftWidth)-num(s.borderRightWidth)-num(s.paddingLeft)-num(s.paddingRight),height:ir.height-num(s.borderTopWidth)-num(s.borderBottomWidth)-num(s.paddingTop)-num(s.paddingBottom)};
 content.right=content.left+content.width;content.bottom=content.top+content.height;
 const natural={width:image.naturalWidth,height:image.naturalHeight},ratioX=content.width/natural.width,ratioY=content.height/natural.height;
 let scaleX=ratioX,scaleY=ratioY;
 if(s.objectFit==='cover')scaleX=scaleY=Math.max(ratioX,ratioY);
 else if(s.objectFit==='contain')scaleX=scaleY=Math.min(ratioX,ratioY);
 else if(s.objectFit==='none')scaleX=scaleY=1;
 else if(s.objectFit==='scale-down')scaleX=scaleY=Math.min(1,ratioX,ratioY);
 const position=s.objectPosition.split(/\s+/);
 const offset=(value,free)=>value?.endsWith('%')?free*num(value)/100:value==='right'||value==='bottom'?free:value==='center'?free/2:value==='left'||value==='top'?0:num(value);
 const rendered={left:content.left+offset(position[0],content.width-natural.width*scaleX),top:content.top+offset(position[1]??'50%',content.height-natural.height*scaleY),scaleX,scaleY};
 const visible={left:Math.max(sr.left,content.left,0),top:Math.max(sr.top,content.top,0),right:Math.min(sr.right,content.right,innerWidth),bottom:Math.min(sr.bottom,content.bottom,innerHeight)};
 const source={protagonist:{left:1700,top:965,right:1940,bottom:1275},lamp:{left:1650,top:200,right:1990,bottom:500},door:{left:1500,top:400,right:2140,bottom:1110}};
 const landmarks=Object.fromEntries(Object.entries(source).map(([name,bounds])=>{
  const box={left:rendered.left+bounds.left*scaleX,top:rendered.top+bounds.top*scaleY,right:rendered.left+bounds.right*scaleX,bottom:rendered.top+bounds.bottom*scaleY};
  box.width=box.right-box.left;box.height=box.bottom-box.top;
  return[name,{source:bounds,box,visibleFraction:intersection(box,visible).area/(box.width*box.height)}];
 }));
 const safety=Object.fromEntries([['menu','.v33-title-content'],['tools','.v33-title-tools'],['version','.v33-title-version'],['status','.v33-title-bottom']].map(([name,selector])=>[name,document.querySelector(selector)?rect(document.querySelector(selector)):null]));
 const collisions=Object.fromEntries(Object.entries(safety).filter(([,r])=>r).map(([name,r])=>[name,intersection(landmarks.protagonist.box,r)]));
 if(!image.complete||!natural.width||!image.currentSrc.includes('/art/cover.jpeg'))issues.push('cover image not loaded from expected source');
 if(natural.width!==2688||natural.height!==1512)issues.push('cover source dimensions changed; remeasure landmark coordinates');
 if(!inside(landmarks.protagonist.box,visible))issues.push('NO.09 source bounding box cropped outside visible stage');
 for(const[name,overlap]of Object.entries(collisions))if(overlap.width>1&&overlap.height>1)issues.push('NO.09 intersects '+name);
 const mobile=innerWidth<768,stageRatio=sr.height/innerHeight;
 if(mobile){
  if(stageRatio<.35||stageRatio>.38)issues.push('mobile stage is outside 35–38% viewport height');
  if(Math.abs(sr.left)>1||Math.abs(sr.top)>1||Math.abs(sr.right-innerWidth)>1)issues.push('mobile stage is not full width at top');
  if(safety.menu&&safety.menu.top<sr.bottom-1)issues.push('mobile menu overlaps top stage');
 }else if(s.objectFit!=='cover'||Math.abs(ir.left)>1||Math.abs(ir.top)>1||Math.abs(ir.right-innerWidth)>1||Math.abs(ir.bottom-innerHeight)>1)issues.push('desktop full bleed cover changed');
 return{mobile,loaded:image.complete&&natural.width>0,src:image.currentSrc,natural,fit:s.objectFit,position:s.objectPosition,image:ir,stage:sr,stageRatio,visible,rendered,landmarks,safety,collisions,font:getComputedStyle(document.querySelector('h1')).fontFamily,round:getComputedStyle(document.querySelector('[data-title-action=new]')).borderRadius,issues};
}

/** Per-container and per-glyph evidence, including scrollable children hidden by an outer clip. */
function inspectDossier(expected){
 const dossier=document.querySelector('.v49-origin-dossier'),sheet=dossier?.querySelector('.v32-dossier-sheet'),files=dossier?.querySelector('.v32-background-files');
 if(!dossier||!sheet||!files)return{issues:['missing dossier structure']};
 const desktop=innerWidth>=1000,issues=[],containers=[],textRanges=[],numericRanges=[],overlaps=[];
 const rect=n=>{const r=n.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
 const label=n=>n.tagName.toLowerCase()+(n.classList.length?'.'+[...n.classList].join('.'):'');
 const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&!n.closest('[hidden]');
 const outside=(r,q)=>r.left<q.left-1||r.top<q.top-1||r.right>q.right+1||r.bottom>q.bottom+1;
 const contentBox=n=>{const r=rect(n),s=getComputedStyle(n),num=v=>parseFloat(v)||0;return{left:r.left+num(s.borderLeftWidth)+num(s.paddingLeft),top:r.top+num(s.borderTopWidth)+num(s.paddingTop),right:r.right-num(s.borderRightWidth)-num(s.paddingRight),bottom:r.bottom-num(s.borderBottomWidth)-num(s.paddingBottom)};};
 const nodes=[...new Set([dossier,...dossier.querySelectorAll('.v49-folder,.v32-dossier-layout,.v32-background-files,.v32-background-card,.v32-background-card *,.v32-dossier-sheet,.v32-dossier-sheet *')])];
 for(const n of nodes){
  if(!(n instanceof HTMLElement)||!visible(n))continue;
  const s=getComputedStyle(n);if(s.display==='inline'||s.display==='contents'||!n.clientWidth||!n.clientHeight)continue;
  const entry={node:label(n),clientWidth:n.clientWidth,scrollWidth:n.scrollWidth,clientHeight:n.clientHeight,scrollHeight:n.scrollHeight,scrollTop:n.scrollTop,overflowX:s.overflowX,overflowY:s.overflowY};containers.push(entry);
  if(entry.scrollWidth>entry.clientWidth+1)issues.push('horizontal child overflow '+entry.node);
  if(desktop&&entry.scrollHeight>entry.clientHeight+1)issues.push('desktop child needs vertical scroll '+entry.node);
  if(desktop&&entry.scrollTop>1)issues.push('desktop child already internally scrolled '+entry.node);
 }
 for(const scope of [sheet,files])for(const n of [scope,...scope.querySelectorAll('*')]){
  if(!(n instanceof HTMLElement)||!visible(n))continue;
  for(const text of [...n.childNodes].filter(t=>t.nodeType===Node.TEXT_NODE&&t.textContent.trim())){
   const audit=(start,end,numeric=false)=>{
    const range=document.createRange();range.setStart(text,start);range.setEnd(text,end);
    const boxes=[...range.getClientRects()].filter(r=>r.width&&r.height).map(r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}));
    const entry={node:label(n),text:text.textContent.slice(start,end),boxes,violations:[]};
    if(!boxes.length)entry.violations.push('no rendered text range');
    for(let p=n;p&&scope.contains(p);p=p.parentElement){const style=getComputedStyle(p);if(style.display==='inline'||style.display==='contents')continue;
     const boundary=contentBox(p);if(boxes.some(r=>outside(r,boundary)))entry.violations.push({ancestor:label(p),boundary});
    }
    if(desktop&&boxes.some(r=>outside(r,{left:0,top:0,right:innerWidth,bottom:innerHeight})))entry.violations.push('outside desktop viewport');
    if(entry.violations.length)issues.push((numeric?'number':'text')+' exceeds ancestor content box '+entry.text);
    (numeric?numericRanges:textRanges).push(entry);
   };
   audit(0,text.textContent.length);
   for(const match of text.textContent.matchAll(/[+−-]?\d+(?:\.\d+)?%?/g))audit(match.index,match.index+match[0].length,true);
  }
 }
 const pair=(name,a,b)=>{if(!a||!b||!visible(a)||!visible(b))return;const ar=rect(a),br=rect(b),x=Math.max(0,Math.min(ar.right,br.right)-Math.max(ar.left,br.left)),y=Math.max(0,Math.min(ar.bottom,br.bottom)-Math.max(ar.top,br.top));const overlap=x>1&&y>1;overlaps.push({name,a:ar,b:br,x,y,overlap});if(overlap)issues.push('overlapping dossier groups '+name);};
 const header=sheet.querySelector(':scope>header'),body=sheet.querySelector('.v32-dossier-sheet-body'),memo=sheet.querySelector('.v32-case-memo'),footer=dossier.querySelector('.v32-dossier-footer');
 pair('files / details',files,sheet);pair('heading / body',header,body);pair('body / receipt',body,memo);pair('receipt / footer',memo,footer);pair('account / specialty',sheet.querySelector('.v32-dossier-account'),sheet.querySelector('.v32-specialty'));pair('detail heading / quality mark',header?.querySelector(':scope>div'),header?.querySelector('.quality-sheet-mark'));
 for(const selector of ['.v32-dossier-account>section','.v32-background-card','.v32-positive li','.v32-negative li']){const group=[...dossier.querySelectorAll(selector)];for(let i=0;i<group.length;i++)for(let k=i+1;k<group.length;k++)pair(selector+' '+i+'/'+k,group[i],group[k]);}
 const texts={title:sheet.querySelector('h2')?.textContent.trim(),positive:[...sheet.querySelectorAll('.v32-positive li')].map(n=>n.textContent.trim()),negative:[...sheet.querySelectorAll('.v32-negative li')].map(n=>n.textContent.trim()),specialty:sheet.querySelector('.v32-specialty h3')?.textContent.trim(),specialtyText:sheet.querySelector('.v32-specialty p')?.textContent.trim(),memo:memo?.querySelector('p')?.textContent.trim()};
 for(const field of ['title','positive','negative','specialty','specialtyText'])if(JSON.stringify(texts[field])!==JSON.stringify(expected[field]))issues.push('missing or changed complete '+field+' text');
 if(texts.memo!=='品相留下了印记，活路还得自己争取。赢到最后，取得免烹登记。')issues.push('receipt text incomplete');
 const selected=[...files.querySelectorAll('[aria-pressed=true]')],headerPhoto=dossier.querySelector('.coldroom-dossier-potato');
 if(dossier.dataset.dossierSelected!==expected.id||selected.length!==1||selected[0]?.dataset.backgroundId!==expected.id||headerPhoto?.dataset.originPhoto!==expected.id)issues.push('selected origin and header identity disagree');
 const photos=[...dossier.querySelectorAll('.v49-origin-photo')].map(n=>{
  const image=n.querySelector('img'),clip=n.querySelector('[data-origin-clip]'),originId=n.dataset.originPhoto,index={forensic_auditor:'01',debt_broker:'02',insolvency_risk:'03'}[originId],pr=rect(n),ir=image?rect(image):null,cr=clip?rect(clip):null;
  const loaded=!!image?.complete&&image.naturalWidth>0&&image.currentSrc.includes('/art/origins/origin_'+index+'.jpeg')&&image.src===image.currentSrc;
  const clipOutside=!!cr&&!!ir&&cr.left<pr.left&&cr.top<pr.top&&cr.right<=ir.left+1;
  if(!loaded)issues.push('origin image not decoded for '+originId);
  if(!clipOutside)issues.push('paperclip not outside upper left of image '+originId);
  return{originId,src:image?.src,currentSrc:image?.currentSrc,complete:image?.complete,naturalWidth:image?.naturalWidth,naturalHeight:image?.naturalHeight,loaded,photo:pr,image:ir,clip:cr,clipOutside};
 });
 if(photos.length!==4)issues.push('expected header and three origin photographs');
 const selectedLabel=selected[0]?.querySelector('.quality-card-caption small'),selectionLabel=selectedLabel?.innerText.replace(/\s+/g,' ').trim();
 let labelLines=[];
 if(selectedLabel){const range=document.createRange();range.selectNodeContents(selectedLabel);labelLines=[...new Set([...range.getClientRects()].filter(r=>r.width&&r.height).map(r=>Math.round(r.top)))];}
 if(innerWidth<380&&(selectionLabel!==expected.index+' · 已选'||labelLines.length!==1))issues.push('compact selected label is not one complete line');
 const dark=color=>{const numbers=color?.match(/[\d.]+/g)?.slice(0,3).map(Number);if(!numbers||numbers.length<3)return color==='transparent';const channels=color.startsWith('color(')?numbers.map(v=>v*255):numbers;return(channels[0]*.2126+channels[1]*.7152+channels[2]*.0722)/255<.55;};
 const scrollbars=[document.scrollingElement,...document.querySelectorAll('*')].filter((n,i,all)=>n instanceof HTMLElement&&all.indexOf(n)===i&&visible(n)&&n.clientHeight>0&&n.scrollHeight>n.clientHeight+1&&/auto|scroll/.test(getComputedStyle(n).overflowY)).map(n=>{
  const s=getComputedStyle(n),pseudo=getComputedStyle(n,'::-webkit-scrollbar'),thumb=getComputedStyle(n,'::-webkit-scrollbar-thumb'),track=getComputedStyle(n,'::-webkit-scrollbar-track'),colors=s.scrollbarColor?.match(/rgba?\([^)]*\)|color\([^)]*\)|#[\da-f]+/gi)??[];
  const standard=s.scrollbarWidth==='thin'&&colors.length===2&&dark(colors[0]),webkit=parseFloat(pseudo.width)>0&&parseFloat(pseudo.width)<=8&&dark(thumb.backgroundColor)&&track.backgroundColor!=='rgba(0, 0, 0, 0)';
  const entry={node:label(n),width:s.scrollbarWidth,color:s.scrollbarColor,webkitWidth:pseudo.width,webkitThumb:thumb.backgroundColor,webkitTrack:track.backgroundColor,customDark:standard||webkit};if(!entry.customDark)issues.push('scroll container lacks thin dark scrollbar '+entry.node);return entry;
 });
 return{desktop,selected:expected.id,selectionLabel,labelLines,texts,containers,textRanges,numericRanges,overlaps,photos,scrollbars,issues:[...new Set(issues)]};
}

let b;
try{
 b=await headlessClient(root,Number(process.env.QA_PORT??10799));
 const{send,ev,press,wait,viewport,screenshot,key}=b;
 const check=(name,ok,detail)=>{report.checks.push({name,ok:!!ok,detail});if(!ok)report.failures.push({name,detail});};
 const layout=async(name,selector)=>{const receipt=await ev(`(${inspectHomeSurface})(${j(selector)})`);report.layouts.push({name,...receipt});check(name,!receipt.issues.length,receipt.issues);};
 const settled=()=>ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 const waitImages=async origin=>{
  await wait(`(()=>{const n=document.querySelector('.coldroom-dossier-potato');return n?.dataset.originPhoto===${j(origin.id)}&&n.querySelector('img')?.currentSrc.includes('origin_${origin.index}.jpeg')&&[...document.querySelectorAll('.v49-origin-photo')].length===4&&[...document.querySelectorAll('.v49-origin-photo')].every(p=>{const i=p.querySelector('img'),ix=({forensic_auditor:'01',debt_broker:'02',insolvency_risk:'03'})[p.dataset.originPhoto];return i?.complete&&i.naturalWidth>0&&i.currentSrc.includes('origin_'+ix+'.jpeg')&&i.src===i.currentSrc;});})()`);
  await ev('Promise.all([...document.querySelectorAll(".v49-origin-photo img")].map(n=>n.decode()))');await settled();
 };
 const sweepOrigins=async(size,suffix='')=>{
  for(const origin of origins){
   await press(`[data-background-id=${origin.id}]`);await waitImages(origin);
   await ev('document.querySelector(".v49-origin-dossier").scrollTop=0');await settled();
   const name='origin-'+origin.id+'-'+size+suffix;
   await layout(name,'.v49-origin-dossier');
   const receipt=await ev(`(${inspectDossier})(${j(origin)})`);report.dossiers.push({name,...receipt});check('complete nonoverlapping origin '+origin.id+' '+size+suffix,!receipt.issues.length,receipt.issues);
   await screenshot('origin-'+origin.index+'-'+size+suffix);
  }
 };
 const install=async(data)=>{
  await send('Page.navigate',{url:base+'?qa=1'});await wait('!!document.querySelector(".v33-title-screen")');
  await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(data)}))localStorage.setItem(k,v)`);
  await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');
 };
 for(const[w,h]of viewports){
  const size=w+'x'+h;
  try{
   await viewport(w,h);await install(fixtures.fresh.data);
   check('bundled display font really loaded '+size,await ev(`document.fonts.load('18px "Coldroom Display"','特级食材筛选室').then(f=>f.length>0)`));
   await wait('document.fonts.check(\'18px "Coldroom Display"\')');
   await wait('document.querySelector("img.v48-title-pixel")?.complete&&document.querySelector("img.v48-title-pixel").naturalWidth>0');
   await ev('document.querySelector("img.v48-title-pixel").decode()');await settled();await layout('cover-'+size,'.v33-title-screen');
   const cover=await ev(`(${inspectCover})()`);report.covers.push({name:'cover-'+size,...cover});
   check((w<768?'mobile stage and complete NO.09 ':'desktop full bleed cover and complete NO.09 ')+size,!cover.issues.length,cover.issues);
   check('local display typography '+size,cover.font?.includes('Coldroom Display')&&parseInt(cover.round)<=2,{font:cover.font,round:cover.round});
   check('global tokens survive late legacy CSS '+size,await ev(`(()=>{const s=getComputedStyle(document.documentElement);return s.getPropertyValue('--paper-canvas').trim()==='#EBE0CA'&&s.getPropertyValue('--ink').trim()==='#221B17'&&s.getPropertyValue('--font-serif').includes('Coldroom Display');})()`));
   await screenshot('cover-'+size);
   await press('[data-title-action=new]');await wait('!!document.querySelector(".v49-origin-dossier")');
   check('no native select in inspection '+size,await ev('document.querySelectorAll(".v49-origin-dossier select").length===0'));
   check('dark desk and four-ink ability panels '+size,await ev(`getComputedStyle(document.querySelector('.v49-origin-dossier')).backgroundColor==='rgb(22, 18, 16)'&&getComputedStyle(document.querySelector('.v32-positive h3')).backgroundColor==='rgba(0, 0, 0, 0)'`));
   await sweepOrigins(size);
   await press('[aria-label=赛制] button:nth-child(2)');check('three day segmented switch '+size,await ev('document.querySelector("[aria-label=赛制] button:nth-child(2)").getAttribute("aria-pressed")==="true"'));
   await press('[aria-label=难度] button:nth-child(3)');check('god segmented switch '+size,await ev('document.querySelector("[aria-label=难度] button:nth-child(3)").getAttribute("aria-pressed")==="true"'));
   await press('[aria-label=难度] button:nth-child(2)');await press('.v33-dossier-check input');check('custom stamp check remains actionable '+size,await ev('getComputedStyle(document.querySelector(".v33-dossier-check input")).appearance==="none"'));
   await press('input[aria-label=冷库种子码]');await send('Input.insertText',{text:'invalid'});check('invalid seed still disables start '+size,await ev('document.querySelector(".v32-dossier-footer button:last-child").disabled'));
   await press('.v32-dossier-footer button:first-child');await wait('!!document.querySelector(".v33-title-screen")');
   for(let i=0;i<5;i++)await press('[data-version-trigger]');await wait('!!document.querySelector(".global-debug-panel")');check('version five taps opens console '+size,true);await key('Escape');
   // Isolated supplied fixture plus a valid victory node exercises the real chef unlock path.
   const unlockedLibrary=JSON.parse(fixtures.fresh.data['black-box-coldroom-library-v1']);
   unlockedLibrary.nodes=[...new Set([...unlockedLibrary.nodes,'victory'])];
   const unlockedData={...fixtures.fresh.data,'black-box-coldroom-library-v1':j(unlockedLibrary)};
   await install(unlockedData);await press('[data-title-action=new]');await wait('!!document.querySelector(".v49-origin-dossier")');
   await press('[aria-label=难度] button:nth-child(3)');
   await wait('document.querySelectorAll(".v46-chef-options input").length===5');
   for(let i=1;i<=5;i++)await press(`.v46-chef-options label:nth-of-type(${i}) input`);
   check('maximum god and five chef configuration '+size,await ev('document.querySelector("[aria-label=难度] button:nth-child(3)").getAttribute("aria-pressed")==="true"&&document.querySelectorAll(".v46-chef-options input:checked").length===5&&!!document.querySelector(".v33-ironman-note")'));
   await sweepOrigins(size,'-max');
  }catch(error){report.failures.push({name:'viewport '+size,error:String(error.stack??error)});await screenshot('visual-failure-'+size).catch(()=>{});}
 }
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});if(b)await b.screenshot('visual-failure').catch(()=>{});}
finally{
 if(b){report.consoleErrors=[...b.errors];b.close();}
 report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(check=>check.ok);
 writeFileSync(new URL('visual-browser-report.json',root),j(report,null,2));
 console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,covers:report.covers.length,dossiers:report.dossiers.length,failures:report.failures,consoleErrors:report.consoleErrors}));
 if(!report.ok)process.exitCode=1;
}
