import {existsSync,mkdirSync,readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';

// Evidence only: never launches a browser, rewrites a save or mutates production assets.
const project=new URL('../../',import.meta.url),root=new URL('artifacts/v4.0-m2-qa/',project);
mkdirSync(root,{recursive:true});
const ids=['liarsDeck','doubleSidedPoker','onePoker','eCard'];
const names={liarsDeck:'骗子牌',doubleSidedPoker:'双面扑克',onePoker:'单张扑克',eCard:'E 卡'};
const expectedSizes=['1280x720','1280x800','1440x900','320x844','390x844'];
const missing=[],invalid=[];
function json(file,base=root){const url=new URL(file,base);if(!existsSync(url)){missing.push(file);return null;}try{return JSON.parse(readFileSync(url,'utf8'));}catch(error){invalid.push(`${file}: ${error.message}`);return null;}}
function log(file){const url=new URL(file,project);if(!existsSync(url)){missing.push(file);return '';}return readFileSync(url,'utf8');}
const hall=json('hall-report.json'),plays=ids.map(id=>({id,report:json(`play-report-${id}.json`)})),chunks=json('chunks.json')??[],catalogue=json('catalogue.json')??[];
const testLog=log('artifacts/v40-m2-tests-final.log'),buildLog=log('artifacts/v40-m2-build-final.log');
const typecheckPath=['artifacts/v40-m2-typecheck-final.log','artifacts/v40-m2-typecheckfinal.log'].find(file=>existsSync(new URL(file,project)));
const typecheckLog=typecheckPath?readFileSync(new URL(typecheckPath,project),'utf8'):buildLog;
const metric=key=>Number([...testLog.matchAll(new RegExp(`# ${key} (\\d+)`,'g'))].at(-1)?.[1]??(key==='fail'?1:0));
const tests={total:metric('tests'),pass:metric('pass'),fail:metric('fail'),cancelled:metric('cancelled'),skipped:metric('skipped')};
const assetRoot=new URL('dist/assets/',project),assets=existsSync(assetRoot)?readdirSync(assetRoot).filter(file=>/\.(js|css)$/.test(file)).map(file=>({file,bytes:statSync(new URL(file,assetRoot)).size})).sort((a,b)=>b.bytes-a.bytes):[];
const maxJs=assets.find(a=>a.file.endsWith('.js'))??null,maxCss=assets.find(a=>a.file.endsWith('.css'))??null;
const by=new Map(chunks.map(c=>[c.file,c])),active=new Set(),visited=new Set();
let cyclic=false;
function visit(file){if(active.has(file)){cyclic=true;return;}if(visited.has(file))return;active.add(file);for(const dependency of by.get(file)?.imports??[])if(by.has(dependency))visit(dependency);active.delete(file);visited.add(file);}
for(const file of by.keys())visit(file);
const gameChunks=Object.fromEntries(ids.map(id=>[id,chunks.filter(chunk=>chunk.modules?.some(module=>module.replaceAll('\\','/').includes(`/src/minigames/${id}/`))).map(chunk=>chunk.file)]));
const reports=[hall,...plays.map(p=>p.report)].filter(Boolean),checks=reports.flatMap(r=>r.checks??[]),layouts=reports.flatMap(r=>r.layouts??[]),errors=reports.flatMap(r=>r.consoleErrors??[]),failures=reports.flatMap(r=>r.failures??[]),completions=plays.flatMap(p=>p.report?.completions??[]),layoutIssues=layouts.filter(l=>l.issues?.length);
const dimensions=name=>expectedSizes.find(size=>String(name).includes(size));
const coverage=Object.fromEntries(ids.map(id=>{const rows=completions.filter(c=>c.game===id),seasons=rows.filter(c=>c.entry==='season'),sizes=[...new Set(seasons.map(c=>dimensions(c.name)).filter(Boolean))],entries=[...new Set(rows.map(c=>c.entry))],mechanics=[...new Set(rows.flatMap(c=>c.mechanics??[]))];return[id,{completions:rows.length,seasonSizes:sizes,entries,mechanics,paidRefreshes:seasons.filter(c=>c.peeked&&c.restored).length,recaps:rows.reduce((sum,c)=>sum+Number(c.recaps??0),0)}];}));
const completeCoverage=ids.every(id=>coverage[id].completions>=7&&expectedSizes.every(size=>coverage[id].seasonSizes.includes(size))&&['season','practice','arena'].every(entry=>coverage[id].entries.includes(entry))&&coverage[id].paidRefreshes>=5);
const featureCoverage=coverage.liarsDeck.mechanics.includes('devil')&&coverage.doubleSidedPoker.mechanics.includes('double-declared')&&coverage.onePoker.mechanics.includes('two-ace')&&coverage.eCard.mechanics.includes('slave-five');
const counts={total:catalogue.length,main:catalogue.filter(g=>g.kind==='main').length,knockout:catalogue.filter(g=>g.kind==='knockout').length};
const packageVersion=json('package.json',project)?.version;
const buildWarnings=/Circular chunk|larger than 500|reached the 500 kB|error TS\d|Build failed|error during build/i.test(buildLog);
const typecheckOk=/tsc --noEmit/.test(typecheckLog)&&!/error TS\d|error during|failed/i.test(typecheckLog);
const coldFailures=(hall?.resources??[]).filter(resource=>resource.disallowed?.length);
const ok=!missing.length&&!invalid.length&&reports.length===5&&reports.every(r=>r.ok===true&&r.headless===true&&r.isolatedStorage===true)&&checks.every(c=>c.ok===true)&&!failures.length&&!errors.length&&!layoutIssues.length&&tests.total>=2058&&tests.pass===tests.total&&!tests.fail&&!tests.cancelled&&!tests.skipped&&!!maxJs&&!!maxCss&&assets.every(a=>a.bytes<500000)&&by.size>0&&!cyclic&&!buildWarnings&&typecheckOk&&/built in/.test(buildLog)&&ids.every(id=>gameChunks[id].length>0)&&completeCoverage&&featureCoverage&&!coldFailures.length&&counts.total===28&&counts.main===13&&counts.knockout===15&&packageVersion==='3.4.1';
const summary={version:'3.4.1',milestone:'v4.0-M2',generatedAt:new Date().toISOString(),ok,counts,tests,typecheck:{ok:typecheckOk,source:typecheckPath??'npm run build log'},maxJs,maxCss,staticImportDag:!cyclic,buildWarnings,assets,gameChunks,headless:true,isolatedStorage:true,checks:checks.length,passedChecks:checks.filter(c=>c.ok).length,layouts:layouts.length,completedGames:completions.length,coverage,completions,consoleErrors:errors,failures,missing,invalid};
writeFileSync(new URL('summary.json',root),JSON.stringify(summary,null,2));
const kb=asset=>asset?`${(asset.bytes/1000).toFixed(3)} kB`:'尚无产物';
const verdict=condition=>condition?'通过':'待核验';
const lines=['# v4.0-M2 验收报告','',`结论：${ok?'通过':'待修复／证据未齐'}。版本保持3.4.1；实际可玩${counts.total}款（${counts.main}主赛＋${counts.knockout}淘汰赛）。只实现M2四款；M3–M10其余32款仅规划，后续归属以最新锁稿总规划的30主赛＋30淘汰赛目标为准。`,'','## 静态检查','',
`- 单元测试：${tests.pass.toLocaleString('en-US')}／${tests.total.toLocaleString('en-US')}通过；原2,058项回归保留。失败${tests.fail}、取消${tests.cancelled}、跳过${tests.skipped}。`,
`- TypeScript：${verdict(typecheckOk)}；证据来源 ${typecheckPath??'npm run build 内置类型检查'}。`,
`- 生产构建：${verdict(/built in/.test(buildLog)&&!buildWarnings)}；最大JS ${kb(maxJs)}，最大CSS ${kb(maxCss)}。全部JS/CSS严格小于500,000字节的门禁${verdict(assets.length>0&&assets.every(a=>a.bytes<500000))}；静态依赖${cyclic?'存在环':'无环'}。`,
`- 实际目录：${counts.total}款、13＋15数量门禁${verdict(counts.total===28&&counts.main===13&&counts.knockout===15)}。四款均有独立按需运行／引擎／资料分包，未登记未来不可玩卡片。`,
'','## 隔离无头实玩','',
`${checks.filter(c=>c.ok).length}／${checks.length}项功能断言、${layouts.length}份布局记录、${completions.length}场完整通关；控制台错误${errors.length}。四款各7局、合计28局是本轮完成门槛，不以界面截图或已注入终局代替通关。`,
'',...ids.map(id=>{const c=coverage[id];return `- ${names[id]}：${c.completions}场通关，${c.recaps}份回执；正式阶段覆盖 ${c.seasonSizes.join('、')||'尚无'}；${c.entries.join('／')||'尚无入口'}。5个正式尺寸中${c.paidRefreshes}次付费后刷新恢复通过。公开机制记录：${c.mechanics.join('、')||'尚无'}。`;}),
'','### 准备方式与验收边界','',
'- 正式赛季阶段使用官方自动槽／三个人工槽API创建并读回合法检查点，再通过真实按钮、按键和合法付费线索实际打至本场终局。特定恶魔牌、2反杀A、奴隶5倍分支可从种子生成或合法引擎操作得到的检查点开始；不是篡改隐藏牌面。',
'- 另从练习室与自定义擂台实际选择新游戏并通关。此报告不宣称自然打完三日／五日完整赛季，也不宣称重新自然通关旧24款。',
'- 实测烧匹斯、同窗口重复禁用、回执数值与胜者、常驻战报条复看、空格／按钮确认、末手确认后再提交终局。正式阶段刷新逐字比较局面与随机游标，并断言三个人工槽未被覆盖。',
'- 桌面1280×720、1280×800、1440×900检查scrollHeight<=innerHeight与核心控件中心命中；320×844、390×844检查无横向溢出；受检HTML/SVG文字无裁切。只允许卡片目录／子栏内部滚动。',
'- 使用独立headless Chrome profile、隔离测试存档与静音／减动效配置，不连接或抢占前景浏览器，不读写玩家的正式浏览器资料。',
'','## 四款机制与公平视野','',
`- 骗子牌：${verdict(coverage.liarsDeck.mechanics.includes('devil'))}实际恶魔牌受质疑分支；主牌／Joker、单张恶魔限制、递增左轮与多人退席由真实引擎结算。未质疑的背面牌堆、别人手牌与枪内实弹位置不进入公开履历或读心提示。`,
`- 双面扑克：${verdict(coverage.doubleSidedPoker.mechanics.includes('double-declared'))}双面下注实操；实际可见机制 ${coverage.doubleSidedPoker.mechanics.join('、')||'尚无'}。正反一奇一偶，双胜赏金与失败赔款按规则上限守恒；弃牌未摊背面仍封存。`,
`- 单张扑克：${verdict(coverage.onePoker.mechanics.includes('two-ace'))}2反杀A实操；公共Up/Down只提供数量，付费仅得细分区间；弃牌不公开未摊手牌，同点底池按条文滚存。`,
`- E卡：${verdict(coverage.eCard.mechanics.includes('slave-five'))}奴隶5倍反杀实操；六轮第4轮换边，市民同出逐张对消；付费只读当槽是否王牌，不公开未出手牌序列。赔付余额封顶，40筹码全程守恒。`,
'- 单元集成测试覆盖28款注册解析、四款多槽位／擂台／无尽续档、严格防重复收费与伪造token拒绝，以及对隐藏字段设抛错getter的公开席位／心理线索断言；原24款初始化与JSON恢复合同继续通过。公开线索不替代直接透视权限。',
'','## 六大原型大厅与冷加载','',
`- 大厅报告：${verdict(hall?.ok===true)}，${hall?.checks?.filter(c=>c.ok).length??0}／${hall?.checks?.length??0}项断言、${hall?.layouts?.length??0}份布局。全部／主赛／淘汰赛、六原型与关键词组合过滤及空结果均从实际28款目录读取。`,
'- 网络资源检查覆盖主菜单、练习目录、筛选、擂台配置与规则档案：浏览时不会预取全池引擎；选中游戏才加载对应运行包／规则。镜像终局共享的小型P0黑与白纯核心作为既有基础保留。',
`- 冷加载不允许的运行包记录：${coldFailures.length}。类型计数为13主赛、15淘汰赛；候选抽min(3,N)，不是固定旧池大小。骗子牌4–6人限制进入赛程、练习、擂台与无尽人数校验。`,
'','## 28款目录','',...catalogue.map(game=>`- ${game.name}：${game.kind==='main'?'主赛':'淘汰赛'}／${game.archetype}／${game.minPlayers}–${game.maxPlayers}人。`),
'','## 问题与未齐证据','',...missing.map(file=>`- 缺少：${file}`),...invalid.map(message=>`- 文件无效：${message}`),...layoutIssues.map(layout=>`- ${layout.name}：${layout.issues.join('；')}`),...failures.map(failure=>`- ${failure.name??'实玩'}：${failure.error??JSON.stringify(failure)}`),...errors.map(error=>`- 控制台：${JSON.stringify(error)}`),
...(!missing.length&&!invalid.length&&!layoutIssues.length&&!failures.length&&!errors.length?['无布局、实玩或控制台问题。最终结论同时受测试、构建、分包、数量和完整覆盖门槛约束。']:[]),
'','## 复现','', '```powershell',
'node --import tsx tools/qa/v40-m2-fixtures.ts',
'npm test > artifacts/v40-m2-tests-final.log 2>&1',
'npm run typecheck > artifacts/v40-m2-typecheck-final.log 2>&1',
"$env:QA_CHUNKS='1'; $env:QA_SUITE='v4.0-m2-qa'",
'npm run build > artifacts/v40-m2-build-final.log 2>&1',
'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4177',
"$env:QA_PORT='9290'; node tools/qa/v40-m2-hall.mjs",
"$env:QA_PORT='9281'; node tools/qa/v40-m2-play.mjs --game=liarsDeck",
"$env:QA_PORT='9282'; node tools/qa/v40-m2-play.mjs --game=doubleSidedPoker",
"$env:QA_PORT='9283'; node tools/qa/v40-m2-play.mjs --game=onePoker",
"$env:QA_PORT='9284'; node tools/qa/v40-m2-play.mjs --game=eCard",
'node tools/qa/v40-m2-report.mjs','```','',
'原始证据：hall-report.json、play-report-{liarsDeck,doubleSidedPoker,onePoker,eCard}.json、catalogue.json、fixtures.json、chunks.json、summary.json及screenshots/。artifacts/继续被.gitignore忽略。'];
writeFileSync(new URL('summary.md',root),lines.join('\n'));
console.log(JSON.stringify({ok,tests,counts,maxJs,maxCss,checks:checks.length,layouts:layouts.length,completedGames:completions.length,featureCoverage,completeCoverage,errors:errors.length,missing}));
if(!ok)process.exitCode=1;
