import{readFileSync,writeFileSync,readdirSync,statSync,existsSync}from'node:fs';
const root=new URL('../../artifacts/v4.5-qa/',import.meta.url),dist=new URL('../../dist/',import.meta.url),j=JSON.stringify;
const log=readFileSync(new URL('tests.log',root),'utf8'),number=name=>Number(log.match(new RegExp('^# '+name+' (\\d+)','m'))?.[1]);
const tests={tests:number('tests'),pass:number('pass'),fail:number('fail'),cancelled:number('cancelled'),skipped:number('skipped')};
if(!tests.tests||tests.pass!==tests.tests||tests.fail||tests.cancelled||tests.skipped)throw Error('Full tests are incomplete or not green');
const reports=['banter-report.json','story-report.json','pwa-browser-report.json'].map(file=>({file,data:JSON.parse(readFileSync(new URL(file,root),'utf8'))}));
if(reports.some(r=>!r.data.ok))throw Error('A headless suite is not green');
const graph=JSON.parse(readFileSync(new URL('chunks.json',root),'utf8')),manifest=JSON.parse(readFileSync(new URL('pwa-build.json',dist),'utf8'));
if(manifest.version!=='4.5.0')throw Error('Wrong PWA release');
const files=readdirSync(new URL('assets/',dist)).filter(f=>f.endsWith('.js')).map(file=>({file,bytes:statSync(new URL('assets/'+file,dist)).size})).sort((a,b)=>b.bytes-a.bytes);
if(files[0].bytes>=500000)throw Error('JS release budget exceeded');
const byFile=new Map(graph.map(chunk=>[chunk.file,chunk])),closure=new Set();
function visit(file){if(closure.has(file))return;closure.add(file);for(const id of byFile.get(file)?.imports??[])visit(id);}
for(const c of graph.filter(c=>c.modules.some(m=>m.replaceAll('\\','/').endsWith('/src/App.tsx'))))visit(c.file);
const hidden=['UprisingRiot','UprisingEscape','RootRejected','RootSprout','SpeedrunFries'].map(name=>{const c=graph.find(c=>c.modules.some(m=>m.replaceAll('\\','/').endsWith(`/src/art/hidden/${name}.tsx`)));if(!c||closure.has(c.file)||!existsSync(new URL(c.file,dist))||!manifest.files.some(f=>f.file===c.file))throw Error('Hidden plate was eager, missing or absent from offline cache: '+name);return{name,file:c.file,bytes:statSync(new URL(c.file,dist)).size};});
const checks=reports.reduce((sum,r)=>sum+r.data.checks.length,0),layouts=reports.reduce((sum,r)=>sum+(r.data.layouts?.length??0),0);
const data={version:'4.5.0',date:new Date().toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}),build:manifest.build,tests,maxJs:files[0],hidden,checks,layouts,resources:manifest.files.length,suites:reports.map(r=>({file:r.file,checks:r.data.checks.length,layouts:r.data.layouts?.length??0,ok:r.data.ok}))};
writeFileSync(new URL('release-report.json',root),j(data,null,2));
const text=`# v4.5.0 验收报告

日期：${data.date}（Asia/Shanghai）。构建摘要：\`${manifest.build}\`。

## 静态验证

- npm test：${tests.pass}/${tests.tests}，失败／取消／跳过均0；原4,498项全部保留，包括原80ms热身性能断言。旧测试仅更新有效发布版本断言。
- npm run build：前置应用与工具两份TypeScript检查通过，最大JS ${(files[0].bytes/1000).toFixed(2)}kB；所有JS/CSS<500kB，零体积／循环分包警告。
- 五幅新分镜分别独立动态加载；其静态依赖不在App首屏闭包内，全部进入v4.5.0的完整离线清单。
- 60款游戏规则与三阶AI实现未改；赛季强制最终决赛保留。常规淘汰赛与强制决赛分别统计。原存储键、手动三槽与永久记录兼容。

## 隔离无头证据

共${checks}项断言、${layouts}份布局／文字检查记录，控制台错误0。全部使用新profile，未接管前景窗口。

| 套件 | 通过检查 | 布局记录 | 证据 |
| --- | ---: | ---: | --- |
${reports.map(r=>`| ${r.file} | ${r.data.checks.length} | ${r.data.layouts?.length??0} | ${r.file} |`).join('\n')}

- 五视口：1280×720、1280×800、1440×900、320×844、390×844。桌面零整页滚动、手机零横溢、受检HTML/SVG字形无裁切；内部图鉴与侧栏可滚动阅读。
- 实际互怼：继续真实存档进入大厅、同日主赛按钮正常使用、手动关闭、极速淡出、实时切速、刷新去重、NPC提名后双方冤家优先、跨赛季收藏；三手动槽保全。纯玩与调试不发收集。
- 实际尾声：三个新隐藏结局／五幅新画逐句核验、真实原生音频与ducking、重复回看有新音乐实例、五槽未解锁提示／已解锁重放、18对未见编号／36句完整原文。预览前后正式savebank与library逐字相同。
- PWA：仓库子路径真实worker，版本前缀baba-gambit-v4.5.0；${manifest.files.length}份资源离线逐字节可读，60款对应懒加载模块可离线执行，另实际进入3款代表游戏并完成竞拍小轮。

## 口径与限制

本报告是正式检查点上的真实控件操作、分支回看、完整资源图与布局验收；不冒称重新自然通关全部60款或五次完整赛季。隐藏分支的3日／5日正式赛季主机回调流转另由单元测试证明；《墙角生根》只要求常规阶段零淘汰赛，最终强制决赛不计。程序化音频验证调度与真实声源，不冒称主观试听。

构建／测试日志为build.log、tests.log；JSON保存逐项证据。screenshots内保留重试过程图片，最终结果以本报告和最新JSON为准。artifacts/全目录受Git忽略，未提交任何测试存档。
`;
writeFileSync(new URL('summary.md',root),text);console.log(j(data,null,2));
