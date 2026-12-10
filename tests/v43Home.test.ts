import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import TitleArt from '../src/v33/TitleArt';
import TitleMenu from '../src/v33/TitleMenu';

test('home art is a complete native paper plate without a fading veil or external art dependency',()=>{
 const html=renderToStaticMarkup(createElement(TitleArt));
 assert.match(html,/data-title-art="drawn"/);
 assert.match(html,/<svg[^>]*viewBox="0 0 800 680"[^>]*preserveAspectRatio="xMidYMid meet"/);
 assert.match(html,/<rect[^>]*data-title-paper="true"[^>]*width="800"[^>]*height="680"/);
 assert.doesNotMatch(html,/<image\b|<img\b|<mask\b|<filter\b|<linearGradient\b|<radialGradient\b|v33-title-shadow/);
 for(const number of ['01','03','09'])assert.ok(html.includes(`NO.${number}`),`complete printed ticket ${number}`);
});

test('home composition distinguishes the central protagonist, two supported midground foods and their floor',()=>{
 const html=renderToStaticMarkup(createElement(TitleArt));
 assert.equal((html.match(/data-title-role=/g)??[]).length,3);
 assert.match(html,/data-title-role="protagonist"[^>]*transform="[^"]*scale\(2\)"/);
 for(const role of ['wagyu','onion'])assert.match(html,new RegExp(`data-title-role="${role}"[^>]*transform="translate\\([^\"]+\\)"`));
 assert.equal((html.match(/data-title-tray=/g)??[]).length,2);
 assert.match(html,/data-title-ground="floor"/);
 assert.match(html,/data-title-ground="potato-shadow"/);
 assert.match(html,/data-title-sticker="protagonist"/);
 assert.ok(html.indexOf('data-title-ground="floor"')<html.indexOf('data-title-role="protagonist"'),'food is drawn over its supporting floor');
});

test('title repair keeps five menu actions, settings and version debug trigger without dispatch during render',()=>{
 const dispatch=()=>assert.fail('presentation render must not dispatch gameplay or navigation');
 const props={canContinue:true,onContinue:dispatch,onNew:dispatch,onSaves:dispatch,onModes:dispatch,onArchives:dispatch,onSettings:dispatch};
 const html=renderToStaticMarkup(createElement(TitleMenu,props));
 assert.deepEqual([...html.matchAll(/data-title-action="([^"]+)"/g)].map(m=>m[1]),['continue','new','saves','modes','archives']);
 assert.doesNotMatch(html,/<button[^>]*data-title-action="continue"[^>]*disabled/);
 assert.match(html,/aria-label="设置"/);
 assert.match(html,/data-version-trigger="true"[^>]*aria-label="版本 v4\.3\.0"/);
 const unavailable=renderToStaticMarkup(createElement(TitleMenu,{...props,canContinue:false}));
 assert.match(unavailable,/<button[^>]*data-title-action="continue"[^>]*disabled=""/);
 for(const path of ['src/v33/TitleArt.tsx','src/art/risoArt.tsx'])assert.doesNotMatch(readFileSync(path,'utf8'),/localStorage|sessionStorage|useSeasonStore|Math\.random|fetch\(/,path);
});
