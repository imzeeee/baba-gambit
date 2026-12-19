import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';
import {inspectHomeSurface} from './v43-home.mjs';

const root=new URL('../../artifacts/v4.9-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4199/baba-gambit/',j=JSON.stringify;
mkdirSync(root,{recursive:true});
const {fixtures,keys}=JSON.parse(readFileSync(new URL('fixtures.json',root),'utf8'));
const build=JSON.parse(readFileSync(new URL('../../dist/pwa-build.json',import.meta.url),'utf8'));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]];
const chapters=[['prologue',['prologue_fall','prologue_coldroom']],['first_blood',['intermission_first_blood']],['mid_pressure',['intermission_mid_pressure']],['final_eve',['intermission_final_eve']],['victory',['ending_false_victory','ending_michelin','ending_solanine','ending_dealer']],['eliminated',['ending_eliminated']]];
const scenes=chapters.flatMap(([,ids])=>ids),report={version:'4.9.0',artifactBuild:build.build,headless:true,isolatedStorage:true,base,
 scope:'Ten real StoryOverlay scenes across five viewports, all 16 final-opponent art variants and three potato stages. Debug preview and official save-codec fixtures; not a natural full season.',checks:[],layouts:[],graphics:[],requests:[],screenshots:[],failures:[],consoleErrors:[]};
let b;

/** Runs in the browser. Checks the real reader, without changing game or save state. */
async function inspectStoryPixel(){
 const svg=document.querySelector('svg[data-story-art]'),image=svg?.querySelector('image[data-story-pixel]'),fallback=svg?.querySelector('[data-story-native-fallback]'),rect=n=>{const r=n?.getBoundingClientRect();return r?{x:r.x,y:r.y,left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;};
 if(!svg||!image)return {issues:['pixel scene missing']};
 const vb=svg.viewBox.baseVal,frame=rect(svg),issues=[],source=new URL(image.href.baseVal,document.baseURI).href;
 if(image.dataset.pixelReady!=='true')issues.push('pixel image not ready');
 if(fallback&&getComputedStyle(fallback).visibility!=='hidden')issues.push('native fallback still shown');
 if(getComputedStyle(image).imageRendering!=='pixelated')issues.push('pixel sampling missing');
 if(vb.width!==960||vb.height!==480)issues.push('scene viewBox is not 2:1');
 const crop=JSON.parse(image.dataset.storyCrop??'null'),probe=new Image();probe.src=source;await probe.decode();
 const ix=Number(image.getAttribute('x')),iy=Number(image.getAttribute('y')),iw=Number(image.getAttribute('width')),ih=Number(image.getAttribute('height')),scale=iw/probe.naturalWidth;
 if(!crop||crop.left<0||crop.top<0||crop.left+crop.width>probe.naturalWidth+1||crop.top+crop.height>probe.naturalHeight+1)issues.push('invalid source crop');
 else if(Math.abs(ix+crop.left*scale)>.1||Math.abs(iy+crop.top*scale)>.1||Math.abs(crop.width*scale-960)>.1||Math.abs(crop.height*scale-480)>.1||Math.abs(ih/probe.naturalHeight-scale)>.0001)issues.push('cropped artwork does not cover the 2:1 stage without stretching');
 if(!svg.querySelector('[data-story-pixel-viewport]')?.getAttribute('clip-path'))issues.push('source bleed is not clipped');
 const picture=document.querySelector('.potato-story-picture'),pictureStage=document.querySelector('.potato-story-picture-stage');
 if(picture){const p=rect(picture),q=rect(pictureStage??picture.parentElement);if(Math.abs(p.width/p.height-2)>.03)issues.push('actual reader picture is not 2:1');if(p.left<q.left-1||p.right>q.right+1||p.top<q.top-1||p.bottom>q.bottom+1)issues.push('reader picture escapes its stage');}

 if(document.documentElement.scrollWidth>innerWidth)issues.push('horizontal document overflow');
 if(innerWidth>=1000&&document.documentElement.scrollHeight>innerHeight)issues.push('desktop document scroll');
 for(const text of svg.querySelectorAll('text')){if(getComputedStyle(text).visibility==='hidden')continue;const r=rect(text);if(r.left<frame.left-1||r.right>frame.right+1||r.top<frame.top-1||r.bottom>frame.bottom+1)issues.push('SVG label clipped '+text.textContent);}
 const seats=[...svg.querySelectorAll('[data-pixel-final-opponent] image')].map(n=>({source:new URL(n.href.baseVal,document.baseURI).href,seat:n.dataset.pixelSeat??null,footX:Number(n.dataset.footX),footY:Number(n.dataset.footY),...rect(n)}));
 if(seats.length){if(seats.length!==2)issues.push('expected exactly two dynamic seats');else{
  if(seats[0].right>=seats[1].left)issues.push('dynamic seats overlap');
  if(seats[0].footX!==84||seats[1].footX!==876||seats.some(s=>s.footY!==456))issues.push('dynamic seat feet no longer align with the two foreground floor bays');
  if(Math.abs(seats[0].bottom-seats[1].bottom)>2)issues.push('dynamic seats use different floor baselines');
  if(seats.some(r=>r.left<frame.left-1||r.right>frame.right+1||r.top<frame.top-1||r.bottom>frame.bottom+1))issues.push('dynamic seat outside frame');
 }}
 return{scene:svg.dataset.storyArt,source,frame,viewBox:svg.getAttribute('viewBox'),image:{x:image.getAttribute('x'),y:image.getAttribute('y'),width:image.getAttribute('width'),height:image.getAttribute('height'),preserveAspectRatio:image.getAttribute('preserveAspectRatio'),crop:image.dataset.storyCrop??svg.dataset.storyCrop??null},fallbackHidden:!fallback||getComputedStyle(fallback).visibility==='hidden',seats,opponent:svg.querySelector('[data-pixel-final-opponent]')?.dataset.pixelFinalOpponent??null,issues};
}

try{
 b=await headlessClient(root,Number(process.env.QA_STORY_PORT??10718));
 const {ev,send,wait,press,key,viewport,screenshot}=b;
 const check=(name,ok,details)=>{report.checks.push({name,ok:!!ok,...(details?{details}:{})});if(!ok)throw Error(name+' '+j(details));};
 const scenario=async(name,run)=>{try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error)});await screenshot('story-'+name+'-failure').catch(()=>{});}finally{writeFileSync(new URL('story-browser-partial.json',root),j(report,null,2));}};
 const fingerprint=()=>ev(`JSON.stringify([localStorage.getItem(${j(keys.save)}),localStorage.getItem(${j(keys.stickers)}),localStorage.getItem(${j(keys.library)})])`);
 const install=async()=>{await send('Page.navigate',{url:base+'?qa=1'});await wait('!!document.querySelector(".v33-title-screen")');await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(fixtures.fresh.data)}))localStorage.setItem(k,v)`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await pause(200);};
 const openDebug=async()=>{if(await ev('!!document.querySelector(".global-debug-panel")'))return;for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});await wait('!!document.querySelector("[data-debug-potato=prologue]")');};
 const loadScene=async scene=>{await wait(`document.querySelector('[data-story-art="${scene}"] image[data-story-pixel]')?.dataset.pixelReady==='true'`);await pause(45);};
 const layout=async(name,selector)=>{const result=await ev(`(${inspectHomeSurface})(${j(selector)})`);report.layouts.push({name,...result});check('layout '+name,!result.issues.length,result.issues);};
 const graphic=async(name,scene)=>{await loadScene(scene);const result=await ev(`(${inspectStoryPixel})()`);report.graphics.push({name,...result});check('pixel frame '+name,!result.issues.length,result.issues);const expected=String(scenes.indexOf(scene)+1).padStart(2,'0');check('real numbered image '+name,new RegExp(`/baba-gambit/art/story/story_${expected}\\.jpe?g$`).test(result.source),result.source);return result;};
 const shot=async name=>{await screenshot(name);report.screenshots.push(name+'.png');};
 for(const [w,h]of sizes)await scenario(`${w}x${h}`,async()=>{
  await viewport(w,h);await install();const before=await fingerprint();
  for(const [node,ids]of chapters){
   await openDebug();await press(`[data-debug-potato="${node}"]`);
   for(const scene of ids){
    await wait(`document.querySelector('[data-potato-scene]')?.dataset.potatoScene===${j(scene)}`);
    const index=String(scenes.indexOf(scene)+1).padStart(2,'0'),result=await graphic(`story_${index}-${w}x${h}`,scene);
    await layout(`story_${index}-${w}x${h}`,'.potato-story-overlay');
    if(w===1440||scene==='intermission_final_eve')await shot(`story_${index}-${w}x${h}`);
    if(scene==='prologue_fall'){
     const line=await ev('document.querySelector(".potato-story-text p").textContent');await key(' ');
     check('manual Space advances text without leaving scene '+w,await ev('document.querySelector(".potato-story-text p").textContent')!==line&&await ev('document.querySelector("[data-potato-scene]").dataset.potatoScene')===scene);
    }
    if(scene==='intermission_final_eve')check('real final reader has both live sprites '+w,result.seats.length===2&&result.seats[0].source.includes('no09_potato.png')&&result.opponent!==null,result.seats);
    await key('Escape');
   }
   await wait('!document.querySelector(".potato-story-overlay")');
  }
  check('all ten chapter previews preserve autosave, manuals and permanent gallery '+w,await fingerprint()===before);
 });
 await scenario('sixteen-opponents-three-stages',async()=>{
  await viewport(1440,900);await install();const before=await fingerprint();await openDebug();await press('[data-debug-art]');await wait('!!document.querySelector("[data-art-gallery=debug]")');
  await press('[data-art-scene=intermission_final_eve]');await loadScene('intermission_final_eve');
  const options=await ev('[...document.querySelector("[data-art-opponent]").options].map(n=>({id:n.value,label:n.textContent}))');
  check('all sixteen registered final opponents are selectable',options.length===16,options);
  const select=async(selector,index)=>{await press(selector);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Home',code:'Home',windowsVirtualKeyCode:36});for(let i=0;i<index;i++)for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13});};
  for(let stage=0;stage<3;stage++){
   await press(`[data-art-stage="${stage}"]`);
   for(const [index,option]of options.entries()){
    await select('[data-art-opponent]',index);await wait(`document.querySelector('[data-art-opponent]').value===${j(option.id)}`);
    const svg='[data-art-proof=scene] svg[data-story-art]';await ev(`document.querySelector(${j(svg)}).scrollIntoView({block:'nearest'})`);await pause(45);
    const result=await graphic(`opponent-${option.id}-stage-${stage}`,'intermission_final_eve'),number=option.label.match(/NO\.(\d+)/)?.[1];
    check('actual opponent sprite '+option.id+' stage '+stage,result.opponent===number&&result.seats[1]?.source.includes(`/no${number}_`),result);
    if(stage===2&&['01','10','16'].includes(number))await shot(`story_05-no${number}-stage2-1440x900`);
   }
  }
  await key('Escape');await wait('!document.querySelector(".global-debug-panel")');
  check('opponent and stage gallery remains read-only',await fingerprint()===before);
 });
 const requests=await ev(`performance.getEntriesByType('resource').filter(n=>n.name.includes('/art/story/')).map(n=>({url:n.name,duration:n.duration,bytes:n.decodedBodySize}))`);report.requests=requests;
 check('ordinary story QA never registers a service worker',await ev('navigator.serviceWorker.getRegistrations().then(r=>r.length===0)'));
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
 if(b){report.consoleErrors=[...b.errors];b.close();}report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);
 writeFileSync(new URL('story-browser-report.json',root),j(report,null,2));console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,graphics:report.graphics.length,failures:report.failures,consoleErrors:report.consoleErrors}));if(!report.ok)process.exitCode=1;
}
