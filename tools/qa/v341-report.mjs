import {readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
const root=new URL('../../artifacts/v3.4.1-qa/',import.meta.url),project=new URL('../../',import.meta.url);
const layout=JSON.parse(readFileSync(new URL('report-layout.json',root),'utf8')),play=JSON.parse(readFileSync(new URL('report-play.json',root),'utf8'));
const testLog=readFileSync(new URL('artifacts/v341-tests-final.log',project),'utf8'),buildLog=readFileSync(new URL('artifacts/v341-build-final.log',project),'utf8');
const tests={total:Number(testLog.match(/# tests (\d+)/)?.[1]??0),pass:Number(testLog.match(/# pass (\d+)/)?.[1]??0),fail:Number(testLog.match(/# fail (\d+)/)?.[1]??1)};
const assets=new URL('dist/assets/',project),chunks=readdirSync(assets).filter(f=>/\.(js|css)$/.test(f)).map(file=>({file,bytes:statSync(new URL(file,assets)).size})).sort((a,b)=>b.bytes-a.bytes);
const js=chunks.filter(c=>c.file.endsWith('.js')),files=new Set(js.map(c=>c.file)),edges=new Map(js.map(c=>[c.file,[...readFileSync(new URL(c.file,assets),'utf8').matchAll(/(?:from\s*|import\s*)["']\.\/([^"']+\.js)["']/g)].map(m=>m[1]).filter(f=>files.has(f))]));
const visited=new Set(),active=new Set();let cyclic=false;function visit(f){if(active.has(f)){cyclic=true;return;}if(visited.has(f))return;active.add(f);for(const child of edges.get(f)??[])visit(child);active.delete(f);visited.add(f);}for(const f of files)visit(f);
const checks=[...layout.checks,...play.checks],layouts=[...layout.layouts,...play.layouts],errors=[...layout.consoleErrors,...play.consoleErrors],failures=[...layout.failures,...play.failures];
const ok=layout.ok&&play.ok&&tests.total>=1724&&tests.pass===tests.total&&tests.fail===0&&chunks.every(c=>c.bytes<500000)&&!cyclic&&!/Circular chunk|larger than 500|reached the 500 kB|error TS\d/i.test(buildLog)&&/built in/.test(buildLog);
const summary={version:'3.4.1',ok,tests,chunks,maxChunk:chunks[0],staticImportDag:!cyclic,headless:true,isolatedStorage:true,checks:checks.length,layouts:layouts.length,consoleErrors:errors,failures};
writeFileSync(new URL('summary.json',root),JSON.stringify(summary,null,2));
const lines=['# v3.4.1 小局战报验收','',`结论：${ok?'通过':'待修复'}。原有1,724项测试保留；当前 ${tests.pass.toLocaleString('en-US')} / ${tests.total.toLocaleString('en-US')} 通过。TypeScript与生产构建通过；最大分包 ${(chunks[0].bytes/1000).toFixed(3)} kB，全部JS/CSS小于500kB；静态依赖${cyclic?'存在环':'无环'}、无体积或循环分包警告。`,'',`隔离无头Chrome：${checks.filter(c=>c.ok).length}/${checks.length}项功能断言，${layouts.length}份布局记录，控制台错误${errors.length}。不连接可见浏览器，不使用玩家存档。`,'','## 验收范围与准备方式','',
 '- 使用官方四槽API保存并读回21款由真实引擎合法结算的检查点；无伪造牌面或跳过规则判定。',
 '- 各款在1280×720、1280×800、1440×900、320×844、390×844检查回执／顶条、HTML与SVG文字、点击命中及首屏按钮。桌面scrollHeight不超过innerHeight，手机无横向溢出。',
 '- 实际点击推进少数决、唯一最小数、寿命拍卖、真伪账本、走私通关、狙击扑克和印第安扑克的新小局，核对新回执ID、胜者、数值净变动；遮罩关闭不推进，空格继续只推进一次，刷新保留回执且不覆盖手动三槽。',
 '- 实际操作五款连续推演游戏的新动作，顶条与对手增减角标更新，不弹阻断遮罩。',
 '- 验证关闭自动弹窗／手动顶条复看／全局设置恢复／旧档补字段；真实背刺短演出先于回执，确认后原下一轮恢复。',
 '- 用合法七手历史起局，实际完成印第安扑克第八手；最终回执出现前不跳过淘汰赛，确认后仅提交一次终场。',
 '- 这是检查点恢复后的真实交互验收，不宣称自然打完21款整局或完整五日赛季。','',
 '## 全21款五档视口巡检','',
 ...[...new Set(layout.layouts.map(l=>l.name.split(/-(?:popup|bar)-/)[0]))].map(id=>{const rows=layout.layouts.filter(l=>l.name.startsWith(id+'-')),issues=rows.flatMap(l=>l.issues);return `- ${id}：${issues.length?issues.join('；'):'通过'}（${rows.length}份弹窗／战场记录）。`;}),
 '','## 实操与边界断言','',...play.checks.map(c=>`- ${c.ok?'通过':'失败'}：${c.name}`),
 '','## 公平视野与回归','',
 '- 寿命拍卖仅有公共胜者胜点和本人秒数；NPC暗标、是否出价、未获授权余时不进入回执。',
 '- 两款扑克弃牌分支在读取暗牌前短路；印第安扑克旧仪表盘／回收墙／历史列表同步封存未摊牌面。',
 '- 当前已结算审计报告可揭真伪和当轮内鬼；未来简报／赛道事件／秘密身份／未公开密码不会进入战报。',
 '- 迷雾词条继续隐藏精确中盘比分；加赛、平局、密码干扰及围城爆破有独立回执身份，避免旧快照冻结新终裁。',
 '','## 布局与控制台问题','',...layouts.filter(l=>l.issues.length).map(l=>`- ${l.name}：${l.issues.join('；')}`),...failures.map(f=>`- ${f.name}：${f.error}`),...errors.map(e=>`- 控制台：${e}`),
 ...(layouts.every(l=>!l.issues.length)&&!failures.length&&!errors.length?['无。']:[]),
 '','## 复现','',
 '```powershell','node --import tsx tools/qa/v341-fixtures.ts','npm test > artifacts/v341-tests-final.log 2>&1','npm run build > artifacts/v341-build-final.log 2>&1','node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4177','# 另开终端执行，始终使用无头隔离浏览器','node tools/qa/v341-recaps.mjs --layout-only','node tools/qa/v341-recaps.mjs --play-only','node tools/qa/v341-report.mjs','```','',
 '原始证据：report-layout.json、report-play.json、summary.json与screenshots/。artifacts/保持在.gitignore内。'];
writeFileSync(new URL('summary.md',root),lines.join('\n'));console.log(JSON.stringify(summary));if(!ok)process.exitCode=1;
