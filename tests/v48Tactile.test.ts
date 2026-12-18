import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {settlementTimeline,settlementPhaseAt,stampReducer,tableKeyboardAction,isTableConfirmLabel,isTableStakeLabel,isTableAuxiliaryLabel} from '../src/v48/tactileState';
import {collectTableActions,isTableActionAvailable,isTableAuxiliaryAction,tableActionLabel} from '../src/v48/tactileDom';
const standard={reducedMotion:false,systemReducedMotion:false,speed:'1x' as const};

test('four presentation beats are ordered, short and never introduce a rules delay',()=>{
 assert.deepEqual(settlementTimeline(standard),[{phase:'reveal',at:0},{phase:'transfer',at:90},{phase:'stamp',at:230},{phase:'ready',at:360}]);
 assert.deepEqual([0,89,90,229,230,359,360,10_000].map(time=>settlementPhaseAt(time,standard)),['reveal','reveal','transfer','transfer','stamp','stamp','ready','ready']);
 assert.equal(settlementPhaseAt(Number.NaN,standard),'reveal');assert.equal(settlementPhaseAt(-10,standard),'reveal');
});
test('2x cosmetic timeline scales exactly and fast immediately returns ready',()=>{
 assert.deepEqual(settlementTimeline({...standard,speed:'2x'}).map(step=>step.at),[0,41,104,162]);
 assert.deepEqual(settlementTimeline({...standard,speed:'fast'}),[{phase:'ready',at:0}]);
});
for(const flag of ['reducedMotion','systemReducedMotion'] as const)test(`${flag} degrades to immediate, static settlement`,()=>{
 assert.deepEqual(settlementTimeline({...standard,[flag]:true}),[{phase:'ready',at:0}]);
});
test('stamp release follows press and stale timer cannot erase a newer confirmation',()=>{
 const a=stampReducer({phase:'idle',serial:0},{type:'PRESS'}),b=stampReducer(a,{type:'RELEASE',reducedMotion:false}),c=stampReducer(b,{type:'PRESS'});
 assert.equal(a.phase,'pressed');assert.equal(b.phase,'inked');assert.equal(stampReducer(c,{type:'CLEAR',serial:b.serial}),c);assert.equal(stampReducer(c,{type:'CANCEL'}).phase,'idle');
});
test('reduced-motion stamp has a silent border state instead of kinetic ink',()=>{
 const state=stampReducer({phase:'pressed',serial:2},{type:'RELEASE',reducedMotion:true});assert.equal(state.phase,'border');assert.equal(stampReducer(state,{type:'CLEAR',serial:state.serial}).phase,'idle');
});
const keyboard={key:'1',optionCount:9,hasConfirm:true};
for(let key=1;key<=9;key++)test(`key ${key} selects legal available option ${key}`,()=>assert.deepEqual(tableKeyboardAction({...keyboard,key:String(key)}),{kind:'option',index:key-1}));
for(const property of ['editable','modal','modifier','repeat'] as const)test(`${property} prevents keyboard hijacking`,()=>{
 for(const key of ['1','9',' ','Enter','Escape','Tab'])assert.equal(tableKeyboardAction({...keyboard,[property]:true,key}),null);
});
test('Space and Enter confirm only from non-interactive table background',()=>{
 for(const key of [' ','Enter']){assert.deepEqual(tableKeyboardAction({...keyboard,key}),{kind:'confirm'});assert.equal(tableKeyboardAction({...keyboard,key,nativeInteractive:true}),null);assert.equal(tableKeyboardAction({...keyboard,key,hasConfirm:false}),null);}
});
test('digits outside current legal hand have no fallback click',()=>{
 assert.equal(tableKeyboardAction({...keyboard,key:'8',optionCount:7}),null);for(const key of ['0','a','F1'])assert.equal(tableKeyboardAction({...keyboard,key}),null);
});
test('Tab reaches hints while native tab order and Escape modal ownership remain separate',()=>{
 assert.deepEqual(tableKeyboardAction({...keyboard,key:'Tab'}),{kind:'tips'});assert.equal(tableKeyboardAction({...keyboard,key:'Tab',nativeInteractive:true}),null);assert.deepEqual(tableKeyboardAction({...keyboard,key:'Escape'}),{kind:'close'});assert.equal(tableKeyboardAction({...keyboard,key:'Escape',modal:true}),null);
});
for(const label of ['确认出牌','封存 20 秒','跟注 5','加注施压','进入下一轮','锁定准星','提交算式','公开表态，进入暗拍','开始本轮秘密决策','取走 × · 公开入手'])test(`real primary action has stamp semantics: ${label}`,()=>assert.equal(isTableConfirmLabel(label),true));
for(const label of ['烧1匹斯 · 透视','重置算式','返回冷库','按住蓄力','洞察','试探','本局规则书','切换模式'])test(`utility is never default confirmation: ${label}`,()=>{assert.equal(isTableConfirmLabel(label),false);assert.equal(isTableAuxiliaryLabel(label),true);});
test('only public stake controls generate a wager transfer',()=>{
 for(const label of ['下注5','跟注10','加注施压','竞价20','锁定暗标，等待揭晓','封标 · 选币入袋'])assert.equal(isTableStakeLabel(label),true);for(const label of ['烧1匹斯 · 看牌','检查暗牌','规则书','确认出牌','出价 20'])assert.equal(isTableStakeLabel(label),false);
});

test('DOM adapter excludes disabled/offscreen actions, prioritizes legal hand and chooses actual confirm',()=>{
 const priorWindow=globalThis.window,priorStyle=globalThis.getComputedStyle;
 Object.assign(globalThis,{window:{innerWidth:1280,innerHeight:720},getComputedStyle:()=>({display:'block',visibility:'visible',pointerEvents:'auto'})});
 try{
  const element=(label:string,attrs:Record<string,string>={},className='')=>({isConnected:true,className,textContent:label,getAttribute:(key:string)=>attrs[key]??null,hasAttribute:(key:string)=>key in attrs,closest:()=>null,matches:(selector:string)=>selector.includes('[aria-pressed]')&&'aria-pressed' in attrs,getBoundingClientRect:()=>({left:50,top:50,right:130,bottom:90,width:80,height:40})}) as unknown as Element;
  const burn=element('烧1匹斯 · 透视'),disabled=element('2',{'disabled':''}),a=element('0',{'aria-pressed':'false'},'card'),b=element('8',{'aria-pressed':'false'},'card'),submit=element('确认出牌',{},'primary');
  const actions=collectTableActions({querySelectorAll:()=>[burn,disabled,a,b,submit]} as unknown as HTMLElement);
  assert.deepEqual(actions.options,[a,b]);assert.equal(actions.confirm,submit);assert.equal(isTableActionAvailable(disabled),false);assert.equal(tableActionLabel(a),'0');
 }finally{Object.assign(globalThis,{window:priorWindow,getComputedStyle:priorStyle});}
});
test('all 60 runtime plugins share one tactile layer rather than changing engines',()=>{
 const frame=readFileSync('src/v31/BattleFrame.tsx','utf8'),host=readFileSync('src/v3/psychology/PsychMatchHost.tsx','utf8'),view=readFileSync('src/v48/TableTactile.tsx','utf8');
 assert.match(frame,/<TableTactile /);assert.match(frame,/data-keyboard-scope="table"/);assert.match(host,/<BattleFrame /);
 assert.doesNotMatch(view,/Math\.random\(|createTrackedRng|useSeasonStore|\.state\.players|\.hidden/);assert.match(view,/createPortal/);assert.match(view,/event\.stopImmediatePropagation/);assert.match(view,/pointercancel/);assert.match(view,/pending\.current\.forEach\(clearTimeout\)/);assert.match(view,/qaTactile/);
});
test('SFX and CSS support ceramic chips, stamps and both reduced-motion sources',()=>{
 const sfx=readFileSync('src/utils/sfx.ts','utf8'),css=readFileSync('src/v48/tactile.css','utf8'),view=readFileSync('src/v48/TableTactile.tsx','utf8');
 assert.match(sfx,/case 'ceramicChip'/);assert.match(sfx,/case 'tableStamp'/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/pointer-events:none/);assert.match(view,/if\(kind==='stamp'\)playSfx/);assert.match(view,/kind='border'/);
});

/** Browser-shaped visible controls use the exact shipped labels, not simplified mock vocabulary. */
function actualControls<T>(run:(element:(label:string,options?:{attrs?:Record<string,string>;className?:string;group?:object;choiceGroup?:object;parentTooltip?:string})=>Element,stage:(nodes:Element[])=>HTMLElement)=>T):T{
 const priorWindow=globalThis.window,priorStyle=globalThis.getComputedStyle;
 Object.assign(globalThis,{window:{innerWidth:1280,innerHeight:720},getComputedStyle:()=>({display:'block',visibility:'visible',pointerEvents:'auto'})});
 try{return run((label,options={})=>{const attrs=options.attrs??{};return {isConnected:true,className:options.className??'',textContent:label,getAttribute:(key:string)=>attrs[key]??null,hasAttribute:(key:string)=>key in attrs,closest:(selector:string)=>selector==='[data-game-tooltip]'&&options.parentTooltip?{getAttribute:()=>options.parentTooltip}:selector.startsWith('[class*="-locks"]')?options.group??null:selector.startsWith('[class*="-hand"]')?options.choiceGroup??null:null,matches:(selector:string)=>selector.includes('[aria-pressed]')&&'aria-pressed' in attrs,getBoundingClientRect:()=>({left:50,top:50,right:150,bottom:90,width:100,height:40})} as unknown as Element;},nodes=>({querySelectorAll:()=>nodes}) as unknown as HTMLElement);}finally{Object.assign(globalThis,{window:priorWindow,getComputedStyle:priorStyle});}
}
test('actual blind-auction spaced currency label cannot occupy numeric shortcut or default confirm',()=>actualControls((element,stage)=>{
 const literal='烧 1 匹斯 · +10 筹码';assert.ok(readFileSync('src/minigames/blindAuction/View.tsx','utf8').includes(literal));
 const zero=element('出价 0'),middle=element('出价 20'),seal=element('锁定暗标，等待揭晓',{className:'button primary'}),burn=element(`${literal}（0/2）`,{className:'button burn-button'});
 const actions=collectTableActions(stage([zero,middle,seal,burn]));assert.deepEqual(actions.options,[zero,middle]);assert.equal(actions.confirm,seal);assert.equal(isTableAuxiliaryAction(burn),true);
 for(const label of ['烧1匹斯','烧 1 匹斯','烧　１　匹斯','消耗匹斯换筹码'])assert.equal(isTableAuxiliaryLabel(label),true);
}));
test('actual negative-auction paid check inherits peek classification from GameTooltip parent',()=>actualControls((element,stage)=>{
 assert.ok(readFileSync('src/minigames/negativeAuction/View.tsx','utf8').includes('tooltip="negativeAuction.peek"'));
 const check=element('核验 -14',{parentTooltip:'negativeAuction.peek'}),take=element('收下 -13 与 4 筹码',{className:'negative-primary'});
 assert.equal(isTableAuxiliaryAction(check),true);assert.deepEqual(collectTableActions(stage([check,take])),{options:[take],confirm:take});
}));
test('actual unique-minimum two secret locks both receive numeric choices',()=>actualControls((element,stage)=>{
 assert.ok(readFileSync('src/minigames/uniqueMinimum/View.tsx','utf8').includes('秘密锁定 {n}'));
 const group={},a=element('秘密锁定 2',{className:'button primary',group,choiceGroup:group}),b=element('秘密锁定 7',{className:'button primary',group,choiceGroup:group});
 const actions=collectTableActions(stage([a,b]));assert.deepEqual(actions.options,[a,b]);assert.equal(actions.confirm,a);
}));
test('actual Indian-poker call and raise remain numeric alternatives despite both confirming actions',()=>actualControls((element,stage)=>{
 const group={},call=element('跟注 4',{className:'button primary',group}),fold=element('弃牌',{group}),raise=element('加注并施压');
 const actions=collectTableActions(stage([call,fold,raise]));assert.deepEqual(actions.options,[call,fold,raise]);assert.equal(actions.confirm,call);
}));
test('actual Dotty tower toggle cannot hide its legal number axis or replace submit',()=>actualControls((element,stage)=>{
 const source=readFileSync('src/minigames/dotty/View.tsx','utf8');assert.ok(source.includes('封袋 · 开始猜数'));assert.ok(source.includes('从{tower?'));
 const group={},tower=element('切换塔顶 · 每局1次',{attrs:{'aria-pressed':'false','data-testid':'dt-tower'}}),numbers=[6,7,8].map(n=>element(`${n}室内`,{choiceGroup:group})),submit=element('从室内报 8');
 const actions=collectTableActions(stage([tower,...numbers,submit]));assert.deepEqual(actions.options,numbers);assert.equal(actions.confirm,submit);
 assert.equal(collectTableActions(stage([element('封袋 · 开始猜数')])).confirm?.textContent,'封袋 · 开始猜数');
}));
test('actual handkerchief precise check is confirmable and held clock control stays native',()=>actualControls((element,stage)=>{
 const precise=element('锁定 30 秒检查',{className:'hdk-primary',attrs:{'data-testid':'hdk-submit'}}),hold=element('按住计时 · 松手丢下',{className:'hdk-primary',attrs:{'data-testid':'hdk-realtime'}});
 assert.equal(isTableConfirmLabel(tableActionLabel(precise)),true);assert.deepEqual(collectTableActions(stage([hold,precise])),{options:[],confirm:precise});
 const immediate=element('立即检查',{className:'hdk-primary',attrs:{'data-testid':'hdk-realtime'}});assert.equal(collectTableActions(stage([immediate])).confirm,immediate);
}));
test('actual Choice-poker exchange and auction entry have confirms, high-low remains an explicit choice',()=>actualControls((element,stage)=>{
 for(const label of ['换选中的2张','进入资本竞价']){const node=element(label);assert.equal(collectTableActions(stage([node])).confirm,node);}
 const high=element('High 强牌胜'),low=element('Low 弱牌胜'),actions=collectTableActions(stage([high,low]));assert.deepEqual(actions.options,[high,low]);assert.equal(actions.confirm,null);
}));
for(const label of ['封标 · 同步开三点','封标 · 选币入袋','零币弃标','点亮第 4 格','在3槽布一子 · 待布5','抓2槽 · 整堆播撒','带入八张','递交所选牌','封定搭档条件','扣扳机'])test(`real unstyled core control supports confirmation: ${label}`,()=>actualControls((element,stage)=>{
 const action=element(label);assert.equal(collectTableActions(stage([action])).confirm,action);assert.equal(isTableConfirmLabel(label),true);
}));
test('actual nine-grid legal cells never become an implicit first-empty-square confirmation',()=>actualControls((element,stage)=>{
 assert.ok(readFileSync('src/minigames/nineGridFlip/View.tsx','utf8').includes('落子到第${index+1}格'));
 const cell=element('＋',{attrs:{'aria-label':'落子到第1格'},className:'m5-flip-cell empty'}),other=element('＋',{attrs:{'aria-label':'落子到第2格'},className:'m5-flip-cell empty'}),hand=element('上下左右',{attrs:{'aria-pressed':'false','aria-label':'选择第1张翻色牌'},className:'m5-flip-hand-card'}),actions=collectTableActions(stage([cell,other,hand]));
 assert.equal(actions.confirm,null);assert.deepEqual(actions.options,[hand,cell,other]);
}));
test('explicit submit metadata supports an unusual control label without selecting a private utility',()=>actualControls((element,stage)=>{
 const utility=element('确认',{attrs:{'data-testid':'private-peek'},parentTooltip:'someGame.peek'}),submit=element('带齐本袋',{attrs:{'data-testid':'table-submit'}});
 assert.deepEqual(collectTableActions(stage([utility,submit])),{options:[],confirm:submit});
}));
test('actual HIT/STAY and pull/skip instant alternatives are both numbered without requiring action-group wrappers',()=>actualControls((element,stage)=>{
 const hit=element('HIT · 再要一张'),stay=element('STAY · 停牌'),draw=collectTableActions(stage([hit,stay]));assert.equal(draw.confirm,hit);assert.deepEqual(draw.options,[hit,stay]);
 const pull=element('扣扳机',{attrs:{'data-testid':'r24-pull'}}),skip=element('付4跳过'),roulette=collectTableActions(stage([pull,skip]));assert.equal(roulette.confirm,pull);assert.deepEqual(roulette.options,[pull,skip]);
}));

function node(label:string,parent?:string):Element{
 return {textContent:label,className:'',getAttribute:()=>null,closest:(selector:string)=>parent&&selector.split(',').includes(parent)?{}:null} as unknown as Element;
}
test('auction history and chart readouts cannot consume the nine action shortcuts',()=>{
 for(const parent of ['.v3-main-panel','.sv3-dashboard','.v3-candidate-notes','.v3-lot-strip','.v3-chart-pair','.v3-dot-legend','.sv3-round-selector','.sv3-contact-node','.sv3-contact-cards']){
  assert.equal(isTableAuxiliaryAction(node('R1',parent)),true,parent);
 }
});
test('actual bids and legal hand choices remain eligible outside read-only dashboards',()=>{
 assert.equal(isTableAuxiliaryAction(node('出价 0')),false);
 assert.equal(isTableAuxiliaryAction(node('秘密锁定 2')),false);
 assert.equal(isTableAuxiliaryAction(node('烧 1 匹斯 · +10 筹码')),true);
});
