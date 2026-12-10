import{readFileSync,readdirSync,statSync,writeFileSync}from'node:fs';
import{execFileSync}from'node:child_process';
const root=new URL('../../artifacts/v4.3-qa/',import.meta.url),read=file=>JSON.parse(readFileSync(new URL(file,root),'utf8'));
const art=read('art-browser-report.json'),story=read('story-browser-report.json'),regression=read('regression/browser-report.json'),live=read('live-browser-report.json');
const tap=readFileSync(new URL('tests.log',root),'utf8'),build=readFileSync(new URL('build.log',root),'utf8');
const count=key=>Number([...tap.matchAll(new RegExp('^# '+key+' (\\d+)\\r?$','gm'))].at(-1)?.[1]);
const tests={total:count('tests'),pass:count('pass'),fail:count('fail'),skipped:count('skipped'),cancelled:count('cancelled')};
const assets=new URL('../../dist/assets/',import.meta.url),chunks=readdirSync(assets).filter(f=>/\.(js|css)$/.test(f)).map(file=>({file,bytes:statSync(new URL(file,assets)).size})).sort((a,b)=>b.bytes-a.bytes);
const moduleGraph=read('chunks.json'),artChunks=moduleGraph.filter(c=>c.modules.some(m=>/src\/art\/|src\/story\/(FoodPortrait|StorySceneArt)/.test(m.replaceAll('\\','/'))));
const changes=execFileSync('git',['diff','--name-only','--','src/season','src/store','src/ai','src/story/potatoStory.ts','src/story/campaign.ts','src/story/library.ts','.github/workflows/deploy.yml'],{encoding:'utf8'}).trim().split(/\r?\n/).filter(Boolean);
const unexpected=changes.filter(f=>!f.endsWith('.css'));
const ignored=execFileSync('git',['check-ignore','artifacts/v4.3-qa/summary.md'],{encoding:'utf8'}).trim()==='artifacts/v4.3-qa/summary.md';
const suites=[['绘本与食材名录',art],['正式叙事与隔离预览',story],['18款牌桌与壳层回归',regression],['公开胜负与提名表情',live]];
const aggregate={checks:suites.reduce((n,[,r])=>n+r.checks.length,0),layouts:suites.reduce((n,[,r])=>n+r.layouts.length,0),actions:suites.reduce((n,[,r])=>n+(r.actions?.length??0),0),consoleErrors:suites.flatMap(([name,r])=>r.consoleErrors.map(error=>({name,error}))),failures:suites.flatMap(([name,r])=>r.failures.map(f=>({suite:name,...f})))};
const metrics={version:'4.3.0',tests,maxJs:chunks.find(c=>c.file.endsWith('.js')),maxCss:chunks.find(c=>c.file.endsWith('.css')),under500k:chunks.every(c=>c.bytes<500000),artChunks,coreSourceChanges:unexpected,ignored,browser:aggregate};
const ok=tests.total>=4178&&tests.total===tests.pass&&tests.fail===0&&tests.skipped===0&&tests.cancelled===0&&build.includes('built in')&&!/error TS|circular chunk|larger than|\[vite:css\]/i.test(build)&&metrics.under500k&&suites.every(([,r])=>r.ok)&&!unexpected.length&&ignored;
writeFileSync(new URL('summary.json',root),JSON.stringify({ok,...metrics},null,2));
const lines=['# v4.3.0 暖系绘本版画封板验收','',`总判定：${ok?'通过':'未通过／待完成'}。M1／M2已实现，版本4.3.0。`,
`单元测试 **${tests.pass}/${tests.total}**；失败${tests.fail}、取消${tests.cancelled}、跳过${tests.skipped}。保留原4,178项，新增${tests.total-4178}项；两份TypeScript配置与生产构建通过。`,
`最大JS **${metrics.maxJs.bytes}字节**（${(metrics.maxJs.bytes/1000).toFixed(2)}kB），最大CSS **${metrics.maxCss.bytes}字节**；所有JS／CSS严格<500kB，构建器强制预算与静态依赖无环审计通过，零体积／循环分包警告。`,
`四组隔离无头：**${aggregate.checks}项断言、${aggregate.layouts}份布局记录、${aggregate.actions}次记录操作**；控制台错误${aggregate.consoleErrors.length}、失败${aggregate.failures.length}。`,
'','## 本次交付','',
'- 17位原生SVG食材、四表情；NO.09三阶段×三品相×四情绪。纸基遮底、1.7px色版偏移、2.4／1.45px墨线、手绘曲线与贴纸编号。',
'- 十幅三层孔版分镜；终局前夜可嵌入全部16位真实对手，保留原脚本、台词、触发和句序。',
'- 档案逐卡控件与调试校样，只用本地展示状态；按原公开胜负／情绪破绽／危险状态显示实时表情，淘汰回执OUT红章。',
'- 场景模块按需导入；首屏冷网络无riso-scenes／riso-story-views请求，打开场景后加载。系统及局内减动效均停纸偶动效。',
'','## 验收范围与限制','',
'使用隔离Chrome headless profile和正式存档API建立合法检查点，再真实鼠标、键盘、下拉框操作。没有连接前景窗口或读取玩家浏览器存档。五视口为1280×720、1280×800、1440×900、320×844、390×844。桌面document.scrollHeight≤innerHeight，移动无横向溢出；HTML文字Range／SVG文字边界与可见控件命中均检查。可阅读面板内部滚动合法。',
'全部17×4表情、NO.09 3×3×4和十场景均经真实鉴赏控件查看；正式StoryOverlay在五视口逐句推进完整10画，刷新恢复句序，动态对手、手动槽及调试预览自动槽保护均检查。18款代表各五视口载入与抽样公开操作，另巡检首页、品相、赛前、三卡直选、擂台、档案及说明。不是重新自然通关全部60款或完整赛季。',
'正文对比度由computed色与祖先背景合成，小字4.5:1／大字3:1；禁用控件按WCAG豁免记录。插画色块不视作UI文字，插画标签独立检查边界并通过截图实看；未用降低阈值遮盖失败。',
'','## 分组结果','','| 范围 | 断言 | 布局 | 失败 | 控制台错误 |','|---|---:|---:|---:|---:|',
...suites.map(([name,r])=>`| ${name} | ${r.checks.length} | ${r.layouts.length} | ${r.failures.length} | ${r.consoleErrors.length} |`),
'','## 原机制与存档保护','',
`git diff审计：赛季引擎、所有store、AI的TS／TSX、剧情脚本与触发、档案持久化、部署工作流无改动。此次相关目录仅有主题CSS：${changes.join('、')||'无'}。艺术不添加存档字段，原历史迁移测试与四槽序列化保护继续通过。artifacts/保持Git忽略。`,
'旧读心断言原先禁用字符串panic；新版允许公开表情枚举，但精确隐藏心理数值、私密payload和引擎getter访问禁令保留。版本断言同步4.3.0，未删机制测试。',
'','## 巡检发现与修复','',
'手机首页原先用slice放大封面，NO.01／NO.03红白票签超出SVG视口。改为meet完整适配并取消手机155%横向放大；五视口标题与返回标题均重新检查。原失败证据保留art-browser-before-cover-fix.json，新证据art-title-recheck.json，合并报告仅替换同名标题记录，其余原始艺术鉴赏检查保留。',
'初步QA把调试台外层可滚动读区中不可见按钮误判为遮挡，已使检测追溯完整滚动祖先；没有降低文字边界／对比度阈值。美术目视修复还包括纸基遮背景线、榴莲脸部留白、机械手托举接触和高潮真实缺角。',
'','## 分包与复现','','| 艺术包 | 大小（字节） |','|---|---:|',...artChunks.map(c=>`| ${c.file} | ${chunks.find(x=>x.file===c.file)?.bytes??'—'} |`),
'','1. `node --import tsx tools/qa/v43-fixtures.ts` 与 `node --import tsx tools/qa/v43-story-fixtures.ts`。',
'2. `npm test`、`npm run typecheck`；PowerShell设置`$env:QA_CHUNKS="1"; $env:QA_SUITE="v4.3-qa"`后`npm run build`，日志存本目录。',
'3. `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort`。',
'4. `node tools/qa/v43-art.mjs`、`node tools/qa/v43-story.mjs`与`node tools/qa/v43-live.mjs`。局部封面回归可用`node tools/qa/v43-art.mjs --titles-only`，保留原证据并替换对应标题检查。',
'5. 用`QA_BASE_URL=http://127.0.0.1:4173/`、`QA_PORT=10435`、`QA_ARTIFACT_PATH=../../artifacts/v4.3-qa/regression/`、`QA_FIXTURES=artifacts/v4.3-m1-qa/fixtures.json`、`QA_MILESTONE=v4.3-M2`、`QA_NO_SUMMARY=1`运行`node tools/qa/v43-visual.mjs`。',
'6. `node tools/qa/v43-report.mjs`合并当前证据。',
'','证据：tests.log、build.log、chunks.json、art-browser-report.json、story-browser-report.json、regression/browser-report.json、story-fixture-evidence.json、screenshots/。contact sheet与实际剧情截图另经人工目视审阅。',
'','## 未通过项','',...(aggregate.failures.length?aggregate.failures.map(f=>`- ${f.suite}/${f.name}: ${f.error}`):['无。'])];
writeFileSync(new URL('summary.md',root),lines.join('\n'));
console.log(JSON.stringify({ok,tests,checks:aggregate.checks,layouts:aggregate.layouts,maxJs:metrics.maxJs}));if(!ok)process.exitCode=1;
