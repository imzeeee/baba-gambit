import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import * as ts from 'typescript';
import postcss from 'postcss';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {rpgAdvanceIntent,rpgRevealCount,rpgTextCharacters,rpgTypingInterval} from '../src/coldroom/rpgDialogueState';
import RpgBanterDialogue from '../src/coldroom/RpgBanterDialogue';
import SecretCard,{SecretCardContents} from '../src/coldroom/SecretCard';
import ColdroomNpcCard from '../src/coldroom/ColdroomNpcCard';
import {COLDROOM_SECRETS,resolveColdroomSecret} from '../src/coldroom/coldroomSecrets';
import {INGREDIENT_BANTER} from '../src/story/ingredientBanter';
import {useSeasonStore} from '../src/store/useSeasonStore';
import {useSecretStore} from '../src/coldroom/secretStore';
import {useColdroomLibrary} from '../src/story/library';

test('all three dialogue speeds reveal incrementally and reduced motion shows the complete line immediately',()=>{
  const delays=['1x','2x','fast'].map(speed=>rpgTypingInterval(speed as '1x'|'2x'|'fast'));
  assert.ok(delays[0]>delays[1]&&delays[1]>delays[2]&&delays[2]>0);
  for(const speed of ['1x','2x','fast'] as const)assert.equal(rpgTypingInterval(speed,true),0);
});

test('clicking or pressing Space reveals an unfinished line before it can advance, including the final character',()=>{
  const length=rpgTextCharacters('还差最后一个字。').length;
  for(let revealed=0;revealed<length;revealed++)assert.equal(rpgAdvanceIntent(length,revealed),'reveal');
  assert.equal(rpgAdvanceIntent(length,length),'advance');
  assert.equal(rpgAdvanceIntent(length,length+20),'advance');
  assert.equal(rpgAdvanceIntent(0,0),'advance');
  const fullyRevealed=rpgRevealCount(length,2,length);
  assert.equal(fullyRevealed,length);assert.equal(rpgAdvanceIntent(length,fullyRevealed),'advance');
});

test('presentation ticks clamp to the line and never expose a broken emoji or overrun on repeated ticks',()=>{
  const characters=rpgTextCharacters('土豆🥔继续。');
  assert.deepEqual(characters,['土','豆','🥔','继','续','。']);
  let revealed=0;
  for(let tick=0;tick<50;tick++){
    revealed=rpgRevealCount(characters.length,revealed);
    assert.ok(revealed<=characters.length);
    if(revealed===3)assert.equal(characters.slice(0,revealed).join(''),'土豆🥔');
  }
  assert.equal(revealed,characters.length);
  assert.equal(rpgRevealCount(characters.length,NaN),1);
  assert.equal(rpgRevealCount(characters.length,4,-1),4);
});

test('RPG banter SSR cannot mark a line as shown, dismiss it, or change collection and season progress',()=>{
  const season=useSeasonStore.getState().season,library=useColdroomLibrary.getState().data,secrets=useSecretStore.getState().data;
  const unexpected=()=>assert.fail('A dialogue has not been shown without a browser portal');
  for(const banter of INGREDIENT_BANTER)for(const preview of [false,true]){
    assert.equal(renderToStaticMarkup(createElement(RpgBanterDialogue,{banter,preview,onDismiss:unexpected,onShown:unexpected})), '');
  }
  assert.strictEqual(useSeasonStore.getState().season,season);
  assert.strictEqual(useColdroomLibrary.getState().data,library);
  assert.strictEqual(useSecretStore.getState().data,secrets);
});

test('reader and RPG secret presentations preserve SSR discovery isolation at all twelve objects and every stage',()=>{
  const secrets=useSecretStore.getState().data,season=useSeasonStore.getState().season;
  for(const secret of COLDROOM_SECRETS)for(const stage of [0,1,2] as const)for(const presentation of ['reader','rpg'] as const){
    assert.equal(renderToStaticMarkup(createElement(SecretCard,{secretId:secret.id,context:{stage},presentation,onClose:()=>assert.fail('SSR cannot close or discover a secret')})), '');
  }
  assert.strictEqual(useSecretStore.getState().data,secrets);assert.strictEqual(useSeasonStore.getState().season,season);
});

test('NPC presentation renders without paying AP, entering negotiation or advancing rule RNG',()=>{
  const season=useSeasonStore.getState().season,target=season.players.find(player=>!player.isHuman);
  assert.ok(target);
  const before=JSON.stringify(season);
  for(const preview of [false,true])assert.equal(renderToStaticMarkup(createElement(ColdroomNpcCard,{targetId:target.id,preview,onClose:()=>assert.fail('SSR cannot initiate an NPC action')})), '');
  assert.equal(JSON.stringify(useSeasonStore.getState().season),before);
});

function readSource(name:string):ts.SourceFile {
  return ts.createSourceFile(name,readFileSync(new URL(`../src/coldroom/${name}`,import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
}
function visit(node:ts.Node,visitor:(node:ts.Node)=>void):void {visitor(node);ts.forEachChild(node,child=>visit(child,visitor));}
function getProps(source:ts.SourceFile,interfaceName:string):string[] {
  let props:string[]=[];
  visit(source,node=>{if(ts.isInterfaceDeclaration(node)&&node.name.text===interfaceName)props=node.members.flatMap(member=>member.name?[member.name.getText(source)]:[]);});
  return props;
}

test('public dialogue props retain optional presentation, speed, motion, previews and explicit progression callbacks',()=>{
  const frame=readSource('RpgDialogueFrame.tsx'),secret=readSource('SecretCard.tsx'),npc=readSource('ColdroomNpcCard.tsx');
  for(const name of ['text','textKey','portraits','aiSpeed','reducedMotion','preview','onClose','onAdvance','actions','details'])assert.ok(getProps(frame,'RpgDialogueFrameProps').includes(name),name);
  for(const name of ['presentation','aiSpeed','reducedMotion','preview','recordDiscovery','onClose'])assert.ok(getProps(secret,'SecretCardProps').includes(name),name);
  for(const name of ['targetId','round','preview','aiSpeed','reducedMotion','onClose'])assert.ok(getProps(npc,'ColdroomNpcCardProps').includes(name),name);
  let readerDefault=false;
  visit(secret,node=>{
    if(!ts.isFunctionDeclaration(node)||node.name?.text!=='SecretCard')return;
    const binding=node.parameters[0].name;
    if(ts.isObjectBindingPattern(binding))readerDefault=binding.elements.some(element=>element.name.getText(secret)==='presentation'&&element.initializer&&ts.isStringLiteral(element.initializer)&&element.initializer.text==='reader');
  });
  assert.ok(readerDefault,'Existing archive/debug callers retain the reader presentation without adding props');
});

test('the shared frame keeps Space and Enter progression, Escape dismissal and editable-control keyboard ownership',()=>{
  const source=readSource('RpgDialogueFrame.tsx');
  const values=new Set<string>();
  visit(source,node=>{if(ts.isStringLiteral(node))values.add(node.text);});
  for(const key of [' ','Space','Enter','Escape'])assert.ok(values.has(key),`Missing key ${JSON.stringify(key)}`);
  assert.ok([...values].some(value=>value.includes('button')&&value.includes('input')&&value.includes('select')&&value.includes('textarea')),'Formal controls must keep their own keyboard interactions');
  assert.match(source.text,/if\s*\(\s*!event\.repeat\s*\)\s*advance\.current\(\)/,'Holding a key must not skip both banter lines');
  assert.match(source.text,/event\.target\s*===\s*event\.currentTarget/,'Only an outside click closes the backdrop');
});

test('free conversation remains local while the complete formal negotiation and intel entry points survive the new frame',()=>{
  const source=readSource('ColdroomNpcCard.tsx'),buttons:ts.JsxElement[]=[];
  visit(source,node=>{if(ts.isJsxElement(node)&&node.openingElement.tagName.getText(source)==='button')buttons.push(node);});
  const buttonText=(button:ts.JsxElement)=>button.children.map(child=>ts.isJsxText(child)?child.text:'').join('').replace(/\s+/g,'');
  const free=buttons.find(button=>buttonText(button).includes('再聊两句'));
  assert.ok(free);assert.ok(buttonText(free).includes('免费'));
  const freeCalls:string[]=[];
  visit(free,node=>{if(ts.isCallExpression(node))freeCalls.push(node.expression.getText(source));});
  assert.ok(freeCalls.includes('setChat'));assert.ok(freeCalls.every(call=>!call.startsWith('store.')),'Free dialogue cannot dispatch a gameplay action');
  for(const label of ['正式交涉','情报筹码','打探意图','互不攻击','赠予匹斯','仔细旁听','付费打探','索要匹斯','散播所选流言','秘密策反','提出战术条件','接受反条件','加码／还价','终止谈判']){
    assert.ok(buttons.some(button=>buttonText(button).includes(label)),label);
  }
  for(const dispatch of ['roamRoomAct','roamListen','roamPoach','roamPropose','roamRespond','useIntel'])assert.ok(source.text.includes(`store.${dispatch}(`),dispatch);
  assert.match(source.text,/available\s*=\s*!preview\s*&&/,'Preview cannot enable formal actions');
  assert.match(source.text,/details\s*=\s*\{\s*!preview\s*&&/,'Preview cannot expose actionable formal/intel controls');
  assert.match(source.text,/pending\.attempts\s*>=\s*1/,'The original one-counteroffer guard survives');
  for(const resource of ['!human.pieces.length','!target.pieces.length','s.actionPoints>0'])assert.ok(source.text.includes(resource),resource);
});

test('the archive reader keeps the paper artwork and published text independently of the RPG portrait renderer',()=>{
  for(const stage of [0,1,2] as const){
    const context={stage,qualityId:'debt_broker' as const},secret=resolveColdroomSecret('egg_box_mirror',context)!;
    const html=renderToStaticMarkup(createElement(SecretCardContents,{secret,context}));
    assert.match(html,/class="coldroom-secret-body"/);assert.match(html,/class="coldroom-secret-mirror"/);
    assert.ok(html.includes(`data-potato-stage="${stage}"`));assert.match(html,/data-quality-mark="price"/);
    assert.match(html,/data-riso-art="portrait"/);assert.doesNotMatch(html,/pixel-portrait|rpg-dialogue/);
    assert.ok(html.includes(secret.body.split('\n')[0]));
  }
});

test('RPG dialogue clears the roam footer on desktop and mobile in either portal stylesheet loading order',()=>{
  const sheets=['rpgDialogue.css','pixel.css'].map(name=>postcss.parse(readFileSync(new URL(`../src/coldroom/${name}`,import.meta.url),'utf8')));
  for(const order of [sheets,[...sheets].reverse()])for(const width of [320,390,700,701,1280])for(const safeArea of [0,34]){
    let bottomPadding='';
    for(const sheet of order)sheet.walkRules(rule=>{
      if(!rule.selectors.includes('.rpg-dialogue-backdrop'))return;
      let applies=true;
      for(let parent:postcss.Document|typeof rule.parent=rule.parent;parent;parent=parent.parent){
        if(parent.type!=='atrule'||parent.name!=='media')continue;
        const maxWidth=/max-width\s*:\s*(\d+)px/.exec(parent.params);
        if(maxWidth&&width>Number(maxWidth[1]))applies=false;
      }
      if(!applies)return;
      rule.walkDecls(declaration=>{
        if(declaration.prop==='padding-bottom')bottomPadding=declaration.value;
        if(declaration.prop==='padding'){
          const sides=postcss.list.space(declaration.value);
          bottomPadding=sides.length>2?sides[2]:sides[0];
        }
      });
    });
    const expression=bottomPadding.replace(/env\(safe-area-inset-bottom(?:,\s*0px)?\)/g,`${safeArea}px`).replace(/^calc\((.*)\)$/,'$1');
    const terms=expression.split(/\s*\+\s*/);
    assert.ok(terms.every(term=>/^\d+(?:\.\d+)?px$/.test(term)),`Unresolved bottom clearance: ${bottomPadding}`);
    const clearance=terms.reduce((total,term)=>total+Number.parseFloat(term),0);
    assert.ok(clearance>=40+safeArea,`At ${width}px the ${clearance}px clearance must keep the 28px footer and its gap visible`);
    assert.ok(clearance<=60+safeArea,`At ${width}px the ${clearance}px clearance must leave room for the scene`);
  }
});
