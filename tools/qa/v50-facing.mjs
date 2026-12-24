// npm run build && node --import tsx tools/qa/v50-facing.mjs
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {preview} from 'vite';
import {headlessClient,pause} from './headless-client.mjs';
import {b1Fixture} from './v50-fixtures.ts';

const root=new URL('../../artifacts/v5.0-qa/facing/',import.meta.url);
const report=[];

// Inspect the rendered red label, not React state or a mirrored-direction flag.
// In the source image the face is left of the feet and the label is on the right.
function readSprite() {
  const {x,y,room}=document.querySelector('[data-pixel-explore]').dataset;
  const {cameraX,cameraWidth}=document.querySelector('[data-room-stage]').dataset;
  const canvas=document.querySelector('[data-pixel-canvas]');
  const scale=canvas.width/Number(cameraWidth);
  const cx=Math.round((Number(x)-Number(cameraX))*scale),cy=Math.round(Number(y)*scale);
  const half=Math.ceil(25*scale),height=Math.ceil(20*scale);
  const {data}=canvas.getContext('2d').getImageData(cx-half,cy-Math.round(38*scale),2*half,height);
  let left=0,right=0;
  for(let i=0;i<data.length;i+=4){
    const r=data[i];
    if(r>120&&data[i+1]<r*.48&&data[i+2]<r*.48) {
      if(i/4%(2*half)<half)left++;else right++;
    }
  }
  return {room,x:Number(x),y:Number(y),left,right};
}

const server=await preview({configFile:false,base:'/baba-gambit/',preview:{host:'127.0.0.1',port:4259,strictPort:true}});
let browser;
try {
  browser=await headlessClient(root,10659);
  const {ev,send,wait,press,viewport,screenshot}=browser;
  const sample=()=>ev('('+readSprite.toString()+')()');
  const verify=async(name,dir)=>{
    const frame=await sample();
    report.push({name,...frame});
    assert.equal(frame.room,'potato_box');
    assert.ok(dir<0?frame.right>frame.left+5:frame.left>frame.right+5,JSON.stringify({name,...frame}));
    return frame;
  };
  const moved=async(x,dir)=>wait('('+dir+')*(Number(document.querySelector("[data-pixel-explore]").dataset.x)-'+x+')>36');
  const stopped=async(name,dir)=>{
    await pause(130);
    const atRest=await verify(name+' stopped',dir);
    await pause(270);
    assert.equal((await verify(name+' idle',dir)).x,atRest.x);
  };
  const enter=async()=>{
    await send('Page.navigate',{url:server.resolvedUrls.local[0]+'?qa=1'});
    await wait('document.querySelector(".v33-title-screen")');
    await ev('localStorage.clear();for(const [k,v] of Object.entries('+JSON.stringify(b1Fixture('motion'))+'))localStorage.setItem(k,v)');
    await send('Page.reload');
    await wait('document.querySelector("[data-title-action=continue]:not(:disabled)")');
    await press('[data-title-action=continue]');
    await wait('document.querySelector("[data-pixel-canvas]")?.dataset.assetsLoaded==="23"');
    await ev('document.fonts.ready.then(()=>true)');
    await pause(300);
  };
  await viewport(1440,900);
  for(const [key,code,keyCode,dir,shot] of [
    ['a','KeyA',65,-1,'walk-left'],['d','KeyD',68,1,'walk-right'],
    ['ArrowLeft','ArrowLeft',37,-1],['ArrowRight','ArrowRight',39,1]
  ]) {
    // Use the same spawn and camera for the two screenshots.
    if(shot){
      await enter();
      // Step clear of the sticker-book interaction prompt before comparing poses.
      const up={key:'w',code:'KeyW',windowsVirtualKeyCode:87};
      await send('Input.dispatchKeyEvent',{type:'keyDown',...up});
      await wait('Number(document.querySelector("[data-pixel-explore]").dataset.y)<330');
      await send('Input.dispatchKeyEvent',{type:'keyUp',...up});
      await pause(100);
    }
    const start=await sample();
    const event={key,code,windowsVirtualKeyCode:keyCode};
    let capture;
    await send('Input.dispatchKeyEvent',{type:'keyDown',...event});
    try {
      await moved(start.x,dir);
      const frame=await verify(key+' moving',dir);
      if(shot){
        assert.equal(await ev('document.querySelector("[data-pixel-canvas]").hasAttribute("data-interaction-prompt")'),false);
        capture=screenshot(shot);
      }
      await pause(110);
      assert.ok(dir*((await sample()).x-frame.x)>0);
    } finally {
      await send('Input.dispatchKeyEvent',{type:'keyUp',...event});
      await capture;
    }
    await stopped(key,dir);
  }
  for(const width of [1440,390,320]) {
    await enter();
    await viewport(width,width===1440?900:844);
    const touch=width<768;
    if(touch)await send('Emulation.setTouchEmulationEnabled',{enabled:true});
    for(const dir of [-1,1]){
      const start=await sample();
      const target=await ev(`(()=>{
        const b=document.querySelector("canvas[data-pixel-canvas]").getBoundingClientRect();
        const cam=document.querySelector("[data-room-stage]").dataset;
        const x=b.x+(${start.x+dir*80}-Number(cam.cameraX))*b.width/Number(cam.cameraWidth);
        const y=b.y+365*b.height/540;
        if(!document.elementFromPoint(x,y)?.matches('canvas'))throw Error('Ground is covered');
        return {x,y};
      })()`);
      if(touch){
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[target]});
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }else{
        for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...target,button:'left',clickCount:1});
      }
      await moved(start.x,dir);
      const name=(touch?'touch ':'mouse ')+width+' '+dir;
      await verify(name+' path',dir);
      await wait('Math.abs(Number(document.querySelector("[data-pixel-explore]").dataset.x)-'+(start.x+dir*80)+')<5');
      await stopped(name,dir);
    }
  }
  // Compare actual footsteps with the live minimap. Keep the original B1 audit intact.
  await send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await viewport(1440,900);
  await enter();
  const rooms=[];
  for(const room of ['potato_box','central_hall','shelf_alcove','waiting_room','kitchen_door']){
    if((await sample()).room!==room)await press('[data-minimap-room="'+room+'"]');
    await wait('document.querySelector("[data-pixel-explore]").dataset.room==="'+room+'"');
    await pause(300);
    const point=await ev(`(()=>{
      const {room,x,y,facing}=document.querySelector('[data-pixel-explore]').dataset;
      const pin=document.querySelector('[data-map-pin]');
      const {e,f}=pin.transform.baseVal.getItem(0).matrix;
      return {room,x:Number(x),y:Number(y),facing,marker:{room:pin.dataset.room,x:e,y:f,facing:pin.dataset.facing}};
    })()`);
    assert.equal(point.marker.room,room);
    assert.equal(point.marker.facing,point.facing);
    assert.ok(Math.hypot(point.marker.x-point.x,point.marker.y-point.y)<.02,JSON.stringify(point));
    rooms.push(point);
  }
  writeFileSync(new URL('live-rooms.json',root),JSON.stringify(rooms,null,2));
  assert.deepEqual(browser.errors,[]);
  console.log('Verified '+report.length+' walking and stopped frames. No console errors.');
} finally {
  writeFileSync(new URL('frames.json',root),JSON.stringify({frames:report,errors:browser?.errors},null,2));
  browser?.close();
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
