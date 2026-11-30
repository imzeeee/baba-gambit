import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {join,relative} from 'node:path';
import ts from 'typescript';

const forbidden=[
  /外部\s*AI/i,/本机计算/,/无需登录/,/本地\s*(?:Utility\s*)?AI/i,/Utility\s*AI/i,
  /工作线程|随机游标/,/插件/,/系统引擎/,/无头/,/测试/,/\bNPC\b/,/\bAI\b/,/Alpha[ -]?Beta|Minimax/i,
  /本机|本地|浏览器|当前会话|持久化|已注册|序列化/,
  /本地运行|无需联网|纯前端|零\s*API|程序化生成|决策噪声|三档算力/,
];
const debugGuard=/debugUnlocked|developerMode|developerSkipMain|developerOverridePreview/;
function within(node:ts.Node,container:ts.Node):boolean{return node.pos>=container.pos&&node.end<=container.end;}
/** Read actual JSX/Chinese literals, not identifiers, comments or implementation type names. */
function publicFragments(source:string,fileName='copy.tsx'):string[]{
  const file=ts.createSourceFile(fileName,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),result:string[]=[];
  const hidden=(node:ts.Node):boolean=>{
    for(let parent:ts.Node|undefined=node.parent;parent;parent=parent.parent){
      if(ts.isFunctionDeclaration(parent)&&parent.name?.text==='DeveloperOptions')return true;
      if(ts.isVariableDeclaration(parent)&&parent.name.getText(file)==='DIALOGUE')return true;
      if(ts.isBinaryExpression(parent)&&parent.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken&&within(node,parent.right)&&debugGuard.test(parent.left.getText(file)))return true;
      if(ts.isConditionalExpression(parent)&&within(node,parent.whenTrue)&&debugGuard.test(parent.condition.getText(file)))return true;
      if(ts.isJsxElement(parent)||ts.isJsxSelfClosingElement(parent)){
        const attributes=ts.isJsxElement(parent)?parent.openingElement.attributes:parent.attributes;
        if(attributes.properties.some(p=>ts.isJsxAttribute(p)&&p.name.getText(file)==='className'&&p.initializer&&/debug-panel|p2-preview|p3-preview|m2-developer|developer-skip/.test(p.initializer.getText(file))))return true;
      }
    }
    return false;
  };
  const visit=(node:ts.Node)=>{
    const candidate=ts.isJsxText(node)||ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)||ts.isTemplateHead(node)||ts.isTemplateMiddle(node)||ts.isTemplateTail(node);
    if(candidate&&!hidden(node)){const value=node.getText(file);if(/[\u3400-\u9fff]/.test(value))result.push(value);}
    ts.forEachChild(node,visit);
  };
  visit(file);return result;
}
function playerFiles(directory:string):string[]{return readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?playerFiles(join(directory,entry.name)):entry.name.endsWith('.tsx')?[join(directory,entry.name)]:[]);}
// These stores render notices directly into the terminal. Keep engine-only errors
// outside this list: they are not resident player copy and may describe diagnostics.
const playerNoticeFiles=[
  'src/store/useSaveStore.ts','src/store/useProgressStore.ts','src/store/useDossierStore.ts',
  'src/m6/modeSaves.ts','src/v3/intrigue/records.ts','src/v3/psychology/mindNotes.ts',
];

test('resident player copy contains no developer or implementation self-description',()=>{
  const files=[...playerFiles('src'),'src/v3/intrigue/rulebookData.ts',...playerNoticeFiles],violations:string[]=[];
  for(const path of files){for(const copy of publicFragments(readFileSync(path,'utf8'),path)){const hit=forbidden.find(pattern=>pattern.test(copy));if(hit)violations.push(`${relative('.',path)}: ${copy.trim().slice(0,160)} (${hit.source})`);}}
  assert.deepEqual(violations,[],`出戏文案重新进入清算终端：\n${violations.join('\n')}`);
});
test('copy audit ignores identifiers, comments and explicitly gated developer branches',()=>{
  const source=`// 外部AI 是实现注释，不渲染。
const npcPlugin='plugin';
function DeveloperOptions(){return <p>无头测试插件</p>;}
export default function Screen({debugUnlocked}:{debugUnlocked:boolean}){return <><p>你的席位仍在。</p>{debugUnlocked&&<p>本机计算与外部AI测试。</p>}{debugUnlocked?<p>插件测试</p>:<p>协议待命。</p>}</>;}`;
  assert.deepEqual(publicFragments(source),['你的席位仍在。','协议待命。']);
});
test('a developer condition cannot exempt its ordinary fallback or aria-labelled player copy',()=>{
  const source=`function Screen({developerMode}:{developerMode:boolean}){return <>{developerMode?<p>测试</p>:<p>无需登录</p>}<button aria-label="外部AI" >确认</button></>;}`;
  const copy=publicFragments(source);assert.ok(copy.some(text=>text.includes('无需登录')));assert.ok(copy.some(text=>text.includes('外部AI')));
});
test('menus retain playable entry points and cold debt-world prompts',()=>{
  const menu=readFileSync('src/v2/MainMenu.tsx','utf8'),practice=readFileSync('src/v2/PracticeRoom.tsx','utf8');
  for(const label of ['继续游戏','开始新赛季','读取存档','全游戏练习室','黑箱档案与图鉴','纯净锦标赛','无尽死斗','自定义擂台'])assert.ok(menu.includes(label),label);
  assert.match(menu,/每一次落笔，都有人记账/);assert.match(practice,/演练匹斯/);assert.ok(!practice.includes('测试匹斯'));
});
