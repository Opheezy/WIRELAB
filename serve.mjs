import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const types={html:'text/html',css:'text/css',js:'text/javascript',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png'};
const port=Number(process.env.PORT||4173);
createServer(async(req,res)=>{
  const filename=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  const type=types[filename.split('.').pop()];
  if(!type||!/^[a-z0-9.-]+$/i.test(filename)){res.writeHead(404).end();return}
  try{const data=await readFile(new URL('./'+filename,import.meta.url));res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}).end(data)}
  catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('WireLab running at http://127.0.0.1:'+port));

