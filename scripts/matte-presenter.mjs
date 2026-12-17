import {execFileSync} from 'node:child_process';
import {access,mkdir,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {loadEpisode,mediaInfo,root} from './episode-lib.mjs';

const saveLocal=(epDir,local)=>writeFile(path.join(epDir,'inputs.local.json'),JSON.stringify(local,null,2)+'\n');

const BIN_DIR=path.join(root,'work','.bin');
const SWIFT_SRC=path.join(root,'scripts','mac-person-matte.swift');
const BIN_PATH=path.join(BIN_DIR,'mac-person-matte');

async function ensureMatteBinary() {
  if(process.platform!=='darwin')throw Error('当前人物抠像脚本仅支持 macOS Apple Vision 硬件加速');
  await mkdir(BIN_DIR,{recursive:true});
  let needCompile=true;
  try{
    const [srcSt,binSt]=await Promise.all([stat(SWIFT_SRC),stat(BIN_PATH)]);
    if(binSt.mtimeMs>=srcSt.mtimeMs)needCompile=false;
  }catch{}
  if(needCompile){
    console.log('正在编译 macOS Vision 硬件人像分割工具…');
    execFileSync('swiftc',['-O',SWIFT_SRC,'-o',BIN_PATH,'-framework','AVFoundation','-framework','Vision','-framework','CoreImage'],{stdio:'inherit'});
  }
  return BIN_PATH;
}

export async function generatePresenterMatte(epDir, {scale=0.5,force=false}={}) {
  const ep=await loadEpisode(epDir);
  const workDir=path.join(ep.dir,'work');
  await mkdir(workDir,{recursive:true});
  const mattePath=path.join(workDir,'rough-cut-matte.mp4');
  let exists=false;
  try{await access(mattePath);exists=true;}catch{}
  if(exists&&!force){
    const info=mediaInfo(mattePath);
    if(info.duration>0){
      console.log(`已复用人像遮罩：${mattePath} (${info.width}×${info.height}, ${info.duration.toFixed(2)}s)`);
      if(ep.local.matte!==path.relative(ep.dir,mattePath)){
        await saveLocal(ep.dir,{...ep.local,matte:path.relative(ep.dir,mattePath)});
      }
      return mattePath;
    }
  }
  const bin=await ensureMatteBinary();
  execFileSync(bin,[ep.source,mattePath,String(scale)],{stdio:'inherit'});
  await saveLocal(ep.dir,{...ep.local,matte:path.relative(ep.dir,mattePath)});
  return mattePath;
}

import {pathToFileURL} from 'node:url';
if(import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {values,positionals}=parseArgs({allowPositionals:true,options:{scale:{type:'string',default:'0.5'},force:{type:'boolean',default:false}}});
  if(!positionals[0])throw Error('用法：node scripts/matte-presenter.mjs "单期目录" [--scale 0.5] [--force]');
  await generatePresenterMatte(positionals[0],{scale:Number(values.scale)||0.5,force:values.force});
}
