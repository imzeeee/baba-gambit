import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';

const root=new URL('../../artifacts/v4.2.1-qa/',import.meta.url);
const text=name=>readFileSync(new URL(name,root),'utf8');
const browser=JSON.parse(text('quality-report.json')),tests=text('tests.log'),build=text('build.log');
const tapCount=name=>{
  const match=[...tests.matchAll(new RegExp(`^# ${name} (\\d+)[ \\t]*\\r?$`,'gm'))].at(-1);
  return match?Number(match[1]):null;
};
const total=tapCount('tests'),passed=tapCount('pass'),failed=tapCount('fail'),cancelled=tapCount('cancelled'),skipped=tapCount('skipped'),todo=tapCount('todo');
const tapComplete=[total,passed,failed,cancelled,skipped,todo].every(value=>Number.isSafeInteger(value)&&value>=0);
const testsOkay=tapComplete&&total>=4052&&passed===total&&failed===0&&cancelled===0&&skipped===0&&todo===0;
const assets=new URL('../../dist/assets/',import.meta.url);
const assetNames=readdirSync(assets);
const chunks=extension=>assetNames.filter(name=>name.endsWith(extension)).map(file=>({file,bytes:statSync(new URL(file,assets)).size})).sort((a,b)=>b.bytes-a.bytes);
const js=chunks('.js'),css=chunks('.css');
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const pkg=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json')),readme=read('README.md');
const prose=readme.replace(/<details>[\s\S]*?<\/details>/g,'');
const forbidden=/法务审计员|债务调解掮客|破产清算风控|前商业财务清算审计员|前外科医生|职业身份|风控经历/;
const copyFiles=['src/v32/backgrounds.ts','src/v32/DossierFolder.tsx','src/v2/collectionDossiers.ts','src/story/QualityIdentity.tsx','README.md'];
const copyFailures=copyFiles.filter(file=>forbidden.test(read(file)));
const versions=pkg.version==='4.2.1'&&lock.version==='4.2.1'&&lock.packages[''].version==='4.2.1'&&['src/App.tsx','src/v33/TitleMenu.tsx','src/m2/SocialPhase.tsx','src/v33/PhaseFrame.tsx','src/release/GlobalDebugOverlay.tsx','PRD_BlackBox_v4_2.md'].every(file=>read(file).includes('4.2.1'));
const folds=(readme.match(/<details>/g)??[]).length===3&&!/<details\s+open/.test(readme)&&!/米其林|龙葵素/.test(prose);
for(const field of ['checks','layouts','newRuns','legacyLoads','failures','consoleErrors'])if(!Array.isArray(browser[field]))throw Error(`Incomplete browser report: ${field}`);
const viewports=[...new Set(browser.layouts.map(layout=>`${layout.width}×${layout.height}`))];
const browserOkay=browser.ok===true&&browser.checks.length>0&&browser.layouts.length>0&&browser.newRuns.length>0&&browser.legacyLoads.length>0&&!browser.failures.length&&!browser.consoleErrors.length&&browser.checks.every(check=>check.ok===true)&&browser.layouts.every(layout=>Array.isArray(layout.issues)&&!layout.issues.length);
const completed=build.includes('built in'),typechecked=completed&&/tsc --noEmit && tsc -p tsconfig\.node\.json --noEmit/.test(build);
const summary={version:'4.2.1',tests:{total,passed,failed,cancelled,skipped,todo,complete:tapComplete,ok:testsOkay},build:{completed,typechecked,maxJs:js[0]??null,maxCss:css[0]??null,allJsUnder500k:js.length>0&&js.every(c=>c.bytes<500000),allCssUnder500k:css.length>0&&css.every(c=>c.bytes<500000),targetUnder345k:js.length>0&&js[0].bytes<345000,warnings:/circular chunk|chunk.*larger than|error TS\d/i.test(build)},copy:{versions,folds,copyFailures,onlineLink:readme.includes('https://imzeeee.github.io/baba-gambit/')},browser:{ok:browserOkay,checks:browser.checks.length,layouts:browser.layouts.length,newRuns:browser.newRuns.length,legacyLoads:browser.legacyLoads.length,viewports,failures:browser.failures,consoleErrors:browser.consoleErrors}};
summary.ok=testsOkay&&summary.build.completed&&summary.build.typechecked&&summary.build.allJsUnder500k&&summary.build.allCssUnder500k&&summary.build.targetUnder345k&&!summary.build.warnings&&versions&&folds&&!copyFailures.length&&summary.copy.onlineLink&&browserOkay;
writeFileSync(new URL('summary.json',root),JSON.stringify(summary,null,2));
const count=value=>value??'缺失';
const result=okay=>okay?'通过':'未通过';
const describeChunk=chunk=>chunk?`${chunk.file}，${chunk.bytes} 字节（${(chunk.bytes/1000).toFixed(2)} kB）`:'未发现输出';
const lines=[
 '# v4.2.1 入库品相统一验收',
 '',
 `总判定：**${result(summary.ok)}**。各项原始计数和失败详情见 summary.json 与 quality-report.json。`,
 '',
 '## 单元、组件与静态证据',
 '',
 `- TAP：通过 ${count(passed)} / 总数 ${count(total)}；失败 ${count(failed)}、取消 ${count(cancelled)}、跳过 ${count(skipped)}、TODO ${count(todo)}。汇总完整性：${result(tapComplete)}；测试门槛：${result(testsOkay)}。`,
 '- 测试门槛为至少 4,052 项且全部实际通过，失败、取消、跳过与 TODO 均为零；缺失 TAP 汇总不会视作通过。',
 '- v421Quality、v421Persistence、v421Display 与 v421QualityArt 测试涵盖原 ID／旧别名、被动数值与消费凭据、旧档展示、继续摘要、主角图鉴映射及三种原生 SVG 品相；这些单元／组件证据与下方浏览器实操分别统计。',
 `- 静态检查：版本号 ${result(versions)}；三组默认收起的剧透折叠 ${result(folds)}；在线链接 ${result(summary.copy.onlineLink)}；${copyFiles.length} 份展示文案／文档的旧职业扫描 ${result(!copyFailures.length)}${copyFailures.length?`（${copyFailures.join('、')}）`:''}。`,
 '',
 '## 构建与体积',
 '',
 `- 构建日志中的 TypeScript 两份配置：${result(typechecked)}；生产构建完成标记：${result(completed)}。`,
 `- 最大 JS：${describeChunk(summary.build.maxJs)}；最大 CSS：${describeChunk(summary.build.maxCss)}。`,
 `- 所有 JS <500 kB：${result(summary.build.allJsUnder500k)}；所有 CSS <500 kB：${result(summary.build.allCssUnder500k)}；最大 JS <345 kB 目标：${result(summary.build.targetUnder345k)}。`,
 `- 构建日志体积／循环分包警告及 TypeScript 错误扫描：${summary.build.warnings?'检测到问题':'未检测到问题'}。`,
 '',
 '## 隔离无头实际覆盖',
 '',
 `- 浏览器判定：${result(browserOkay)}；${browser.checks.length} 项断言、${browser.layouts.length} 个布局检查、${browser.newRuns.length} 条完整新局检查路径、${browser.legacyLoads.length} 条官方旧档读取路径；失败 ${browser.failures.length}，控制台错误 ${browser.consoleErrors.length}。`,
 `- 实际布局记录视口：${viewports.join('、')||'无'}。布局检查包含桌面整页滚动、手机横溢及受检表面的 HTML／SVG 文字裁切与控件遮挡；各检查结果以原始布局记录为准。`,
 '- 新局路径：真实菜单→入库品相核验→三张 stage0 卡与不同徽标逐项切换→开始→两幕土豆序章并跳过→社交品相→真实主赛统一徽标→刷新并继续到牌桌。此处“完整路径”不表示完成主赛或完整赛季。',
 '- 旧档路径：通过正式序列化 API 生成 v4.1 风格、v4.2 冷库与旧动机检查点，实际点击手动槽加载到社交阶段；核验名称、RNG／赛程／AP／钱包／关系、已消费被动标志及三个手动槽逐字节保全。',
 '- 此无头脚本未实际遍历主角图鉴、结算、调试页、全部 60 款游戏或完整长赛季；继续按钮的摘要文案由组件测试核对。无 runtime 的旧档检查点不用于证明密封手牌恢复。',
 '',
 '## 实际身份核对',
 '',
 '| 永久ID | 当前品相 | 原有机制方向 |',
 '| --- | --- | --- |',
 '| forensic_auditor | 高山带泥薯 | +1洞察／规则核验／每日异常；初始信任-8 |',
 '| debt_broker | 菜场特价薯 | 谈判+12%／首次保证金免除／勒索仇恨-35%／免费造势；首日筹码-10% |',
 '| insolvency_risk | 货架磕碰薯 | 高压风险线索／首次淘汰试探免费／烧币胜利返1；背刺拒绝额外仇恨10及领先围剿 |',
 '',
 '上表为规格与相关单元测试核对的三套原有构筑，不增加资本或自身抗恐慌。旧 surgery／vindication／inheritance 别名、background 字段、消费标志和旧局平分编号的兼容性由相关单元测试核对；浏览器另核验上述旧档资源与手动槽保持。',
 '三种品相 SVG 印记与 stage0→1→2 剧情进化的独立性由组件测试核对。角色技术字段名、NPC 性格及游戏角色、历史锁稿文本保留兼容；弹窗键盘焦点行为不计入此无头脚本的实际验收范围。',
 '',
 '## 复现',
 '',
 'npm test；设置QA_CHUNKS=1、QA_SUITE=v4.2.1-qa后npm run build；node --import tsx tools/qa/v421-quality-fixtures.ts；启动Vite preview到127.0.0.1:5173；node tools/qa/v421-quality.mjs；node tools/qa/v421-report.mjs。',
 '',
 '所有profile、截图、隔离存档与日志位于Git忽略的artifacts/v4.2.1-qa/。',
 '',
];
writeFileSync(new URL('summary.md',root),lines.join('\n'));
console.log(JSON.stringify(summary));if(!summary.ok)process.exitCode=1;
