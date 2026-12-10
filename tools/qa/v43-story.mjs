import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {headlessClient,pause} from './headless-client.mjs';

/** No foreground window, private browser profile, and public saved narrative checkpoints. */
const root=new URL('../../artifacts/v4.3-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/';
mkdirSync(root,{recursive:true});
const {fixtures,scripts}=JSON.parse(readFileSync(new URL('story-fixtures.json',root),'utf8'));
const sizes=[[1280,720],[1280,800],[1440,900],[320,844],[390,844]],onlyView=process.argv.find(a=>a.startsWith('--viewport='))?.slice(11);
const report={version:'4.3.0',milestone:'v4.3-M2',headless:true,isolatedStorage:true,base,scope:'Ten actual StoryOverlay illustrations and every authored line through official checkpoints, real pointer/keyboard advance, persistence and isolated preview; not natural full-season gameplay.',checks:[],layouts:[],scenes:[],actions:[],failures:[],consoleErrors:[]};
const saveKey='black-box-protocol-saves-v2',presentationKey='black-box-protocol-presentation-settings-v3',snapshot="JSON.parse(localStorage.getItem('"+saveKey+"')).slots.autosave.snapshot",j=JSON.stringify;

/** Ranges, not only element boxes, catch real clipped glyphs. Local reading scroll is legal. */
function inspectStorySurface(){
  const scope=document.querySelector('.potato-story-overlay'),d=document.documentElement,issues=[];
  if(d.scrollWidth>innerWidth)issues.push('document horizontal overflow '+d.scrollWidth+'/'+innerWidth);
  if(innerWidth>=1000&&d.scrollHeight>innerHeight)issues.push('desktop document vertical scroll '+d.scrollHeight+'/'+innerHeight);
  if(!scope)return{issues:['missing actual StoryOverlay']};
  const out=(r,b,axis)=>axis==='x'?r.left<b.left-1||r.right>b.right+1:r.top<b.top-1||r.bottom>b.bottom+1;
  let html=0,svg=0,controls=0;
  for(const n of [scope,...scope.querySelectorAll('*')]){
    if(!n.getClientRects().length||getComputedStyle(n).visibility==='hidden'||n.closest('[hidden]'))continue;
    const style=getComputedStyle(n),r=n.getBoundingClientRect();
    if(n.namespaceURI==='http://www.w3.org/1999/xhtml'){
      const texts=[...n.childNodes].filter(t=>t.nodeType===3&&t.textContent.trim());html+=texts.length;
      if(texts.length&&(/hidden|clip/.test(style.overflowX)&&n.scrollWidth>n.clientWidth+1||/hidden|clip/.test(style.overflowY)&&n.scrollHeight>n.clientHeight+1))issues.push('clipped HTML '+n.textContent.trim().slice(0,55));
      for(const t of texts){const range=document.createRange();range.selectNodeContents(t);for(const tr of range.getClientRects()){
        let readingY=false;for(let p=n;p&&scope.contains(p);p=p.parentElement){const ps=getComputedStyle(p),q=p.getBoundingClientRect();if(/auto|scroll/.test(ps.overflowY)&&p.scrollHeight>p.clientHeight+1)readingY=true;
          if(/hidden|clip/.test(ps.overflowX)&&out(tr,q,'x')||!readingY&&/hidden|clip/.test(ps.overflowY)&&out(tr,q,'y')){issues.push('text outside clipping parent '+t.textContent.trim().slice(0,55));break;}}
      }}
      if(n.tagName==='BUTTON'&&!n.disabled&&r.width&&r.height&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight){const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);controls++;if(!hit||!n.contains(hit))issues.push('blocked button '+n.textContent.trim().slice(0,35));}
    }else if(n.tagName.toLowerCase()==='text'){
      svg++;const q=n.ownerSVGElement?.getBoundingClientRect();if(q&&(out(r,q,'x')||out(r,q,'y')))issues.push('clipped SVG '+n.textContent.trim().slice(0,45));
    }
  }
  const art=scope.querySelector('svg[data-riso-art=story]'),rect=art?.getBoundingClientRect();
  return{width:innerWidth,height:innerHeight,document:{height:d.scrollHeight,width:d.scrollWidth},audited:{html,svg,controls},art:art?{id:art.dataset.storyArt,layers:art.querySelectorAll('[data-riso-layer]').length,width:rect.width,height:rect.height}:null,issues:[...new Set(issues)]};
}

let b;
try{
  b=await headlessClient(root,Number(process.env.QA_PORT??10434));const {send,ev,wait,press,key,viewport,screenshot}=b;
  const exists=s=>ev('!!document.querySelector('+j(s)+')');
  const check=async(name,expression,details)=>{const ok=Boolean(await ev(expression));report.checks.push({name,ok,...(details?{details}:{})});if(!ok)throw Error(name);};
  const manualFingerprint=()=>ev("JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('"+saveKey+"')).slots).filter(([id])=>id!=='autosave')))");
  const storageFingerprint=()=>ev('localStorage.getItem('+j(saveKey)+')');
  const inject=async data=>{
    await send('Page.navigate',{url:base});await wait('!!document.querySelector(".v33-title-screen")');
    await ev('localStorage.clear();for(const[k,v]of Object.entries('+j(data)+'))localStorage.setItem(k,v)');
    await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');
  };
  const audit=async name=>{
    await pause(40);const layout=await ev('('+inspectStorySurface.toString()+')()');report.layouts.push({name,...layout});
    if(layout.issues.length){await screenshot(name+'-layout-failure');throw Error(layout.issues.join('; '));}
  };
  const assertArt=async(label,id)=>{
    await wait('!!document.querySelector('+j('[data-potato-scene="'+id+'"] svg[data-riso-art="story"][data-story-art="'+id+'"]')+')');
    await check(label+' loaded native risograph scene '+id,'document.querySelector('+j('[data-story-art="'+id+'"]')+').querySelectorAll("[data-riso-layer]").length>=3&&!document.querySelector(".riso-art-loading")');
    await check(label+' reduced-motion disables all scene animations','document.querySelector(".potato-story-overlay").dataset.reducedMotion==="true"&&[...document.querySelectorAll(".potato-story-overlay *")].every(n=>getComputedStyle(n).animationName==="none"&&parseFloat(getComputedStyle(n).transitionDuration)===0)');
  };
  const advance=async(label,step)=>{
    const before=await ev('document.querySelector(".potato-story-text p")?.textContent');
    const action=step%4===0?'button':step%4===1?'space':step%4===2?'enter':'picture';
    if(action==='space')await key(' ');else if(action==='enter')await key('Enter');else await press(action==='picture'&&before!=='The End?'?'.potato-story-picture':'[data-potato-next]');
    await wait('!document.querySelector("[data-potato-scene]")||document.querySelector(".potato-story-text p").textContent!=='+j(before));
    report.actions.push({label,action});
  };
  const drain=async(label,expected,{startLine=0,opponent,opponentNumber}={})=>{
    const seen=[];let steps=0;
    while(await exists('[data-potato-scene]')&&steps<55){
      const read=await ev('(()=>{const o=document.querySelector("[data-potato-scene]");return{id:o.dataset.potatoScene,text:o.querySelector(".potato-story-text p").textContent,footer:o.querySelector("footer span").textContent,end:o.classList.contains("is-end-card")};})()');
      const script=scripts[read.id];if(!script)throw Error('Unexpected authored scene '+read.id);
      if(seen.at(-1)!==read.id){seen.push(read.id);await assertArt(label,read.id);await screenshot(label+'-'+read.id);report.scenes.push({label,id:read.id});}
      const lineIndex=script.lines.indexOf(read.text);
      await check(label+' exact authored line '+read.id+' '+lineIndex,j(lineIndex)+' >= 0&&'+j(read.footer)+'.includes('+j((lineIndex+1)+'/'+script.lines.length)+')');
      if(read.id==='intermission_final_eve'&&opponent)await check(label+' actual last surviving opponent '+opponent,'!!document.querySelector('+j('[data-story-art="intermission_final_eve"][data-opponent-food="'+opponentNumber+'"] [data-final-opponent="'+opponent+'"] [data-food-number="'+opponentNumber+'"][data-food-mood="panic"]')+')');
      if(read.text==='The End?')await check(label+' final end card is visible',j(read.end)+'&&document.querySelector(".potato-story-text p").getBoundingClientRect().height>0');
      await audit(label+'-'+read.id+'-line'+lineIndex);await advance(label,steps++);
    }
    if(await exists('[data-potato-scene]'))throw Error('Narrative did not finish after55real advances');
    await check(label+' complete authored scene order',j(j(seen))+'==='+j(j(expected)),{seen,expected,startLine,steps});
  };
  const scenario=async(name,run)=>{try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error),dom:await ev('document.body.innerText.slice(-1600)').catch(()=>null)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,error.message);}};
  const toggleDebug=async()=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'D',code:'KeyD',windowsVirtualKeyCode:68,modifiers:9});await pause(80);};

  for(const [w,h]of sizes.filter(([w,h])=>!onlyView||onlyView===w+'x'+h)){
    await viewport(w,h);
    for(const f of fixtures){const label='story-'+f.id+'-'+w+'x'+h;
      await scenario(label,async()=>{
        await inject(f.data);const manual=await manualFingerprint();await press('[data-title-action="continue"]');await wait('!!document.querySelector("[data-potato-scene]")');
        await check(label+' potato evolution stage','Number(document.querySelector("[data-potato-scene]").dataset.potatoStage)==='+f.stage);
        let startLine=0;
        if(f.id==='prologue'||f.id==='victory'){
          await assertArt(label,f.expectedScenes[0]);await check(label+' exact opening line before refresh','document.querySelector(".potato-story-text p").textContent==='+j(scripts[f.expectedScenes[0]].lines[0]));await audit(label+'-'+f.expectedScenes[0]+'-line0-before-reload');await advance(label+'-before-reload',0);await pause(220);
          const cursor=await ev('JSON.stringify(('+snapshot+').season.storyState)'),text=await ev('document.querySelector(".potato-story-text p").textContent');
          await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action="continue"]');await wait('!!document.querySelector("[data-potato-scene]")');
          await check(label+' refresh preserves exact saved line','JSON.stringify(('+snapshot+').season.storyState)==='+j(cursor)+'&&document.querySelector(".potato-story-text p").textContent==='+j(text));startLine=1;
        }
        await drain(label,f.expectedScenes,{startLine,opponent:f.finalOpponentId,opponentNumber:f.finalOpponentNumber});
        await check(label+' three manual save slots remain byteidentical',j(await manualFingerprint())+'==='+j(manual));
      });
    }
    await scenario('debug-story-isolation-'+w+'x'+h,async()=>{
      await inject(fixtures[0].data);for(let n=0;n<5;n++)await press('.v33-title-version');await wait('!!document.querySelector("[data-debug-potato]")');
      for(const f of fixtures){
        const before=await storageFingerprint(),manual=await manualFingerprint();await press('[data-debug-potato="'+f.id+'"]');await wait('!!document.querySelector("[data-potato-scene]")');
        await drain('debug-'+f.id+'-'+w+'x'+h,f.expectedScenes);
        await check('debug-'+f.id+'-'+w+'x'+h+' all save slots and autosave byteidentical',j(await storageFingerprint())+'==='+j(before)+'&&'+j(await manualFingerprint())+'==='+j(manual));
        await toggleDebug();await wait('!!document.querySelector("[data-debug-potato]")');
      }
    });
  }
  if(!onlyView)await scenario('system-reduced-motion',async()=>{
    const data={...fixtures[0].data};const prefKey=Object.keys(data).find(k=>k.includes('presentation'))??presentationKey,pref=JSON.parse(data[prefKey]);pref.state.reducedMotion=false;data[prefKey]=j(pref);
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await viewport(1280,800);await inject(data);await press('[data-title-action="continue"]');await wait('!!document.querySelector("svg[data-riso-art=story]")');
    await check('OS reduced-motion disables breathing without game override','matchMedia("(prefers-reduced-motion:reduce)").matches&&[...document.querySelectorAll(".potato-story-overlay *")].every(n=>getComputedStyle(n).animationName==="none"&&parseFloat(getComputedStyle(n).transitionDuration)===0)');
    await send('Emulation.setEmulatedMedia',{features:[]});
  });
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{
  if(b){report.consoleErrors=[...b.errors];b.close();}
  report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok)&&report.layouts.every(l=>!l.issues.length);
  const file=onlyView?'story-browser-'+onlyView+'.json':'story-browser-report.json';writeFileSync(new URL(file,root),j(report,null,2));
  console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,scenes:report.scenes.length,actions:report.actions.length,failures:report.failures.length,consoleErrors:report.consoleErrors.length,file}));if(!report.ok)process.exitCode=1;
}
