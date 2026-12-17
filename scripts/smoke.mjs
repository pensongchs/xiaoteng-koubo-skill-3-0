import {mkdir,writeFile,readFile,access} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {root,json} from './episode-lib.mjs';
const aspect=process.argv.includes('--aspect')?process.argv[process.argv.indexOf('--aspect')+1]:'9:16';
const dir=path.resolve(process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:path.join(root,'.cache/smoke')),source=path.join(dir,'演示原片.mp4');
await mkdir(dir,{recursive:true});
if(await access(path.join(dir,'inputs.local.json')).then(()=>true,()=>false))throw Error('演示目录已存在，请使用新的临时目录');
// 程序人物与测试音只用于验证软件链路，不代表真人口型。
const head='lte(pow((X-W*(.5+.008*sin(T*2)))/(W*.17),2)+pow((Y-H*.3)/(H*.12),2),1)',body='lte(pow((X-W*.5)/(W*.38),2)+pow((Y-H*.76)/(H*.28),2),1)',neck='between(X,W*.44,W*.56)*between(Y,H*.36,H*.48)',eyes='lte(pow((X-W*.44)/(W*.012),2)+pow((Y-H*.29)/(H*.006),2),1)+lte(pow((X-W*.56)/(W*.012),2)+pow((Y-H*.29)/(H*.006),2),1)';
const channel=(skin,shirt,bg)=>`if(${eyes},26,if(${head}+${neck},${skin},if(${body},${shirt},${bg}+Y/H*12)))`;
const portrait=`geq=r='${channel(205,60,18)}':g='${channel(169,78,28)}':b='${channel(141,100,42)}'`;
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',`color=c=black:size=${aspect==='16:9'?'640x360':'360x640'}:rate=15:duration=9`,'-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=9','-vf',portrait,'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source]);
// 不传 --aspect：按原片显示方向自动适配，顺带验证自动画幅
execFileSync(process.execPath,[path.join(root,'scripts/create-episode.mjs'),dir,'--source',source],{stdio:'inherit'});
if(JSON.parse(await readFile(path.join(dir,'shotPlan.json'),'utf8')).meta.aspect!==aspect)throw Error(`自动画幅判断错误：期望 ${aspect}`);
const plan=await json(path.join(dir,'shotPlan.json'));
plan.meta.title='小滕口播成片演示';
const quote='先看生活品质，再看公共空间，电梯、楼道、物业，最后看维护水平。';
await writeFile(path.join(dir,'文案.md'),quote);
plan.captions=[{start:0,end:3,text:'先看生活品质',key:'生活品质'},{start:3,end:6,text:'再看公共空间',key:'公共空间'},{start:6,end:9,text:'最后看维护水平',key:'维护水平'}];
// 卡片文字补充或升华字幕，不复述（rules.mjs echoIssues）
plan.scenes=[{from:0,to:3,kind:'type',title:'安居底线',sourceText:'先看生活品质',pip:'circle',items:[{text:'住得舒心',at:.8,sourceText:'先看生活品质'}]},{from:3,to:6,kind:'cards',title:'公区体验',sourceText:'再看公共空间',pip:'rect',items:['电梯','楼道','物业'].map((text,i)=>({text,at:3.1+i*.6,sourceText:text,assetId:'demo',image:'img/demo.svg',matchReason:{object:'建筑公共空间',action:'以画面观察',environment:'住宅公共区域',mood:'中性说明'}}))},{from:6,to:9,kind:'sticker',title:'管理成色',sourceText:'最后看维护水平',pip:'circle',items:[{text:'越住越新',at:6.1,sourceText:'最后看维护水平'}]}];
await writeFile(path.join(dir,'public/img/demo.svg'),'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1000"><rect width="600" height="1000" fill="#28394d"/><path d="M70 100H530V900H70Z" fill="#708391"/><path d="M160 220H440V900H160Z" fill="#1c2b39"/><path d="M300 220V900M160 780H440" stroke="#b2bfc4" stroke-width="8"/><circle cx="400" cy="650" r="12" fill="#edc17e"/></svg>');
await writeFile(path.join(dir,'assets/index.json'),JSON.stringify({version:1,assets:[{id:'demo',file:'img/demo.svg',type:'image',source:'本仓库程序绘制',license:'仅用于本仓库演示',nature:'生成示意',tags:['公共空间'],review:{foreigners:false,rmb:false,flags:false,religious:false,textInImage:false}}]},null,2));
await writeFile(path.join(dir,'shotPlan.json'),JSON.stringify(plan,null,2));
execFileSync(process.execPath,[path.join(root,'scripts/check-episode.mjs'),dir],{stdio:'inherit'});
if(!process.argv.includes('--prepare-only'))execFileSync(process.execPath,[path.join(root,'scripts/render-episode.mjs'),dir,'--from','0','--to','2','--scale','0.3333333333333333'],{stdio:'inherit'});
console.log(`演示单期已就绪：${dir}`);
