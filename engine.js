export const KEY = 'bside-sejutsu-log-fit-free-v1';
export const metrics = { minutes:'施術時間', work:'勤務時間', requestMinutes:'指名時間', requests:'指名件数', count:'施術人数', sales:'売上', pay:'報酬' };
export const methods = { hour:'60分単価', minute:'1分単価', commission:'売上歩合（％）', fixed:'1件固定', course:'コース別固定', direct:'報酬の直接入力', timeOnly:'施術時間だけ記録' };
export const units = { amount:'入力額 × 設定割合', pct:'割合（％）', hour:'施術60分あたり', count:'施術1件あたり', qty:'入力件数あたり', day:'日あたり', month:'締め期間あたり', manual:'入力金額' };
export const id = () => crypto.randomUUID();
export const num = value => value === '' || value == null ? null : Number(value);
export const pad = n => String(n).padStart(2,'0');
export const iso = d => d.toISOString().slice(0,10);
export const stamp = d => new Date(d+'T00:00:00Z');
export const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const isDate = d => typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && d>='1900-01-01' && d<='2199-12-31' && Number.isFinite(+stamp(d)) && iso(stamp(d))===d;
export const shiftDay = (d,n) => iso(new Date(+stamp(d)+n*86400000));
export const shiftMonth = (m,n) => iso(new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-1+n,1))).slice(0,7);
export const monthEnd = m => shiftDay(shiftMonth(m,1)+'-01',-1);
export const round = (amount, mode='round') => {
  const stable = Number(amount.toFixed(8));
  return mode==='none' ? Math.round(stable*100)/100 : Math[mode](stable);
};
export const sum = (rows, fn) => rows.reduce((n,r)=>n+(fn(r)??0),0);
export const knownSum = (rows, fn) => rows.some(r=>fn(r)!=null) ? sum(rows,fn) : null;
export const clock = (s, end=false) => {
  if (!s) return '';
  const raw = String(s).trim();
  const match = /^(\d{1,2}):(\d\d)$/.exec(raw);
  const digits = /^\d{1,4}$/.test(raw) ? raw.padStart(4,'0') : '';
  const [h,m] = match ? [+match[1],+match[2]] : digits ? [+digits.slice(0,2),+digits.slice(2)] : [99,99];
  if (m>59 || h>23 && !(end&&h===24&&m===0)) throw Error('時刻は 1330 または 13:30 の形式で入力してください。');
  return pad(h)+':'+pad(m);
};
export const clockMinutes = t => +t.slice(0,2)*60 + +t.slice(3);
export function workMinutes(w) {
  if (w.total!=null) return w.total;
  if (!w.start || !w.end) return null;
  const end=clockMinutes(w.end), start=clockMinutes(w.start);
  const difference = end>=start ? end-start : end+1440-start;
  if ((w.breaks??0)>difference) throw Error('休憩時間が勤務時間を超えています。');
  return difference-(w.breaks??0);
}
export const defaults = () => ({
  format:KEY, version:1, stores:[], rows:[], goals:[], showGoals:true, theme:'purple',
  calendar:{dots:true,minutes:true,pay:true},
  kinds:[
    {id:'free',name:'フリー',color:'#d9a713',request:false,personal:false,hidden:false},
    {id:'personal',name:'個人指名',color:'#377ce3',request:true,personal:true,hidden:false},
    {id:'gender',name:'性別指名',color:'#30a170',request:true,personal:false,hidden:false}
  ]
});
export const makeVersion = (method='hour', rate=0) => ({id:id(),from:'',to:'',method,rate,course:''});
export const makePattern = (name='基本報酬',method='hour',rate=0) => ({id:id(),name,hidden:false,versions:[makeVersion(method,rate)]});
export const makeStore = (name,method='hour',rate=0) => ({
  id:id(),name,hidden:false,closing:0, rounding:'round',tax:'asEntered',taxRate:10,
  patterns:[makePattern('基本報酬',method,rate)], items:[], rules:[], auto:false, holidays:[],
  guarantee:{period:'none', rate:0, time:'work', compare:'base', missing:'skip'}
});
export const makeLine = () => ({pattern:'',minutes:null,count:null,kind:'free',course:'',sales:null,direct:null,time:'',memo:'',items:{}});
export const makeDraft = (store,date) => ({
  store,date,status:'work',mode:'summary',lines:[makeLine()],details:[], requests:{},
  requestMinutes:null,personalMinutes:null,work:{start:'',end:'',breaks:null,total:null},items:{},memo:''
});
export function period(date, closing) {
  const month = date.slice(0,7);
  const cutoff = m => closing ? m+'-'+pad(Math.min(closing,+monthEnd(m).slice(8))) : monthEnd(m);
  const label = date>cutoff(month) ? shiftMonth(month,1) : month;
  return {label,from:shiftDay(cutoff(shiftMonth(label,-1)),1),to:cutoff(label)};
}
export const within = (date, item) => (!item.from || item.from<=date) && (!item.to || date<=item.to);
export function versionsFor(pattern,date) {
  return pattern.versions.filter(v=>within(date,v)).sort((a,b)=>b.from.localeCompare(a.from));
}
export function versionWarnings(pattern) {
  const sorted = [...pattern.versions].sort((a,b)=>a.from.localeCompare(b.from));
  const warnings = new Set();
  if (!sorted.length || sorted[0].from || sorted.at(-1).to) warnings.add('単価未設定の期間があります。');
  let end = sorted[0]?.to;
  for (const version of sorted.slice(1)) {
    if (!end || !version.from || version.from<=end) warnings.add('適用期間が重複しています。');
    else if (version.from>shiftDay(end,1)) warnings.add('単価未設定の期間があります。');
    end = end && version.to ? [end,version.to].sort().at(-1) : '';
  }
  return [...warnings];
}
export function progress(state, goal, through='2199-12-31') {
  const rows = state.rows.filter(r=>r.status==='work' && within(r.date,goal) && r.date<=through && (!goal.store||goal.store===r.store));
  const value = knownSum(rows,r=>goal.metric==='pay'?r.calc.normal:r.calc[goal.metric]);
  return {value, achieved:value!=null&&value>=goal.target};
}
function selectPattern(store,line,date,qualified) {
  if (line.pattern) return {pattern:store.patterns.find(p=>p.id===line.pattern),selected:'手動'};
  const time = line.time;
  const day = stamp(date).getUTCDay();
  const matches = rule => {
    if (!within(date,rule)) return false;
    if (rule.condition==='weekday') return day>0 && day<6;
    if (rule.condition==='weekend') return day===0 || day===6;
    if (rule.condition==='holiday') return store.holidays.includes(date);
    if (rule.condition==='goal') return qualified.has(rule.goal);
    if (rule.condition==='time') return Boolean(time && rule.start && rule.end &&
      (rule.start<rule.end ? time>=rule.start && time<rule.end : time>=rule.start || time<rule.end));
    return true;
  };
  const rules = store.auto ? store.rules.filter(r=>matches(r)&&store.patterns.some(p=>p.id===r.pattern&&!p.hidden))
    .sort((a,b)=>b.priority-a.priority) : [];
  const rule = rules[0];
  return {
    pattern:rule ? store.patterns.find(p=>p.id===rule.pattern) : store.patterns.find(p=>!p.hidden),
    selected:rule ? '自動・'+rule.name+'（優先度 '+rule.priority+'）'+(rules.length>1?'／候補 '+rules.length+' 件':'') : '標準',
  };
}
function itemValue(item, input, context) {
  if (item.unit==='manual') return input;
  if (item.unit==='amount' || item.unit==='pct'&&item.basis==='input') return input==null ? null : input*item.value/100;
  if (item.unit==='pct') return context[item.basis]==null ? null : context[item.basis]*item.value/100;
  if (item.unit==='hour') return context.minutes*item.value/60;
  if (item.unit==='count') return context.count==null ? null : context.count*item.value;
  if (item.unit==='qty') return input==null ? null : input*item.value;
  return item.value;
}
const signed = item => item.type==='minus' ? -item.amount : item.amount;
const detailOf = (item, amount) => ({id:item.id,name:item.name,type:item.type,amount});
function dateReached(goal, state, date) {
  return (!goal.from || date>=goal.from) && progress(state,goal,shiftDay(date,-1)).achieved;
}
export function snapshot(state, store, row) {
  const goals = state.goals.filter(g=>(!g.store||g.store===store.id) && dateReached(g,state,row.date));
  return {
    store:structuredClone(store), kinds:structuredClone(state.kinds),
    qualified:goals.map(g=>g.id),
    bonuses:goals.filter(g=>g.bonus>0 && (!g.store ? g.rewardStore===store.id : true) &&
      !state.rows.some(r=>r.store===store.id && r.date!==row.date && r.calc?.bonuses?.includes(g.id)))
      .map(g=>({id:g.id,name:g.name,amount:g.bonus,type:'plus'}))
  };
}
export const timeOnly = calc => calc.lines.length>0 && !calc.warnings.length && calc.lines.every(l=>l.version?.method==='timeOnly');

export function calculate(row,snap) {
  const {store,kinds}=snap;
  const closing=period(row.date,store.closing);
  const blank={minutes:null,work:null,requestMinutes:null,personalMinutes:null,requests:null,count:null,sales:null,pay:null,normal:null,
    base:null,components:[],lines:[],monthly:[],bonuses:[],warnings:[],closing};
  if(row.status==='off')return blank;
  const isDetail=row.mode==='detail';
  const inputs=isDetail?row.details:row.lines;
  const warnings=new Set();
  const qualified=new Set(snap.qualified);
  const lines=inputs.map(line=>{
    const selection=selectPattern(store,line,row.date,qualified);
    const pattern=selection.pattern;
    const versions=pattern?versionsFor(pattern,row.date):[];
    const v=versions[0];
    const count=isDetail?1:line.count;
    const sales=line.sales==null ? null : store.tax==='exclude' ? line.sales/(1+store.taxRate/100) : store.tax==='include'?line.sales*(1+store.taxRate/100):line.sales;
    const minutes=line.minutes??0;
    const skipPay=v?.method==='timeOnly' && versions.length===1;
    let base=null;
    if (v?.method!=='timeOnly'&&line.direct!=null) base=line.direct;
    else if (v?.method!=='timeOnly'&&line.minutes===0&&line.sales==null&&(!count||isDetail)&&!line.course) base=0;
    else if (v && versions.length===1) {
      if(v.method==='hour')base=minutes*v.rate/60;
      if(v.method==='minute')base=minutes*v.rate;
      if(v.method==='commission' && sales!=null)base=sales*v.rate/100;
      if(v.method==='fixed' && count!=null)base=count*v.rate;
      if(v.method==='course' && (!v.course || v.course===line.course) && count!=null)base=count*v.rate;
    }
    if(base==null&&!skipPay) warnings.add(!v ? '施術日の単価が未設定です。' : versions.length>1?'適用単価が重複しています。':'売上・件数・コース名・直接入力額など、報酬計算に必要な項目を確認してください。');
    return {minutes,count,sales,base,pattern:pattern?.name??'',version:v??null,selected:selection.selected,kind:kinds.find(k=>k.id===line.kind),input:line};
  });
  const minutes=sum(lines,l=>l.minutes);
  const work=workMinutes(row.work);
  const count=isDetail?lines.length:lines.every(l=>l.count!=null)?sum(lines,l=>l.count):null;
  const sales=knownSum(lines,l=>l.sales);
  const base=lines.length&&lines.every(l=>l.base!=null)?sum(lines,l=>l.base):null;
  const requests=isDetail
    ? lines.filter(l=>l.kind?.request).length
    : knownSum(kinds.filter(k=>k.request),k=>row.requests[k.id]);
  const requestMinutes=isDetail?sum(lines,l=>l.kind?.request?l.minutes:0):row.requestMinutes;
  const personalMinutes=isDetail?sum(lines,l=>l.kind?.personal?l.minutes:0):row.personalMinutes;
  if(!warnings.size&&lines.length&&lines.every(l=>l.version?.method==='timeOnly'))return {...blank,minutes,work,requests,requestMinutes,personalMinutes,count,sales,lines};
  if(lines.some(l=>l.version?.method==='timeOnly')&&lines.some(l=>l.version?.method!=='timeOnly'))warnings.add('同じ日報で「施術時間だけ記録」と報酬を計算するパターンを併用すると、報酬は保留になります。');
  const components=[];
  const monthly=[];
  const applicable=store.items.filter(item=>!item.hidden&&within(row.date,item));
  const context={minutes,count,sales:lines.every(l=>l.sales!=null)?sales:null,base};
  for(const item of applicable){
    if(item.unit==='month'){monthly.push(item);continue;}
    const linked=item.unit==='qty'&&item.requestKind;
    const values=linked ? [itemValue(item,isDetail?lines.filter(l=>l.kind?.id===linked).length:row.requests[linked],context)]
      : item.scope==='line' && isDetail && (['manual','amount','qty'].includes(item.unit)||item.unit==='pct'&&item.basis==='input')
      ? lines.map(l=>itemValue(item,l.input.items[item.id],l))
      : [itemValue(item,row.items[item.id],context)];
    const amount=knownSum(values,x=>x);
    if(amount!=null)components.push(detailOf(item,amount));
    else if(['pct','count'].includes(item.unit) && item.basis!=='input')warnings.add(item.name+'の計算に必要な売上・基本報酬・件数が未入力です。');
  }
  const additions=sum(components.filter(c=>c.type==='plus'),c=>c.amount);
  const ordinary=base==null?null:base+additions;
  const guarantee=store.guarantee;
  if(base!=null && ['hour','day'].includes(guarantee.period)) {
    const actualTime=guarantee.time==='work'?work:minutes;
    if(guarantee.period==='hour' && actualTime==null)warnings.add('勤務時間が未入力のため時間保証は'+(guarantee.missing==='zero'?'0分で計算しました。':'保留です。'));
    const floor=guarantee.period==='day'?guarantee.rate:actualTime==null&&guarantee.missing!=='zero'?null:(actualTime??0)*guarantee.rate/60;
    const extra=floor==null?0:Math.max(0,floor-(guarantee.compare==='plus'?ordinary:base));
    if(extra)components.push({id:'guarantee',name:'最低保証差額',type:'plus',amount:extra});
  }
  components.push(...snap.bonuses);
  const pending = warnings.size && (base==null || applicable.some(item=>warnings.has(item.name+'の計算に必要な売上・基本報酬・件数が未入力です。')) ||
    guarantee.period==='hour'&&guarantee.time==='work'&&work==null&&guarantee.missing==='skip');
  const pay=base==null||pending?null:round(base+sum(components,signed),store.rounding);
  const normal=base==null||pending?null:round(base+sum(components.filter(c=>!snap.bonuses.some(b=>b.id===c.id)),signed),store.rounding);
  return {minutes,work,requests,requestMinutes,personalMinutes,count,sales,pay,normal,base,components,lines,monthly,
    bonuses:snap.bonuses.map(b=>b.id),warnings:[...warnings],closing};
}
export function monthlyAdjustments(rows) {
  const groups = new Map();
  for(const row of rows.filter(r=>r.status==='work'&&!timeOnly(r.calc))){
    const p=row.calc.closing;
    const key=[row.store,p.from,p.to].join('/');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups.values()].flatMap(group=>{
    group.sort((a,b)=>a.date.localeCompare(b.date));
    const last=group.at(-1);
    const configured=new Map();
    for(const row of group)for(const item of row.calc.monthly)configured.set(item.id,item);
    const components=[...configured.values()].map(item=>detailOf(item,round(item.value,last.snap.store.rounding)));
    const g=last.snap.store.guarantee;
    if(g.period==='month' && group.every(r=>r.calc.pay!=null)){
      const comparable=sum(group,r=>r.calc.base+(g.compare==='plus'?sum(r.calc.components.filter(c=>c.type==='plus'&&!r.calc.bonuses.includes(c.id)),c=>c.amount):0))+
        (g.compare==='plus'?sum(components.filter(c=>c.type==='plus'),c=>c.amount):0);
      const extra=round(Math.max(0,g.rate-comparable),last.snap.store.rounding);
      if(extra)components.unshift({id:'guarantee',name:'最低保証差額',type:'plus',amount:extra});
    }
    return components.map(c=>({...c,store:last.store,closing:last.calc.closing}));
  });
}
export function stats(rows, adjustments=[]) {
  const work=rows.filter(r=>r.status==='work');
  const values=Object.fromEntries([...Object.keys(metrics),'personalMinutes'].map(k=>[k,knownSum(work,r=>r.calc[k])]));
  if(work.some(r=>r.calc.pay==null&&!timeOnly(r.calc)))values.pay=null;
  else if(adjustments.length)values.pay=(values.pay??0)+sum(adjustments,signed);
  const items=new Map();
  for(const component of [...work.flatMap(r=>r.calc.components),...adjustments]){
    const key=[component.id,component.name,component.type].join('/');
    if(!items.has(key))items.set(key,{...component,amount:0});
    items.get(key).amount+=component.amount;
  }
  const worked=new Set(work.map(r=>r.date));
  return {...values,workDays:worked.size,offDays:new Set(rows.filter(r=>r.status==='off'&&!worked.has(r.date)).map(r=>r.date)).size,items:[...items.values()]};
}
