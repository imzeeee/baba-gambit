import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import BattleDrawer from '../src/v31/BattleDrawer';
import {BATTLE_DRAWERS,drawerReducer,emptyDrawerState,readDrawerState} from '../src/v31/drawerState';

test('drawer opens one layer and switching replaces the previous layer',()=>{
  let state=emptyDrawerState();for(const kind of BATTLE_DRAWERS){state=drawerReducer(state,{type:'OPEN',kind});assert.deepEqual(state,{active:kind});}assert.deepEqual(drawerReducer(state,{type:'CLOSE'}),{active:null});
});
test('same drawer toggles closed while a different drawer replaces it',()=>{
  const opened=drawerReducer(emptyDrawerState(),{type:'TOGGLE',kind:'ledger'});assert.equal(opened.active,'ledger');assert.equal(drawerReducer(opened,{type:'TOGGLE',kind:'ledger'}).active,null);assert.equal(drawerReducer(opened,{type:'TOGGLE',kind:'records'}).active,'records');assert.equal(opened.active,'ledger');
});
test('repeated open and close do not create redundant state changes',()=>{
  const empty=emptyDrawerState();assert.equal(drawerReducer(empty,{type:'CLOSE'}),empty);const opened=drawerReducer(empty,{type:'OPEN',kind:'rules'});assert.equal(drawerReducer(opened,{type:'OPEN',kind:'rules'}),opened);
});
test('old, malformed and foreign drawer identifiers cannot create a hidden layer',()=>{
  assert.deepEqual(readDrawerState(undefined),{active:null});assert.deepEqual(readDrawerState({active:'secret'}),{active:null});assert.deepEqual(readDrawerState({active:'rules',cards:[8]}),{active:'rules'});const empty=emptyDrawerState();assert.equal(drawerReducer(empty,{type:'OPEN',kind:'secret'} as never),empty);
});
test('closed drawer renders no backdrop or duplicate game controls',()=>{
  assert.equal(renderToStaticMarkup(createElement(BattleDrawer,{open:false,title:'规则书',onClose:()=>undefined,children:createElement('button',null,'核心行动')})),'' );
});
test('open drawer has a named modal, focus anchor, close action and independent content container',()=>{
  const markup=renderToStaticMarkup(createElement(BattleDrawer,{open:true,title:'行为履历',kind:'ledger',onClose:()=>undefined,children:createElement('p',null,'已公开的出价记录')}));
  assert.ok(markup.includes('role="dialog"'));assert.ok(markup.includes('aria-modal="true"'));assert.ok(markup.includes('aria-labelledby='));assert.ok(markup.includes('data-drawer-kind="ledger"'));assert.ok(markup.includes('aria-label="关闭行为履历"'));assert.ok(markup.includes('battle-drawer-content'));assert.equal((markup.match(/已公开的出价记录/g)??[]).length,1);
});
