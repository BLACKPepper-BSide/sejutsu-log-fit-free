import { KEY, methods, units, metrics, isDate, calculate, clock } from './engine.js?v=4';

const fail = () => { throw Error('施術ログ Fit Free Ver.1.0 の有効なバックアップではありません。'); };
const assert = ok => { if(!ok)fail(); };
const obj = x => x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const str = (x,max=4000) => typeof x==='string'&&x.length<=max;
const key = x => typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x)&&!Object.hasOwn(Object.prototype,x);
const bool = x => typeof x==='boolean';
const number = (x,min=0,max=1e9) => typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const natural = (x,max) => Number.isInteger(x)&&number(x,0,max);
const optional = (x,fn) => x===null||fn(x);
const list = (xs,max,fn) => Array.isArray(xs)&&xs.length<=max&&xs.every(fn);
const unique = xs => new Set(xs).size===xs.length;
const oneOf = (x,xs) => xs.includes(x);
const day = x => x===''||isDate(x);
const interval = x => day(x.from)&&day(x.to)&&(!x.from||!x.to||x.from<=x.to);
const time = (x,end=false) => typeof x==='string'&&(!x||/^\d\d:\d\d$/.test(x)&&clock(x,end)===x);
const has = (x,xs) => typeof x==='string'&&Object.hasOwn(xs,x);
const record = (x,val) => obj(x)&&Object.entries(x).every(([k,v])=>key(k)&&val(v));
const kinds = xs => list(xs,100,k=>obj(k)&&key(k.id)&&str(k.name,100)&&/^#[0-9a-f]{6}$/i.test(k.color)&&bool(k.request)&&bool(k.personal)&&bool(k.hidden))&&
  unique(xs.map(k=>k.id))&&xs.some(k=>k.id==='free'&&!k.hidden);
const version = v => obj(v)&&key(v.id)&&interval(v)&&has(v.method,methods)&&number(v.rate,0,v.method==='commission'?100:1e9)&&str(v.course,100);
const pattern = p => obj(p)&&key(p.id)&&str(p.name,100)&&bool(p.hidden)&&list(p.versions,100,version)&&p.versions.length&&unique(p.versions.map(v=>v.id));
const item = i => obj(i)&&key(i.id)&&str(i.name,100)&&oneOf(i.type,['plus','minus'])&&has(i.unit,units)&&
  oneOf(i.scope,['day','line'])&&oneOf(i.basis,['input','sales','base'])&&number(i.value,0,1e9)&&bool(i.hidden)&&(i.requestKind==null||i.requestKind===''||key(i.requestKind))&&interval(i);
const rule = r => obj(r)&&key(r.id)&&str(r.name,100)&&key(r.pattern)&&oneOf(r.condition,['weekday','weekend','holiday','time','period','goal'])&&
  number(r.priority,0,1e6)&&interval(r)&&time(r.start)&&time(r.end,true)&&(r.goal===''||key(r.goal))&&
  (r.condition!=='time'||Boolean(r.start&&r.end&&r.start!==r.end))&&(r.condition!=='goal'||key(r.goal));
const guarantee = g => obj(g)&&oneOf(g.period,['none','hour','day','month'])&&number(g.rate)&&oneOf(g.time,['work','minutes'])&&
  oneOf(g.compare,['base','plus'])&&oneOf(g.missing,['skip','zero']);
function store(s){
  return obj(s)&&key(s.id)&&str(s.name,100)&&bool(s.hidden)&&natural(s.closing,31)&&oneOf(s.rounding,['round','floor','ceil','none'])&&
    oneOf(s.tax,['asEntered','exclude','include'])&&number(s.taxRate,0,100)&&bool(s.auto)&&list(s.holidays,5000,isDate)&&
    list(s.patterns,100,pattern)&&s.patterns.some(p=>!p.hidden)&&unique(s.patterns.map(p=>p.id))&&list(s.items,200,item)&&unique(s.items.map(i=>i.id))&&
    list(s.rules,150,rule)&&unique(s.rules.map(r=>r.id))&&s.rules.every(r=>s.patterns.some(p=>p.id===r.pattern))&&guarantee(s.guarantee);
}
const snapshot = s => obj(s)&&store(s.store)&&kinds(s.kinds)&&list(s.qualified,200,key)&&
  list(s.bonuses,200,b=>obj(b)&&key(b.id)&&str(b.name,100)&&b.type==='plus'&&number(b.amount));
const goal = g => obj(g)&&key(g.id)&&str(g.name,100)&&isDate(g.from)&&isDate(g.to)&&interval(g)&&
  (g.store===''||key(g.store))&&(g.rewardStore===''||key(g.rewardStore))&&has(g.metric,metrics)&&number(g.target,.000001)&&number(g.bonus);
const line = l => obj(l)&&(l.pattern===''||key(l.pattern))&&optional(l.minutes,x=>natural(x,1440))&&
  optional(l.count,x=>natural(x,1000))&&key(l.kind)&&str(l.course,100)&&optional(l.sales,number)&&optional(l.direct,number)&&
  time(l.time)&&str(l.memo)&&record(l.items,x=>optional(x,number));
const work = w => obj(w)&&time(w.start)&&time(w.end,true)&&optional(w.breaks,x=>natural(x,1440))&&optional(w.total,x=>natural(x,1440));
function row(r,s){
  return obj(r)&&isDate(r.date)&&s.stores.some(x=>x.id===r.store)&&oneOf(r.status,['work','off'])&&oneOf(r.mode,['summary','detail'])&&
    list(r.lines,150,line)&&r.lines.length&&list(r.details,300,line)&&record(r.requests,x=>optional(x,y=>natural(y,1000)))&&
    optional(r.requestMinutes,x=>natural(x,1440))&&optional(r.personalMinutes,x=>natural(x,1440))&&work(r.work)&&
    record(r.items,x=>optional(x,number))&&str(r.memo)&&snapshot(r.snap)&&r.snap.store.id===r.store&&obj(r.calc);
}
export function validate(s){
  assert(obj(s)&&s.format===KEY&&s.version===1);
  assert(list(s.stores,100,store)&&unique(s.stores.map(x=>x.id))&&(!s.stores.length||s.stores.some(x=>!x.hidden)));
  assert(kinds(s.kinds)&&bool(s.showGoals)&&oneOf(s.theme,['purple','blue','teal','green','orange','gray'])&&
    obj(s.calendar)&&['dots','minutes','pay'].every(k=>bool(s.calendar[k])));
  assert(list(s.goals,200,goal)&&unique(s.goals.map(x=>x.id))&&s.goals.every(g=>[g.store,g.rewardStore].every(k=>!k||s.stores.some(x=>x.id===k))));
  assert(list(s.rows,40000,r=>row(r,s))&&unique(s.rows.map(r=>r.date+'/'+r.store)));
  for(const r of s.rows){
    const calc=calculate(r,r.snap);
    assert(JSON.stringify(r.calc)===JSON.stringify(calc));
  }
  return s;
}
