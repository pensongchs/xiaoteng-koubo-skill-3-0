import {mkdtemp,rm,writeFile,readFile,mkdir} from 'node:fs/promises';
import {execFileSync,spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {parseArgs} from 'node:util';
import path from 'node:path';
import {installWhisperCpp,downloadWhisperModel,transcribe} from '@remotion/install-whisper-cpp';
import {root,json,mediaInfo,removeSilentCaptions} from './episode-lib.mjs';
const {values,positionals}=parseArgs({allowPositionals:true,options:{gpu:{type:'boolean'},verbose:{type:'boolean'},'whisper-path':{type:'string'},'model-folder':{type:'string'},'whisper-version':{type:'string',default:'1.7.4'},model:{type:'string',default:'small'}}});
if(!positionals[0])throw Error('用法：npm run transcribe -- "单期目录"');
const dir=path.resolve(positionals[0]),local=await json(path.join(dir,'inputs.local.json')),source=path.resolve(dir,local.source);
const plan=await json(path.join(dir,'shotPlan.json'));
if(plan.captions.length)throw Error('本期已有字幕；请继续校对现有字幕，避免覆盖');
const version=values['whisper-version'],whisperPath=path.resolve(values['whisper-path']||path.join(root,'.runtime/whisper.cpp')),modelFolder=path.resolve(values['model-folder']||whisperPath);
// 音频仅作本地转写的临时中间件，任务完成即删除；不复制原视频。
const work=await mkdtemp(path.join(tmpdir(),'koubo-transcript-'));
const previousCwd=process.cwd();
try{
 await mkdir(path.dirname(whisperPath),{recursive:true});
 process.chdir(work);
 await installWhisperCpp({version,to:whisperPath,printOutput:true});
 await downloadWhisperModel({model:values.model,folder:modelFolder,printOutput:true});
 const wav=path.join(work,'audio.wav'),info=mediaInfo(source);
 execFileSync('ffmpeg',['-v','error','-i',source,'-map','0:a:0','-af','aresample=async=1:first_pts=0','-ar','16000','-ac','1','-c:a','pcm_s16le',wav]);
 const result=await transcribe({inputPath:wav,whisperPath,whisperCppVersion:version,model:values.model,modelFolder,language:'zh',tokenLevelTimestamps:false,tokensPerItem:20,additionalArgs:values.gpu?[]:['-ng'],printOutput:!!values.verbose});
 const candidates=result.transcription.map(c=>({start:c.offsets.from/1000,end:Math.min(info.duration,c.offsets.to/1000),text:c.text.trim()})).filter(c=>c.text&&c.end>c.start);
 const detection=spawnSync('ffmpeg',['-hide_banner','-i',wav,'-af','silencedetect=noise=-55dB:d=0.4','-f','null','-'],{encoding:'utf8'});
 if(detection.status!==0)throw Error('静音检查失败，请检查 FFmpeg 输出');
 const intervals=[];let quietStart=null;
 for(const match of detection.stderr.matchAll(/silence_(start|end): ([\d.]+)/g)){
  if(match[1]==='start')quietStart=Number(match[2]);
  else if(quietStart!==null){intervals.push([quietStart,Number(match[2])]);quietStart=null;}
 }
 if(quietStart!==null)intervals.push([quietStart,info.duration]);
 plan.captions=removeSilentCaptions(candidates,intervals);
 if(!plan.captions.length)throw Error('没有识别到人声，请检查原片或提供字幕');
 const clock=t=>{const ms=Math.round(t*1000);return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms/60000)%60).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')},${String(ms%1000).padStart(3,'0')}`;};
 await writeFile(path.join(dir,'字幕.srt'),plan.captions.map((c,i)=>`${i+1}\n${clock(c.start)} --> ${clock(c.end)}\n${c.text}\n`).join('\n'));
 const existing=await readFile(path.join(dir,'文案.md'),'utf8');
 if(!existing.trim())await writeFile(path.join(dir,'文案.md'),plan.captions.map(c=>c.text).join('\n')+'\n');
 await writeFile(path.join(dir,'shotPlan.json'),JSON.stringify(plan,null,2)+'\n');
 console.log('本地转写完成；请核对专名、数字和字幕时间，不把识别结果当作已精听校验。');
}finally{process.chdir(previousCwd);await rm(work,{recursive:true,force:true});}
