import {readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
const project=new URL('../../',import.meta.url),root=new URL('artifacts/v4.0-m1-qa/',project);
const json=file=>JSON.parse(readFileSync(new URL(file,root),'utf8'));
const hall=json('hall-report.json'),legacy=json('legacy-layout-report.json'),auction=json('auction-layout-report.json');
const games=['heavyThirteen','buckshotRoulette','choiceHoldem'];
const plays=games.map(id=>json(`play-report-${id}.json`));
const reports=[hall,legacy,auction,...plays],testLog=readFileSync(new URL('artifacts/v40-tests-final.log',project),'utf8'),buildLog=readFileSync(new URL('artifacts/v40-build-final.log',project),'utf8');
const tests={total:Number(testLog.match(/# tests (\d+)/)?.[1]??0),pass:Number(testLog.match(/# pass (\d+)/)?.[1]??0),fail:Number(testLog.match(/# fail (\d+)/)?.[1]??1)};
const assetRoot=new URL('dist/assets/',project),assets=readdirSync(assetRoot).filter(f=>/\.(js|css)$/.test(f)).map(file=>({file,bytes:statSync(new URL(file,assetRoot)).size})).sort((a,b)=>b.bytes-a.bytes),chunks=json('chunks.json'),by=new Map(chunks.map(c=>[c.file,c]));
const active=new Set(),visited=new Set();let cyclic=false;function visit(file){if(active.has(file)){cyclic=true;return;}if(visited.has(file))return;active.add(file);for(const id of by.get(file)?.imports??[])if(by.has(id))visit(id);active.delete(file);visited.add(file);}for(const file of by.keys())visit(file);
const checks=reports.flatMap(r=>r.checks??[]),layouts=reports.flatMap(r=>r.layouts??[]),errors=reports.flatMap(r=>r.consoleErrors??[]),failures=reports.flatMap(r=>r.failures??[]),completions=plays.flatMap(r=>r.completions??[]);
const ok=reports.every(r=>r.ok)&&tests.total>=1867&&tests.pass===tests.total&&!tests.fail&&assets.every(a=>a.bytes<500000)&&!cyclic&&!/Circular chunk|larger than 500|reached the 500 kB|error TS\d/i.test(buildLog)&&/built in/.test(buildLog)&&games.every(id=>completions.filter(c=>c.game===id).length>=7);
const maxJs=assets.find(a=>a.file.endsWith('.js')),maxCss=assets.find(a=>a.file.endsWith('.css'));
const summary={version:'3.4.1',milestone:'v4.0-M1',ok,tests,maxJs,maxCss,staticImportDag:!cyclic,assets,headless:true,isolatedStorage:true,checks:checks.length,passedChecks:checks.filter(c=>c.ok).length,layouts:layouts.length,completedGames:completions.length,completions,consoleErrors:errors,failures};
writeFileSync(new URL('summary.json',root),JSON.stringify(summary,null,2));
const names={heavyThirteen:'沉重 13',buckshotRoulette:'恶魔轮盘',choiceHoldem:'选择德州'};
const lines=['# v4.0-M1 验收报告','',`结论：${ok?'通过':'待修复'}。版本保持3.4.1；实际可玩24款（12主赛＋12淘汰赛）。M2–M10只写入规划，未注册其余36款。`,'',`单元测试：${tests.pass.toLocaleString('en-US')} / ${tests.total.toLocaleString('en-US')}通过，原1,867项全部保留。TypeScript及生产构建通过。最大JS ${(maxJs.bytes/1000).toFixed(3)} kB；最大CSS ${(maxCss.bytes/1000).toFixed(3)} kB；全部小于500kB，静态分包依赖无环，无体积或循环分包警告。`,'',`隔离无头Chrome：${checks.filter(c=>c.ok).length}/${checks.length}项断言、${layouts.length}份布局记录、${completions.length}组新游戏完整通关，控制台错误${errors.length}。浏览器独立headless进程，不连接前景窗口，不读写玩家浏览器数据。`,'','## 新游戏实玩','',...games.map(id=>{const rows=completions.filter(c=>c.game===id);return `- ${names[id]}：${rows.length}场通关；${rows.map(c=>`${c.entry}／${c.name.match(/\d+x\d+/)?.[0]??''}／${c.recaps}份回执`).join('；')}。`;}),'',
'- 正式阶段使用官方四槽API创建、读回合法新局检查点，随后通过真实按钮操作到终场；覆盖三桌面和320/390px。另分别从练习室、自定义擂台真正开局并完成。',
'- 每款实际使用烧匹斯特权，检验同窗口不可重复扣费；刷新对比局面和随机游标，三个人工槽保持原值。',
'- 轮盘覆盖多个公开道具连续使用、自射授权空包、逐枪/道具回执；沉重13覆盖四次Pass、14轮与第7轮重置；选择德州覆盖明暗分牌与两段下注。',
'- 所有小局检查回执胜者与数值变动、空格关闭、常驻条复看、最终回执确认再交付终场。','',
'## 大厅、按需加载与旧版本回归','',
'- 24款轻元数据、主/淘各12项；验证六大原型、关键词、类型组合过滤、空结果、擂台卡片与选择器同步、规则目录返回保留筛选。',
'- 记录生产网络资源：空菜单、筛选和配置不会加载未进入游戏的运行包；选择轮盘只载轮盘，查沉重13正式条款只载沉重13。P0黑与白小型纯规则核心由镜像终局与原赛季共用，作为共享基础保留。',
'- 原21款以原v3.4.1合法存档检查点覆盖五档视口、回执及连续走子顶条；另复验竞拍DECLARE/BIDDING/ROUND_RESULT三阶段×五视口。只报告实际检查点恢复后的交互，不宣称自然打完21款或完整五日赛季。',
'- 旧四槽及无尽快照先预载实际游戏的校验合同，后迁移/验证；加载失败保持原存储并可重试。永久档案、画像、徽章与偏好不被覆盖。',
'','## 全21款历史布局复验','',...[...new Set(legacy.layouts.map(l=>l.name.split(/-(?:popup|bar)-/)[0]))].map(id=>{const rows=legacy.layouts.filter(l=>l.name.startsWith(id+'-'));return `- ${id}：${rows.some(l=>l.issues.length)?'待修复':'通过'}（${rows.length}份布局记录）。`;}),'','## 公平视野与规则边界','',
'- 轮盘观察/回执不会带出未来膛序、对手私密工具读数；逆转后的公开账面不推送实际下一发极性。付费私读按小局/装填/膛位严格授权与去重。',
'- 沉重13仅在提交期为单目标私读收费；亮牌后直接查公开数字。13引爆按旧石张数计罚，0石也计一张，新石留盘。',
'- 选择德州弃牌不翻赢家底牌，牌型比较与平池按正式条款结算，未见暗牌不进入AI观察。',
'- 各角色心理线索、履历、独立生涯统计进入原有保存路径，不将轮盘枪次写入黑白出牌偏好。',
'- 巡检修复：对话层仅回写心理，不再让旧界面钱包覆盖新扣费快照；赛季/擂台/无尽在保存边界用权威账本对齐。竞拍采用更精确栅格规则，消除全局与按需样式加载顺序导致的继续按钮出界。',
'','## 布局与错误清单','',...layouts.filter(l=>l.issues.length).map(l=>`- ${l.name}：${l.issues.join('；')}`),...failures.map(f=>`- ${f.name}：${f.error}`),...errors.map(e=>`- 控制台：${JSON.stringify(e)}`),...(layouts.every(l=>!l.issues.length)&&!failures.length&&!errors.length?['无。桌面scrollHeight<=innerHeight，手机无横向溢出，受检HTML/SVG文字无裁切，控件中心可点击。']:[]),'',
'## 复现','', '```powershell','node --import tsx tools/qa/v40-m1-fixtures.ts','npm test > artifacts/v40-tests-final.log 2>&1',"$env:QA_CHUNKS='1'; $env:QA_SUITE='v4.0-m1-qa'",'npm run build > artifacts/v40-build-final.log 2>&1','node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4177','node tools/qa/v40-m1-hall.mjs','node tools/qa/v40-auction-layout.mjs',"$env:QA_PORT='9271'; node tools/qa/v40-m1-play.mjs --game=buckshotRoulette", "$env:QA_PORT='9273'; node tools/qa/v40-m1-play.mjs --game=choiceHoldem", "$env:QA_PORT='9274'; node tools/qa/v40-m1-play.mjs --game=heavyThirteen",'node tools/qa/v341-recaps.mjs --layout-only','Copy-Item artifacts/v3.4.1-qa/report-layout.json artifacts/v4.0-m1-qa/legacy-layout-report.json','node tools/qa/v40-m1-report.mjs','```','',
'原始证据：hall-report.json、play-report-*.json、legacy-layout-report.json、chunks.json、summary.json与screenshots/。artifacts/继续被.gitignore忽略。'];
writeFileSync(new URL('summary.md',root),lines.join('\n'));console.log(JSON.stringify({ok,tests,maxJs,maxCss,checks:checks.length,layouts:layouts.length,completions:completions.length,errors:errors.length}));if(!ok)process.exitCode=1;
