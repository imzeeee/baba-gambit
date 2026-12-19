import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import DossierFolder from '../src/v32/DossierFolder';
import {createSeasonConfig} from '../src/v2/types';
import {resolvePublicArtPath,TITLE_PIXEL_PATHS,ORIGIN_PIXEL_PATHS} from '../src/v48/artAssets';
import {BACKGROUNDS} from '../src/v32/backgrounds';
import {contrastRatio} from '../src/theme/palette';
const css=readFileSync('src/v49/visual.css','utf8');
test('cover takes precedence over the former title without speculative missing requests',()=>{
 assert.equal(resolvePublicArtPath(TITLE_PIXEL_PATHS,['art/cover.jpeg','art/title/title_bg.jpeg'],'/baba-gambit/'),'/baba-gambit/art/cover.jpeg');
 assert.equal(resolvePublicArtPath(TITLE_PIXEL_PATHS,['art/cover.jpg','art/cover.jpeg'],'./'),'./art/cover.jpg');
 assert.equal(resolvePublicArtPath(TITLE_PIXEL_PATHS,[]),undefined);
});
for(const [id,paths]of Object.entries(ORIGIN_PIXEL_PATHS))test(`${id} keeps its saved passive identity and receives the matching ID photograph`,()=>{
 assert.ok(BACKGROUNDS.find(b=>b.id===id));assert.ok(existsSync('public/'+paths[1]));
 assert.equal(resolvePublicArtPath(paths,[paths[1]],'/baba-gambit/'),'/baba-gambit/'+paths[1]);
 assert.equal(resolvePublicArtPath(paths,[]),undefined);
 const html=renderToStaticMarkup(createElement(DossierFolder,{selectedBackground:id as keyof typeof ORIGIN_PIXEL_PATHS,config:createSeasonConfig(),onStart:()=>{}}));
 assert.match(html,new RegExp(`data-dossier-selected="${id}"`));assert.equal((html.match(/data-origin-photo=/g)??[]).length,4);assert.doesNotMatch(html,/<select/);
 assert.match(html,/role="group" aria-label="赛制"/);assert.match(html,/role="group" aria-label="难度"/);
 assert.match(html,/type="checkbox"/);assert.match(html,/冷库种子码/);assert.match(html,/v32-case-memo/);assert.match(html,/v32-dossier-footer/);
});
test('four print inks and a local display face replace soft round UI without changing body readability',()=>{
 for(const color of ['#161210','#221B17','#EBE0CA','#D99B38','#C94A38'])assert.ok(css.includes(color));
 assert.match(css,/@font-face/);assert.match(css,/coldroom-display\.woff2/);assert.doesNotMatch(css,/https?:|backdrop-filter/);
 assert.match(css,/border-radius:1px!important/);assert.match(css,/prefers-reduced-motion/);assert.match(css,/appearance:none/);
 for(const bg of ['#161210','#221B17'])for(const fg of ['#EBE0CA','#D99B38'])assert.ok(contrastRatio(fg,bg)>4.5);
 assert.ok(contrastRatio('#221B17','#EBE0CA')>10);
});
test('local font is real WOFF2, renamed after subsetting, with redistributable upstream notices',()=>{
 const font=readFileSync('public/fonts/coldroom-display.woff2');assert.equal(font.subarray(0,4).toString(),'wOF2');assert.ok(font.length<500_000);
 const notice=JSON.parse(readFileSync('public/fonts/NOTICE.json','utf8'));assert.equal(notice.family,'Coldroom Display');assert.equal(notice.license,'OFL-1.1');
 assert.ok(readFileSync('public/fonts/licenses/OFL.txt','utf8').includes('OPEN FONT LICENSE'));
});
test('folder footer and receipt note occupy separate layout rows and phone layout flows naturally',()=>{
 assert.match(css,/grid-template-rows:auto auto auto minmax\(0,1fr\) auto/);
 assert.match(css,/\.v32-case-memo\{position:static/);assert.match(css,/\.v32-dossier-footer\{position:static/);
 assert.match(css,/@media\(max-width:999px\)/);assert.match(css,/height:auto;max-height:none/);
 const source=readFileSync('src/v32/DossierFolder.tsx','utf8');assert.match(source,/onClick=\{\(\)=>configure\(\{mode:mode.id/);assert.match(source,/onClick=\{\(\)=>configure\(\{difficulty:level.id/);assert.match(source,/onStart\(selected,draft\)/);
});
