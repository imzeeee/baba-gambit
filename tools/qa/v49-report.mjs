import {mkdirSync,readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../../artifacts/v4.9-qa/',import.meta.url),dist=new URL('../../dist/',import.meta.url),read=name=>readFileSync(new URL(name,root),'utf8'),j=JSON.stringify,sha=buffer=>createHash('sha256').update(buffer).digest('hex');
mkdirSync(root,{recursive:true});
const build=JSON.parse(readFileSync(new URL('pwa-build.json',dist),'utf8')),browser=JSON.parse(read('browser-report.json')),story=JSON.parse(read('story-browser-report.json')),pwa=JSON.parse(read('pwa-browser-report.json')),visual=JSON.parse(read('visual-browser-report.json'));
if(build.version!=='4.9.0'||!browser.ok||!story.ok||!pwa.ok||!visual.ok||pwa.build.build!==build.build||story.artifactBuild!==build.build)throw Error('Final v4.9 evidence is incomplete or belongs to another build');
const tap=read('tests.log'),get=key=>Number([...tap.matchAll(new RegExp('^# '+key+' (\\d+)$','gm'))].at(-1)?.[1]);
const tests=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,get(k)]));if(!tests.tests||tests.tests<5295||tests.pass!==tests.tests||tests.fail||tests.cancelled||tests.skipped)throw Error('Full test suite did not pass');
const largest=extension=>readdirSync(new URL('assets/',dist)).filter(file=>file.endsWith(extension)).map(file=>({file,bytes:statSync(new URL('assets/'+file,dist)).size})).sort((a,b)=>b.bytes-a.bytes)[0];
const js=largest('.js'),css=largest('.css');if(js.bytes>=500000||css.bytes>=500000)throw Error('Bundle budget exceeded');
const chunks=JSON.parse(read('chunks.json')),emitted=new Set(chunks.map(c=>c.file)),edges=new Map(chunks.map(c=>[c.file,c.imports.filter(i=>emitted.has(i))])),active=new Set(),visited=new Set();
function visit(id){if(active.has(id))throw Error('Chunk cycle '+id);if(visited.has(id))return;active.add(id);for(const child of edges.get(id)??[])visit(child);active.delete(id);visited.add(id);}for(const id of emitted)visit(id);
const log=read('build.log');if(/Circular chunk|Some chunks are larger|reached the 500 kB|(!) Circular/.test(log))throw Error('Unexpected build warning');
const screenshots=readdirSync(new URL('screenshots/',root)).filter(name=>name.endsWith('.png')&&!name.includes('-failure')).sort();
for(const required of ['cover-1440x900.png','cover-390x844.png','origin-01-1440x900.png','origin-02-1440x900.png','origin-03-1440x900.png','title-pixel.png','sticker-book-pixel.png','table-stamp.png','table-chips.png',...Array.from({length:10},(_,i)=>'story_'+String(i+1).padStart(2,'0')+'-1440x900.png')])if(!screenshots.includes(required))throw Error('Missing screenshot '+required);
const titlePath=new URL('../../public/art/title/title_bg.jpeg',import.meta.url),titleSha=sha(readFileSync(titlePath));if(titleSha!=='a63b23fb74abbdf64574c58410e9d8247f3ffef1465d605ab234fa9028011a14')throw Error('User title master changed');
const assetAudit=JSON.parse(readFileSync(new URL('../art/coldroom-assets.audit.json',import.meta.url),'utf8'));
for(const entry of assetAudit.entries)if(sha(readFileSync(new URL('../../'+entry.source,import.meta.url)))!==entry.sourceSha256)throw Error('Source master changed: '+entry.source);
const storyFiles=readdirSync(new URL('../../public/art/story/',import.meta.url)).filter(name=>/^story_(?:0[1-9]|10)\.jpe?g$/.test(name)).sort();if(storyFiles.length!==10)throw Error('Expected exactly ten story source files');
const sw=readFileSync(new URL('sw.js',dist),'utf8'),storyAssets=storyFiles.map(name=>{
 const file='art/story/'+name,source=readFileSync(new URL('../../public/'+file,import.meta.url)),built=readFileSync(new URL(file,dist)),entry=build.files.find(f=>f.file===file);
 if(!entry||entry.bytes!==source.length||sha(source)!==sha(built)||!sw.includes(j('./'+file)))throw Error('Story source missing or changed in production/cache: '+file);
 const response=pwa.files.find(f=>f.file===file);if(response?.status!==200||response.bytes!==source.length)throw Error('Story source failed offline byte check '+file);
 return{file,bytes:source.length,sha256:sha(source),httpStatus:200,cached:true};
});
if(pwa.storyScenes?.length!==10||pwa.storyScenes.some(scene=>!scene.ready||!scene.fallbackHidden||!scene.offline))throw Error('Ten story overlays were not really rendered offline');
const visualAssets=JSON.parse(read('source-assets.json'));for(const a of visualAssets){const file=a.path.replace(/^public\//,''),built=readFileSync(new URL(file,dist));if(sha(readFileSync(new URL('../../'+a.path,import.meta.url)))!==a.sha256||sha(built)!==a.sha256||!build.files.some(f=>f.file===file&&f.bytes===a.bytes)||!pwa.files.some(f=>f.file===file&&f.status===200&&f.bytes===a.bytes))throw Error('Visual asset missing from final build/cache: '+file);}
const desktopComparison=JSON.parse(read('desktop-cover-comparison.json'));if(desktopComparison.comparisons.length!==3||desktopComparison.comparisons.some(c=>c.fullImage.changedPixelCount!==0))throw Error('Desktop cover changed during phone-only refinement');
const polish={viewports:visual.viewports,covers:visual.covers.length,dossiers:visual.dossiers.length,desktopDossiers:visual.dossiers.filter(d=>d.desktop).length,textRanges:visual.dossiers.reduce((n,d)=>n+d.textRanges.length,0),numericRanges:visual.dossiers.reduce((n,d)=>n+d.numericRanges.length,0),overlapPairs:visual.dossiers.reduce((n,d)=>n+d.overlaps.length,0),desktopCoverChangedPixels:0};
const assertions=browser.checks.length+story.checks.length+pwa.checks.length+visual.checks.length,layouts=browser.layouts.length+story.layouts.length+visual.layouts.length;
const result={polish,visualAssets,version:'4.9.0',date:'2026-12-19',build:build.build,tests,maxJs:js,maxCss:css,staticChunkCycles:0,headlessAssertions:assertions,layouts,storyGraphics:story.graphics.length,consoleErrors:browser.consoleErrors.length+story.consoleErrors.length+pwa.consoleErrors.length+visual.consoleErrors.length,offlineFiles:pwa.files.length,offlineBytes:build.totalBytes,titleSource:{path:'public/art/title/title_bg.jpeg',sha256:titleSha},storyAssets,screenshots,sourceArtworkCount:assetAudit.sourceFiles};
writeFileSync(new URL('release-report.json',root),j(result,null,2)+'\n');
const lines=[
 '# v4.9.0 四墨色封面与入库档案验收','',
 '验收日期：2026-12-19（Asia/Shanghai）。基线：main提交fbbbb83ce1c35fa53375fa93394867befc4259f0（v4.8.0）。最终构建：**'+build.build+'**。完整回归保留十幕、像素贴纸、牌桌触感与存档；新增封面/三品相及本地字体检查。未提交或推送本轮改动，供用户验收。','',
 '## 回归与构建','',
 '| 检查 | 结果 |','| --- | --- |',
 '| 全量单元测试 | **'+tests.pass+'/'+tests.tests+'**，失败/取消/跳过0；原80ms门槛未放宽 |',
 '| TypeScript | 两份配置通过；本轮npm run build顺序完成两份tsc配置，日志build.log |',
 '| 分包 | 最大JS **'+(js.bytes/1000).toFixed(2)+' kB**；CSS '+(css.bytes/1000).toFixed(2)+' kB；零体积与静态分包环警告 |',
 '| 版本与缓存 | 全部4.9.0；baba-gambit-v4.9.0＋内容摘要＋scope；base相对路径与部署工作流保留 |',
 '| 素材原件 | 标题与十图实际扩展名均为.jpeg；原23份源图不改写，十图源文件与dist字节/SHA256一致 |','',
 '## 新封面与实体档案夹','',
 'cover.jpeg桌面全屏显示，手机采用36%上舞台＋下暗底菜单；三份origin证件照随顶部与卡片选择同步；原件字节未改。期限/难度分段按钮、印章勾选、种子输入、无效种子禁入、版本连点、黑桌背景及本地字体解码均通过。五视口分别保存封面和三品相截图，备注与页脚分行不重叠。','',
 'Coldroom Display本地WOFF2为73,136B，2,065字形，完整保留上游OFL许可与来源；标题/按钮/编号用点阵，正文保持清晰无衬线。','',
 '## 初审后五项精修','',
 '- 320/390/767px上舞台高度为36dvh，NO.09完整可见，菜单/状态与主角无相交；768px保持原全屏模式。',
 '- 三档桌面封面与polish-baseline逐像素比较：三张全图及右侧主舞台均0%差异，见[对比证据](desktop-cover-comparison.json)。',
 '- '+polish.desktopDossiers+'份桌面详情（3尺寸×3品相×默认/赌神＋5特调）所有子容器均无内部滚动；负面效果数字、专长、备注及左三卡完整。',
 '- '+polish.textRanges+'个文字Range、'+polish.numericRanges+'个数字Range、'+polish.overlapPairs+'对分组几何检查通过；照片src/decode与当前品相一致，纸夹移至相框左上外侧且不与照片内容相交。',
 '- 320px选中标签为「01 · 已选」等单行短标签；档案滚动条为细暗墨色。',
 '- 本轮[严格视觉报告](visual-browser-report.json)覆盖7视口、42份详情、49张最新封面/品相截图；微调前证据在polish-baseline/，初审最终结果作为历史保留。','',
 '## 既有十幅剧情像素图回归','',
 '全部十图进入Vite生产产物及SW精确缓存清单，在线HTTP200、断网逐字节读取通过。实际StoryOverlay在五视口逐图加载成功、原生绘本隐藏；全部十幕还在真实离线状态下再次展开。','',
 '| 文件 | 字节 | HTTP/离线 |','| --- | ---: | --- |',
 ...storyAssets.map(asset=>'| '+asset.file+' | '+asset.bytes+' | 200 / 完整缓存 |'),'',
 '运行时通过SVG裁切窗口移除源图上下黑边，按比例覆盖2:1内容区，不改写原图。校验裁切映射、等比系数、真实阅读框比例、五视口台词及按钮可见性。story_05保留左/右真实前景席位，16位对手×3阶段实际切换，脚底同平面、画框内完整且不重叠。','',
 '## 隔离无头实玩','',
 '**'+assertions+'项断言、'+layouts+'份布局记录、'+story.graphics.length+'次分镜/动态对手图形检查，控制台错误'+result.consoleErrors+'。** 独立headless与正式四槽序列化夹具，不读取玩家存档、不抢占前景窗口。','',
 '- 1280×720、1280×800、1440×900、320×844、390×844：标题、贴纸、牌桌、回执与全部分镜受检HTML/SVG无裁切；桌面严格一屏，手机无横溢。',
 '- 24枚成就仍复用17位透明像素食材；未知剪影、原ID与条件保持。数字/Enter/Space完成竞拍与黑白公开回合，输入避让、Tab/Esc、图表不占动作编号、回执只推进一次、刷新及手动三槽保护通过。',
 '- 显式动效用例抓取真实印章、筹码飞线和四拍；极速、普通QA、减弱动态即刻静态降级，不给规则引擎增加等待。60款机制及三阶AI源码保持。',
 '- 全部**'+pwa.files.length+'**份生产资源断网逐字节可读，60款懒加载模块可执行；另进入3款代表牌桌并结算竞拍小轮，十幕剧情实际离线显示。完整缓存约'+(build.totalBytes/1e6).toFixed(1)+' MB（含高分辨率源图与备份）。',
 '- [常规交互](browser-report.json)、[十图与席位](story-browser-report.json)、[离线](pwa-browser-report.json)、[源图裁切](story-assets-audit.json)、[机器汇总](release-report.json)。','',
 '## 新素材与字体字节校验','',...visualAssets.map(a=>'- `'+a.path+'`：'+a.bytes+' B，SHA256 `'+a.sha256+'`，生产与离线清单一致。'),'',
 '## 截图','',
 ...screenshots.map(name=>'- ['+name+'](screenshots/'+name+')'),'',
 '本报告是共享外壳、资源、故事与代表操作验收，不冒称自然重通关60款或自然集齐24枚贴纸。剧情及图鉴采用隔离预览，结束后正式槽位/永久图鉴保持。artifacts/继续Git忽略。',''
];
writeFileSync(new URL('summary.md',root),lines.join('\n'));console.log(j(result,null,2));
