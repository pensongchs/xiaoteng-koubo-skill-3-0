import {access,mkdir,writeFile} from 'node:fs/promises';
import {execFileSync,spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {root} from './episode-lib.mjs';
const check=process.argv.includes('--check'),exists=p=>access(p).then(()=>true,()=>false);
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22||(major===22&&minor<12))throw Error('请安装 Node.js 22.12 或更高版本');
if(!check&&!process.argv.includes('--skip-install')){
 const shared=path.join(os.homedir(),'.codex/shared-node-dependencies/ensure.mjs');
 const result=await exists(shared)?spawnSync(process.execPath,[shared,root],{stdio:'inherit'}):spawnSync(process.platform==='win32'?'npm.cmd':'npm',['ci','--no-audit','--no-fund'],{cwd:root,stdio:'inherit',shell:process.platform==='win32'});
 if(result.status!==0)throw Error('依赖准备失败，请按上方具体错误处理');
}
for(const cmd of ['ffmpeg','ffprobe'])try{execFileSync(cmd,['-version'],{stdio:'ignore'});}catch{throw Error(`缺少 ${cmd}；请按 references/部署与生产.md 安装 FFmpeg`);}
const {ensureBrowser}=await import('@remotion/renderer');
if(!check)await ensureBrowser({browserExecutable:process.env.CHROME_PATH||null,logLevel:'info'});
const font=path.join(root,'public/fonts/NotoSansSC.ttf');
if(!await exists(font)){
 if(check)throw Error('缺少默认中文字体。运行 npm run setup，或在单期 inputs.local.json 指定自有字体');
 await mkdir(path.dirname(font),{recursive:true});
 for(const [remote,local] of [['NotoSansSC%5Bwght%5D.ttf','NotoSansSC.ttf'],['OFL.txt','NotoSansSC-OFL.txt']]){
  const response=await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/${remote}`);
  if(!response.ok)throw Error(`官方字体下载失败：${response.status}；可以改用有授权的本地字体`);
  await writeFile(path.join(path.dirname(font),local),Buffer.from(await response.arrayBuffer()));
 }
}
console.log('环境检查通过：Node、FFmpeg、依赖、中文字体。'+(check?'浏览器会在首次渲染时检查。':'浏览器已准备。'));
