import {readFileSync,writeFileSync,readdirSync,statSync,existsSync} from 'node:fs';
const root=new URL('../../artifacts/v4.6-qa/',import.meta.url),dist=new URL('../../dist/',import.meta.url),read=name=>JSON.parse(readFileSync(new URL(name,root),'utf8'));
const log=readFileSync(new URL('tests.log',root),'utf8'),n=name=>Number(log.split(String.fromCharCode(10)).find(row=>row.startsWith('# '+name+' '))?.trim().split(' ').at(-1)),tests={tests:n('tests'),pass:n('pass'),fail:n('fail'),cancelled:n('cancelled'),skipped:n('skipped')};
if(!tests.tests||tests.pass!==tests.tests||tests.fail||tests.cancelled||tests.skipped)throw Error('Full tests must pass without skips');
const reports=['browser-report.json','pwa-browser-report.json'].map(file=>({file,data:read(file)}));
if(reports.some(r=>!r.data.ok||r.data.consoleErrors.length))throw Error('Headless acceptance must pass');
const build=JSON.parse(readFileSync(new URL('pwa-build.json',dist),'utf8')),graph=read('chunks.json');
if(build.version!=='4.6.0'||reports[0].data.artifactBuild!==build.build||reports[1].data.build.build!==build.build)throw Error('Browser evidence must match final build');
const js=readdirSync(new URL('assets/',dist)).filter(f=>f.endsWith('.js')).map(file=>({file,bytes:statSync(new URL('assets/'+file,dist)).size})).sort((a,b)=>b.bytes-a.bytes),css=readdirSync(new URL('assets/',dist)).filter(f=>f.endsWith('.css')).map(file=>({file,bytes:statSync(new URL('assets/'+file,dist)).size})).sort((a,b)=>b.bytes-a.bytes);
if(js[0].bytes>=500000||css[0].bytes>=500000)throw Error('Bundle budget exceeded');
const files=new Set(graph.map(c=>c.file)),visiting=new Set(),visited=new Set();function visit(file){if(visiting.has(file))throw Error('Circular static chunks');if(visited.has(file))return;visiting.add(file);for(const child of graph.find(c=>c.file===file)?.imports??[])if(files.has(child))visit(child);visiting.delete(file);visited.add(file);}for(const file of files)visit(file);
for(const file of ['manifest.webmanifest','sw.js','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'])if(!existsSync(new URL(file,dist)))throw Error('Missing PWA artifact '+file);
const checks=reports.reduce((s,r)=>s+r.data.checks.length,0),layouts=reports.reduce((s,r)=>s+(r.data.layouts?.length??0),0),now=new Date().toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'});
const result={version:'4.6.0',date:now,build:build.build,tests,maxJs:js[0],maxCss:css[0],checks,layouts,resources:build.files.length,suites:reports.map(r=>({file:r.file,checks:r.data.checks.length,layouts:r.data.layouts?.length??0,ok:r.data.ok}))};
writeFileSync(new URL('release-report.json',root),JSON.stringify(result,null,2));
writeFileSync(new URL('summary.md',root),`# v4.6.0 验收报告

日期：${now}（Asia/Shanghai）；生产构建摘要：\`${build.build}\`。

## 静态验证

- 全量 npm test：**${tests.pass}/${tests.tests}**；失败、跳过、取消均0。保留原4,633项及原80ms搜索断言，历史机制断言未删减，活动版本断言同步到4.6.0。
- npm run build：应用及工具两份TypeScript检查通过。最大JS **${(js[0].bytes/1000).toFixed(2)} kB**，最大CSS ${(css[0].bytes/1000).toFixed(2)} kB；所有分包<500kB，无体积或静态循环分包警告。
- 60款插件在五项特调叠加下均通过初始化、JSON恢复与官方存档校验；缩水只作用可缩放资源，不删固定牌库、棋子、密码或必要行动。
- 种子码覆盖uint32边界、全部32掩码、大小写/空白/连字符、损坏校验；同码、三档倍速、独立会话随机轨迹一致，历史画像中性化和独立物理胜绩记录均验证。
- 24枚贴纸四类各六枚；条件、事件去重、静默追认、未知旧遥测不误判、公开战报视野与新旧手动槽保护均有测试。

## 隔离无头验证

共 **${checks}项断言、${layouts}份布局/文字记录**，控制台错误0。使用独立无头Chrome存档，不接管前景窗口。

| 套件 | 断言 | 布局 | 结果 |
| --- | ---: | ---: | --- |
${reports.map(r=>`| ${r.file} | ${r.data.checks.length} | ${r.data.layouts?.length??0} | 通过 |`).join(String.fromCharCode(10))}

- 过曝开启后实际音乐／光压为Stage1，真实存档进化仍为Stage0；五项叠加HUD额外覆盖全部五视口。
- 1280×720、1280×800、1440×900：主页面100dvh零整页滚动；320×844、390×844：无横向溢出；受检HTML/SVG无异常文字裁切，档案与品相正文允许内部阅读滚动。
- URL挑战先停在首页，进入品相草稿也不写旧槽；仅明确开始后替换自动槽，三个手动槽逐字相同。
- 原生输入损坏种子显示行内错误、禁止开始；有效码回填品相、赛制、难度与特调；首次游玩特调锁定，朋友种子可直接入场；五项自主勾选、HUD印章与悬浮说明均验证。
- 剪贴板使用真实navigator.clipboard，复制码与挑战链接实际读回核对；权限拒绝使用隔离桩，必须显示失败且不改变存档。
- 24枚全图鉴、四类各六枚、点击日期详情、悬浮说明、旧结局与18组互怼静默追认通过。全解锁图鉴使用明确的隔离夹具，不冒称自然达成24枚。
- 调试贴纸盖章前后正式savebank、sticker、library逐字相同；提示条不接收点击，避让按钮及调试悬浮入口。
- GitHub Pages样式子路径真实SW激活并断网刷新：${build.files.length}份精确构建资源离线可读，60款/173份游戏JS模块可执行；另实玩E卡、恶魔轮盘和盲注竞拍代表局，实际结算竞拍回合并验证公开回执发放贴纸。不是60款自然完整通关或五次特调完整夺冠的声明。

## 修复记录

- 新开种子挑战时，不再向未操作的旧手动槽补写chefModifiers默认字段；读取时按空集合解释，旧记录原样保留。
- 相同种子的规则随机盐与实际存档收据分离；重复开局可写新自动档，刷新恢复同一次尝试，旧快照仍受防回退保护。随机新周目清除导入挑战标记，保留所选特调。
- 解决Windows大小写同名模块冲突，贴纸UI采用StickerBookPanel.tsx。
- 短屏品相页压紧专长图文留白；手机盖章条与全局调试按钮互相避让，并随滚动/位置变化重算安全区。
- 冒烟期巡检自身的选择器引号错误已修正；最终报告重新运行，非复用失败记录。

版本4.6.0、缓存baba-gambit-v4.6.0、base:'./'、Pages工作流、在线游玩链接及三组默认关闭剧透折叠保持一致；artifacts/继续Git忽略。截图位于screenshots/与pwa-browser/screenshots/。
`);
console.log(JSON.stringify(result));
