// 按台词语义自动选用辅助元素：图标、序号徽章、数字计数与比例环。只读文字，不改原文、不编造数据。
export type IconName="transit"|"school"|"hospital"|"shop"|"building"|"tree"|"clock"|"up"|"down"|"home"|"doc"|"family"|"pin"|"car";
const ICONS:[RegExp,IconName][]=[
  [/地铁|通勤|轨道|公交|交通|站/,"transit"],[/学校|学区|教育|上学|幼儿园/,"school"],[/医院|医疗/,"hospital"],
  [/商场|超市|配套|商业|买菜|生活圈/,"shop"],[/物业|电梯|楼道|大堂|楼栋|楼层/,"building"],[/公园|绿化|小区环境|绿地|景观/,"tree"],
  [/早晚|时间|分钟|小时|周期|多久/,"clock"],[/涨|上升|升值|上调/,"up"],[/跌|下降|降价|贬值|下调/,"down"],
  [/居住|住|户型|房子|装修|面积|朝向/,"home"],[/合同|政策|贷款|手续|规划|产权|税/,"doc"],[/家人|孩子|老人|家庭/,"family"],
  [/地段|位置|片区|实地|小区|板块/,"pin"],[/停车|车位|开车/,"car"],
];
// 先看组件文字本身（整词优先），再看原句；关键词前面紧跟否定（不是/不/别/没/无/并非）时不选；
// 涨跌、升降同时出现属于中性说法，不配上涨/下跌图标。
const NEG=/(不是|并非|不|别|没|无|非)[^\s，。]{0,3}$/;
export const iconFor=(...texts:(string|undefined)[]):IconName|undefined=>{
  for(const s of texts){
    if(!s)continue;
    let best:{at:number;name:IconName}|undefined;
    for(const [re,name] of ICONS){
      const g=new RegExp(re.source,"g");let m:RegExpExecArray|null;
      while((m=g.exec(s))){
        if(NEG.test(s.slice(Math.max(0,m.index-5),m.index)))continue;
        if((name==="up"||name==="down")&&/涨跌|升降|起伏/.test(s)&&!/上涨|大涨|下跌|大跌/.test(s))continue;
        if(!best||m.index<best.at)best={at:m.index,name};break;
      }
    }
    if(best)return best.name;
  }
  return undefined;
};
const CN:Record<string,number>={一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10};
export const ordinalOf=(s?:string)=>{const m=s?.match(/第([一二三四五六七八九十])|^(首先)|^(其次)|^(最后)/);if(!m)return undefined;return m[1]?CN[m[1]]:m[2]?1:m[3]?2:undefined;};
// 文字里的数字：可计数（阿拉伯数字或「三成」「七折」这类比例）。返回显示前缀/后缀，供计数动画替换数字部分。
export {numberOf} from "./rules.mjs";
// MG 元素库：每个元素 = 一个实心图形徽标 + 一种信息图形（viz），只对应房地产口播里的一个常见语义。
// 全部不加字；数值只取原文（「三成」→比例 0.3，「40分钟」→表盘 40/60），原文没数字时只做示意形态、不显示数字。
export type Viz="donut"|"gauge"|"bars"|"area"|"grid"|"stars"|"floors"|"plan"|"compass"|"sun"|"distance"|"radius"|"split"|"checklist"|"steps"|"stamp"|"meter"|"hourglass"|"calendar"|"podium"|"key"|"pulse";
export type Glyph="house"|"building"|"metro"|"school"|"hospital"|"bag"|"tree"|"clock"|"up"|"down"|"doc"|"family"|"pin"|"car"|"key"|"shield"|"star"|"sun"|"compass"|"elevator"|"warning"|"calendar"|"area"|"stairs"|"bank"|"receipt"|"search"|"stamp"|"flame"|"leaf"|"bed"|"hourglass"|"podium"|"check";
export type MgDef={id:string;name:string;re:RegExp;glyph:Glyph;viz:Viz;opts?:Record<string,unknown>};
export const MG_LIBRARY:MgDef[]=[
  // 价格与资金
  {id:"price-up",name:"房价上行",re:/涨|升值|上涨|涨幅/,glyph:"up",viz:"area",opts:{dir:"up"}},
  {id:"price-down",name:"房价下行",re:/跌|降价|下行|回调/,glyph:"down",viz:"area",opts:{dir:"down"}},
  {id:"price-swing",name:"涨跌起伏",re:/涨跌|行情|走势|波动/,glyph:"flame",viz:"area",opts:{dir:"flat"}},
  {id:"down-payment",name:"首付比例",re:/首付/,glyph:"house",viz:"donut"},
  {id:"monthly",name:"月供节奏",re:/月供|还款|每个月/,glyph:"calendar",viz:"calendar"},
  {id:"rate",name:"利率刻度",re:/利率|LPR|利息/,glyph:"bank",viz:"gauge"},
  {id:"loan",name:"贷款年限",re:/贷款|房贷|按揭|公积金/,glyph:"bank",viz:"hourglass"},
  {id:"tax",name:"税费构成",re:/税|契税|费用|中介费/,glyph:"receipt",viz:"bars",opts:{n:3}},
  {id:"total",name:"总价区间",re:/总价|预算|价格|房价/,glyph:"receipt",viz:"meter"},
  {id:"invest",name:"投资热度",re:/赌|投机|炒房|投资/,glyph:"flame",viz:"meter",opts:{hot:true}},
  // 户型与房屋
  {id:"layout",name:"户型分区",re:/户型|格局|几室|卧室|客厅|居住|住的/,glyph:"bed",viz:"plan"},
  {id:"area",name:"面积大小",re:/面积|平米|平方|㎡|大小/,glyph:"area",viz:"grid",opts:{cells:12}},
  {id:"floor",name:"楼层位置",re:/楼层|高层|低层|几楼|层高/,glyph:"stairs",viz:"floors"},
  {id:"orient",name:"朝向",re:/朝向|朝南|南北|通透/,glyph:"compass",viz:"compass"},
  {id:"light",name:"采光日照",re:/采光|日照|阳光|光线/,glyph:"sun",viz:"sun"},
  {id:"efficiency",name:"得房率",re:/得房率|公摊|实用率/,glyph:"area",viz:"donut"},
  {id:"decor",name:"装修状态",re:/装修|毛坯|精装/,glyph:"house",viz:"bars",opts:{n:4}},
  // 位置与配套
  {id:"commute",name:"通勤距离",re:/通勤|上班|路程/,glyph:"metro",viz:"distance"},
  {id:"metro",name:"地铁站点",re:/地铁|轨道|站点|公交/,glyph:"metro",viz:"steps",opts:{n:4}},
  {id:"minutes",name:"时间表盘",re:/\d+\s*分钟|\d+\s*小时|半小时/,glyph:"clock",viz:"gauge"},
  {id:"school",name:"学区半径",re:/学区|学校|上学|幼儿园|教育/,glyph:"school",viz:"radius"},
  {id:"hospital",name:"医疗半径",re:/医院|医疗|看病/,glyph:"hospital",viz:"radius"},
  {id:"amenity",name:"生活配套圈",re:/配套|商场|超市|买菜|生活圈|商业/,glyph:"bag",viz:"radius"},
  {id:"park",name:"绿化占比",re:/公园|绿化|绿地|景观|环境/,glyph:"leaf",viz:"donut"},
  {id:"location",name:"地段定位",re:/地段|位置|片区|板块|实地|走一走/,glyph:"pin",viz:"radius",opts:{pin:true}},
  {id:"traffic",name:"交通路网",re:/交通|高架|开车|堵车|路网/,glyph:"car",viz:"distance"},
  // 小区与物业
  {id:"property",name:"物业评分",re:/物业|服务|管理/,glyph:"shield",viz:"stars"},
  {id:"community",name:"小区楼栋",re:/小区|楼栋|社区/,glyph:"building",viz:"bars",opts:{n:5}},
  {id:"parking",name:"车位配比",re:/车位|停车|车库/,glyph:"car",viz:"grid",opts:{cells:10}},
  {id:"elevator",name:"电梯楼道",re:/电梯|楼道|大堂/,glyph:"elevator",viz:"floors"},
  {id:"security",name:"安全安保",re:/安保|安全|门禁/,glyph:"shield",viz:"pulse"},
  {id:"density",name:"容积密度",re:/容积率|密度|楼间距/,glyph:"building",viz:"bars",opts:{n:4}},
  {id:"neighbor",name:"邻里家庭",re:/家人|孩子|老人|家庭|邻居|业主/,glyph:"family",viz:"pulse"},
  // 对比与判断
  {id:"new-vs-old",name:"新房二手对比",re:/新房|二手|次新/,glyph:"building",viz:"split"},
  {id:"before-after",name:"前后观念对比",re:/以前|现在|过去|如今/,glyph:"podium",viz:"split"},
  {id:"pitfall",name:"避坑清单",re:/避坑|踩坑|后悔|陷阱|注意|别买|不要/,glyph:"warning",viz:"checklist",opts:{bad:true}},
  {id:"checklist",name:"要点清单",re:/三件事|几点|清单|要点|先想清楚|看清楚/,glyph:"check",viz:"checklist"},
  {id:"inspect",name:"实地看房",re:/看房|细节|看出|仔细/,glyph:"search",viz:"pulse"},
  {id:"rank",name:"优先排序",re:/第一|首先|优先|最重要|排第/,glyph:"podium",viz:"podium"},
  // 交易流程
  {id:"process",name:"交易流程",re:/流程|步骤|网签|过户|放款/,glyph:"doc",viz:"steps",opts:{n:5}},
  {id:"sign",name:"签约盖章",re:/签约|合同|出手|下定|定金/,glyph:"stamp",viz:"stamp"},
  {id:"handover",name:"交房钥匙",re:/交房|入住|钥匙|收房/,glyph:"key",viz:"key"},
  {id:"period",name:"周期时长",re:/周期|多久|几年|年限|长期/,glyph:"hourglass",viz:"hourglass"},
  {id:"policy",name:"政策文件",re:/政策|规划|产权|限购/,glyph:"doc",viz:"pulse"},
];
// 按镜头文字匹配元素：组件文字优先于原句，同一种 viz 只出现一次，最多 max 个。
export function mgPicks(texts:(string|undefined)[],max=3,skip:string[]=[]):MgDef[]{
  const out:MgDef[]=[],seen=new Set<string>(skip);
  for(const s of texts){if(!s)continue;
    const hits=MG_LIBRARY.map(d=>{const m=s.match(d.re);return m&&(d.id==="pitfall"||!NEG.test(s.slice(Math.max(0,m.index!-5),m.index)))?{d,at:m.index!}:null}).filter(Boolean) as {d:MgDef;at:number}[];
    hits.sort((a,b)=>a.at-b.at);
    for(const {d} of hits){if(out.length>=max)return out;if(seen.has(d.viz)||out.some(x=>x.id===d.id))continue;seen.add(d.viz);out.push(d);}
  }
  return out;
}
export type MgPick={balance?:boolean;steps?:boolean;marks?:boolean[]};
export const negative=(s?:string)=>!!s&&/不是|并非|别|不要|不能|没有/.test(s);
export function mgFor(scene:{kind:string;items:{text:string;sourceText:string}[]}):MgPick{
  const pick:MgPick={};
  if(scene.kind==="compare")pick.balance=true;
  if(scene.kind==="cards"&&scene.items.length>1)pick.steps=true;
  if(scene.kind==="sticker"||scene.kind==="compare")pick.marks=scene.items.map((it,i)=>scene.kind==="compare"?i===1:!negative(it.text||it.sourceText));
  return pick;
}
