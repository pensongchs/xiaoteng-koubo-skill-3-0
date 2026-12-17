import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {loadEpisode,mediaInfo,validateEpisode,lintDesign} from './episode-lib.mjs';

const target=process.argv[2]||'';
if(!target){console.error('用法：npm run check:episode -- "episodes/期名"');process.exit(1);}
try{
  const ep=await loadEpisode(target);
  validateEpisode(ep,mediaInfo(ep.source),await readFile(path.join(ep.dir,'文案.md'),'utf8'));
  const {errors,warnings}=lintDesign(ep);
  for(const w of warnings)console.log(`提示：${w}`);
  if(errors.length){
    for(const [idx,e] of errors.entries())console.error(`✗ [${idx+1}] ${e}`);
    console.error(`\n设计检查未通过：共 ${errors.length} 项。可先运行 npm run plan:fix -- "${target}" 自动修复常见格式与边界问题，再人工修正其余项。`);
    process.exit(1);
  }
  console.log(`校验通过：${ep.plan.scenes.length}段镜头，${ep.plan.captions.length}条字幕，${ep.assetPaths.size}个媒体文件；设计检查通过${warnings.length?`（${warnings.length}条提示）`:''}。`);
}catch(err){
  console.error(`✗ 校验失败：${err.message}`);
  console.error(`建议：运行 npm run status -- "${target}" 查看当前进度，或运行 npm run plan:fix -- "${target}" 修复常见边界问题。`);
  process.exit(1);
}
