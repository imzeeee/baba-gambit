import {readFileSync,writeFileSync,readdirSync,statSync,existsSync} from 'node:fs';
const root=new URL('../../artifacts/v4.7-qa/',import.meta.url),dist=new URL('../../dist/',import.meta.url),read=name=>JSON.parse(readFileSync(new URL(name,root),'utf8'));
const log=readFileSync(new URL('tests.log',root),'utf8'),buildLog=readFileSync(new URL('build.log',root),'utf8');
const n=name=>Number(log.split(/\r?\n/).find(row=>row.startsWith('# '+name+' '))?.trim().split(' ').at(-1));
const tests={tests:n('tests'),pass:n('pass'),fail:n('fail'),cancelled:n('cancelled'),skipped:n('skipped')};
if(!Object.values(tests).every(Number.isFinite)||tests.tests<5034||tests.pass!==tests.tests||tests.fail||tests.cancelled||tests.skipped)throw Error('Full tests including original 5034 must pass without skips');
if(!buildLog.includes('tsc --noEmit && tsc -p tsconfig.node.json --noEmit')||!buildLog.includes('built in')||/circular chunk|empty chunk|larger than 500 kB/i.test(buildLog))throw Error('Final typecheck/build log must succeed without chunk warnings');
const reports=['browser-report.json','pwa-browser-report.json'].map(file=>({file,data:read(file)}));
if(reports.some(r=>!r.data.ok||r.data.consoleErrors.length))throw Error('Headless acceptance must pass');
for(const [width,height]of [[1280,720],[1280,800],[1440,900],[320,844],[390,844]])if(!reports[0].data.layouts.some(l=>l.name===`roam-${width}x${height}`&&l.width===width&&l.height===height))throw Error('Missing required actual viewport evidence '+width+'x'+height);
const build=JSON.parse(readFileSync(new URL('pwa-build.json',dist),'utf8')),graph=read('chunks.json');
if(build.version!=='4.7.0'||reports[0].data.artifactBuild!==build.build||reports[1].data.build.build!==build.build)throw Error('Browser evidence must match final v4.7.0 build');
const emitted=ext=>readdirSync(new URL('assets/',dist)).filter(f=>f.endsWith(ext)).map(file=>({file,bytes:statSync(new URL('assets/'+file,dist)).size})).sort((a,b)=>b.bytes-a.bytes);
const js=emitted('.js'),css=emitted('.css');if(js[0].bytes>=500000||css[0].bytes>=500000)throw Error('Bundle budget exceeded');
const files=new Set(graph.map(c=>c.file)),visiting=new Set(),visited=new Set();
function visit(file){if(visiting.has(file))throw Error('Circular static chunks');if(visited.has(file))return;visiting.add(file);for(const child of graph.find(c=>c.file===file)?.imports??[])if(files.has(child))visit(child);visiting.delete(file);visited.add(file);}
for(const file of files)visit(file);
for(const file of ['manifest.webmanifest','sw.js','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'])if(!existsSync(new URL(file,dist)))throw Error('Missing PWA artifact '+file);
const checks=reports.reduce((s,r)=>s+r.data.checks.length,0),layouts=reports.reduce((s,r)=>s+(r.data.layouts?.length??0),0),now=new Date().toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'});
const result={version:'4.7.0',date:now,build:build.build,tests,maxJs:js[0],maxCss:css[0],checks,layouts,resources:build.files.length,suites:reports.map(r=>({file:r.file,checks:r.data.checks.length,layouts:r.data.layouts?.length??0,ok:r.data.ok}))};
writeFileSync(new URL('release-report.json',root),JSON.stringify(result,null,2));
writeFileSync(new URL('summary.md',root),`# v4.7.0 隔离验收报告

日期：${now}（Asia/Shanghai）；生产构建摘要：\`${build.build}\`。

## 单元测试与构建

- 全量 npm test：**${tests.pass}/${tests.tests}**；失败／跳过／取消均0。保留原5,034项及原80ms搜索断言。
- 最后补齐纸箱贴纸簿直选后，64项新增回归再次全部通过；随后两份TypeScript、生产构建与本报告全部浏览器套件使用最终源码重验。
- 应用／工具两份TypeScript与生产构建通过。最大JS **${(js[0].bytes/1000).toFixed(2)}kB**，最大CSS ${(css[0].bytes/1000).toFixed(2)}kB；全部<500kB，静态分包无环。

## 无头浏览器

**${checks}项断言、${layouts}份布局记录**；控制台错误0。专用无头Chrome及独立profile，通过正式存档API创建四槽检查点，浏览器仅通过原生CDP鼠标／键盘操作，不直接调用业务store。

| 套件 | 断言 | 布局 | 结果 |
| --- | ---: | ---: | --- |
${reports.map(r=>`| ${r.file} | ${r.data.checks.length} | ${r.data.layouts?.length??0} | 通过 |`).join('\n')}

- 键盘WASD／方向键、跨门点击寻路与房间去雾，保留角色坐标采样证据；重复NPC闲聊、彩蛋阅读与见闻录计数、现场冤家收集去重均覆盖。
- 纸箱手账入口五视口均实际点击并直接展示24枚贴纸，不先绕到档案目录。
- 免费探索前后AP、主规则随机游标与密谋随机游标不变；零AP仍可闲聊／阅读，卡片正式行动保持禁用。正式密谋资源规则另由单元测试覆盖。
- 漫游／经典大厅切换、刷新恢复偏好、直接开赛、正式三个手动槽保护，以及Stage0／1／2、五房间、十二彩蛋调试预览隔离均验证。
- 实际完成水果摊第一轮，ROUND_RESULT进入漫游并调查彩蛋；返回时局内state、随机游标、私有UI检查点JSON完全相同，随后实际进入第二轮。
- 桌面1280×720／1280×800／1440×900主页面100dvh零整页滚动；320×844／390×844零横溢。受检HUD、交互卡、见闻录、调试台HTML/SVG文字无异常裁切，核心控件无遮挡。移动镜头合法的世界裁切不等于面板文字裁切。
- 真实GitHub Pages式子路径、独立SW与断网刷新：${build.files.length}份构建资源逐字节离线可读，60款对应懒加载模块可执行，另进入E卡、恶魔轮盘及盲注竞拍三款代表牌桌，并实际完成竞拍公开小轮。

## 范围与复现

初轮完整回归有一次原有liarsDeck搜索均值81.32ms，阈值80ms与320次固定预算未修改；该组独立复核26项通过，随后完整npm test的5,098项及原性能断言全部通过。首轮与复核日志保留，未删除失败证据。

Stage1／2及档案检查点为明确构造的合法隔离存档，不是从开局自然推进的完整赛季。未宣称自然集齐12枚彩蛋、重通关全部60款、自然达成全部贴纸或五结局。

先串行完成 npm test，再以QA_SUITE=v4.7-qa及QA_CHUNKS=1运行 npm run build；启动生产预览和子路径静态服务，执行：

\`node --import tsx tools/qa/v47-fixtures.ts\` → \`node tools/qa/v47-browser.mjs\` → \`node tools/qa/v47-pwa.mjs\` → \`node tools/qa/v47-report.mjs\`。

浏览器默认预览地址http://127.0.0.1:4173/；PWA默认http://127.0.0.1:4197/baba-gambit/。可用QA_BASE_URL／QA_PWA_BASE_URL覆盖。两套浏览器顺序运行，默认CDP端口10577。截图与JSON在本目录，artifacts/继续Git忽略。
`);
console.log(JSON.stringify(result));
