import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {INTRO_PANELS,ENDING_COPY} from '../src/v3/presentation/visualData';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import PrologueBook from '../src/v32/PrologueBook';
import DossierFolder from '../src/v32/DossierFolder';
import EndingBook from '../src/v32/EndingBook';

const rejected=[/这张纸[，,]\s*能换回什么/,/别人的签名[，,]\s*成了我的债/,/那扇门后[，,]\s*还有人等我开工/,/快进至末(?:格|句)/,/屏幕没有替我写下下一步/,/门外的脚步声[，,]\s*终于属于我/,/没人再替我数剩下的秒数/,/主持协议第一次无法为你的选择命名/,/你不再是它的下一份样本/];
function files(path:string):string[]{return readdirSync(path,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(path,e.name)):/\.(?:ts|tsx)$/.test(e.name)?[join(path,e.name)]:[]);}
// v3.1 standalone rendering APIs are retained for old callers and tests. The
// real application routes every current intro/ending through the v3.2 book.
const compatibility=(path:string)=>/[/\\]Legacy[^/\\]*\.(?:ts|tsx)$/.test(path)||path.endsWith('comicState.ts');

test('current intro, ending and resident screens reject the retired plaintive copy and mechanical controls',()=>{
  const targets=files('src').filter(path=>!compatibility(path)),violations:string[]=[];
  for(const path of targets){const source=readFileSync(path,'utf8');for(const phrase of rejected)if(phrase.test(source))violations.push(`${path}: ${phrase.source}`);}
  assert.deepEqual(violations,[]);
});
test('shared presentation captions stay tied to the audit, 2400000 guarantee and missing partner',()=>{
  const captions=JSON.stringify({INTRO_PANELS,ENDING_COPY});
  for(const phrase of rejected)assert.equal(phrase.test(captions),false);
  assert.match(captions,/四笔坏账/);assert.match(captions,/NO\.07/);assert.match(captions,/两百四十万/);assert.match(captions,/老周/);assert.match(captions,/底账/);
});
test('the retired sentimental lines are absent even from standalone compatibility modules',()=>{
  const examples=rejected.slice(0,3),violations:string[]=[];
  for(const path of files('src'))for(const phrase of examples)if(phrase.test(readFileSync(path,'utf8')))violations.push(`${path}: ${phrase.source}`);
  assert.deepEqual(violations,[]);
});
test('literal-copy guard covers full wording and avoids accidental substring exemptions',()=>{
  for(const text of ['这张纸，能换回什么？','别人的签名，成了我的债。','那扇门后，还有人等我开工。','快进至末格','快进至末句'])assert.ok(rejected.some(pattern=>pattern.test(text)),text);
  for(const text of ['审计权限已吊销','账户尾号4912已司法冻结','240万连带担保已核销','先赢出去，再核对老周的记录'])assert.equal(rejected.some(pattern=>pattern.test(text)),false,text);
});
test('modern dossier, all eight revealed panels and both epilogues never render the retired screens or wording',()=>{
  const markup=[renderToStaticMarkup(createElement(DossierFolder,{onStart:()=>{}})),
    renderToStaticMarkup(createElement(PrologueBook,{eventId:'copy',progress:{version:1,stage:'quote',panel:0},onComplete:()=>{}}))];
  for(let panel=0;panel<8;panel++)markup.push(renderToStaticMarkup(createElement(PrologueBook,{eventId:'copy',progress:{version:1,stage:'comic',panel},onComplete:()=>{}})));
  for(const kind of ['NORMAL','TRUE'] as const)for(let page=0;page<3;page++)markup.push(renderToStaticMarkup(createElement(EndingBook,{kind,story:{version:1,introStep:7,motivation:'surgery',signed:true,endings:{[kind]:page}}})));
  for(const html of markup){for(const phrase of rejected)assert.equal(phrase.test(html),false,phrase.source);assert.ok(!html.includes('manual-fingerprint'));assert.ok(!html.includes('manual-debt-choices'));}
  assert.ok(markup[0]!.includes('黄皮土豆'));assert.ok(markup[0]!.includes('NO.09'));assert.ok(markup.slice(2).join('').includes('老周'));
});
