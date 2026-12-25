// npm run build && node --import tsx tools/qa/v51-m3-browser.mjs
import {audit} from './v51-layout.mjs';
import {beatFixture,SAVE_STORAGE_KEY} from './v51-m3-fixtures.ts';
import {mkdirSync,writeFileSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {preview} from 'vite';
import {headlessClient,pause} from './headless-client.mjs';

const root=new URL('../../artifacts/v5.1-qa/',import.meta.url);
const pics=new URL('m3-screenshots/',root);
mkdirSync(pics,{recursive:true});

const sizes=[[320,844],[1440,900],[390,844],[1280,720],[1280,800]];
const report={checks:[],shots:[],errors:[]};
const j=JSON.stringify;
let context='准备',browser,server;
function check(label,condition,info){
  report.checks.push({context,label,ok:!!condition,info});
  if(!condition)throw Error(context+' · '+label+' '+j(info??''));
}

async function checkHand(){
  const {ev,send}=browser;
  const hand=await ev(`(async()=>{
    const note=document.querySelector('[data-beat-note]');
    const span=document.createElement('span');span.id='qa-hand';
    span.style.cssText='position:fixed;inset:0;opacity:0;pointer-events:none;font-size:26px';
    span.style.fontFamily=getComputedStyle(note).fontFamily;
    span.textContent=note.textContent;
    document.body.append(span);span.getBoundingClientRect();
    await document.fonts.ready;
    return {family:span.style.fontFamily,text:span.textContent};
  })()`);
  try{
    const {root}=await send('DOM.getDocument');
    const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#qa-hand'});
    const {fonts}=await send('CSS.getPlatformFontsForNode',{nodeId});
    check('手写整句无补字',fonts.length===1&&fonts[0].isCustomFont&&
      hand.family.includes(fonts[0].familyName)&&fonts[0].glyphCount===[...hand.text].length,{hand,fonts});
  }finally{await ev('document.getElementById("qa-hand").remove()');}
}

async function run(base,w,h){
  const {send,ev,wait,press,viewport}=browser;
  const sel=q=>'document.querySelector('+j(q)+')';
  const exists=q=>wait(sel(q));
  const bank='JSON.parse(localStorage.getItem('+j(SAVE_STORAGE_KEY)+')).slots';
  const save=bank+'.autosave.snapshot.season';
  const manual=()=>ev('JSON.stringify(Object.entries('+bank+').filter(([k])=>k!=="autosave"))');
  const resume=async()=>{
    await send('Page.reload');await exists('.v33-title-screen');await pause(150);
    await press('[data-title-action=continue]');
  };
  async function shot(q,name,capture=true){
    await exists(q);await ev('document.fonts.ready.then(()=>true)');
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await pause(210);
    const issues=await ev('('+audit.toString()+')('+j(q)+')');
    check('页面、画框与文字 · '+name,!issues.length,issues);
    if(capture&&(w===320||w===1440)){
      const file=name+'-'+w+'x'+h+'.png';
      const png=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      writeFileSync(new URL(file,pics),Buffer.from(png.data,'base64'));report.shots.push(file);
    }
  }
  await viewport(w,h);
  for(const id of ['E09','E11','N3-B','N4-B','ledger']){
    context=w+'×'+h+' / '+id;console.log(context);
    await send('Page.navigate',{url:base+'?qa=1'});await exists('.v33-title-screen');
    await ev('localStorage.clear();for(const [k,v] of Object.entries('+j(beatFixture(id))+'))localStorage.setItem(k,v)');
    const before=await manual();
    await resume();
    if(id==='ledger'){
      await exists('[data-journal-unread]');await press('[data-journal-unread]');
      await exists('[data-journal-tab=pcs]');await press('[data-journal-tab=pcs]');
      const q='[data-coldroom-journal]';
      await exists('[data-pcs-rail]');await shot(q,'pcs-5days');
      const measure=()=>ev(`(()=>{
        const rail=document.querySelector('[data-pcs-rail]'),th=rail.querySelector('tbody th'),last=rail.querySelector('thead th:last-child');
        return {cols:rail.querySelectorAll('thead th').length,x:th.getBoundingClientRect().x,dx:rail.scrollLeft,
          fit:[...rail.querySelectorAll('tbody th')].every(cell=>cell.scrollWidth<=cell.clientWidth+1),
          edge:last.getBoundingClientRect().right<=rail.getBoundingClientRect().right+1}
      })()`);
      const start=await measure();
      await ev('('+sel('[data-pcs-rail]')+').scrollLeft=1000');await pause(150);
      const end=await measure();
      check('五日六列，左侧姓名始终可读，第五日可达',end.cols===6&&end.fit&&end.edge&&Math.abs(start.x-end.x)<3&&(w>390||end.dx>0),{start,end});
      if(w<=390)await shot(q,'pcs-5days-end');
      await press('[data-journal-tab=scraps]');await exists('[data-journal-beat]');await shot(q,'daybook');
      check('四晨四夜留存',await ev('document.querySelectorAll("[data-journal-beat]").length===8'));
    }else{
      const q='[data-beat="'+id+'"]';
      await shot(q,id);
      const sizes=await ev(`[...document.querySelectorAll('[data-beat-choice]')].map(b=>{const r=b.getBoundingClientRect();return [r.height,r.bottom]})`);
      check('选择按钮完整且高 ≥44px',sizes.length&&sizes.every(([a,b])=>a>=44&&b<=h),sizes);
      if(id!=='N4-B')await checkHand();
      const initial=await ev(save),n=initial.beats.history.length;
      await press('[data-beat-choice="'+(id==='E11'?1:0)+'"]');
      await exists('[data-beat-reply]');await shot(q,id+'-reply',false);
      check('收好按钮完整且高 ≥44px',await ev('((r)=>r.height>=44&&r.bottom<=innerHeight)('+sel('[data-beat-close]')+'.getBoundingClientRect())'));
      await wait(save+'.beats.history.length==='+ (n+1));
      const answered=await ev(save);
      check('单次收条与 AP 不变',answered.actionPoints===initial.actionPoints&&answered.beats.history.at(-1).id===id);
      if(id==='E11')check('封口费到账',answered.players.find(p=>p.isHuman).pieces.length===initial.players.find(p=>p.isHuman).pieces.length+1);
      if(id==='E11'||id==='N4-B'){
        await resume();await exists('[data-beat-reply]');await pause(200);
        const restored=await ev(save);
        const snapshot=s=>j([s.beats,s.players.map(p=>p.pieces),s.actionPoints,s.rngStep]);
        check('刷新停在答复，无重复收付',snapshot(restored)===snapshot(answered));
      }
      await press('[data-beat-close]');await wait('!'+sel(q));await wait('!'+save+'.beats.pending');
    }
    check('手动槽未变',before===await manual());check('无控制台错误',!browser.errors.length,browser.errors);
  }
}
try{
  const assets=new URL('../../dist/assets/',import.meta.url);
  const worker=readFileSync(new URL('../sw.js',assets),'utf8');
  const manifest=JSON.parse(readFileSync(new URL('../pwa-build.json',assets),'utf8'));
  for(const file of ['fonts/coldroom-carbon.woff2','fonts/coldroom-chalk.woff2']){
    const bytes=readFileSync(new URL('../'+file,assets));
    check('手写字体离线预缓存 '+file,bytes.length<50000&&bytes.subarray(0,4).toString()==='wOF2'&&
      worker.includes('./'+file)&&manifest.files.some(f=>f.file===file&&f.bytes===bytes.length),bytes.length);
  }
  const js=readdirSync(assets).filter(name=>name.endsWith('.js'));
  report.maxJs=Math.max(...js.map(name=>statSync(new URL(name,assets)).size));
  check('JS <250 kB',report.maxJs<250000,report.maxJs);
  check('无工作室与 WebGL 运行库',js.every(name=>!/WebGLRenderer|three\.module|GLTFLoader|cold-storage-studio/.test(readFileSync(new URL(name,assets),'utf8'))));
  server=await preview({configFile:false,base:'/baba-gambit/',preview:{host:'127.0.0.1',port:4254,strictPort:true}});
  browser=await headlessClient(new URL('m3-isolated/',root),10654);
  await browser.send('DOM.enable');await browser.send('CSS.enable');
  const base=server.resolvedUrls.local[0];
  for(const [w,h] of sizes)if(!process.env.M3_WIDTH||w===Number(process.env.M3_WIDTH))await run(base,w,h);
}catch(error){
  report.failure=String(error);
  if(browser)await browser.screenshot('failure').catch(()=>{});
  throw error;
}finally{
  if(browser){report.errors=browser.errors;browser.close();}
  server?.httpServer.closeAllConnections();server?.httpServer.close();
  writeFileSync(new URL('m3-browser.json',root),j(report));
  console.log('checks',report.checks.length,'screenshots',report.shots.length,'errors',report.errors.length);
}
