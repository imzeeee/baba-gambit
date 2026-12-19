// Serve only the workshop directory on loopback. No write endpoints or game assets.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

export function listen(port=4177) {
  const server=createServer(async(req,res)=>{
    const file=req.url.split('?')[0].slice(1)||'index.html'
    const type={html:'text/html',mjs:'text/javascript',css:'text/css',json:'application/json'}[file.split('.').at(-1)]
    if(!/^[a-z0-9-]+\.(?:mjs|css|json|html)$/.test(file)||!type||!['GET','HEAD'].includes(req.method)){
      res.writeHead(404).end();return
    }
    try{
      const bytes=await readFile(new URL(file,import.meta.url))
      res.writeHead(200,{'content-type':type+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',
        'content-security-policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'"})
      res.end(bytes)
    }catch{res.writeHead(404).end()}
  })
  return server.listen(port,'127.0.0.1',()=>console.log('冷库建筑工作室  http://127.0.0.1:'+server.address().port+'/'))
}
if(process.argv[1]===fileURLToPath(import.meta.url))listen(Number(process.argv[2]||4177))
