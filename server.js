import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const types={html:'text/html',js:'text/javascript',css:'text/css'};
createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=path==='/'?'/index.html':path;
  if(!/^\/(index\.html|(?:js|css)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:css|js))$/.test(file)){
    res.writeHead(404).end();return;
  }
  try {
    const data=await readFile(new URL('.'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=utf-8'}).end(data);
  }catch{res.writeHead(404).end()}
}).listen(4173,'127.0.0.1',()=>console.log('Open http://127.0.0.1:4173/'));

