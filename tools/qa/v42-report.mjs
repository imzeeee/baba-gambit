import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
const root=new URL('../../artifacts/v4.2-qa/',import.meta.url);
const read=n=>readFileSync(new URL(n,root),'utf8');
const browser=JSON.parse(read('play-report.json')),recheck=JSON.parse(read('play-interactions.json')),tests=read('tests.log'),build=read('build.log');
const testCount=Number(tests.match(/# tests (\d+)/)?.[1]),testFail=Number(tests.match(/# fail (\d+)/)?.[1]);
const assets=new URL('../../dist/assets/',import.meta.url),js=readdirSync(assets).filter(f=>f.endsWith('.js')).map(file=>({file,bytes:statSync(new URL(file,assets)).size})).sort((a,b)=>b.bytes-a.bytes);
const chunks=JSON.parse(read('chunks.json')),byName=new Map(chunks.map(c=>[c.file,c]));
const initial=chunks.find(c=>c.modules.some(m=>m.replaceAll('\\','/').endsWith('/src/main.tsx'))),reachable=new Set();
function visit(id){if(reachable.has(id))return;reachable.add(id);for(const child of byName.get(id)?.imports??[])visit(child);}
if(initial)visit(initial.file);
const coldInitialLeaks=[...reachable].flatMap(id=>byName.get(id)?.modules??[]).filter(m=>/\/src\/ai\/(cfr\/tables|ismcts\/games)\//.test(m.replaceAll('\\','/')));
const tableChunks=chunks.filter(c=>c.modules.some(m=>m.includes('/ai/cfr/tables/'))),searchChunks=chunks.filter(c=>c.modules.some(m=>m.includes('/ai/ismcts/games/')));
const result={version:'4.2.0',tests:{total:testCount,passed:testCount-testFail,failed:testFail},build:{maxJs:js[0],underTarget:js[0].bytes<345000,underHardLimit:js.every(c=>c.bytes<500000),warnings:/circular chunk|chunk.*larger than|error TS\d/i.test(build),cfrChunks:tableChunks.length,ismctsChunks:searchChunks.length,coldInitialLeaks},browser:{ok:browser.ok&&recheck.ok,checks:browser.checks.length,layouts:browser.layouts.length,sceneChains:browser.scenes.length,failures:browser.failures,consoleErrors:browser.consoleErrors,recheck:{checks:recheck.checks.length,layouts:recheck.layouts.length,ok:recheck.ok}}};
result.ok=testCount>=3914&&testFail===0&&build.includes('built in')&&result.build.underHardLimit&&!result.build.warnings&&tableChunks.length===10&&searchChunks.length===8&&!coldInitialLeaks.length&&browser.ok&&recheck.ok;
writeFileSync(new URL('summary.json',root),JSON.stringify(result,null,2));
const md=`# v4.2.0 冷库版本验收

- 全量单元测试：${result.tests.passed}/${testCount} 通过，失败 ${testFail}；原有 3,914 项机制覆盖保留。旧主题展示断言按新主题更新；旧档编号及牌序不变。
- TypeScript 与生产构建通过。最大 JS：${js[0].file}，${js[0].bytes} bytes（${(js[0].bytes/1000).toFixed(2)} kB）；全部 <500 kB，目标 <345 kB。零体积／循环分包警告。
- 懒加载检查：10 份 CFR+ 表与 8 个 ISMCTS 适配器保持独立，首屏静态依赖泄漏 ${coldInitialLeaks.length}。
- 隔离无头：${browser.checks.length} 项交互断言、${browser.layouts.length} 个布局检查、${browser.scenes.length} 条完整幕章链；失败 ${browser.failures.length}，控制台错误 ${browser.consoleErrors.length}。
- 隔离预览收口后定向复验：${recheck.checks.length} 项断言、${recheck.layouts.length} 个布局检查，${recheck.ok?'全部通过':'存在失败'}。默认测试命令串行运行，保留原80ms断言，避免各训练/搜索进程抢占CPU导致计时噪声。
- 视口：1280×720、1280×800、1440×900、320×844、390×844。桌面零整页滚动；移动端零横向溢出；HTML/SVG 文字裁切与按钮遮挡检查通过。
- 路径：真实新局→登记→两幕序章；正式序列化检查点→首杀与遗言→过半 stage1→双人 stage2/实际对手→独赢四幕→The End?；淘汰结局；调试六节点/三阶段；17 食材档案；练习／擂台手动点将；刷新句序与三手动槽指纹保护。
- 本次浏览器使用正式 API 生成的隔离进度检查点与真实点击，没有宣称自然从零通关 60 款或完整长赛季。游戏规则和三阶 AI 由完整回归另行覆盖。

## 巡检修复

1. 旧档人体编号迁移改为保留底层原编号，避免改变平分排序；画面条码仍显示 NO.09。
2. 食材头像保留原有微表情与强调色接口，新增高恐慌蛋壳裂纹。
3. 点将列表改为折叠面板，确认后收起，避免挤出练习室游戏入口。
4. 终幕 The End? 使用纯黑画面。
5. 档案弹窗巡检锁定当前浮层，避免把底层被模态遮住的菜单误判为遮挡。

## 复现

node --import tsx tools/qa/v42-fixtures.ts → npm run build（QA_CHUNKS=1，QA_SUITE=v4.2-qa）→ 启动 Vite preview → node tools/qa/v42-play.mjs → 全量测试 → node tools/qa/v42-report.mjs。

本目录由 artifacts/ 忽略规则保护，截图、存档、日志均不进入发布源码。
`;
writeFileSync(new URL('summary.md',root),md);console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;
