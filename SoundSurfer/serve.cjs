// This server only exposes the self-contained game.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const port=Number(process.env.PORT||48120);
const host=process.env.HOST||'127.0.0.1';
http.createServer((req,res)=>{
 const route=req.url.split('?')[0];
 if(!['/','/index.html'].includes(route)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});
 fs.createReadStream(path.join(__dirname,'index.html')).pipe(res);
}).listen(port,host,()=>console.log('Sound Surfer · http://'+host+':'+port));
