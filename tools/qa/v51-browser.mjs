// Build first, then run: node --import tsx tools/qa/v51-browser.mjs
import {mkdirSync,writeFileSync,readdirSync,statSync,readFileSync,existsSync} from 'node:fs';
import {createServer,preview} from 'vite';
import {headlessClient,pause} from './headless-client.mjs';
import {SAVE_STORAGE_KEY,COLDROOM_LIBRARY_KEY,mysteryFixture,atClue,finalEve,afterFinal,platedFinal,clues,PIXEL_SECRETS} from './v51-fixtures.ts';

const smoke=process.argv.includes('--smoke');
const branches=process.argv.includes('--branches');
const root=new URL(smoke?'../../artifacts/v5.1-dev-smoke/':'../../artifacts/v5.1-qa/',import.meta.url);
mkdirSync(root,{recursive:true});
const sizes=[[320,844],[390,844],[1280,720],[1280,800],[1440,900]];
const report={version:'5.1.1',production:!smoke,checks:[],screenshots:[],consoleErrors:[]};
const j=JSON.stringify;
let server,browser,context='准备';
function check(name,ok,details){
  report.checks.push({context,name,ok,details});
  if(!ok)throw Error(context+' · '+name+' '+j(details??''));
}

// Run in Chromium. Locally scrollable journal pages are allowed; the document
// itself must fit and the inspection slip must not clip its printed lines.
function measure(selector){
  const doc=document.documentElement,scope=document.querySelector(selector),issues=[];
  if(doc.scrollWidth>innerWidth||innerWidth>=768&&doc.scrollHeight>innerHeight)issues.push('document overflow');
  const rect=scope.getBoundingClientRect();
  if(rect.left<-.5||rect.top<-.5||rect.bottom>innerHeight+.5||rect.right>innerWidth+.5)issues.push('offscreen '+selector);
  const actions=scope.querySelector('.rpg-dialogue-actions'),footer=scope.querySelector('.rpg-dialogue-footer');
  if(actions&&footer&&actions.getBoundingClientRect().bottom>footer.getBoundingClientRect().top+1)issues.push('actions overlap footer');
  for(const entry of scope.querySelectorAll('[data-discovered=true]')){
    if(getComputedStyle(entry.querySelector('b')).color!=='rgb(22, 18, 16)')issues.push('pale title on paper');
  }
  for(const n of [scope,...scope.querySelectorAll('*')]){
    if(!n.getClientRects().length||n.closest('.sr-only,[hidden]')||getComputedStyle(n).visibility==='hidden')continue;
    if(n instanceof HTMLElement&&n.clientWidth&&/auto|scroll/.test(getComputedStyle(n).overflowX)&&n.scrollWidth>n.clientWidth+1)issues.push('horizontal scroll '+n.className);
    for(const child of n.childNodes){
      if(child.nodeType!==3||!child.textContent.trim())continue;
      const range=document.createRange();range.selectNodeContents(child);
      for(const r of range.getClientRects()){
        for(let p=n;p;p=p.parentElement){
          const style=getComputedStyle(p),box=p.getBoundingClientRect();
          const clipped=(/hidden|clip/.test(style.overflowX)&&(r.left<box.left-2||r.right>box.right+2))||
            (/hidden|clip/.test(style.overflowY)&&(r.top<box.top-2||r.bottom>box.bottom+2));
          if(clipped){issues.push('clipped '+child.textContent.slice(0,24)+' in '+p.className);break;}
          if(p===scope||/auto|scroll/.test(style.overflowY))break;
        }
      }
    }
  }
  return {issues:[...new Set(issues)],width:doc.scrollWidth,height:doc.scrollHeight};
}

async function inspect(base){
  const {ev,send,wait,press,key,viewport,screenshot}=browser;
  const has=sel=>'document.querySelector('+j(sel)+')';
  const exists=sel=>wait(has(sel));
  const gone=sel=>wait('!'+has(sel));
  const text=sel=>ev(has(sel)+'.innerText');
  const bankSource='localStorage.getItem('+j(SAVE_STORAGE_KEY)+')';
  const save='JSON.parse('+bankSource+').slots.autosave.snapshot.season';
  const season=()=>ev(save);
  const manual=()=>ev('JSON.stringify(Object.entries(JSON.parse('+bankSource+').slots).filter(([k])=>k!=="autosave"))');
  const action=name=>'[data-mystery-action="'+name+'"]';
  const result=name=>'[data-mystery-result="'+name+'"]';
  const wallet=s=>s.players.find(p=>p.isHuman).pieces.length;
  const card='[data-secret-card]',scene='[data-potato-scene="mystery_exit"]';
  const journal='[data-coldroom-journal]';
  const nav=async()=>{await send('Page.navigate',{url:base+'?qa=1'});await exists('.v33-title-screen');};
  const resume=async()=>{
    await send('Page.reload');await exists('.v33-title-screen');await pause(130);
    await press('[data-title-action=continue]');
  };
  const load=async transform=>{
    await nav(); // Finish the previous run's pagehide save before editing the fixture.
    const next=transform(await ev(bankSource));
    await ev('localStorage.setItem('+j(SAVE_STORAGE_KEY)+','+j(next)+')');
    await resume();
  };
  const shot=async name=>{
    await ev('document.fonts.ready.then(()=>true)');
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});
    await pause(150);
    const file=name+'-'+context.replace('×','x');
    await screenshot(file);
    report.screenshots.push(file+'.png');
  };
  const layout=async(selector,label)=>{
    await exists(selector);
    await ev('document.fonts.ready.then(()=>true)');
    const m=await ev('('+measure.toString()+')('+j(selector)+')');
    check(label+' · 视口与文字',!m.issues.length,m);
  };
  const openClue=async(id,move=true)=>{
    if(move)await load(raw=>atClue(raw,id));
    const room=PIXEL_SECRETS[id].roomId;
    await wait('document.querySelector("[data-pixel-canvas]")?.dataset.assetsLoaded==="23"');
    await exists('[data-pixel-explore][data-room="'+room+'"] [data-coldroom-secret="'+id+'"]');
    await pause(100);
    await ev('document.querySelector("[data-pixel-canvas]").focus({preventScroll:true})');
    for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'e',code:'KeyE',windowsVirtualKeyCode:69});
    await exists('[data-secret-card="'+id+'"]');
    await exists(id==='egg_rule_poster'?'[data-paper=poster]':'[data-rpg-text-complete=true]');
    await wait(save+'.mystery?.seen.includes('+j(id)+')');
    const s=await season();
    check('调查 '+id,s.mystery.seen.includes(id)&&s.exploration.pixel.roomId===room,{room,day:s.day,ap:s.actionPoints});
  };
  const closeCard=async()=>{
    if(await ev('!!'+has('[data-paper-close]'))){await press('[data-paper-close]');await gone('[data-paper]');}
    if(await ev('!!'+has(card)))await press('.rpg-dialogue-close');
    await gone(card);
  };
  await send('Network.enable');
  await send('Storage.clearDataForOrigin',{origin:new URL(base).origin,storageTypes:'all'});
  if(!smoke){
    const assets=new URL('../../dist/assets/',import.meta.url);
    const bundles=readdirSync(assets).filter(name=>name.endsWith('.js')).map(name=>({name,bytes:statSync(new URL(name,assets)).size}));
    report.largest=bundles.sort((a,b)=>b.bytes-a.bytes)[0];
    check('最大 JS 小于 250 kB',report.largest.bytes<250000,report.largest);
  }

  for(const [w,h] of branches?[[1280,720]]:smoke?sizes.slice(0,1):sizes){
    context=w+'×'+h;
    console.log('冷库暗局 · '+context);
    await viewport(w,h);await nav();
    const initial=mysteryFixture();
    await ev('localStorage.clear();for(const [k,v] of Object.entries('+j(initial)+'))localStorage.setItem(k,v)');
    const slots=await manual(),ap=(await season()).actionPoints;
    check('旧档不含暗局状态',!(await season()).mystery);
    await resume();
    const poster='egg_rule_poster';
    if(branches){
      await openClue(poster,false);await closeCard();
      await openClue('egg_alliance_napkin');await closeCard();
      await openClue(poster);await press(action('wipe'));await exists('[data-mystery-reveal]');
      await gone('[data-mystery-reveal]');await closeCard();
      await openClue('egg_market_scale');await press(action('pry'));await exists(result('pry'));await closeCard();
      await openClue('egg_vent_draft');await closeCard();
      await press('[data-coldroom-switch]');
      const room='.m2-room-card:not([aria-label*="，0人在场"])';
      await exists(room);await press(room);await press('.social-proposal-trigger');
      await exists('.mystery-social');await pause(250);
      await press('.mystery-social-actions button:first-child');
      await wait(save+'.mystery.shownTo.length===1');
      await press('.mystery-social-actions button:last-child');
      await wait(save+'.mystery.giftedTo.length===1');
      const given=await season();
      check('亮证、转赠与进房各耗 1 AP，转移一枚匹斯',given.actionPoints===ap-3&&wallet(given)===9);
      check('信任显示不含浮点尾数',!/[0-9]+\.[0-9]{2}/.test(await text('.m2-talk-heading')));
      await ev(has('.mystery-social')+'.scrollIntoView({block:"center"})');
      await layout('.mystery-social','场外交涉');await shot('social-trade');
      const fork=finalEve(await ev(bankSource));
      await load(()=>atClue(fork,'egg_claw_shadow'));
      await exists('[data-night-roam]');await press('[data-night-roam]');
      await openClue('egg_claw_shadow',false);
      await press(action('report'));await exists(action('confirm'));
      check('上交前警告', (await text(card)).includes('不能撤回'));
      await press(action('confirm'));
      const b='[data-potato-scene="mystery_inspector"]',a='[data-potato-scene="mystery_plated"]';
      await exists(b);await exists('[data-b1-location][data-zone=Z02_screening]');
      await wait(save+'.phase==="SEASON_END"');
      check('B 留任，不授冠军',(await season()).championId===null);
      await layout(b,'规则共谋');await shot('z02-inspector');
      await load(()=>platedFinal(fork));
      await exists(a);await exists('[data-b1-location][data-zone=Z06_tasting]');
      await layout(a,'荣耀端盘');await shot('z06-plated');
      check('A、B 结局独立留档',await ev('["mystery_plated","mystery_inspector"].every(n=>JSON.parse(localStorage.getItem('+j(COLDROOM_LIBRARY_KEY)+')).nodes.includes(n))'));
      await key('Escape');await gone(a);await nav();await press('[data-title-action=archives]');
      const dock='.b1-map[data-mode=interactive] button[data-zone=Z07_dock]';
      await exists(dock);await press(dock);await exists('.b1-card[data-zone=Z07_dock]');
      check('A、B 不误发 D08 许可',!!await ev(has('.b1-seal')+'!==null')&&(await text('.b1-action')).includes('解封条件'));
      check('三个手动槽逐字节不变',slots===await manual());
      check('无控制台或页面错误',browser.errors.length===0,browser.errors.slice());
      continue;
    }
    await openClue(poster,false);
    const first=await season();
    check('首日十匹斯自动补齐溢价钥匙，海报不能提前擦拭',first.day===1&&first.mystery.keys.includes('KEY_PRICE')&&wallet(first)===10&&!await ev('!!'+has(action('wipe'))));
    await closeCard();

    await openClue('egg_torn_menu');
    await press(action('receipt'));await exists('[data-paper=scale]');
    const receipt=await ev(has('[data-paper=scale]')+'.textContent');
    check('热敏秤码标价',receipt.includes('留晚市')&&receipt.includes('10 PCS'),receipt);
    await layout(card,'热敏秤码');await shot('premium-receipt');await closeCard();

    await openClue('egg_alliance_napkin');await closeCard();
    if(w===1440){
      const slip='[data-coldroom-secret="egg_alliance_napkin"]';
      check('餐巾纸复查点可点击，未被 NPC 遮住',await ev('(()=>{const n='+has(slip)+';const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()'));
    }
    const oil=await season();
    check('拾取餐巾纸自动批注旧海报',oil.mystery.keys.includes('KEY_OIL')&&oil.mystery.unread.includes(poster)&&!oil.mystery.revised);
    await press('[data-journal-unread=true]');await exists(journal);
    const note='[data-mystery-note="'+poster+'"]';
    await exists(note);
    check('见闻录红批可读', (await text(note)).includes('油圈'));
    await ev(has(note)+'.scrollIntoView({block:"nearest"})');
    await layout('.coldroom-dialogue:has('+journal+')','见闻录');
    await layout(note,'新朱批');await shot('journal-red-notes');
    await key('Escape');await gone(journal);
    await exists('[data-journal-unread=false]');

    await openClue(poster);
    await press(action('wipe'));
    await exists('[data-mystery-reveal]');
    check('擦油后底栏划改', (await text('[data-mystery-reveal]')).includes('免粗烹排号已确认'));
    if(w===1440||w===320)await shot('lights-out');
    await gone('[data-mystery-reveal]');
    await exists('[data-paper=poster]');
    check('免粗烹登记已揭示', (await ev(has('[data-paper=poster]')+'.textContent')).includes('免粗烹登记')&&(await season()).mystery.revised);
    await layout(card,'擦去油渍');await shot('wipe-poster');await closeCard();
    check('底栏保持勘误',(await ev('document.querySelector(".coldroom-explore-footer").textContent')).includes('免粗烹排号已确认'));

    await openClue('egg_vent_draft');
    check('读档不重播勘误',!await ev('!!'+has('[data-mystery-reveal]')));
    await press(action('buy'));await exists(action('confirm'));
    check('交易确认前不扣款',wallet(await season())===10);
    await layout(card,'验资');await shot('sprout-offer');
    await press(action('confirm'));await exists(result('buy'));
    const bought=await season();
    check('成交扣三枚且不可复购',wallet(bought)===7&&bought.mystery.keys.includes('KEY_SOL12')&&!await ev('!!'+has(action('buy'))));
    await layout(card,'取得 SOL-12');await shot('sprout-purchase');await closeCard();

    await openClue('egg_damp_soil');
    await press(action('lift'));await exists('[data-paper=cardboard]');
    await press('[data-paper-close]');await gone('[data-paper]');
    await press(action('sprout'));await exists(action('confirm'));
    check('过早催芽须复核',(await text(card)).includes('信任')&&(await season()).mystery.sprout==='none');
    await closeCard();
    if(w===1440){
      for(const {id} of clues){
        if((await season()).mystery.seen.includes(id))continue;
        await openClue(id);await closeCard();
      }
      const seen=(await season()).mystery.seen;
      check('首日 12 处初见全部可达',seen.length===12&&clues.every(c=>seen.includes(c.id)),seen);
    }
    const dayOne=await season();
    check('赛前复查与全部初见不占 AP',dayOne.day===1&&dayOne.actionPoints===ap&&dayOne.mystery.sprout==='none');

    await load(finalEve);
    await exists('[data-night-roam]');
    // The original mobile night report is a vertically scrollable page.
    if(w<768)await ev(has('[data-night-roam]')+'.scrollIntoView({block:"center",behavior:"instant"})');
    await layout('[data-night-roam]','夜巡入口');
    await press('[data-night-roam]');
    await openClue('egg_damp_soil',false);
    await press(action('sprout'));await exists(action('confirm'));
    check('终局前夜的两席确认', (await text(card)).includes('两席'));
    await press(action('confirm'));await exists(result('sprout'));
    const eve=await season();
    check('夜巡卡点催芽入档',eve.mystery.sprout==='timely'&&eve.mystery.keys.includes('KEY_SOL12')&&eve.mystery.keys.includes('KEY_MENU'));
    await layout(card,'终局前夜');await closeCard();
    await load(afterFinal);
    await exists(scene);await gone('.riso-art-loading');
    await exists('[data-b1-location][data-zone=Z07_dock]');
    check('终局 C 指向 Z-07', (await text(scene)).includes('SOL-12 阳性强制退仓'));
    await layout(scene,'强制退仓');await shot('z07-sol12-exit');
    await key(' ');await wait(has(scene)+'.innerText.includes("D08 卷帘门")');
    if(w===1440||w===320)await shot('d08-shutter');
    await key('Escape');await gone(scene);
    await wait('JSON.parse(localStorage.getItem('+j(COLDROOM_LIBRARY_KEY)+'))?.nodes?.includes("mystery_exit")');
    await nav();
    await press('[data-title-action=archives]');
    const dock='.b1-map[data-mode=interactive] button[data-zone=Z07_dock]';
    await exists(dock);await pause(180);await press(dock);
    await exists('.b1-card[data-zone=Z07_dock]');
    check('重载后 Z-07 永久解封',!await ev('!!'+has('.b1-seal'))&&(await text('.b1-action')).includes('D08'));
    await layout('.b1-card','卸货区');if(w===1440||w===320)await shot('z07-replay');
    await press('.b1-action');await exists(scene);
    check('Z-07 回放同一退仓分镜',(await text(scene)).includes('SOL-12'));
    check('三个手动槽逐字节不变',slots===await manual());
    check('无控制台或页面错误',browser.errors.length===0,browser.errors.slice());
  }
}

try{
  const host='127.0.0.1';
  server=smoke
    ? await (await createServer({server:{host,port:4351,strictPort:true}})).listen()
    : await preview({configFile:false,base:'/baba-gambit/',preview:{host,port:Number(process.env.QA_PWA_PORT??(branches?4252:4251)),strictPort:true}});
  const base=server.resolvedUrls.local[0];
  if(new URL(base).hostname!=='127.0.0.1')throw Error('QA only accepts local loopback');
  browser=await headlessClient(root,smoke?10751:Number(process.env.QA_PORT??(branches?10652:10651)));
  await inspect(base);
}catch(error){
  report.failure=String(error);
  if(browser)await browser.screenshot(branches?'branch-failure':'failure').catch(()=>{});
  throw error;
}finally{
  if(browser){report.consoleErrors=browser.errors;browser.close();}
  if(server){server.httpServer.closeAllConnections();if(smoke)await server.close();else server.httpServer.close();}
  writeFileSync(new URL(branches?'branches.json':'browser-report.json',root),j(report,null,2));
}

if(branches)console.log('交涉和结局 A、B 通过 '+report.checks.length+' 项');
else if(smoke)console.log('开发冒烟通过 '+report.checks.length+' 项');
else{
const extraFile=new URL('branches.json',root);
const extra=existsSync(extraFile)?JSON.parse(readFileSync(extraFile,'utf8')):null;
const companion=extra&&extra.production&&!extra.failure&&extra.largest?.name===report.largest.name&&extra.checks.every(c=>c.ok)&&!extra.consoleErrors.length?extra:null;
const rows=sizes.map(([w,h])=>{
  const label=w+'×'+h,checks=report.checks.filter(c=>c.context===label);
  const issues=checks.flatMap(c=>c.details?.issues??[]);
  return '| '+[label,checks.length,issues.length,report.screenshots.filter(n=>n.endsWith(w+'x'+h+'.png')).length].join(' | ')+' |';
});
const summary=[
  '# v5.1.1 · 冷库暗局实机验收','',
  '隔离 Chrome 无头浏览器，使用本地 dist 生产构建与 /baba-gambit/ 子路径。通过 '+report.checks.length+' 项检查，控制台错误 '+report.consoleErrors.length+' 条。最大 JS 分包 '+(report.largest.bytes/1000).toFixed(2)+' kB。','',
  '| 视口 | 断言 | 布局异常 | 截图 |','|---|---:|---:|---:|',...rows,'',
  '- 从无暗局字段、持有十匹斯的第 1 日存档开始。1440×900 逐一实查 12 个点，其余视口复查主线相关点。检查操作前后 AP、溢价回执、餐巾纸补批、擦油勘误、交易前复核及扣款、防早熟提示。',
  '- 以同一局的自动存档重置各调查点脚位，实按 E 与交互按钮。夹具只推进至半决赛后与夺冠两个赛程节点。夜巡、催芽、退仓、Z-07 解封及重载回放均通过正式界面验证。三份手动槽全程保持原文。',
  '- 检查桌面整页高度、全端横向溢出、弹窗边界与裁切。每次运行都使用独立浏览器配置，清空的仅为本地预览地址的测试数据。','',
  '[逐项记录](browser-report.json)','',
  ...(companion?['## 另测交涉与两条结局','',
    '1280×720 下通过 '+companion.checks.length+' 项补充检查。实点亮证与转赠，核对 AP 和余额。在同一夜巡存档分别上交证物、模拟赢得决赛，核对 Z-02 与 Z-06 回执、Z-07 封存及手动槽隔离。控制台错误 0 条。','',
    '[分支逐项记录](branches.json)','']:[]),
  '## 实机截图','',...[...report.screenshots,...(companion?.screenshots??[])].map(file=>'- ['+file+'](screenshots/'+file+')'),'',
  '执行 npm run build 后，依次运行 node --import tsx tools/qa/v51-browser.mjs --branches 和 node --import tsx tools/qa/v51-browser.mjs。','',
];
writeFileSync(new URL('summary.md',root),summary.join('\n'));
console.log(summary.slice(0,11).join('\n'));
}
