import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import path from 'node:path';

function parseMpjpegFrames(buf) {
 const frames=[];
 let pos=0;
 while(pos<buf.length){
  const headerEnd=buf.indexOf('\r\n\r\n',pos);
  if(headerEnd<0)break;
  const header=buf.subarray(pos,headerEnd).toString('latin1');
  const m=/content-length:\s*(\d+)/i.exec(header);
  if(!m){pos=headerEnd+4;continue;}
  const len=Number(m[1]);
  const start=headerEnd+4;
  if(!Number.isFinite(len)||len<=0||start+len>buf.length)break;
  frames.push(buf.subarray(start,start+len));
  pos=start+len;
 }
 return frames;
}

export async function createMediaServer(ep) {
 const token=randomUUID(),children=new Set();
 const videos=new Map([['source',ep.source],...(ep.matte?[['matte',ep.matte]]:[]),...ep.plan.scenes.flatMap(s=>[s,...(s.items||[]),...(s.slides||[])]).filter(s=>s.video).map(s=>[s.video,ep.assetPaths.get(s.video)]),...ep.plan.scenes.filter(s=>s.bgVideo).map(s=>[s.bgVideo,ep.assetPaths.get(s.bgVideo)])]);
 const mime={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.mp4':'video/mp4','.mov':'video/quicktime','.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4'};
 // 纯内存滚动预取缓存：顺序渲染时按 48 帧小批次连续解码，避免逐帧重解 H.264 GOP，零磁盘副本、显著降低 CPU 负载。
 const BURST=48;
 const cache=new Map(); // asset -> Map<frame, Buffer>
 const lastFrame=new Map(); // asset -> number
 const inflight=new Map(); // asset -> Promise<void>
 const fps=ep.plan.meta.fps||30;
 const srcMaxSec=ep.plan.meta.duration?Math.max(0,ep.plan.meta.duration-.06):null;

 const spawnBytes=(args)=>new Promise((resolve,reject)=>{
  const child=spawn('ffmpeg',args);
  children.add(child);
  const chunks=[];
  child.stdout.on('data',c=>chunks.push(c));
  child.stderr.resume();
  child.on('error',err=>{children.delete(child);reject(err);});
  child.on('close',code=>{
   children.delete(child);
   const bytes=Buffer.concat(chunks);
   if(code||!bytes.length)reject(Error(`ffmpeg exit ${code}`));
   else resolve(bytes);
  });
 });

 const getFrame=async(asset,file,frame)=>{
  const rawSec=frame/fps;
  const isMainTrack=asset==='source'||asset==='matte';
  const sec=isMainTrack&&srcMaxSec!==null?Math.min(rawSec,srcMaxSec):rawSec;
  let bucket=cache.get(asset);
  if(!bucket){bucket=new Map();cache.set(asset,bucket);}
  // 清理已过去的旧帧，只保留极小滑动窗口在内存中
  for(const k of bucket.keys())if(k<frame-2)bucket.delete(k);

  if(!bucket.has(frame)){
   const prev=lastFrame.get(asset);
   const isSequential=prev!==undefined&&frame>=prev&&frame<=prev+4;
   const nearEnd=isMainTrack&&srcMaxSec!==null&&rawSec>=srcMaxSec-.08;
   if(isSequential&&!nearEnd){
    let pending=inflight.get(asset);
    if(!pending){
     const count=isMainTrack&&srcMaxSec!==null?Math.max(1,Math.min(BURST,Math.floor((srcMaxSec-sec)*fps))):BURST;
     pending=(async()=>{
      try{
       const raw=await spawnBytes(['-v','error','-threads','1','-ss',String(sec),'-i',file,'-an','-vf',`fps=${fps}`,'-frames:v',String(count),'-threads','1','-c:v','mjpeg','-q:v','2','-f','mpjpeg','-boundary_tag','kouboframe','pipe:1']);
       const list=parseMpjpegFrames(raw);
       for(let i=0;i<list.length;i++)bucket.set(frame+i,list[i]);
      }catch{}
     })().finally(()=>{inflight.delete(asset);});
     inflight.set(asset,pending);
    }
    await pending;
   }
  }
  lastFrame.set(asset,frame);
  if(bucket.has(frame))return bucket.get(frame);
  // 单帧精确回退（用于静帧抽取、随机跳转或片尾最后几帧）
  return spawnBytes(['-v','error','-threads','1','-ss',String(sec),'-i',file,'-an','-frames:v','1','-threads','1','-c:v','mjpeg','-q:v','2','-f','image2pipe','pipe:1']);
 };

 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://127.0.0.1');
   if(!url.pathname.startsWith(`/${token}/`)||!['GET','HEAD'].includes(req.method)){res.writeHead(404);res.end();return;}
   const origin=req.headers.origin;
   if(origin&&/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))res.setHeader('Access-Control-Allow-Origin',origin);
   res.setHeader('Cache-Control','no-store');
   const route=decodeURIComponent(url.pathname.slice(token.length+2));
   if(route==='frame.jpg'){
    const asset=url.searchParams.get('asset'),file=videos.get(asset),frame=Number(url.searchParams.get('frame'));
    if(!file||!Number.isSafeInteger(frame)||frame<0)throw Error('无效画面请求');
    const bytes=await getFrame(asset,file,frame);
    if(!res.destroyed){res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':bytes.length});res.end(bytes);}
    return;
   }
   const file=route.startsWith('assets/')?ep.assetPaths.get(route.slice(7)):null;
   if(!file){res.writeHead(404);res.end();return;}
   const {size}=await stat(file);let start=0,end=size-1,status=200;
   const headers={'Content-Type':mime[path.extname(file).toLowerCase()]||'application/octet-stream','Accept-Ranges':'bytes'};
   if(req.headers.range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if(!m||(!m[1]&&!m[2])){res.writeHead(416);res.end();return;}
    start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
    if(start>end||start>=size){res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return;}
    status=206;headers['Content-Range']=`bytes ${start}-${end}/${size}`;
   }
   res.writeHead(status,{...headers,'Content-Length':end-start+1});
   if(req.method==='HEAD'){res.end();return;}
   const stream=createReadStream(file,{start,end});stream.on('error',()=>res.destroy());stream.on('close',()=>stream.destroy());stream.pipe(res);
  }catch(error){if(!res.headersSent)res.writeHead(500);res.end('本地媒体读取失败');}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const base=`http://127.0.0.1:${server.address().port}/${token}`;
 return {base,async close(){cache.clear();for(const child of children)child.kill();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}
