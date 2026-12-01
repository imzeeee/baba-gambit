import test from 'node:test';
import assert from 'node:assert/strict';
import {debugEnabledFromSearch,registerVersionClick} from '../src/release/debug';
import {GLOBAL_VERSION_CLICK_WINDOW_MS,createGlobalDebugState,reduceGlobalDebug,debugEnabledFromUrl,isDebugHotkey} from '../src/release/globalDebug';

test('global debug accepts the exact query opt-in from relative and absolute addresses',()=>{
  for(const url of ['?debug=1','/?debug=1','/?sound=off&debug=1','https://imzeeee.github.io/baba-gambit/?debug=1'])assert.ok(debugEnabledFromUrl(url),url);
});
test('global debug accepts hash-router query parameters alongside ordinary query parameters',()=>{
  for(const url of ['#/?debug=1','/#/menu?debug=1','#debug=1','https://imzeeee.github.io/baba-gambit/?sound=off#/?debug=1','/?debug=0#/?debug=1'])assert.ok(debugEnabledFromUrl(url),url);
});
test('global debug rejects lookalike values, embedded links, case changes and conflicting duplicate parameters',()=>{
  for(const url of ['', '/', '?debug=0','?debug=true','?debug=01','?DEBUG=1','?debug=','?x=debug%3D1','?debug=0&debug=1','#/?debug=0&debug=1','#/?debug=true','/?next=%23%2F%3Fdebug%3D1','/debug=1','#/debug=1'])assert.equal(debugEnabledFromUrl(url),false,url);
});
test('legacy search-only parsing and fifteen-hundred millisecond gap callers retain their original contract',()=>{
  assert.equal(debugEnabledFromSearch('?debug=0&debug=1'),false);
  let state={count:0,lastClickAt:null as number|null,unlocked:false};
  for(let index=0;index<5;index++)state=registerVersionClick(state,index*1500);
  assert.equal(state.unlocked,true);
});
test('ordinary pages expose neither launcher access nor an open drawer and do not inherit prior sessions',()=>{
  const initial=createGlobalDebugState('/');assert.equal(initial.unlocked,false);assert.equal(initial.open,false);assert.equal(initial.source,null);
  assert.deepEqual(createGlobalDebugState('/'),initial);
});
test('a URL opt-in exposes the launcher immediately without forcing a modal over the first screen',()=>{
  const initial=createGlobalDebugState('/?debug=1');assert.equal(initial.unlocked,true);assert.equal(initial.open,false);assert.equal(initial.source,'url');assert.equal(initial.urlEnabled,true);
  assert.equal(reduceGlobalDebug(initial,{type:'OPEN'}).open,true);
});
test('five actual activations inside the complete three-second window immediately open the drawer',()=>{
  let state=createGlobalDebugState('/');
  for(const [index,now]of [0,650,1300,1950,GLOBAL_VERSION_CLICK_WINDOW_MS].entries()){
    state=reduceGlobalDebug(state,{type:'VERSION_CLICK',now});assert.equal(state.unlocked,index===4);assert.equal(state.open,index===4);
  }
  assert.equal(state.source,'version');assert.equal(state.clicks.length,5);
});
test('five slow clicks cannot combine across more than three seconds even when every individual gap is short',()=>{
  let state=createGlobalDebugState('/');for(const now of [0,1000,2000,3000,4000])state=reduceGlobalDebug(state,{type:'VERSION_CLICK',now});
  assert.equal(state.unlocked,false);assert.equal(state.open,false);assert.equal(state.clicks.length,4);
  state=reduceGlobalDebug(state,{type:'VERSION_CLICK',now:4300});assert.equal(state.unlocked,false);
  state=reduceGlobalDebug(state,{type:'VERSION_CLICK',now:4500});assert.equal(state.open,true);
});
test('invalid clocks are ignored and reversed clocks begin a new version sequence',()=>{
  let state=reduceGlobalDebug(createGlobalDebugState('/'),{type:'VERSION_CLICK',now:100});
  for(const now of [NaN,Infinity,-1])assert.equal(reduceGlobalDebug(state,{type:'VERSION_CLICK',now}),state);
  state=reduceGlobalDebug(state,{type:'VERSION_CLICK',now:50});assert.deepEqual(state.clicks,[50]);assert.equal(state.unlocked,false);
});
test('the exact desktop chord matches either shifted casing or its physical key code',()=>{
  for(const event of [{key:'D',altKey:true,shiftKey:true},{key:'d',altKey:true,shiftKey:true},{key:'Dead',code:'KeyD',altKey:true,shiftKey:true}])assert.ok(isDebugHotkey(event));
});
test('ordinary shortcuts, repeats, extra modifiers and typing never trigger the debug hotkey',()=>{
  const chord={key:'D',altKey:true,shiftKey:true};
  for(const event of [{...chord,key:'F'},{...chord,altKey:false},{...chord,shiftKey:false},{...chord,ctrlKey:true},{...chord,metaKey:true},{...chord,repeat:true},{key:'d',altKey:false,shiftKey:false}])assert.equal(isDebugHotkey(event),false);
});
test('the hotkey opens from every locked state and then switches the drawer while keeping the launcher available',()=>{
  const opened=reduceGlobalDebug(createGlobalDebugState('/'),{type:'HOTKEY'});assert.equal(opened.unlocked,true);assert.equal(opened.open,true);assert.equal(opened.source,'hotkey');
  const closed=reduceGlobalDebug(opened,{type:'HOTKEY'});assert.equal(closed.unlocked,true);assert.equal(closed.open,false);assert.equal(reduceGlobalDebug(closed,{type:'HOTKEY'}).open,true);
});
test('closing the drawer preserves access but hiding debug removes access and click history',()=>{
  const opened=reduceGlobalDebug(createGlobalDebugState('/?debug=1'),{type:'OPEN'}),closed=reduceGlobalDebug(opened,{type:'CLOSE'});
  assert.equal(closed.unlocked,true);assert.equal(closed.open,false);
  const hidden=reduceGlobalDebug(closed,{type:'HIDE'});assert.equal(hidden.unlocked,false);assert.equal(hidden.open,false);assert.equal(hidden.urlEnabled,false);assert.deepEqual(hidden.clicks,[]);
  assert.equal(reduceGlobalDebug(hidden,{type:'URL',url:'/?debug=1'}),hidden,'Duplicate URL events must not undo an explicit hide.');
  assert.equal(reduceGlobalDebug(hidden,{type:'OPEN'}),hidden,'A hidden launcher cannot open a locked drawer.');
});
test('a genuinely changed opt-in URL restores the launcher after hiding and ordinary navigation does not close a manual session',()=>{
  let state=reduceGlobalDebug(createGlobalDebugState('/?debug=1'),{type:'HIDE'});
  state=reduceGlobalDebug(state,{type:'URL',url:'/#/?debug=1'});assert.equal(state.unlocked,true);assert.equal(state.urlEnabled,true);assert.equal(state.source,'url');
  state=reduceGlobalDebug(state,{type:'HOTKEY'});state=reduceGlobalDebug(state,{type:'URL',url:'/'});assert.equal(state.open,true);assert.equal(state.unlocked,true);assert.equal(state.urlEnabled,false);
});
test('hidden access can be re-enabled by a fresh five-click sequence with no persistence or game-state side effects',()=>{
  let state=reduceGlobalDebug(createGlobalDebugState('/?debug=1'),{type:'HIDE'});
  for(const now of [100,200,300,400,500])state=reduceGlobalDebug(state,{type:'VERSION_CLICK',now});
  assert.equal(state.open,true);assert.equal(state.unlocked,true);assert.equal(state.source,'version');
  const allowed=['unlocked','open','clicks','urlEnabled','url','source'];assert.deepEqual(Object.keys(state).sort(),allowed.sort());
});
