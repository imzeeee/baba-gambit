import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import DossierFolder from '../src/v32/DossierFolder';
import {createSeasonConfig} from '../src/v2/types';
const css=readFileSync('src/v49/visual.css','utf8'),source=readFileSync('src/v32/DossierFolder.tsx','utf8');
test('phone-only stage has a fixed 36dvh picture and a separate solid-ink menu',()=>{
 const mobile=css.slice(css.indexOf('/* Portrait phones'));
 assert.match(mobile,/@media\(max-width:767px\)/);assert.match(mobile,/--cover-stage-height:36dvh/);
 assert.match(mobile,/top:var\(--cover-stage-height\);bottom:42px/);assert.match(mobile,/transparent 85%,var\(--v49-ink\)/);
 assert.match(mobile,/object-position:100% 50%/);assert.match(mobile,/background:var\(--v49-ink\)/);
});
test('compact desktop specificity overrides legacy has-config rules without clipping scroll panels',()=>{
 assert.match(css,/@media\(min-width:1000px\) and \(max-height:800px\)/);
 assert.match(css,/body \.v49-origin-dossier\.v32-dossier-desk \.v32-dossier-account :is\(p,li\)\{font-size:12px;line-height:1\.5/);
 assert.match(css,/max-height:340px/);assert.match(css,/\.v32-dossier-sheet-body,\.v32-dossier-account,\.v32-specialty\)\{overflow:visible/);
});
test('photo clip is a pointer-transparent real node on the outside left edge',()=>{
 const photo=readFileSync('src/v49/OriginPortrait.tsx','utf8');assert.match(photo,/data-origin-clip/);
 assert.match(css,/\.v49-photo-clip\{position:absolute;left:-7px;top:-7px;right:auto/);assert.match(css,/pointer-events:none/);assert.match(css,/\.v49-origin-photo:after\{content:none/);
});
test('intake archive scrollers have thin dark ink rails on both CSS scrollbar APIs',()=>{
 assert.match(css,/scrollbar-width:thin;scrollbar-color:var\(--v49-surface\) var\(--v49-paper\)/);
 assert.match(css,/::-webkit-scrollbar\{width:5px;height:5px/);assert.match(css,/::-webkit-scrollbar-thumb\{background:var\(--v49-surface\)/);
});
for(const id of ['forensic_auditor','debt_broker','insolvency_risk'] as const)test(`${id} header and selection labels are bound to the selected saved ID`,()=>{
 const html=renderToStaticMarkup(createElement(DossierFolder,{selectedBackground:id,config:createSeasonConfig(),onStart:()=>{}}));
 assert.match(html,new RegExp(`class="v49-origin-photo coldroom-dossier-potato" data-origin-photo="${id}"`));
 assert.equal((html.match(/data-origin-clip="true"/g)??[]).length,4);assert.match(source,/<OriginPortrait key=\{selected\} backgroundId=\{selected\}/);
 assert.match(html,/v49-origin-label-full/);assert.match(html,/v49-origin-label-compact/);assert.match(html,/ · 已选<\/span>/);
});
test('sub-380 labels use one unbreakable short state without changing desktop names',()=>{
 assert.match(css,/@media\(max-width:379px\)/);assert.match(css,/\.v49-origin-label-full\{display:none/);assert.match(css,/\.v49-origin-label-compact\{display:inline;white-space:nowrap/);
 assert.match(source,/ · 已选定/);assert.match(source,/ · 已选/);
});
