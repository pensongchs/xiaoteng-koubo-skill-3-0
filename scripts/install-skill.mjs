import {access,cp,lstat,mkdir,realpath,symlink} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {root} from './episode-lib.mjs';

const SKILL_NAME='xiaoteng-koubo-skill-3-0';
const {values}=parseArgs({options:{target:{type:'string',default:'codex'},path:{type:'string'},copy:{type:'boolean',default:false}}});
const parents={
  codex:['.codex/skills'],
  workbuddy:['.workbuddy/skills'],
  deepseek:['.agents/skills','.claude/skills'],
  claude:['.claude/skills'],
  cursor:['.cursor/skills'],
  agents:['.agents/skills'],
};
const exists=p=>access(p).then(()=>true,()=>false);
const SKIP_COPY=new Set(['node_modules','episodes','experiments','work','.git','.DS_Store','preferences.local.json','导出配置']);

async function installOne(parentDir){
  const srcReal=await realpath(root);
  if(!(await exists(path.join(srcReal,'SKILL.md'))))throw Error(`源目录缺少 SKILL.md：${srcReal}`);
  const destination=path.join(parentDir,SKILL_NAME);
  await mkdir(parentDir,{recursive:true});
  const current=await lstat(destination).catch(()=>null);
  if(current){
    const dstReal=await realpath(destination).catch(()=>null);
    if(dstReal===srcReal){console.log(`· 已连接：${destination}`);return;}
    throw Error(`目标存在其他版本：${destination}。请手动确认后重试，脚本不会覆盖现有内容`);
  }
  if(values.copy){
    await cp(srcReal,destination,{
      recursive:true,
      filter:src=>{
        const rel=path.relative(srcReal,src);
        if(!rel)return true;
        const first=rel.split(path.sep)[0];
        return !SKIP_COPY.has(first)&&path.basename(src)!=='.DS_Store';
      },
    });
    console.log(`✓ 已复制安装（独立副本）：${destination}`);
    console.log(`  提示：首次在副本目录执行前请运行 cd "${destination}" && npm run setup`);
    return;
  }
  await symlink(srcReal,destination,process.platform==='win32'?'junction':'dir');
  console.log(`✓ 已连接：${destination}`);
}

if(values.path){
  await installOne(path.resolve(values.path));
  console.log(`重新打开 AI 软件或新建会话后即可调用 ${SKILL_NAME}。`);
  process.exit(0);
}

if(values.target==='all'){
  const roots=[
    ['.codex','.codex/skills'],
    ['.workbuddy','.workbuddy/skills'],
    ['.agents','.agents/skills'],
    ['.claude','.claude/skills'],
    ['.cursor','.cursor/skills'],
  ];
  let linked=0;
  for(const [probeDir,relSkills] of roots){
    if(await exists(path.join(os.homedir(),probeDir))){
      await installOne(path.join(os.homedir(),relSkills));
      linked++;
    }
  }
  if(!linked)throw Error('未检测到本机已安装的常见 Agent 客户端目录，请用 --path "<skills目录>" 手动指定');
  console.log(`\n已完成 ${linked} 处跨客户端安装（Codex / WorkBuddy / Agents / Claude 等）。重新打开软件或新建会话后即可直接调用。`);
  process.exit(0);
}

if(!parents[values.target]){
  throw Error('target 可选 codex、workbuddy、deepseek、claude、cursor、agents、all；其他自定义目录请用 --path 指定');
}
for(const rel of parents[values.target]){
  await installOne(path.join(os.homedir(),rel));
}
console.log(`重新打开 AI 软件或新建会话后即可调用 ${SKILL_NAME}。`);
