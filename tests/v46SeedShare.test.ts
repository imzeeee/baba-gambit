import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import SeedShare from '../src/season/SeedShare';
import {copySeedShareText} from '../src/season/seedClipboard';
import {encodeSeedCode} from '../src/season/seedCode';
import {createSeasonConfig} from '../src/v2/types';

test('v4.6 share controls show a selectable canonical code, both copy actions and polite feedback',()=>{
  const config=createSeasonConfig({rngSeed:0xffffffff,chefModifiers:['overexposed','iron_stakes']}),code=encodeSeedCode({...config,backgroundId:'debt_broker'});
  const html=renderToStaticMarkup(createElement(SeedShare,{config,backgroundId:'debt_broker'}));
  assert.match(html,new RegExp(code));assert.match(html,/aria-label="冷库种子分享"/);assert.match(html,/复制种子码/);assert.match(html,/复制挑战链接/);assert.match(html,/role="status" aria-live="polite"/);
  assert.match(html,/<code[^>]*tabindex="0"/i);assert.equal((html.match(/type="button"/g)??[]).length,2);
  assert.match(renderToStaticMarkup(createElement(SeedShare,{code:code.toLowerCase()})),new RegExp(code));
  for(const props of [{},{code:'invalid'},{config:{...config,rngSeed:-1}}])assert.equal(renderToStaticMarkup(createElement(SeedShare,props)),'');
});

test('v4.6 clipboard API reports only confirmed writes as success',async()=>{
  const writes:string[]=[];assert.equal(await copySeedShareText('test-code',{clipboard:{async writeText(value){writes.push(value);}}}),true);assert.deepEqual(writes,['test-code']);
  assert.equal(await copySeedShareText('private-code',{clipboard:{async writeText(){throw Error('denied');}}}),false);
  assert.equal(await copySeedShareText('code',{}),false);
  assert.equal(await copySeedShareText('code',{get clipboard():Pick<Clipboard,'writeText'>{throw Error('restricted');}}),false);
});

function fallback(result:boolean,throws=false){
  const calls:string[]=[],ranges=[{cloneRange(){return this;}}],selection={rangeCount:1,getRangeAt:(index:number)=>ranges[index],removeAllRanges:()=>{calls.push('clear-selection');},addRange:()=>{calls.push('restore-selection');}};
  const input={value:'',readOnly:false,style:{cssText:''},setAttribute:()=>{},focus:()=>{calls.push('focus-copy');},select:()=>{calls.push('select');},remove:()=>{calls.push('remove');}};
  const document={body:{appendChild:()=>{calls.push('append');}},activeElement:{focus:()=>{calls.push('restore-focus');}},getSelection:()=>selection,createElement:()=>input,execCommand:(command:string)=>{calls.push(command);if(throws)throw Error('denied');return result;}} as unknown as Document;
  return {document,calls,input};
}
test('v4.6 legacy copy fallback cleans up and restores focus/selection on success, rejection and exception',async()=>{
  for(const [result,throws] of [[true,false],[false,false],[false,true]]){
    const fixture=fallback(result!,throws!);assert.equal(await copySeedShareText('BABA-copy',{document:fixture.document}),result&&!throws);
    assert.equal(fixture.input.value,'BABA-copy');assert.equal(fixture.input.readOnly,true);
    assert.deepEqual(fixture.calls,['append','focus-copy','select','copy','remove','restore-focus','clear-selection','restore-selection']);
  }
});
test('v4.6 compact share CSS permits wrapping and manual copying without fixed-width overflow',()=>{
  const css=readFileSync('src/season/seedShare.css','utf8'),view=readFileSync('src/season/SeedShare.tsx','utf8');
  assert.match(css,/flex-wrap:wrap/);assert.match(css,/overflow-wrap:anywhere/);assert.match(css,/user-select:all/);
  assert.match(view,/复制失败，请选择种子码手动复制/);assert.match(view,/已复制种子码/);assert.match(view,/已复制挑战链接/);
  assert.doesNotMatch(view,/localStorage|sessionStorage|saveRun|startSeason/);
});
