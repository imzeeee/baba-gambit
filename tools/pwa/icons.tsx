import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {mkdirSync,writeFileSync} from 'node:fs';
import {FoodGlyph} from '../../src/story/FoodPortrait';
// Repository-local browser helper creates a separate invisible profile, never a player window.
import {headlessClient} from '../qa/headless-client.mjs';

const tokens='--paper-card:#FBF7EF;--paper-recess:#E9DFCB;--ink:#2B241E;--ink-muted:#6A5C4E;--ink-line:rgba(43,36,30,.22);--riso-yellow:#D69528;--riso-red:#C84B31;--riso-green:#4D863C;--riso-blue:#3E5C6E;--riso-poison:#5BA834;--font-mono:Consolas,monospace';
const art=renderToStaticMarkup(createElement('svg',{xmlns:'http://www.w3.org/2000/svg',viewBox:'0 0 512 512',style:{background:'#F5EDE0'}},
 createElement('style',null,`:root{${tokens}}`),
 createElement('path',{d:'M0 0H512V512H0Z',fill:'#F5EDE0'}),
 createElement('path',{d:'M63 66Q251 54 449 66L449 449Q250 458 63 447Z',fill:'#E9DFCB',stroke:'#2B241E',strokeWidth:3,strokeLinejoin:'round'}),
 createElement('g',{transform:'translate(92 67) scale(2.05)'},createElement(FoodGlyph,{number:9,stage:0,mood:'idle'}))));
const icons=new URL('../../public/icons/',import.meta.url),root=new URL('../../artifacts/v4.4-qa/icon-generation/',import.meta.url);mkdirSync(icons,{recursive:true});mkdirSync(root,{recursive:true});
writeFileSync(new URL('../../public/favicon.svg',import.meta.url),art);
writeFileSync(new URL('icon-source.svg',root),art);
let browser;
try{
 browser=await headlessClient(root,Number(process.env.QA_PORT??10444));
 await browser.send('Page.navigate',{url:'about:blank'});
 for(const [file,size,maskable]of [['icon-192.png',192,false],['icon-512.png',512,false],['icon-maskable-512.png',512,true],['apple-touch-icon.png',180,false]] as const){
  const data=await browser.ev(`(async()=>{const source=${JSON.stringify(art)},picture=new Image();picture.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source);await picture.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=${size};const ctx=canvas.getContext('2d');ctx.fillStyle='#F5EDE0';ctx.fillRect(0,0,${size},${size});const pad=${maskable?.08:0}*${size};ctx.drawImage(picture,pad,pad,${size}-2*pad,${size}-2*pad);return canvas.toDataURL('image/png').split(',')[1];})()`);
  writeFileSync(new URL(file,icons),Buffer.from(data,'base64'));console.log(`${file}: ${size}×${size}`);
 }
}finally{browser?.close();}
