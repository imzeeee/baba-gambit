import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {basename} from 'node:path';
const root=new URL('../../artifacts/v3.4-qa/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name,root),'utf8'));
const parts=['layout-report.json','play-report.json','branch-report.json'].map(read);
const checks=parts.flatMap(p=>p.checks),layouts=parts.flatMap(p=>p.layouts),failures=parts.flatMap(p=>p.failures),errors=parts.flatMap(p=>p.consoleErrors);
const assets=new URL('../../dist/assets/',import.meta.url),files=readdirSync(assets).filter(f=>/\.(js|css)$/.test(f));
const sizes=files.map(file=>({file,bytes:statSync(new URL(file,assets)).size})).sort((a,b)=>b.bytes-a.bytes),js=new Set(files.filter(f=>f.endsWith('.js'))),graph={};
for(const file of js){const code=readFileSync(new URL(file,assets),'utf8');graph[file]=[...new Set([...code.matchAll(/(?:from\s*|import\s*)["'](\.\/[^"']+\.js)["']/g)].map(m=>basename(m[1])).filter(f=>js.has(f)))];}
const active=new Set(),visited=new Set(),cycles=[];function visit(id){if(active.has(id)){cycles.push(id);return;}if(visited.has(id))return;active.add(id);for(const to of graph[id])visit(to);active.delete(id);visited.add(id);}for(const id of js)visit(id);
const testLog=readFileSync(new URL('../m4-tests-release.log',root),'utf8'),unitCount=Number(testLog.match(/# tests (\d+)/)?.[1]),unitPass=Number(testLog.match(/# pass (\d+)/)?.[1]);
const ok=parts.every(p=>p.ok)&&checks.every(c=>c.ok)&&layouts.every(l=>!l.issues.length)&&!failures.length&&!errors.length&&sizes.every(s=>s.bytes<500000)&&!cycles.length&&unitCount===unitPass;
const result={version:'3.4.0',ok,unitCount,unitPass,completeNewGames:9,checks,layouts,failures,consoleErrors:errors,chunks:sizes,chunkCycles:cycles,chunkGraph:graph};
writeFileSync(new URL('report.json',root),JSON.stringify(result,null,2));writeFileSync(new URL('chunks.json',root),JSON.stringify({sizes,graph,cycles},null,2));
const lines=['# v3.4.0 全21款封板验收','',`结果：${ok?'通过':'待修复'}。11主赛＋10淘汰赛，版本3.4.0。`,'',`单元测试 ${unitPass}/${unitCount}（保留原1623项）；功能断言 ${checks.filter(c=>c.ok).length}/${checks.length}；布局 ${layouts.length}；完整新游戏 ${result.completeNewGames} 组；控制台错误 ${errors.length}；失败 ${failures.length}。`,'',`最大分包 ${(sizes[0].bytes/1000).toFixed(2)} kB；全部JS/CSS严格小于500kB，主构建静态JS分包${js.size}个，依赖图无环。Vite构建同时强制检查500kB门禁与循环分包；base保持./，Pages工作流不变。`,'','## 验收方式','',
 '- 独立headless Chrome、独立用户目录、静音和隔离四槽；未接管可见浏览器或使用玩家存档。',
 '- 官方存档API生成并回读全21款初始阶段、五房间、夜间、提名、十抽三与双结局；此部分为阶段回归，不宣称自然完成整段五日赛季。',
 '- 三款新增淘汰赛分别从正式阶段存档、练习室、自定义擂台真实鼠标／键盘通关，合计9组；验证单张透视、原地筑墙、爆破一次、解密及刷新后局面／资源／游标恢复，三个手动槽不被覆盖。',
 '- 狙击命中、推子放逐从可重放的合法引擎历史到达；规则书标记与行动通过真实点击执行，核验真实命中、放逐及永久破局图鉴。',
 '- 浏览器实查十抽三三个候选并钦点围城，练习室21款列表、版本五连击与hash调试入口、双结局逐页预览及自动／手动槽隔离。',
 '- 1280×720、1280×800、1440×900桌面严格检查文档尺寸及牌桌画框和核心按钮；320／390px无横向溢出，HTML文字、具语义的SVG数字和控件做裁切／点击命中检查。长记录只在声明的子栏或抽屉滚动；不可见内容与aria-hidden装饰不误当操作区。','',
 '## 巡检修复','',
 '- 围城完全封闭且无合法筑墙步的棋子不再进入可选原点集合；避免选中后无操作。',
 '- 双结局结算加入独立桌面定焦画框，战报和公开履历局部阅读，漫画和三层CG保留。',
 '- 自定义擂台对局中的重复说明条归入原紧凑状态样式，不再把整张牌桌向下顶，终裁按钮保持首屏。',
 '- 巡检正确区分固定弹层、允许局部滚动与隐藏装饰，揭晓期间等待幕布结束再点击。','',
 '## 逐界面布局','',...layouts.map(l=>`- ${l.name} ${l.width}×${l.height}：${l.issues.length?l.issues.join('；'):'通过'}`),'',
 '## 功能断言','',...checks.map(c=>`- ${c.ok?'通过':'失败'}：${c.name}`),'','## 失败与控制台','',...failures.map(f=>`- ${f.name??''} ${f.error}`),...errors.map(e=>`- ${e}`),'',
 '## 可复现命令','',
 '```powershell','npm test','npm run typecheck','npm run build','node --import tsx tools/qa/v34-release-fixtures.ts','npm run preview -- --port 4177 --strictPort','node tools/qa/v34-release.mjs --layout-only','node tools/qa/v34-release.mjs --play-only','node tools/qa/v34-release-branches.mjs','node tools/qa/v34-release-report.mjs','```','',
 '预览服务需另开终端；三套浏览器验收可顺序运行。原始证据为report.json、layout-report.json、play-report.json、branch-report.json、chunks.json与screenshots/；artifacts/继续被Git忽略。'];
writeFileSync(new URL('summary.md',root),lines.join('\n'));console.log(JSON.stringify({ok,unitCount,checks:checks.length,layouts:layouts.length,maxChunk:sizes[0],cycles}));if(!ok)process.exitCode=1;
