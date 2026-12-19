// An export captures the layout and lens together. Editing can continue while
// the software renderer works at full resolution off the UI thread.
import {buildScene} from './model.mjs'
import {render} from './render.mjs'

self.onmessage=async({data:{layout,camera,width,height,style}})=>{
  try{
    const target=new OffscreenCanvas(width,height)
    render(buildScene(layout,camera.section),camera,target,width,height,style)
    postMessage({blob:await target.convertToBlob({type:'image/png'})})
  }catch(err){postMessage({error:err.message})}
}
