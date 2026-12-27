// Production preview only. Isolated localStorage, HTTP port and Chromium profile per size.
import {audit} from './v51-layout.mjs';
import {polishFixture,SAVE_STORAGE_KEY} from './v511-fixtures.ts';
import {mkdirSync,writeFileSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {preview} from 'vite';
import {headlessClient,pause} from './headless-client.mjs';

const root=new URL('../../artifacts/v5.1-qa/',import.meta.url);
const pics=new URL('v511-screenshots/',root);
mkdirSync(pics,{recursive:true});
const sizes=[[320,844],[1440,900],[390,844],[1280,720],[1280,800]];
const report={checks:[],shots:[],errors:[]},j=JSON.stringify;
let context='准备',browser,server;
function check(label,condition,info){
  report.checks.push({context,label,ok:!!condition,info});
  if(!condition)throw Error(context+' · '+label+' '+j(info??''));
}
async function run(base,w,h){
  const {send,ev,wait,press,click,viewport}=browser;
  const sel=q=>'document.querySelector('+j(q)+')';
  const exists=q=>wait(sel(q));
  const bank='JSON.parse(localStorage.getItem('+j(SAVE_STORAGE_KEY)+')).slots';
  const save=bank+'.autosave.snapshot.season';
  const manual=()=>ev('JSON.stringify(Object.entries('+bank+').filter(([k])=>k!=="autosave"))');
  const resume=async()=>{
    await send('Page.reload');await exists('.v33-title-screen');await pause(180);
    await press('[data-title-action=continue]');
  };
  async function shot(q,name,capture=true){
    await exists(q);await ev('document.fonts.ready.then(()=>true)');
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await pause(330);
    const issues=await ev('('+audit.toString()+')('+j(q)+')');
    check('画框与文字 · '+name,!issues.length,issues);
    check('页面无横向溢出 · '+name,await ev('document.documentElement.scrollWidth<=document.documentElement.clientWidth'));
    const bad=await ev('Array.from('+sel(q)+'.querySelectorAll("img")).filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)');
    check('本地图片 · '+name,bad.length===0,bad);
    if(capture&&(w===320||w===1440)){
      const file=name+'-'+w+'x'+h+'.png';
      const png=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      writeFileSync(new URL(file,pics),Buffer.from(png.data,'base64'));report.shots.push(file);
    }
  }
  const journal='[data-coldroom-journal]',ledger='[data-journal-tab=pcs]';
  const pencil=id=>'[data-pencil="'+id+'"]';
  const mark=async (id,state)=>{
    await press(pencil(id));await exists(pencil(id)+'[data-mark='+state+']');
  };
  const rim=async()=>{
    const sizes=await ev('Array.from(document.querySelectorAll("[data-pencil],[data-ledger-filter]"),n=>[n.offsetWidth,n.offsetHeight])');
    check('窄屏铅笔键与筛选触区',sizes.length>0&&(w>=768||sizes.every(([x,y])=>x>=44&&y>=44)),sizes);
  };
  const open=async()=>{
    await exists('[data-open-eve]');await press('[data-open-eve]');await exists('[data-last-eve=slip]');
  };
  await viewport(w,h);
  for(const id of ['boast','table','eve','ledger','A','D']){
    context=w+'×'+h+' / '+id;console.log(context);
    await send('Page.navigate',{url:base+'?qa=1'});await exists('.v33-title-screen');
    const data=polishFixture(id);
    await ev('localStorage.clear();for(const [k,v] of Object.entries('+j(data)+'))localStorage.setItem(k,v)');
    const before=await manual();
    await resume();
    if(id==='boast'){
      const seated='.table-speech-bubble[data-speaker="lin-mo"]';
      await exists(seated);
      check('同日受赠的和牛入座发言',await ev(sel(seated)+'.textContent.includes("九号挺识货。")'));
      await shot(seated,'opening-boast');
    }else if(id==='table'){
      const gap='[data-pcs-gap]',bubble='.table-speech-bubble[data-speaker="red-lobster"]';
      await exists(gap);await exists('.main-actions button');
      check('标尺跟随存活席位 PCS',await ev(sel(gap)+'.textContent.includes("距头名差 11 枚")'));
      await shot(gap,'gauge');
      await click('弃牌');
      await exists(bubble);
      await ev(sel(bubble)+'.scrollIntoView({block:"center"})');
      check('转赠后主动弃牌触发原句',await ev(sel(bubble)+'.textContent.includes("喂，少往我盆里塞筹码，我不缺！")'));
      await shot(bubble,'table-aside');
    }else if(id==='eve'){
      await open();
      const initial=await ev(save);
      const [a,b]=initial.mystery.confidants, c=initial.judas.judasId;
      await press('[data-eve-action=journal]');await exists(ledger);await press(ledger);
      const mirror='[data-ledger-filter=mirror]';
      await exists(mirror);await rim();
      await press(mirror);
      await exists('[data-pcs-actor="'+c+'"][data-highlight=true]');
      await mark(a,'exclude');await mark(b,'exclude');await mark(b,'suspect');
      await mark(c,'exclude');await mark(c,'suspect');
      await press('[data-ledger-witness="'+c+'"]');
      await exists('[data-journal-suspect="'+c+'"][data-focused=true]');
      await exists(pencil(c)+'[data-mark=suspect]');await rim();
      await mark(c,'lock');
      await shot(journal,'witness');
      await press(ledger);await exists(pencil(c)+'[data-mark=lock]');
      check('账本保留筛选及反向同步',await ev(sel(mirror)+'.ariaPressed==="true"'));
      if(w<768)await ev(sel('.pcs-filters')+'.scrollIntoView({block:"start"})');
      await shot(journal,'ledger-marks');
      await press('[data-eve-close-journal]');
      await wait(save+'.judas.marks?.['+j(c)+']==="lock"');
      await resume();await open();
      for(const [who,state] of [[a,'exclude'],[b,'suspect'],[c,'lock']]){
        await exists('[data-pencil-actor="'+who+'"][data-pencil-mark="'+state+'"]');
      }
      const saved=await ev(save);
      check('刷新读档三记号原样保留，未指认、未扣 AP、种子不变',!saved.judas.accusedId&&initial.actionPoints===saved.actionPoints&&initial.config.rngSeed===saved.config.rngSeed);
      await shot('[data-last-eve]','ballot');
      await press('[data-eve-action=sprout]');await exists('[data-eve-confirm=sprout]');await press('[data-eve-confirm=sprout]');
      await exists('[data-eve-action=ally]');await press('[data-eve-action=ally][data-id=su-wan]');
      await exists('[data-mud-line=su-wan]');
      await ev(sel('[data-mud-line]')+'.scrollIntoView({block:"nearest"})');
      await shot('[data-last-eve]','mud');
    }else if(id==='ledger'){
      await exists('[data-journal-unread]');await press('[data-journal-unread]');await exists(ledger);await press(ledger);
      await exists('[data-pcs-rail]');await rim();
      check('未查镜缝不可筛同组',await ev(sel('[data-ledger-filter=mirror]')+'.disabled'));
      const probe=()=>ev('('+function(){
        const rail=document.querySelector('[data-pcs-rail]'),cells=rail.querySelectorAll('thead th');
        return {cols:cells.length,x:rail.querySelector('tbody th').getBoundingClientRect().x,dx:rail.scrollLeft,
          fit:[...rail.querySelectorAll('tbody th')].every(cell=>cell.scrollWidth<=cell.clientWidth+1),
          end:cells[cells.length-1].getBoundingClientRect().right<=rail.getBoundingClientRect().right+1};
      }.toString()+')()');
      const start=await probe();
      await ev(sel('[data-pcs-rail]')+'.scrollLeft=1000');await pause(180);
      const end=await probe();
      check('末日可达、首列未漂移',end.cols===6&&end.fit&&end.end&&Math.abs(start.x-end.x)<1&&(w>=768||end.dx>0),{start,end});
      await shot(journal,'ledger-day5',false);
    }else{
      const frame='[data-fate='+id+']';
      await exists(frame);await press('[data-fate-next]');
      if(id==='A'){
        await exists('[data-blind-slip]');
        check('旧签原文',await ev(sel('[data-blind-slip]')+'.textContent.includes("八个位子的冷库，为什么你叫九号？")'));
        await shot(frame,'blind-slip');
      }else{
        await exists(frame+'[data-frame="1"]');await press('[data-fate-next]');await exists('[data-ditch-line]');
        check('两位同逃者各自开口',await ev('document.querySelectorAll("[data-ditch-line]").length===2'));
        await shot(frame,'ditch');
      }
    }
    check('手动槽未变',before===await manual());check('无控制台错误',!browser.errors.length,browser.errors);
  }
}
try{
  const assets=new URL('../../dist/assets/',import.meta.url);
  const js=readdirSync(assets).filter(name=>name.endsWith('.js'));
  report.maxJs=Math.max(...js.map(name=>statSync(new URL(name,assets)).size));
  check('JS <250 kB',report.maxJs<250000,report.maxJs);
  check('无工作室与 WebGL 运行库',js.every(name=>!/WebGLRenderer|three\.module|GLTFLoader|cold-storage-studio/.test(readFileSync(new URL(name,assets),'utf8'))));
  for(const [i,[w,h]] of sizes.entries()){
    if(process.env.V511_WIDTH&&w!==Number(process.env.V511_WIDTH))continue;
    server=await preview({configFile:false,base:'/baba-gambit/',preview:{host:'127.0.0.1',port:4310+i,strictPort:true}});
    browser=await headlessClient(new URL('v511-isolated/',root),10910+i);
    await run(server.resolvedUrls.local[0],w,h);
    report.errors.push(...browser.errors);browser.close();browser=undefined;
    server.httpServer.closeAllConnections();await server.close();server=undefined;
  }
}catch(error){
  report.failure=String(error);
  if(browser)await browser.screenshot('failure').catch(()=>{});
  throw error;
}finally{
  if(browser){report.errors.push(...browser.errors);browser.close();}
  server?.httpServer.closeAllConnections();server?.httpServer.close();
  writeFileSync(new URL('v511-browser.json',root),j(report));
  console.log('checks',report.checks.length,'screenshots',report.shots.length,'errors',report.errors.length);
}
