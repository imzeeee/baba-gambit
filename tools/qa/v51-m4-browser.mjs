// Production preview only. Isolated localStorage, HTTP port and Chromium profile per size.
import {audit} from './v51-layout.mjs';
import {fateFixture,SAVE_STORAGE_KEY,COLDROOM_LIBRARY_KEY} from './v51-m4-fixtures.ts';
import {mkdirSync,writeFileSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {preview} from 'vite';
import {headlessClient,pause} from './headless-client.mjs';

const root=new URL('../../artifacts/v5.1-qa/',import.meta.url);
const pics=new URL('m4-screenshots/',root);
mkdirSync(pics,{recursive:true});
const sizes=[[320,844],[1440,900],[390,844],[1280,720],[1280,800]];
const report={checks:[],shots:[],errors:[]},j=JSON.stringify;
let context='准备',browser,server;
function check(label,condition,info){
  report.checks.push({context,label,ok:!!condition,info});
  if(!condition)throw Error(context+' · '+label+' '+j(info??''));
}
async function run(base,w,h){
  const {send,ev,wait,press,viewport}=browser;
  const sel=q=>'document.querySelector('+j(q)+')';
  const exists=q=>wait(sel(q));
  const bank='JSON.parse(localStorage.getItem('+j(SAVE_STORAGE_KEY)+')).slots';
  const save=bank+'.autosave.snapshot.season';
  const library='JSON.parse(localStorage.getItem('+j(COLDROOM_LIBRARY_KEY)+'))';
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
    const bad=await ev('Array.from('+sel(q)+'.querySelectorAll("img")).filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)');
    check('本地图片 · '+name,bad.length===0,bad);
    if(capture&&(w===320||w===1440)){
      const file=name+'-'+w+'x'+h+'.png';
      const png=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      writeFileSync(new URL(file,pics),Buffer.from(png.data,'base64'));report.shots.push(file);
    }
  }
  const act=(v,id='')=>'[data-eve-action="'+v+'"]'+(id?'[data-id="'+id+'"]':'');
  const confirmed=async(type,id)=>{
    await press(act(type,id));await exists('[data-eve-confirm='+type+']');
    await shot('[data-last-eve]',type+'-confirm',type==='accuse');
    await press('[data-eve-confirm='+type+']');await exists('[data-last-eve=slip]');
  };
  const frame=async (id,empty=false)=>{
    const q='[data-fate="'+id+'"]';
    for(let f=0;f<(id==='D'?3:2);f++){
      await exists(q+'[data-frame="'+f+'"]');
      await shot(q,'ending-'+id+(empty?'-empty':'')+'-'+(f+1));
      if(id==='C'&&f===0)check('仅实际误送者留名',await ev(sel(q)+'.innerText.includes("你们叫的真是我")')===!empty);
      if(empty&&f===1)check('空席结尾',await ev(sel(q)+'.innerText.includes("椅子空着")'));
      if(f===0)check('尾声只挂一层',await ev('document.querySelectorAll("[data-fate]").length===1'));
      if(f<(id==='D'?2:1))await press('[data-fate-next]');
    }
    await press('[data-fate-close]');await wait('!'+sel(q));
  };
  await viewport(w,h);
  for(const id of ['eve','B','A','C','D','archive','scale','vacant']){
    context=w+'×'+h+' / '+id;console.log(context);
    await send('Page.navigate',{url:base+'?qa=1'});await exists('.v33-title-screen');
    const data=fateFixture(id==='B'?'eve':id);
    await ev('localStorage.clear();for(const [k,v] of Object.entries('+j(data)+'))localStorage.setItem(k,v)');
    const before=await manual();
    if(id==='archive'){
      await send('Page.reload');await exists('.v33-title-screen');await pause(160);
      await press('[data-title-action=archives]');await exists('.b1-card');await pause(300);
      await shot('.b1-desk','stamps');
      check('四章收齐',await ev('document.querySelectorAll("[data-fate-stamp][data-unlocked=true]").length===4'));
      await press('[data-fate-stamp=D]');await exists('[data-fate=D]');await press('[data-fate-skip]');
      await wait('!'+sel('[data-fate=D]'));
      await press('[data-archive-tab=stickers]');await exists('[data-flip-secret=human]');
      check('17 张背签与四份破口',await ev('document.querySelectorAll("[data-flip-secret]").length===17&&document.querySelectorAll("[data-breach][data-unlocked=true]").length===4'));
      await shot('.v33-modal-archives','album');
      await press('[data-flip-secret=human]');await exists('[data-secret-back=human]');
      await ev(sel('[data-flip-secret=human]')+'.scrollIntoView({block:"center"})');
      await shot('.v33-modal-archives','secret');
      await press('[data-flip-secret=human]');await wait('!'+sel('[data-secret-back=human]'));
      check('回看不改自动槽',await ev(save+'.phase==="NIGHT_SHIFT"'));
    }else if(id==='scale'){
      await resume();await exists('[data-open-eve]');await press('[data-open-eve]');
      await exists('[data-final-scale]');await shot('[data-last-eve]','final-scale');
      const target=await ev(save+'.judas.accusedId');
      await press(act('gift',target));
      await wait(save+'.players.find(p=>p.isHuman).pieces.length===9');
      check('末次赠予不重开指认',await ev('!'+sel(act('accuse'))+'&&'+save+'.judas.accusedId==='+j(target)));
      await press(act('seal'));await wait(save+'.phase==="DEATH_MATCH_SELECT"');
      check('收秤开赛',await ev(save+'.finalStage==="FINAL"&&'+save+'.deathCandidates.length===3'));
    }else{
      await resume();
      if(id==='eve'||id==='B'){
        await exists('[data-open-eve]');await press('[data-open-eve]');await exists('[data-last-eve=slip]');
        const season=await ev(save);
        if(id==='eve'){
          await shot('[data-last-eve]','eve');
          const target=season.judas.judasId;
          await press(act('gift',target));
          await confirmed('accuse',target);
          await confirmed('sprout');
          for(const ally of season.mystery.confidants)await press(act('ally',ally));
          await shot('[data-last-eve]','eve-mud');
          check('纸条已递，不能改口',await ev('!'+sel(act('accuse'))));
          await wait(save+'.lastNight?.selected?.length===2');
          const selected=await ev(save);
          await resume();await exists('[data-open-eve]');await press('[data-open-eve]');await exists('[data-last-eve]');
          const resumed=await ev(save);
          check('刷新保留催芽、指认、两位盟友和实际赠予',resumed.mystery.sprout==='timely'&&resumed.judas.accusedId===target&&
            resumed.players.find(p=>p.isHuman).pieces.length===9&&j(resumed.lastNight.selected)===j(selected.lastNight.selected));
          await press(act('seal'));await wait(save+'.day===5');await exists('[data-beat]');
          check('五日赛封箱后不漏最后一晨',await ev(save+'.lastNight.sealed'));
        }else{
          await confirmed('trade');
          await exists('[data-eve-locked]');await shot('[data-last-eve]','deal');
          await press(act('seal'));
        }
      }
      if(id!=='eve'){
        const route=id==='vacant'?'C':id;
        await frame(route,id==='vacant');
        await wait(save+'.fate?.seen===true');
        check('永久章已入档',await ev(library+'.fates?.'+route+'?.ending')===route);
        check('没有第二份旧尾声',await ev(save+'.storyState.queue.length===0'));
        const where={A:'Z06_tasting',B:'Z02_screening',C:'Z07_dock',D:'Z07_dock'}[route];
        await exists('[data-b1-location][data-zone="'+where+'"]');
        check('B1 区位 '+where,true);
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
    if(process.env.M4_WIDTH&&w!==Number(process.env.M4_WIDTH))continue;
    server=await preview({configFile:false,base:'/baba-gambit/',preview:{host:'127.0.0.1',port:4290+i,strictPort:true}});
    browser=await headlessClient(new URL('m4-isolated/',root),10890+i);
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
  writeFileSync(new URL('m4-browser.json',root),j(report));
  console.log('checks',report.checks.length,'screenshots',report.shots.length,'errors',report.errors.length);
}
