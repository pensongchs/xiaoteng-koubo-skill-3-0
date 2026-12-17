import {bundle} from '@remotion/bundler';
import {openBrowser,selectComposition,renderStill,renderMedia} from '@remotion/renderer';
import {mkdtemp,rm,mkdir,readFile,writeFile,realpath,access,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import path from 'node:path';
import {root,loadEpisode,mediaInfo,validateEpisode,lintDesign} from './episode-lib.mjs';
import {createMediaServer} from './media-server.mjs';
import {duckGraph} from '../templates/renderer/rules.mjs';

const {values,positionals}=parseArgs({allowPositionals:true,options:{from:{type:'string'},to:{type:'string'},still:{type:'string'},safe:{type:'boolean'},scale:{type:'string',default:'1'},concurrency:{type:'string',default:'1'},browser:{type:'string'},output:{type:'string'}}});
if(!positionals[0])throw Error('用法：npm run render -- "单期目录" [--from 0 --to 15] [--still 5 --safe] [--scale 0.5]');
const ep=await loadEpisode(positionals[0]),info=mediaInfo(ep.source);
validateEpisode(ep,info,await readFile(path.join(ep.dir,'文案.md'),'utf8'));
const lint=lintDesign(ep);if(lint.errors.length)throw Error(`设计检查未通过，先运行 npm run check:episode 查看并修改：\n${lint.errors.join('\n')}`);
// 若方案使用了 cutout 抠像三明治但尚未生成透明遮罩：macOS 自动调用 Apple Vision 硬件生成，非 macOS 优雅降级为竖向黄金小窗（绝不崩溃）
if(ep.plan.scenes.some(s=>s.pip==='cutout')&&!ep.matte){
  if(process.platform==='darwin'){
    try{
      const {generatePresenterMatte}=await import('./matte-presenter.mjs');
      ep.matte=await generatePresenterMatte(ep.dir);
    }catch(err){
      console.warn(`! 人物透明抠像未能自动生成（${err.message}），cutout 镜头将自动降级为竖向黄金比例小窗`);
    }
  }else{
    console.warn('! 当前系统非 macOS，cutout 镜头将自动降级为竖向黄金比例小窗');
  }
}
const fps=ep.plan.meta.fps,total=Math.ceil(ep.plan.meta.duration*fps),first=Math.round(Number(values.from||0)*fps),last=values.to?Math.min(total-1,Math.round(Number(values.to)*fps)-1):total-1,scale=Number(values.scale);
if(!(Number.isInteger(first)&&Number.isInteger(last)&&first>=0&&last>=first&&first<total&&scale>=.1&&scale<=1))throw Error('渲染范围或清晰度参数不正确');
const frame=values.still===undefined?null:Math.round(Number(values.still)*fps);
if(frame!==null&&!(Number.isInteger(frame)&&frame>=0&&frame<total))throw Error('静帧时间越界');
for(const s of ep.plan.scenes.filter(s=>s.video))if(mediaInfo(ep.assetPaths.get(s.video)).duration+.05<(s.videoStart||0)+s.to-s.from)throw Error(`素材视频长度不足：${s.video}`);
const from=first/fps,duration=(last-first+1)/fps,output=path.resolve(values.output||path.join(ep.dir,'out',frame!==null?(values.safe?'安全区检查.png':'代表画面.png'):(values.from||values.to?'运动预览.mp4':'成片.mp4')));
await mkdir(path.dirname(output),{recursive:true});
// 禁止把成片写到原片、原始未剪原片或任意已登记素材所在路径。
const outputReal=await realpath(output).catch(()=>output);
const protectedFiles=[ep.source,...(ep.local.rawSource?[path.resolve(ep.dir,ep.local.rawSource)]:[]),...ep.assetPaths.values()];
for(const file of protectedFiles)if(await realpath(file)===outputReal)throw Error('输出路径不能覆盖输入媒体');
const work=await mkdtemp(path.join(tmpdir(),'koubo-render-'));let browser,media;
try{
 media=await createMediaServer(ep);
 const serveUrl=await bundle({entryPoint:path.join(root,'renderer/index.tsx'),outDir:path.join(work,'bundle'),publicDir:null,enableCaching:false,onProgress:()=>{}});
 const gl=process.env.REMOTION_GL||(process.platform==='darwin'?'angle':'swangle');
 browser=await openBrowser('chrome',{browserExecutable:values.browser||process.env.CHROME_PATH||null,chromeMode:'headless-shell',chromiumOptions:{gl}});
 const common={serveUrl,puppeteerInstance:browser,logLevel:'warn',inputProps:{plan:ep.plan,assetBase:`${media.base}/assets`,sourceFrameBase:`${media.base}/frame.jpg`,hasMatte:Boolean(ep.matte)}};
 const composition=await selectComposition({...common,id:values.safe?'EditorialSafe':'Editorial'});
 if(frame!==null){await renderStill({...common,composition,frame,output,imageFormat:'png',scale});console.log(`静帧完成：${output}`);}
 else{
  let step=-1;
  const concurrency=Math.max(1,Math.min(4,Math.round(Number(values.concurrency)||1)));
  await renderMedia({...common,composition,outputLocation:path.join(work,'visual.mp4'),frameRange:[first,last],scale,codec:'h264',pixelFormat:'yuv420p',crf:18,imageFormat:'jpeg',jpegQuality:95,muted:true,concurrency,onProgress:({progress})=>{const next=Math.floor(progress*10);if(next!==step){step=next;console.log(`画面渲染 ${step*10}%`);}}});
  const effects=(ep.plan.sfx||[]).filter(e=>e.at>=from&&e.at<from+duration),files=[...new Set(effects.map(e=>e.file))];
  const args=['-v','error','-y','-i',path.join(work,'visual.mp4'),'-i',ep.source];
  for(const file of files)args.push('-i',ep.assetPaths.get(file));
  if(ep.plan.music)args.push('-stream_loop','-1','-i',ep.assetPaths.get(ep.plan.music.file));
  const filters=[`[1:a:0]asetpts=PTS-STARTPTS,atrim=start=${from}:duration=${duration},asetpts=PTS-STARTPTS,apad,atrim=duration=${duration}[voice]`],mix=['[voice]'];
  for(const [i,effect] of effects.entries()){const label=`effect${i}`;filters.push(`[${files.indexOf(effect.file)+2}:a]asetpts=PTS-STARTPTS,volume=${effect.volume},adelay=${Math.round((effect.at-from)*1000)}:all=1[${label}]`);mix.push(`[${label}]`);}
  if(ep.plan.music){filters.push(`[${files.length+2}:a]atrim=start=${from}:duration=${duration},asetpts=PTS-STARTPTS,volume=${ep.plan.music.volume*.45}[bed]`);mix.push('[bed]');}
  // 人声优先：混音图与侧链参数统一来自 rules.mjs 的 duckGraph/DUCK。
  filters.push(...duckGraph(mix.slice(1),duration));
  const finished=path.join(work,'finished.mp4');
  execFileSync('ffmpeg',[...args,'-filter_complex',filters.join(';'),'-map','0:v:0','-map','[aout]','-c:v','copy','-c:a','aac','-b:a','192k','-t',String(duration),'-movflags','+faststart',finished]);
  // 交付成片可保存；原视频与所有证据素材只从原文件读取。
  const {copyFile}=await import('node:fs/promises');await copyFile(finished,output);
  execFileSync('ffmpeg',['-v','error','-i',output,'-f','null','-'],{stdio:'pipe'});
  const final=mediaInfo(output);
  if(!final.hasAudio||Math.abs(final.duration-duration)>2/fps)throw Error('成片音轨或时长验证失败');
  await writeFile(path.join(ep.dir,'out/导出检查.json'),JSON.stringify({output,from,duration:final.duration,fps:final.fps,width:final.width,height:final.height,fullDecode:true,hasAudio:final.hasAudio,sourceReadOnly:true,visualReview:'需按制作流程完成关键帧与音画检查'},null,2)+'\n');
  console.log(`导出并完整解码通过：${output}`);
 }
}finally{if(browser)await browser.close({silent:true}).catch(()=>{});if(media)await media.close();await rm(work,{recursive:true,force:true});}
