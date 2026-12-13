import{mkdirSync,readFileSync,writeFileSync}from'node:fs';
import{headlessClient,pause}from'./headless-client.mjs';
import{inspectBattleLayout}from'./battle-layout.mjs';
import{inspectHomeSurface}from'./v43-home.mjs';
import ts from'typescript';
const root=new URL('../../artifacts/v4.4-qa/',import.meta.url),base=process.env.QA_BASE_URL??'http://127.0.0.1:4173/';mkdirSync(root,{recursive:true});
const{fixtures}=JSON.parse(readFileSync(new URL('../../artifacts/v4.3-m1-qa/fixtures.json',import.meta.url),'utf8'));
const stories=JSON.parse(readFileSync(new URL('../../artifacts/v4.3-qa/story-fixtures.json',import.meta.url),'utf8')).fixtures;
const report={version:'4.4.0',artifactBuild:JSON.parse(readFileSync(new URL('../../dist/pwa-build.json',import.meta.url),'utf8')).build,headless:true,isolatedStorage:true,scope:'Five viewport settings and a real settled auction round; five official narrative checkpoints; three complete five-round auctions compared across speeds; native audio scheduling and rendered waveforms. Not a natural playthrough of all sixty games or subjective listening.',checks:[],layouts:[],actions:[],failures:[],consoleErrors:[]},j=JSON.stringify;let b;
try{
 b=await headlessClient(root,10444);const{ev,send,wait,press,key,click,viewport,screenshot}=b;
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{window.__qaAudio={contexts:0,oscillators:0,resumes:0,suspends:0,devices:[],gains:[],frequencies:[],nodes:[]};const Base=window.AudioContext;if(!Base)return;window.AudioContext=class extends Base{constructor(...a){super(...a);window.__qaAudio.contexts++;window.__qaAudio.devices.push(this);}resume(){window.__qaAudio.resumes++;return super.resume();}suspend(){window.__qaAudio.suspends++;return super.suspend();}createGain(){const node=super.createGain();window.__qaAudio.gains.push(node);return node;}createOscillator(){window.__qaAudio.oscillators++;const node=super.createOscillator(),entry={value:0,stops:[]},set=node.frequency.setValueAtTime.bind(node.frequency),stop=node.stop.bind(node);window.__qaAudio.nodes.push(entry);node.frequency.setValueAtTime=(value,time)=>{entry.value=value;window.__qaAudio.frequencies.push({value,time});return set(value,time);};node.stop=time=>{entry.stops.push(time);return stop(time);};return node;}};})()`});
 const check=async(name,expr)=>{const ok=Boolean(await ev(expr));report.checks.push({name,ok});if(!ok)throw Error(name);};
 const audit=async(name,selector,battle=false)=>{const layout=await ev(`(${battle?inspectBattleLayout:inspectHomeSurface})(${j(selector)})`);report.layouts.push({name,...layout});if(layout.issues.length)throw Error(name+' '+layout.issues.join('; '));};
 const scenario=async(name,run)=>{try{await run();}catch(error){report.failures.push({name,error:String(error.stack??error)});await screenshot(name+'-failure').catch(()=>{});console.error('FAIL',name,error.message);}};
 const install=async (data,{muted=false}={})=>{const isolated={...data,'black-box-protocol-settings-v1':j({version:1,state:{soundEnabled:!muted}}),'black-box-protocol-presentation-settings-v3':j({version:1,state:{bgmEnabled:true,sfxEnabled:true,bgmVolume:.38,sfxVolume:.8,reducedMotion:true,aiSpeed:'1x'}})};await send('Page.navigate',{url:new URL('?qa=1',base).href});await wait('!!document.querySelector(".v33-title-screen")');await ev(`localStorage.clear();for(const[k,v]of Object.entries(${j(isolated)}))localStorage.setItem(k,v)`);await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');};
 const manual=()=>ev(`JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots).filter(([k])=>k!=='autosave')))`);
 const nativeKey=async(key,code,number)=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:number});};
 const range=async(selector)=>{await press(selector);await nativeKey('End','End',35);for(let i=0;i<12;i++)await nativeKey('ArrowLeft','ArrowLeft',37);};
 // The public recap strip precedes its effect-mounted modal by a render; wait for the actual overlay.
 const dismissRecap=async()=>{await wait('!!document.querySelector(".round-recap-card")');await press('.round-recap-card [aria-label="关闭小轮结算单"]');await wait('!document.querySelector(".round-recap-card")');};
 for(const[w,h]of[[1280,720],[1280,800],[1440,900],[320,844],[390,844]])await scenario(`preferences-and-round-${w}x${h}`,async()=>{
  await viewport(w,h);await install(fixtures.blindAuction.data);const saved=await manual();
  await audit(`title-${w}x${h}`);await check('4.4 badge',`document.querySelector('.v33-title-version').textContent==='4.4.0'`);
  await press('.v33-title-icon');await wait('!!document.querySelector(".v33-settings")');
  const scope='.v33-settings';
  await press(`${scope} [aria-label="BGM开关"]`);await range(`${scope} [aria-label="BGM音量"]`);await range(`${scope} [aria-label="SFX音量"]`);await press(`${scope} [data-ai-speed="2x"]`);
  await check('independent BGM changed without changing SFX',`!document.querySelector('${scope} [aria-label="BGM开关"]').checked&&document.querySelector('${scope} [aria-label="SFX开关"]').checked`);
  await press(`${scope} [aria-label="BGM开关"]`);await press(`${scope} [aria-label="SFX开关"]`);await check('independent SFX mute preserves BGM',`document.querySelector('${scope} [aria-label="BGM开关"]').checked&&!document.querySelector('${scope} [aria-label="SFX开关"]').checked`);await press(`${scope} [aria-label="SFX开关"]`);await press(`${scope} [aria-label="BGM开关"]`);
  await audit(`settings-${w}x${h}`,'[data-title-modal=settings]');await key('Escape');await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');
  await press('.v33-title-icon');await check('audio volumes and speed persist',`!document.querySelector('${scope} [aria-label="BGM开关"]').checked&&Number(document.querySelector('${scope} [aria-label="BGM音量"]').value)>.8&&Number(document.querySelector('${scope} [aria-label="SFX音量"]').value)>.8&&document.querySelector('${scope} [data-ai-speed="2x"]').getAttribute('aria-pressed')==='true'`);
  await press(`${scope} [aria-label="BGM开关"]`);await key('Escape');await pause(400);
  await check('gesture starts one real AudioContext and synth voices','window.__qaAudio.contexts===1&&window.__qaAudio.oscillators>0');
  await press('.v33-title-tools .master-sound-button');await pause(50);await check('total mute cuts both native audio buses',`window.__qaAudio.gains.slice(0,2).every(g=>g.gain.value===0)&&document.querySelector('.master-sound-button').getAttribute('aria-pressed')==='true'`);await press('.v33-title-tools .master-sound-button');await pause(220);await check('total mute returns saved independent levels',`window.__qaAudio.gains[0].gain.value>0&&window.__qaAudio.gains[1].gain.value>0`);
  if(w===1280&&h===720){const target=await send('Target.createTarget',{url:'about:blank'});await send('Target.activateTarget',{targetId:target.targetId});await pause(600);await check('background tab suspends real audio','document.visibilityState==="hidden"&&window.__qaAudio.suspends>0');await send('Page.bringToFront');await pause(300);await check('foreground resumes audio','document.visibilityState==="visible"&&window.__qaAudio.resumes>0');await send('Target.closeTarget',{targetId:target.targetId});}
  await press('[data-title-action=continue]');await wait('!!document.querySelector(".battle-frame")');await audit(`table-${w}x${h}`,'.battle-frame',true);
  await press('.battle-topbar [data-ai-speed="1x"]');await click('公开表态，进入暗拍');await click('出价 0');await click('锁定暗标，等待揭晓');await press('.battle-topbar [data-ai-speed="fast"]');
  await wait('!!document.querySelector(".round-recap-bar")&&!document.querySelector(".reveal-curtain")');await check('a complete live round survives a speed change','document.querySelector(".round-recap-bar").textContent.includes("上轮")');await dismissRecap();
  await audit(`recap-${w}x${h}`,'.battle-frame',true);await screenshot(`table-speed-${w}x${h}`);await check('manual slots unchanged',`${j(saved)}===${j(await manual())}`);
  await send('Page.reload');await wait('!!document.querySelector(".v33-title-screen")');await press('[data-title-action=continue]');await wait('!!document.querySelector(".battle-frame")');await check('fast speed and recap restore','document.querySelector(".battle-topbar [data-ai-speed=fast]").getAttribute("aria-pressed")==="true"&&!!document.querySelector(".round-recap-bar")');
  await check('ordinary QA never registered a worker','navigator.serviceWorker.getRegistrations().then(r=>r.length===0)');report.actions.push({viewport:[w,h],rounds:1,settings:'real pointer/keyboard'});
 });
 await scenario('cold-start-muted-dropdown-unlock',async()=>{
  await viewport(1280,800);await install(fixtures.blindAuction.data,{muted:true});await press('.v33-title-audio summary');await check('muted cold start has no prematurely unlocked audio device','window.__qaAudio.contexts===0');
  await press('.v33-title-audio [aria-label="总音效开关"]');await pause(300);await check('one master-checkbox gesture unlocks running audio without a second interaction',`window.__qaAudio.contexts===1&&window.__qaAudio.devices[0].state==='running'&&window.__qaAudio.oscillators>0`);
 });
 await scenario('stage-and-story-duck',async()=>{
  for(const[id,stage]of[['prologue',0],['mid_pressure',1],['final_eve',2],['victory',2],['eliminated',0]]){
   const f=stories.find(f=>f.id===id);await viewport(1280,800);await install(f.data);await press('[data-title-action=continue]');await wait('!!document.querySelector("[data-potato-scene]")');await check('story '+id+' ducks public stage',`document.querySelector('.presentation-state').dataset.audioDucked==='true'&&Number(document.querySelector('.presentation-state').dataset.audioStage)===${stage}`);await pause(1150);await check('story '+id+' schedules real voices through attenuated BGM bus',`window.__qaAudio.contexts===1&&window.__qaAudio.oscillators>0&&Math.abs(window.__qaAudio.gains[0].gain.value-.15*.38*.3)<.001`);report.actions.push({story:id,stage,nativeAudio:await ev('({oscillators:window.__qaAudio.oscillators,bgm:window.__qaAudio.gains[0].gain.value,lastFrequencies:window.__qaAudio.frequencies.slice(-12)})')});
   for(let skip=0;skip<10&&await ev('!!document.querySelector("[data-potato-scene]")');skip++)await press('.potato-story-overlay header button');await wait('document.querySelector(".presentation-state").dataset.audioDucked==="false"');await pause(250);await check('skipping '+id+' restores the normal BGM bus',`Math.abs(window.__qaAudio.gains[0].gain.value-.15*.38)<.001`);
  }
 });
 await scenario('dramatic-cue-native-lifecycle',async()=>{
  await install(stories.find(f=>f.id==='victory').data);await press('[data-title-action=continue]');await wait('!!document.querySelector("[data-potato-scene]")');let count=0;
  while(await ev(`document.querySelector('[data-potato-scene]')?.dataset.potatoScene!=='ending_solanine'`)&&count++<16)await press('[data-potato-next]');
  await pause(250);await check('reversal story emits its single low dramatic stroke',`document.querySelector('[data-potato-scene]')?.dataset.potatoScene==='ending_solanine'&&window.__qaAudio.nodes.filter(n=>n.value===49).length===1`);
  await press('[data-potato-next]');await pause(180);await check('advancing a line never repeats the dramatic stroke',`window.__qaAudio.nodes.filter(n=>n.value===49).length===1`);
  await install(stories.find(f=>f.id==='eliminated').data);await press('[data-title-action=continue]');await wait('!!document.querySelector("[data-potato-scene=ending_eliminated]")');await pause(1100);
  await check('elimination keeps all five descending notes across the background scene crossfade',`(()=>{const n=window.__qaAudio.nodes,w=[67,64,60,55,48].map(m=>440*2**((m-69)/12));const start=n.findIndex((_,i)=>w.every((v,k)=>Math.abs((n[i+k]?.value??0)-v)<.001));return start>=0&&n.slice(start,start+5).every(n=>n.stops.length===1);})()`);
 });
 await scenario('three-speed-deterministic-full-auction',async()=>{
  const states=[];await viewport(1280,800);
  for(const speed of['1x','2x','fast']){
   await install(fixtures.blindAuction.data);await press('[data-title-action=continue]');await wait('!!document.querySelector(".battle-frame")');await press(`.battle-topbar [data-ai-speed="${speed}"]`);
   for(let round=1;round<=5;round++){
    await click('公开表态，进入暗拍');await click('出价 0');await click('锁定暗标，等待揭晓');await wait(`!!document.querySelector('.round-recap-bar')&&document.querySelector('.round-recap-bar').textContent.includes('第 ${round} 轮')&&!document.querySelector('.reveal-curtain')`);
    await dismissRecap();
    if(round<5)await press('.battle-stage [data-round-continue]');
   }
   const state=await ev(`(()=>{const s=JSON.parse(localStorage.getItem('black-box-protocol-saves-v2')).slots.autosave.snapshot,r=Object.values(s.runtimeSnapshots).find(r=>r.pluginId==='blindAuction');return JSON.stringify({state:r.state,rngStep:r.rngStep,profile:r.profileDelta});})()`);states.push(state);report.actions.push({speed,rounds:5});
  }
  report.checks.push({name:'full five-round rules state bit-identical across three speeds',ok:states[0]===states[1]&&states[1]===states[2]});
 });
 await scenario('native-offline-music-samples',async()=>{
  const transpile=file=>ts.transpileModule(readFileSync(new URL('../../'+file,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/^import[^\n]+\n/gm,'').replace(/\bexport /g,'');
  const source=transpile('src/audio/bgmScore.ts')+'\n'+transpile('src/audio/bgmEngine.ts');
  report.musicSamples=[];
  for(const stage of[0,1,2]){
   const rendered=await ev(`(async()=>{${source}\n const rate=22050,seconds=20,c=new OfflineAudioContext(1,rate*seconds,rate),bus=c.createGain();bus.gain.value=.057;bus.connect(c.destination);const e=new BgmEngine(c,bus,{stage:${stage}});let time=.035,step=0;while(time<seconds){e.schedule(${stage},step,time);time+=swingStepSeconds(step);step=(step+1)%64;}const audio=await c.startRendering(),d=audio.getChannelData(0);let peak=0,power=0;for(const sample of d){peak=Math.max(peak,Math.abs(sample));power+=sample*sample;}const data=new ArrayBuffer(44+d.length*2),v=new DataView(data),s=(at,text)=>{for(let i=0;i<text.length;i++)v.setUint8(at+i,text.charCodeAt(i));};s(0,'RIFF');v.setUint32(4,data.byteLength-8,true);s(8,'WAVE');s(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,d.length*2,true);for(let i=0;i<d.length;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,d[i]))*32767),true);let binary='';const bytes=new Uint8Array(data);for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));return{stage:${stage},seconds,rate,frames:d.length,peak,rms:Math.sqrt(power/d.length),wav:btoa(binary)};})()`);
   const{wav,...metrics}=rendered;writeFileSync(new URL(`bgm-stage-${stage}-20s.wav`,root),Buffer.from(wav,'base64'));report.musicSamples.push(metrics);report.checks.push({name:`native stage${stage} 20s rendered without clipping`,ok:metrics.frames===441000&&metrics.peak>0&&metrics.peak<.95&&metrics.rms>0});
  }
 });
}catch(error){report.failures.push({name:'suite',error:String(error.stack??error)});}
finally{if(b){report.consoleErrors=[...b.errors];b.close();}report.ok=!report.failures.length&&!report.consoleErrors.length&&report.checks.every(c=>c.ok);writeFileSync(new URL('browser-report.json',root),j(report,null,2));console.log(j({ok:report.ok,checks:report.checks.length,layouts:report.layouts.length,failures:report.failures.length,errors:report.consoleErrors.length}));if(!report.ok)process.exitCode=1;}
