import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const file=process.argv[2]||'JiggleScope.html'
const server=createServer((req,res)=>{
 if(!['/','/index.html','/JiggleScope.html'].includes(req.url.split('?')[0])||!['GET','HEAD'].includes(req.method)){
   res.writeHead(404);res.end();return
 }
 try{
   const data=readFileSync(file)
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':data.length,'Cache-Control':'no-store'})
   res.end(data)
 }catch{res.writeHead(503);res.end()}
})
server.listen(Number(process.env.PORT??4196),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'))
