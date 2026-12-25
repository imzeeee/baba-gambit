// npm run build && node --import tsx tools/qa/v51-m2-browser.mjs
// Append --papers to refresh just the four evidence close-ups at the two review sizes.
import {mkdirSync,writeFileSync,readFileSync,readdirSync,statSync} from 'node:fs';
import {preview} from 'vite';
import {headlessClient,pause} from './headless-client.mjs';
import {SAVE_STORAGE_KEY,mysteryFixture,atClue,besideWitness,nextMorning,clues} from './v51-fixtures.ts';
import {FOOD_NPC_PRESETS,FOOD_PROTAGONIST} from '../../src/story/foodRoster.ts';

const root=new URL('../../artifacts/v5.1-qa/',import.meta.url);
const pics=new URL('m2-screenshots/',root);
mkdirSync(pics,{recursive:true});
const papersOnly=process.argv.includes('--papers');
const sizes=[[320,844],[1440,900],...papersOnly?[]:[[390,844],[1280,720],[1280,800]]];
const paperShots={'poster-before':'pencil','poster-after':'pencil','scale':'crayon','carbon-menu':'carbon','carbon-early':'carbon','cardboard-front':'pencil','cardboard-back':'chalk'};
const report={checks:[],shots:[],errors:[]};
const j=JSON.stringify;
let context='准备',browser,server;
function check(label,condition,info){
  report.checks.push({context,label,ok:!!condition,info});
  if(!condition)throw Error(context+' · '+label+' '+j(info??''));
}

function audit(selector){
  const root=document.querySelector(selector),doc=document.documentElement,issues=[];
  if(doc.scrollWidth>innerWidth||innerWidth>=768&&doc.scrollHeight>innerHeight)issues.push('document');
  const frame=root.getBoundingClientRect();
  if(frame.x<-.5||frame.y<-.5||frame.right>innerWidth+.5||frame.bottom>innerHeight+.5)issues.push('offscreen '+selector);
  for(const n of [root,...root.querySelectorAll('*')]){
    if(!n.getClientRects().length||n.closest('.sr-only,[hidden]')||getComputedStyle(n).visibility==='hidden')continue;
    if(n instanceof HTMLElement&&n.clientWidth&&/auto|scroll/.test(getComputedStyle(n).overflowX)&&n.scrollWidth>n.clientWidth+1)issues.push('scroll '+n.className);
    if(n.matches('[data-paper] text')){
      const r=n.getBoundingClientRect(),svg=n.ownerSVGElement.getBoundingClientRect();
      if(r.left<svg.left-1||r.top<svg.top-1||r.right>svg.right+1||r.bottom>svg.bottom+1)issues.push('paper clipping '+n.textContent);
    }
    if(!(n instanceof HTMLElement))continue;
    for(const t of n.childNodes){
      if(t.nodeType!==3||!t.textContent.trim())continue;
      const range=document.createRange();range.selectNodeContents(t);
      for(const r of range.getClientRects()){
        for(let p=n;p;p=p.parentElement){
          const cs=getComputedStyle(p),box=p.getBoundingClientRect();
          if(/hidden|clip/.test(cs.overflowX)&&(r.left<box.left-2||r.right>box.right+2)||
             /hidden|clip/.test(cs.overflowY)&&(r.top<box.top-2||r.bottom>box.bottom+2)){
             issues.push('clipped '+t.textContent.slice(0,15)+' in '+p.className);break;
          }
          if(p===root||/auto|scroll/.test(cs.overflowY))break;
        }
      }
    }
  }
  return [...new Set(issues)];
}

function checkWriting(kind){
  const sheet=document.querySelector('[data-paper]'),errors=[];
  const lines=sheet.querySelectorAll((kind==='crayon'?'g':'text')+'[data-hand="'+kind+'"]');
  if(!lines.length)errors.push('missing '+kind);
  const view=sheet.viewBox.baseVal;
  for(const node of lines){
    const style=getComputedStyle(node),box=node.getBBox();
    if(!box.width||!box.height||style.visibility==='hidden'||+style.opacity===0)errors.push('invisible '+kind);
    // Work in SVG units so letterboxing on a narrow phone cannot conceal overhangs.
    const m=sheet.getScreenCTM().inverse().multiply(node.getScreenCTM());
    for(const x of [box.x,box.x+box.width])for(const y of [box.y,box.y+box.height]){
      const p=new DOMPoint(x,y).matrixTransform(m);
      if(p.x<0||p.x>view.width||p.y<0||p.y>view.height)errors.push('out of frame '+node.textContent);
    }
    if(kind==='crayon'){
      if(!node.querySelector('path')||node.querySelector('text'))errors.push('wax must use paths');
    }else{
      const family=kind==='carbon'?'Coldroom Carbon':'Coldroom Chalk';
      if(!style.fontFamily.includes(family)||![...document.fonts].some(face=>face.family.includes(family)&&face.status==='loaded'))errors.push('missing font '+family);
    }
  }
  return errors;
}

// FontFaceSet.check alone can succeed when a missing glyph is drawn by a system fallback.
async function checkMenuCoverage(){
  const {ev,send}=browser;
  const names=[FOOD_PROTAGONIST,...FOOD_NPC_PRESETS].map(({number,name})=>'NO.'+number+name+'PCS');
  await ev(`(async()=>{
    const span=document.createElement('span');
    span.id='qa-type-probe';
    span.style.cssText='position:fixed;left:0;top:0;width:280px;opacity:0;pointer-events:none;font:24px "Coldroom Carbon"';
    span.textContent=${j(names.join(''))};
    document.body.append(span);
    span.getBoundingClientRect();
    await document.fonts.ready;
  })()`);
  try{
    const {root}=await send('DOM.getDocument');
    const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#qa-type-probe'});
    const {fonts}=await send('CSS.getPlatformFontsForNode',{nodeId});
    check('17 位编号与姓名全用本地手写字，无系统补字',names.length===17&&fonts.length===1&&fonts[0].isCustomFont&&fonts[0].glyphCount>0,fonts);
  }finally{await ev('document.getElementById("qa-type-probe").remove()');}
}

async function run(base,w,h){
  const {send,ev,wait,press,viewport,key}=browser;
  const sel=q=>'document.querySelector('+j(q)+')';
  const exists=q=>wait(sel(q)),gone=q=>wait('!'+sel(q));
  const bank='localStorage.getItem('+j(SAVE_STORAGE_KEY)+')';
  const save='JSON.parse('+bank+').slots.autosave.snapshot.season',season=()=>ev(save);
  const manual=()=>ev('JSON.stringify(Object.entries(JSON.parse('+bank+').slots).filter(([k])=>k!=="autosave"))');
  const nav=async()=>{await send('Page.navigate',{url:base+'?qa=1'});await exists('.v33-title-screen');};
  const load=async transform=>{
    await nav();const next=transform(await ev(bank));
    await ev('localStorage.setItem('+j(SAVE_STORAGE_KEY)+','+j(next)+')');
    await send('Page.reload');await exists('.v33-title-screen');await pause(140);
    await press('[data-title-action=continue]');
    await wait(sel('[data-pixel-canvas]')+'?.dataset.assetsLoaded==="23"');
  };
  const layout=async(selector,name,shot=true)=>{
    if(papersOnly&&!paperShots[name])return;
    await exists(selector);await ev('document.fonts.ready.then(()=>true)');
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await pause(255);
    const issues=await ev('('+audit.toString()+')('+j(selector)+')');
    check(name+' · 画框与文字',!issues.length,issues);
    if(papersOnly){
      const writing=await ev('('+checkWriting.toString()+')('+j(paperShots[name])+')');
      check(name+' · 手写笔触与字库',!writing.length,writing);
      if(name==='carbon-early')await checkMenuCoverage();
    }
    if(shot&&(w===320||w===1440)){
      const file=name+'-'+w+'x'+h+'.png';
      const png=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
      writeFileSync(new URL(file,pics),Buffer.from(png.data,'base64'));
      report.shots.push(file);
    }
  };
  const card='[data-secret-card]',paper='[data-paper]',reveal='[data-mystery-reveal]';
  const act=a=>'[data-mystery-action="'+a+'"]';
  const text=q=>ev(sel(q)+'.textContent');
  const explore='[data-pixel-explore]';
  const open=async(id,revisit=false)=>{
    await load(raw=>atClue(raw,id));
    const target='[data-coldroom-secret="'+id+'"]';
    if(revisit)check('原地朱红复查 '+id,await ev(sel(target)+'.dataset.revisit==="true"'));
    await ev(sel('[data-pixel-canvas]')+'.focus({preventScroll:true})');
    for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'e',code:'KeyE',windowsVirtualKeyCode:69});
    await exists('[data-secret-card="'+id+'"]');
    if(id==='egg_rule_poster')await exists(paper);else await exists('[data-rpg-text-complete=true]');
    await wait(save+'.mystery?.seen.includes('+j(id)+')');
  };
  const moveTo=q=>ev(sel(q)+'.scrollIntoView({block:"nearest"})');
  const journal='[data-coldroom-journal]',journalButton='[data-journal-unread]';
  const close=async()=>{
    if(await ev('!!'+sel(paper))){await key('Escape');await gone(paper);}
    if(await ev('!!'+sel(card)))await key('Escape');
    await gone(card);
  };
  const wallet=s=>s.players.find(p=>p.isHuman).pieces.length;
  const unlocked=async id=>wait(save+'.mystery.revisited.includes('+j(id)+')');
  const poster='egg_rule_poster',vent='egg_vent_draft',soil='egg_damp_soil',door='egg_torn_menu';
  context=w+'×'+h;
  console.log('开始 '+context);
  await viewport(w,h);await nav();
  await ev('localStorage.clear();for(const [k,v] of Object.entries('+j(mysteryFixture())+'))localStorage.setItem(k,v)');
  const slots=await manual(),ap=(await season()).actionPoints;
  await open(poster);
  await layout(explore,'漫游',false);
  check('缺纸时不能提前擦',!await ev('!!'+sel(act('wipe')))&&!(await text(paper)).includes('粗'));
  await close();
  await open(door);await press(act('receipt'));await exists('[data-paper=scale]');
  check('热敏价签使用实际钱包',/NO.09/.test(await text(paper))&&(await text(paper)).includes('10'));
  await layout(card,'scale');await close();
  await open('egg_alliance_napkin');await close();
  check('自动朱批',(await season()).mystery.unread.includes(poster));
  await open(poster,true);await layout(card,'poster-before');
  if(w===320||w===1280){
    const p=await ev('(()=>{const r='+sel('[data-wipe]')+'.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,x:p.x+36}]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else if(w===390){
    await ev(sel('[data-wipe]')+'.focus({preventScroll:true})');
    await key('Enter');
  }else await press('[data-wipe]');
  await exists(reveal);await pause(360);await layout(reveal,'amendment');
  await gone(reveal);await unlocked(poster);
  check('擦开粗字',(await text(paper)).includes('粗'));
  await layout(card,'poster-after');await close();
  await layout(explore,'amended-footer');
  check('底栏已改',(await text('.coldroom-explore-footer')).includes('免粗烹排号已确认'));
  await open(vent);
  check('重载不重播',!await ev('!!'+sel(reveal)));
  await press(act('buy'));await exists(act('confirm'));await layout(card,'elder');
  await press(act('confirm'));await unlocked(vent);
  check('老芽薯收三枚',wallet(await season())===7&&(await season()).mystery.elderPaid===3);
  await close();await open(soil);
  await press(act('lift'));await exists('[data-flip]');await layout(card,'cardboard-front');
  await press('[data-flip]');await exists('[data-side=back]');await layout(card,'cardboard-back');
  check('东门粉笔字',(await text(paper)).includes('D08'));
  const target=(await season()).judas.judasId;
  let q;
  if(papersOnly)await close();
  else{
    await press('[data-paper-close]');await press(act('sprout'));await exists(act('confirm'));
    check('早熟警告',(await text(card)).includes('信任')&&(await season()).mystery.sprout==='none');await close();
    await open('egg_box_mirror');await press(act('inspect'));await unlocked('egg_box_mirror');await close();
    await open('egg_market_scale');await press(act('pry'));await unlocked('egg_market_scale');await close();
    if(w===1440||w===320){
      const discovered=(await season()).mystery.seen;
      for(const item of clues)if(!discovered.includes(item.id)){
        await open(item.id);
        await layout(card,'初见 '+item.number,false);
        await close();
      }
      const all=await season();
      check('首日五房十二处初见逐一可达',all.day===1&&all.mystery.seen.length===12&&clues.every(c=>all.mystery.seen.includes(c.id)));
    }
    check('探索不耗行动点',(await season()).actionPoints===ap);
    await load(besideWitness);
    const npc='[data-coldroom-npc="'+target+'"]';
    await press(npc);await exists('[data-rpg-dialogue="npc:'+target+'"]');
    await press('.rpg-dialogue [data-game-tooltip="social.negotiate"]');
    await exists('[data-trap=A]');await moveTo('[data-trap=A]');
    await layout('[data-rpg-dialogue]','trap');
    await press('[data-trap=A]');
    await wait(save+'.judas.statements?.length===1');
    q=await season();
    check('口供与 1 AP',q.actionPoints===ap-1&&q.judas.statements[0].mark==='?');
    await press('[data-offer=show]');await wait(save+'.actionPoints==='+ (ap-2));
    await press('[data-gift-plus]');await moveTo('[data-offer=gift]');await layout('[data-rpg-dialogue]','gift');
    await press('[data-offer=gift]');await wait(save+'.actionPoints==='+ (ap-3));
    check('转赠两枚',wallet(await season())===5);
    await key('Escape');await gone('[data-rpg-dialogue]');
  }
  const first=await ev(bank);
  await load(raw=>atClue(nextMorning(raw,true),door));
  await open(door,true);await press(act('receipt'));await exists('[data-paper=menu]');
  const actor=(await season()).players.find(p=>p.id===target);
  check('次日错愕红字与真实出局者',(await text(paper)).includes('领班')&&(await text(paper)).includes(actor.name));
  await layout(card,'carbon-early');await close();
  await load(()=>atClue(nextMorning(first),door));
  await open(door,true);await press(act('receipt'));await exists('[data-paper=menu]');
  check('无误报',!(await text(paper)).includes('领班'));
  await layout(card,'carbon-menu');await close();
  if(!papersOnly){
    await press(journalButton);await exists(journal);await press('[data-red-only]');
    await exists('[data-mystery-note]');await layout('.coldroom-dialogue','notes');
    await press('[data-journal-tab=pcs]');await exists('[data-pcs-ledger]');
    check('逐日账本',await ev('document.querySelectorAll("[data-pcs-ledger] thead th").length===3'));
    check('记录实际每日差额',await ev(sel('[data-pcs-actor=human] [data-change=loss] b')+'?.textContent==="-5"'));
    await layout('.coldroom-dialogue','ledger');
    await press('[data-journal-tab=suspects]');await exists('[data-interview-mark]');
    await moveTo('[data-interview-mark]');
    check('原话剪贴与朱红问号',(await text('[data-journal-suspect="'+target+'"]')).includes(q.judas.statements[0].quote));
    await layout('.coldroom-dialogue','testimony');
    for(const group of ['TRACE_SOIL','TRACE_SHELL','TRACE_CREAM','TRACE_ZEST']){
      await press('[data-trace-filter="'+group+'"]');
      check('按物证筛选 '+group,await ev('[...document.querySelectorAll("[data-journal-suspect]")].every(n=>n.querySelector("[data-trace-group='+group+']"))'));
    }
  }
  check('手动槽不变',slots===await manual());
  check('控制台',!browser.errors.length,browser.errors);
  console.log('通过 '+context);
}
try{
  const assets=new URL('../../dist/assets/',import.meta.url);
  const js=readdirSync(assets).filter(name=>name.endsWith('.js'));
  report.maxJs=Math.max(...js.map(name=>statSync(new URL(name,assets)).size));
  check('JS <250 kB',report.maxJs<250000,report.maxJs);
  check('无工作室与 WebGL 运行库',js.every(name=>!/WebGLRenderer|three\.module|GLTFLoader|cold-storage-studio/.test(readFileSync(new URL(name,assets),'utf8'))));
  server=await preview({configFile:false,base:'/baba-gambit/',preview:{host:'127.0.0.1',port:4253,strictPort:true}});
  browser=await headlessClient(new URL('m2-isolated/',root),10653);
  if(papersOnly){await browser.send('DOM.enable');await browser.send('CSS.enable');}
  const base=server.resolvedUrls.local[0];
  for(const [w,h] of sizes)if(!process.env.M2_WIDTH||w===Number(process.env.M2_WIDTH))await run(base,w,h);
}catch(error){
  report.failure=String(error);
  if(browser)await browser.screenshot('failure').catch(()=>{});
  throw error;
}finally{
  if(browser){report.errors=browser.errors;browser.close();}
  server?.httpServer.closeAllConnections();server?.httpServer.close();
  writeFileSync(new URL(papersOnly?'m21-browser.json':'m2-browser.json',root),j(report));
  console.log('checks',report.checks.length,'screenshots',report.shots.length,'errors',report.errors.length);
}
