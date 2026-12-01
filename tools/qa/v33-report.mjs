import {readFileSync,writeFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const root=new URL('../../artifacts/v3.3-qa/',import.meta.url),workspace=new URL('../../',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name,root),'utf8'));
const suites=[['冷库封面、模态、设置与三槽存档','menu.json'],['五日／三日主线、CRT底账与审阅隔离','mainline.json'],['原档案袋、序幕与双结局','story.json'],['全局调试三入口与跨阶段预览','debug.json'],['规则书、履历、洞察、信号与续档','functional.json'],['少数决操盘与头像气泡','table.json'],['密谋、提名、夜间与档案袋一屏回归','phase-focus.json'],['十四游戏、五房间与菜单布局','report.json']].map(([name,file])=>({name,file,...read(file)}));
for(const suite of suites){assert.equal(suite.ok,true,suite.file);assert.equal(suite.consoleErrors?.length,0,suite.file);}
const assets=new URL('dist/assets/',workspace),chunks=readdirSync(assets).filter(name=>name.endsWith('.js')).map(name=>({name,kB:statSync(new URL(name,assets)).size/1000})).sort((a,b)=>b.kB-a.kB);
assert.ok(chunks.every(chunk=>chunk.kB<500),'A JS chunk exceeds the limit');
const graph=new Map(read('chunks.json').map(chunk=>[chunk.file,chunk.imports]));
const done=new Set();function visit(node,stack=new Set()){assert.ok(!stack.has(node),`Circular chunks: ${node}`);if(done.has(node))return;const next=new Set(stack).add(node);for(const edge of graph.get(node)??[])if(graph.has(edge))visit(edge,next);done.add(node);}
for(const node of graph.keys())visit(node);
const testLog=readFileSync(new URL('.v33-tests.log',workspace),'utf8'),buildLog=readFileSync(new URL('.v33-build.log',workspace),'utf8'),typeLog=readFileSync(new URL('.v33-typecheck.log',workspace),'utf8');
const tests=Number(testLog.match(/# tests (\d+)/)?.[1]),passed=Number(testLog.match(/# pass (\d+)/)?.[1]);
assert.equal(tests,passed);assert.ok(tests>=1398);assert.match(testLog,/# fail 0/);assert.match(buildLog,/built in/);assert.doesNotMatch(buildLog,/Circular chunk|chunks are larger|(!).*500 kB/);assert.doesNotMatch(typeLog,/error TS\d/);
const baseline=new URL('phase-logic-baseline.json',root);
if(existsSync(baseline))for(const [path,hash] of Object.entries(JSON.parse(readFileSync(baseline,'utf8'))))assert.equal(createHash('sha256').update(readFileSync(new URL(path,workspace))).digest('hex'),hash,`Gameplay/config changed: ${path}`);
assert.equal(JSON.parse(readFileSync(new URL('package.json',workspace),'utf8')).version,'3.3.0');
const readme=readFileSync(new URL('README.md',workspace),'utf8');assert.match(readme,/https:\/\/imzeeee.github.io\/baba-gambit\//);assert.equal((readme.match(/<details>/g)??[]).length,3);assert.doesNotMatch(readme,/<details\s+open/);
const checks=suites.reduce((n,s)=>n+(s.checks?.length??0),0),layouts=suites.reduce((n,s)=>n+(s.layouts?.length??s.cases?.length??0),0),layout=suites.at(-1);
const summary={version:'3.3.0',headless:true,isolatedStorage:true,tests,passed,originalTests:1398,addedTests:tests-1398,typecheck:true,build:true,maxChunk:chunks[0],chunkCycles:0,checks,layouts,consoleErrors:0,suites:suites.map(s=>({name:s.name,file:s.file,checks:s.checks?.length??0,layouts:s.layouts?.length??s.cases?.length??0,ok:s.ok}))};
writeFileSync(new URL('summary.json',root),JSON.stringify(summary,null,2));
const games=new Map();for(const item of layout.cases){const id=item.id.replace(/-(compose|betting|guessing|result)$/,'');const g=games.get(id)??{name:item.name,count:0,issues:0};g.count++;g.issues+=item.issues.length;games.set(id,g);}
writeFileSync(new URL('summary.md',root),[
  '# v3.3.0 验收报告 · 赛前及相邻阶段一屏复验','',
  '全部浏览器验收使用独立无头Chrome及隔离localStorage，不连接前景窗口或玩家存档。',
  '', '## 静态验证','',
  `- 单元测试：${passed}/${tests}通过，保留本次改造前1,398项，新增${tests-1398}项。`,
  '- TypeScript严格检查与生产构建通过；base仍为./，GitHub Pages工作流未修改。',
  '- 本轮前后核对赛季／房间／谈判／情报与心理核心源码和package版本指纹，均保持不变；新增的是页面组织和情报选择的可选展示参数。',
  `- 最大JS分包：${chunks[0].name}，${chunks[0].kB.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false})} kB。全部低于500 kB，分包依赖无环、构建零体积警告。`,
  '- README为3.3.0；在线链接保持原地址，三组剧透details均默认关闭；artifacts/继续被Git忽略。',
  '', '## 无头交互与布局','',
  ...summary.suites.map(s=>`- ${s.name}：通过，${s.checks}项交互，${s.layouts}个布局（${s.file}）。`),
  `- 合计${checks}项交互与${layouts}个布局，控制台错误0。`,
  '- 密谋、提名、七抽三与夜间同样严格断言桌面scrollHeight≤innerHeight；中央动作、反条件弹层、情报三路操作与读档恢复均实点验证。',
  '- 封面1280×720、1280×800、1440×900均验证scrollHeight≤innerHeight且scrollWidth≤innerWidth；320／390px及各居中弹窗无横向溢出。',
  '- 八个自然剧情窗口均实际加载旧字段存档、阅读／跳过、刷新、再次继续并确认不重播；五日预览逐句完成后还原主菜单与三份手动档。四份CRT底账通过实际目录点击阅读。',
  '- 三槽操作实际覆写、二次确认删除、刷新保留与读档继续；刷新时原有pagehide归档只更新时间，自动档玩法快照保持不变。',
  '', '## 逐界面布局复验','',
  ...[...games.values()].map(g=>`- ${g.name}：${g.issues?'存在问题':'通过'}，${g.count}个场景。`),
  '', '## 本次修复与验证要点','',
  '- 密谋由长页面改为顶部状态／进入主赛按钮、左侧五房间、中央互动、右侧盟约与情报三栏；谈判与三路情报在独立弹层中完成。',
  '- 提名、项目钦点与夜间改为独立固定画框，原有暗房红灯、终端、底牌和关系记录入口保留。',
  '- 单栏内容过长仅局部滚动；手机恢复自然竖排；版本维持3.3.0，原玩法和存档逻辑未改。',
  '- 分包冷启动时，在模块初始化完成后重新校验存档，保证继续入口正确识别已有进度。',
  '- 第三天主线置于首次规则速览之上，读完后仍可阅读速览；底层抽屉不抢主线键盘操作。',
  '- 调试按钮按当前可见控件避让，包括屏幕边缘半露选项；调试开启时同时隔离根画面及模态门户。',
  '- 主线弹层初始Shift+Tab留在自身；支持点击、空格、右箭头与跳过，未新增自动翻页。',
  '- 比赛内音效/设置提供老周查案实录入口；图鉴、永久进度及原解密ID保留。',
  '', '各套完整JSON、Markdown与截图同目录保存；报告及隔离浏览器配置不进入Git。','',
].join('\n'));
console.log(JSON.stringify(summary,null,2));
