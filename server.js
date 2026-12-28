import http from 'node:http';
import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {createHandler} from './api/checkin.js';

function config(file){
  try{return parseEnv(readFileSync(new URL(file,import.meta.url),'utf8'));}
  catch(e){if(e.code!=='ENOENT')throw e;return {};}
}
const {SUPABASE_URL,SUPABASE_SECRET_KEY}=config('../admin/.env');
const api=createHandler({SUPABASE_URL,SUPABASE_SECRET_KEY,...config('.env'),...process.env});
const types=new Map([['index.html','text/html; charset=utf-8'],['style.css','text/css'],
  ['app.js','text/javascript'],['jsQR.js','text/javascript'],['virsa.png','image/png'],
  ['wave.png','image/png'],['jsqr-license.txt','text/plain']]);
const port=Number(process.env.PORT||3200);
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; media-src 'self' blob:");
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/api/checkin'){
      let raw='';
      for await (const chunk of req){raw+=chunk;if(raw.length>1024){res.writeHead(413);return res.end();}}
      req.body=JSON.parse(raw||'{}');
      return await api(req,res);
    }
    const file=path==='/'?'index.html':path.slice(1);
    if(!types.has(file)){res.writeHead(404);return res.end();}
    const bytes=readFileSync(new URL('./public/'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':types.get(file)});res.end(bytes);
  }catch{res.writeHead(400);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('Ticket scanner at http://localhost:'+port));
