import {KEY,metrics,methods,units,id,num,pad,stamp,today,isDate,shiftMonth,monthEnd,clock,sum,defaults,makeVersion,makePattern,makeStore,makeLine,makeDraft,period,versionWarnings,progress,snapshot,calculate,timeOnly,monthlyAdjustments,stats,within} from './engine.js?v=4';
import {validate} from './state.js?v=4';

const now=today();
const app=document.querySelector('#app');
const info=document.querySelector('#notice');
const weekdays=['日','月','火','水','木','金','土'];
const themes={
  purple:['パープル','#714e93','#8664a5','#f1e9f8'],
  blue:['ブルー','#295891','#497ab6','#e6effa'],
  teal:['青緑','#17665f','#3c837b','#e2f2ef'],
  green:['グリーン','#3a652c','#638957','#eaf3e6'],
  orange:['オレンジ','#8e4a18','#ad662d','#fbeedf'],
  gray:['グレー','#515b68','#6c7787','#edf0f4']
};
let raw=null,state=defaults(),readError=false;
try {
  raw=localStorage.getItem(KEY);
  if(raw!==null)state=validate(JSON.parse(raw));
} catch {readError=true;}
let tab='entry',month=now.slice(0,7),viewDate='',reviewMonth=month,chartMetric='minutes',storeFilter='',basis='calendar';
const firstStore=state.stores.find(s=>!s.hidden);
const todayRow=state.rows.find(r=>r.date===now&&r.store===firstStore?.id);
let draft=todayRow?structuredClone(todayRow):firstStore?makeDraft(firstStore.id,now):null;
let dirty=false, latest=false, noticeTimer, writing=false;
const clone=x=>structuredClone(x);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const fmt=(x,dec=2)=>x==null?'—':x.toLocaleString('ja-JP',{maximumFractionDigits:dec});
const yen=x=>x==null?'—':fmt(x)+'円';
const privacyLink='<p class="muted"><a href="./privacy.html" target="_blank" rel="noopener">プライバシーポリシー（施術ログ Fit Free）</a></p>';
const mins=x=>x==null?'—':x<60?fmt(x)+'分':Math.floor(x/60)+'時間'+(x%60?x%60+'分':'');
const calMins=x=>x<60?x+'分':Math.floor(x/60)+'h'+(x%60?x%60+'m':'');
const isTime=k=>['minutes','work','requestMinutes','personalMinutes'].includes(k);
const metric=(k,x)=>isTime(k)?mins(x):['sales','pay'].includes(k)?yen(x):x==null?'—':fmt(x)+(k==='count'?'人':'件');
const option=(val,caption,selected)=>'<option value="'+esc(val)+'"'+(String(val)===String(selected)?' selected':'')+'>'+esc(caption)+'</option>';
const opts=(map,selected)=>Object.entries(map).map(([v,t])=>option(v,t,selected)).join('');
const field=(label,input)=>'<label class="field"><span>'+esc(label)+'</span>'+input+'</label>';
const input=(n,v='',type='text',extra='')=>'<input name="'+esc(n)+'" type="'+type+'" value="'+esc(v)+'" '+extra+'>';
const text=(n,v,extra='')=>input(n,v,'text','maxlength="100" '+extra);
const number=(n,v,max=1000000000,step='any',extra='')=>input(n,v,'number','min="0" max="'+max+'" step="'+step+'" inputmode="'+(step==='1'?'numeric':'decimal')+'" '+extra);
const date=(n,v,required=false)=>input(n,v,'date','min="1900-01-01" max="2199-12-31" '+(required?'required':''));
const clockInput=(n,v)=>text(n,v,'maxlength="5" inputmode="numeric" placeholder="例 1330"');
const select=(n,o)=>'<select name="'+esc(n)+'">'+o+'</select>';
const check=(n,label,v)=>'<label class="check"><input type="checkbox" name="'+esc(n)+'"'+(v?' checked':'')+'>'+esc(label)+'</label>';
const area=(n,v)=>'<textarea name="'+esc(n)+'" maxlength="4000">'+esc(v)+'</textarea>';
const action=(label,cmd,extra='',cl='')=>'<button type="button" class="'+cl+'" data-act="'+cmd+'" '+extra+'>'+label+'</button>';
const saveButton=(label='設定を保存')=>'<button type="submit" class="primary">'+label+'</button>';
const panel=(title,body,cl='')=>'<section class="panel '+cl+'">'+(title?'<h2>'+title+'</h2>':'')+body+'</section>';
const details=(title,body,key='',open=false)=>'<details data-key="'+esc(key)+'"'+(open?' open':'')+'><summary>'+title+'</summary><div class="disclosure">'+body+'</div></details>';
const grid=(...parts)=>'<div class="grid">'+parts.join('')+'</div>';
const rowHtml=(label,value)=>'<div class="lineitem"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
const ad='<aside class="ad no-print" aria-label="広告枠">広告枠</aside>';
const storeBy=k=>state.stores.find(s=>s.id===k);
const existing=(d,s)=>state.rows.find(r=>r.date===d&&r.store===s);
const activeStores=()=>state.stores.filter(s=>!s.hidden);
const storeOpts=(v,all=false)=> (all?option('','全店舗',v):'')+
  state.stores.filter(s=>all||!s.hidden||s.id===v).map(s=>option(s.id,s.name+(s.hidden?'（非表示）':''),v)).join('');
const form=(kind,body,attrs='')=>'<form class="stack" data-form="'+kind+'" '+attrs+'>'+body+'</form>';
const labelMonth=m=>+m.slice(0,4)+'年'+ +m.slice(5)+'月';
const asText=(n,f)=>String(f.get(n)??'').trim();
const asNumber=(n,f)=>num(asText(n,f));
const verify=(test,message)=>{if(!test)throw Error(message);};
const by=(list,k)=>list.find(r=>r.id===k);
const data=(n,v)=>' data-'+n+'="'+esc(v)+'"';
const signed=c=>c.type==='minus'?-c.amount:c.amount;

function toast(message,error=false){
  clearTimeout(noticeTimer);
  info.textContent=message;
  info.classList.toggle('error',error);
  noticeTimer=setTimeout(()=>info.textContent='',error?8500:3300);
}
async function update(next,message='設定を保存しました。',recover=false){
  verify(!writing,'保存処理中です。');
  writing=true;
  try{
    const perform=()=>{
      verify(!readError||recover,'保存データを読み込めません。設定からバックアップを復元してください。');
      verify(localStorage.getItem(KEY)===raw,'別の画面で更新されました。ページを開き直してください。');
      validate(next);
      const nextRaw=JSON.stringify(next);
      try{localStorage.setItem(KEY,nextRaw);}catch{throw Error('保存できませんでした。端末の空き容量やブラウザーの保存設定を確認してください。');}
      raw=nextRaw;state=next;readError=false;
    };
    if(navigator.locks)await navigator.locks.request(KEY,perform);else perform();
    if(message)toast(message);
  }finally{writing=false;}
}
function load(d,s){
  const saved=existing(d,s);
  draft=saved?clone(saved):makeDraft(s,d);
  dirty=false;latest=false;
}
function move(next){
  if(tab==='entry'&&dirty&&!confirm('未保存の入力を破棄して移動しますか？'))return;
  if(tab==='entry'&&dirty)load(draft.date,draft.store);
  tab=next;
  window.scrollTo(0,0);
  render();
}
function settingsFor(){
  const saved=existing(draft.date,draft.store);
  if(saved&&!latest)return saved.snap;
  return snapshot(state,storeBy(draft.store),draft);
}
function rateChoice(s,line){
  return select('pattern',option('',s.auto?'自動で選択':'標準を使用',line.pattern)+s.patterns.filter(p=>!p.hidden||p.id===line.pattern)
    .map(p=>option(p.id,p.name+(p.hidden?'（非表示）':''),line.pattern)).join(''));
}
function entryItems(s,scope,values,individual=false){
  return s.items.filter(i=>!i.hidden&&within(draft.date,i)&&
    (['amount','manual','qty'].includes(i.unit)&&!i.requestKind||i.unit==='pct'&&i.basis==='input'))
    .filter(i=>individual?(i.scope==='line'):(draft.mode!=='detail'||i.scope!=='line'))
    .filter(i=>scope===i.type).map(i=>field(i.name+(i.unit==='qty'?'（件数）':'（円）'),number('item:'+i.id,values[i.id],i.unit==='qty'?1000:1e9,i.unit==='qty'?'1':'any'))).join('');
}
function lineFields(l,index,snap,isDetail){
  const s=snap.store;
  let lineTime='';
  try{lineTime=clock(l.time);}catch{/* The estimate reports invalid input. */}
  const estimateLine={...l,time:lineTime};
  const p=calculate({...draft,mode:isDetail?'detail':'summary',lines:[estimateLine],details:[estimateLine],items:{},work:{},status:'work'},
    {...snap,bonuses:[],store:{...s,items:[],guarantee:{period:'none'}}}).lines[0];
  const possible=isDetail||s.auto?s.patterns:s.patterns.filter(p=>p.id===l.pattern||!l.pattern&&!p.hidden&&p===s.patterns.find(q=>!q.hidden));
  const uses=method=>p?.version?.method===method||(!p?.version&&possible.some(x=>x.versions.some(v=>v.method===method)));
  const multiple=s.patterns.filter(p=>!p.hidden).length>1||s.auto||l.pattern;
  const kindOptions=snap.kinds.filter(k=>!k.hidden||k.id===l.kind).map(k=>option(k.id,k.name,l.kind)).join('');
  const history=[...new Set(state.rows.filter(r=>r.store===s.id).flatMap(r=>(r.mode==='detail'?r.details:r.lines).map(l=>l.course)).filter(Boolean))].slice(-70);
  const itemFields=isDetail?entryItems(s,'plus',l.items,true)+entryItems(s,'minus',l.items,true):'';
  const heading=isDetail?'施術 '+(index+1):draft.lines.length>1?'報酬内訳 '+(index+1):'';
  return '<div class="'+(heading?'subpanel ':'')+'stack" data-line="'+index+'">'+(heading?'<div class="row between"><strong>'+heading+'</strong>'+
    ((isDetail||draft.lines.length>1)?action('削除','remove-line',data('index',index),'compact danger'):'')+'</div>':'')+
    grid(field(!isDetail&&draft.lines.length===1?'合計施術時間（分）':'施術時間（分）',number('minutes',l.minutes,1440,'1','placeholder="例 60"')),
      multiple?field('報酬パターン',rateChoice(s,l)):'',isDetail?field('施術区分',select('kind',kindOptions)):'',
      !isDetail&&(uses('fixed')||uses('course'))?field('施術人数（件数）',number('count',l.count,1000,'1')):'',
      uses('commission')?field('施術売上（円）',number('sales',l.sales)):'',
      uses('direct')?field('報酬の直接入力（円）',number('direct',l.direct)):'',
      uses('course')?field('コース名',text('course',l.course,'list="course-history"')):'',
      isDetail||s.auto?field(isDetail?'施術開始（任意）':'適用の開始時刻（任意）',clockInput('time',l.time)):'',
      ...[itemFields])+
    (multiple||uses('commission')||uses('direct')?'<p class="muted" data-selection="'+index+'">'+esc(selectionLabel(p))+'</p>':'')+
    details('コース・売上・詳細',(!uses('course')?field('コース名（任意）',text('course',l.course,'list="course-history"')):'')+
      (!uses('commission')?field('売上（円・任意）',number('sales',l.sales)):'')+
      (!uses('direct')&&!uses('timeOnly')?field('報酬の直接入力（円・任意）',number('direct',l.direct)):'')+
      (!isDetail&&!uses('fixed')&&!uses('course')?field('施術人数（任意）',number('count',l.count,1000,'1')):'')+
      (isDetail?field('施術メモ',area('memo',l.memo)):''),'line-'+index)+
    (index===0?'<datalist id="course-history">'+history.map(c=>option(c,c,'')).join('')+'</datalist>':'')+'</div>';
}
function selectionLabel(line){
  if(!line)return '';
  const v=line.version;
  return [line.pattern,line.selected,v&&(methods[v.method]+(['direct','timeOnly'].includes(v.method)?'':' '+fmt(v.rate)))].filter(Boolean).join(' ／ ');
}
const rateHints={
  hour:['60分あたり（円）','例 2200'],
  minute:['1分あたり（円）','例 42.5'],
  commission:['歩合率（％）','例 45'],
  fixed:['1件あたり（円）','例 2500'],
  course:['対象コース1件あたり（円）','例 3000']
};
function basicRateFields(){
  return grid(field('基本報酬方式',select('method',opts(methods,'hour'))),
    field(rateHints.hour[0],number('rate','',1e9,'any','placeholder="例 2200" required')));
}
function syncBasicRate(el){
  const hint=rateHints[el.value];
  const rate=el.form.elements.rate;
  const label=rate.closest('label');
  rate.disabled=!hint;
  rate.required=Boolean(hint);
  rate.max=el.value==='commission'?100:1e9;
  label.hidden=!hint;
  if(hint){
    label.firstElementChild.textContent=hint[0];
    rate.placeholder=hint[1];
  }
  const extras=el.form.querySelector('[data-key="setup-items"]');
  if(extras)extras.hidden=el.value==='timeOnly';
}
function setup(){
  const examples=['個人指名料','性別指名料','施設利用料','材料費','システム利用料'];
  return '<h1>はじめての設定</h1>'+panel('店舗の基本報酬',form('setup',
    field('店舗名',text('name','','required placeholder="例 ○○店"'))+
    basicRateFields()+
    '<p class="muted">報酬が分からない場合は「施術時間だけ記録」を選べます。日報の保存後も、設定から今後の報酬方式を変更できます。</p>'+
    details('契約別の入力例（架空）',setupExamples(),'setup-examples')+
    details('使用する追加報酬・控除（任意）',examples.map((name,i)=>grid(check('use'+i,name,false),field(i===4?'割合（％）':i<2?'1件あたり（円）':'60分あたり（円）',number('val'+i,'')))).join(''),'setup-items')+
    saveButton('日報入力を始める')+privacyLink));
}
function entry(){
  if(!draft)return setup();
  const snap=settingsFor(),s=snap.store;
  const saved=existing(draft.date,draft.store);
  const selectStore=select('store',storeOpts(draft.store));
  const status='<div class="seg">'+action('出勤','status','data-value="work" aria-pressed="'+(draft.status==='work')+'"')+
    action('休み','status','data-value="off" aria-pressed="'+(draft.status==='off')+'"')+'</div>';
  const recorded=state.rows.filter(r=>r.date===draft.date&&r.store!==draft.store);
  const other=recorded.length?'<div class="row">'+recorded.map(r=>action(esc(storeBy(r.store).name),'open-record',data('date',r.date)+data('store',r.store),'compact')).join('')+'</div>':'';
  const individual=draft.mode==='detail';
  const inputs=individual?draft.details:draft.lines;
  const adjustments=entryItems(s,'plus',draft.items,false)+entryItems(s,'minus',draft.items,false);
  const req=!individual?snap.kinds.filter(k=>k.request&&!k.hidden).map(k=>
    '<div class="counter">'+action('−','counter',data('kind',k.id)+data('delta',-1)+' aria-label="'+esc(k.name+'を1件減らす')+'"')+
    field(k.name+'（件）',number('req:'+k.id,draft.requests[k.id],1000,'1','placeholder="—"'))+
    action('＋','counter',data('kind',k.id)+data('delta',1)+' aria-label="'+esc(k.name+'を1件増やす')+'"')+'</div>').join(''):'';
  const work=draft.work;
  const workFields=grid(field('勤務開始',clockInput('start',work.start)),field('勤務終了',clockInput('end',work.end)),
    field('休憩（分）',number('breaks',work.breaks,1440,'1')),field('勤務時間の直接入力（分）',number('total',work.total,1440,'1')))+
    (!individual?grid(field('指名時間（分）',number('requestMinutes',draft.requestMinutes,1440,'1')),
      field('個人指名時間（分）',number('personalMinutes',draft.personalMinutes,1440,'1'))):'');
  const workUI=panel('施術記録',
    '<div class="seg">'+action('まとめ入力','mode','data-value="summary" aria-pressed="'+!individual+'"')+
    action('個別入力','mode','data-value="detail" aria-pressed="'+individual+'"')+'</div>'+
    '<div class="stack">'+inputs.map((l,i)=>lineFields(l,i,snap,individual)).join('')+
    (individual||s.patterns.filter(p=>!p.hidden).length>1?action(individual?'＋ 施術を追加':'＋ 報酬内訳を追加','add-line'):'')+
    (req?grid(req):'')+'</div>'+
    (adjustments?'<div class="subpanel"><h3>追加報酬・控除</h3>'+grid(adjustments)+'</div>':'')+
    details('勤務時間・指名時間（任意）',workFields,'work'));
  return '<h1>入力</h1>'+form('daily',panel('',grid(field('日付',date('date',draft.date,true)),field('店舗',selectStore))+
      '<div class="actions">'+status+other+'</div>')+
    (draft.status==='work'?workUI:'')+
    panel('',details('メモ（任意）',field('日報メモ',area('note',draft.memo)),'note',Boolean(draft.memo)))+
    (draft.status==='work'?'<div id="estimate">'+estimate()+'</div>':'')+
    (saved&&draft.status==='work'?'<div class="row no-print"><span class="muted">'+(latest?'現在の設定で再計算します。':'保存時の単価・条件を使用しています。')+'</span>'+
      action(latest?'保存時の設定に戻す':'現在の設定を使う','reprice','','compact')+'</div>':'')+
    '<div class="row actions">'+saveButton('日報を保存')+(saved?action('日報を削除','delete-daily','','danger'):'')+'</div>');
}
function normalize(inputRow){
  const result=clone(inputRow);
  result.work.start=clock(result.work.start);
  result.work.end=clock(result.work.end,true);
  result.lines.forEach(l=>l.time=clock(l.time));
  result.details.forEach(l=>l.time=clock(l.time));
  return result;
}
function estimate(){
  try{
    const calc=calculate(normalize(draft),settingsFor());
    return panel('',grid('<div><small>施術時間</small><div class="value">'+mins(calc.minutes)+'</div></div>',
      '<div><small>報酬目安</small><div class="value">'+(timeOnly(calc)?'計算なし':yen(calc.pay))+'</div></div>')+
      (calc.warnings.length?'<p class="inline-error">'+esc(calc.warnings.join(' '))+'</p>':''),'hero');
  }catch(e){return panel('報酬目安','<p class="inline-error">'+esc(e.message)+'</p>','hero');}
}
function monthRows(m,mode='calendar',store=''){
  return state.rows.filter(r=>(!store||r.store===store)&&(mode==='calendar'?r.date.startsWith(m):r.calc.closing.label===m));
}
function monthAdjust(m,store=''){
  return monthlyAdjustments(state.rows).filter(c=>c.closing.label===m&&(!store||c.store===store));
}
function calendarTotals(m){return stats(monthRows(m),monthAdjust(m));}
function displayStats(s,includeDays=true){
  return ['minutes','pay','requests','requestMinutes','sales','work','count'].map(k=>rowHtml(k==='pay'?'報酬目安':metrics[k],metric(k,s[k]))).join('')+
    (includeDays?rowHtml('出勤日数',s.workDays+'日')+rowHtml('休日日数',s.offDays+'日'):'');
}
function summaryHero(t){
  return panel('',grid('<div><small>合計施術時間</small><div class="value">'+mins(t.minutes)+'</div></div>',
    '<div><small>報酬目安</small><div class="value">'+yen(t.pay)+'</div></div>'),'hero');
}
function dot(kind){
  return '<i class="dot" style="--dot:'+esc(kind.color)+'"></i>';
}
function calendar(){
  let html=weekdays.map(w=>'<div class="dow">'+w+'</div>').join('')+'<div></div>'.repeat(stamp(month+'-01').getUTCDay());
  const monthData=monthRows(month,'calendar',storeFilter);
  const knownKinds=new Map(state.kinds.filter(k=>!k.hidden).map(k=>[k.id+'/'+k.name+'/'+k.color,k]));
  for(let d=1;d<=+monthEnd(month).slice(8);d++){
    const dateKey=month+'-'+pad(d);
    const rows=monthData.filter(r=>r.date===dateKey);
    const total=stats(rows);
    const working=total.workDays>0;
    const off=total.offDays>0;
    const kinds=rows.filter(r=>r.status==='work'&&r.mode==='detail').flatMap(r=>r.calc.lines.map(l=>l.kind)).filter(Boolean);
    for(const k of kinds)knownKinds.set(k.id+'/'+k.name+'/'+k.color,k);
    const noPay=working&&rows.filter(r=>r.status==='work').every(r=>timeOnly(r.calc));
    const pay=noPay?'':total.pay==null?'未確定':yen(total.pay);
    const displayed=pay.length>=8&&total.pay!=null?String(total.pay)+'円':pay;
    const title=dateKey+(working?' 出勤 '+calMins(total.minutes)+(pay?' 報酬目安 '+pay:' 報酬計算なし'):off?' 休み':' 未入力');
    html+=action('<strong>'+d+'</strong>'+
      (state.calendar.dots&&kinds.length?'<span class="dots" aria-hidden="true">'+kinds.map(dot).join('')+'</span>':'')+
      (off?'<small>休み</small>':working?
        (state.calendar.minutes?'<small>'+calMins(total.minutes)+'</small>':total.minutes===0?'<small>施術0分</small>':'')+
        (state.calendar.pay&&pay?'<small class="pay'+(displayed.length>=8?' wide-pay':'')+'" data-day-pay>'+esc(displayed)+'</small>':''):''),
      'day',data('date',dateKey)+' aria-label="'+esc(title)+'" title="'+esc(title)+'"',
      'day '+(off?'off':working?(total.minutes===0?'zero':'work'):'empty')+(dateKey===viewDate?' selected':'')+(dateKey===now?' today':''));
  }
  return '<div class="calendar">'+html+'</div>'+(state.calendar.dots?'<div class="legend">'+
    [...knownKinds.values()].map(k=>'<span>'+dot(k)+esc(k.name)+'</span>').join('')+'</div>':'');
}
function recordsForDay(){
  if(!viewDate)return '';
  const rows=state.rows.filter(r=>r.date===viewDate&&(!storeFilter||storeFilter===r.store));
  const usable=storeBy(storeFilter)?.hidden?'':storeFilter;
  return panel(viewDate+' の記録',rows.map(r=>'<div class="subpanel">'+rowHtml(storeBy(r.store).name,r.status==='off'?'休み':mins(r.calc.minutes)+(timeOnly(r.calc)?'':' ／ '+yen(r.calc.pay)))+
    (r.memo?'<p class="memo">'+esc(r.memo)+'</p>':'')+
    (r.calc.lines.length?details('施術・単価の内訳',r.calc.lines.map(l=>rowHtml(l.input.course||selectionLabel(l),mins(l.minutes)+' ／ '+yen(l.base))).join('')+
      r.calc.components.map(c=>rowHtml(c.name,yen(signed(c)))).join('')+
      (r.calc.warnings.length?'<p class="inline-error">'+esc(r.calc.warnings.join(' '))+'</p>':''),'saved-'+r.store):'')+
    action('編集','open-record',data('date',r.date)+data('store',r.store),'compact')+'</div>').join('')+
    (!rows.length?'<p class="muted">未入力</p>':'')+
    (activeStores().length?action('日報を入力','open-record',data('date',viewDate)+data('store',usable||activeStores()[0].id),'primary'):''));
}
function monthScreen(){
  const rows=monthRows(month,basis,storeFilter);
  const adjustments=basis==='closing'?monthAdjust(month,storeFilter):[];
  const totals=stats(rows,adjustments);
  const stores=state.stores.filter(s=>storeFilter?s.id===storeFilter:!s.hidden||rows.some(r=>r.store===s.id));
  const periods=stores.map(s=>{
    const known=new Map(rows.filter(r=>r.store===s.id).map(r=>[r.calc.closing.from+'/'+r.calc.closing.to,r.calc.closing]));
    const actual=known.size?[...known.values()]:[period(month+'-01',s.closing)];
    return actual.map(p=>'<p class="muted">'+esc(s.name)+'　'+p.from+' 〜 '+p.to+'</p>').join('');
  }).join('');
  return '<h1>月間記録</h1>'+ad+
    panel('', '<div class="row between no-print">'+action('‹','month-back','aria-label="前の月"')+
      '<div class="grow">'+field('表示月',input('month',month,'month','min="1900-01" max="2199-12"'))+'</div>'+action('›','month-next','aria-label="次の月"')+'</div>'+
      '<div class="actions">'+grid(field('店舗',select('filter',storeOpts(storeFilter,true))),
        field('集計期間',select('basis',opts({calendar:'暦月',closing:'店舗別の締め期間'},basis))))+'</div>'+
      (basis==='closing'?'<div class="periods">'+periods+'</div>':'<p class="muted actions">月単位の控除・追加報酬・保証は「店舗別の締め期間」に反映されます。</p>'))+
    summaryHero(totals)+
    panel('月間カレンダー',calendar(),'cal-panel')+recordsForDay()+
    panel('月間内訳',rowHtml('出勤日数',totals.workDays+'日')+rowHtml('休日日数',totals.offDays+'日')+
      rowHtml('指名件数',metric('requests',totals.requests))+
      ['plus','minus'].map(type=>details(type==='plus'?'追加報酬':'控除',totals.items.filter(c=>c.type===type).map(c=>rowHtml(c.name,yen(signed(c)))).join('')||'<p class="muted">該当する記録なし</p>',type,true)).join(''))+
    panel('出力','<div class="row">'+action('月間CSV','csv')+action('時間帯別CSV','hourly')+action('印刷・PDF保存','print')+'</div>','no-print');
}
function goalCard(g){
  const {value,achieved}=progress(state,g,now);
  const percent=value==null?0:100*value/g.target;
  const remaining=Math.max(0,Math.round((+stamp(g.to)-+stamp(now))/86400000)+1);
  const status=achieved?'達成':now<g.from?'開始前':now>g.to?'終了':value==null?'未記録':'進行中';
  return '<div class="subpanel"><div class="row between"><strong>'+esc(g.name)+'</strong><span class="chip">'+status+'</span></div>'+
    '<p class="muted">'+esc(g.store?storeBy(g.store)?.name:'全店舗')+'　'+g.from+' 〜 '+g.to+'</p>'+
    rowHtml(metrics[g.metric],metric(g.metric,value)+' ／ '+metric(g.metric,g.target))+
    '<progress max="100" value="'+Math.min(100,percent)+'" aria-label="目標達成率"></progress>'+
    '<p class="muted">'+(value==null?'達成率 —':fmt(percent,1)+'%')+'　残り '+metric(g.metric,Math.max(0,g.target-(value??0)))+'　残り '+remaining+'日</p></div>';
}
function rankings(){
  const work=state.rows.filter(r=>r.status==='work');
  const dates=[...new Set(work.map(r=>r.date))];
  const months=[...new Set(work.map(r=>r.date.slice(0,7)))];
  const dayData=dates.map(d=>[d,stats(work.filter(r=>r.date===d))]);
  const monthData=months.map(m=>[m,calendarTotals(m)]);
  const specs=[
    ['施術時間が一番長かった日','minutes',dayData],['個人指名時間が一番長かった日','personalMinutes',dayData],
    ['指名件数が一番多かった日','requests',dayData],['報酬が一番多かった日','pay',dayData],
    ['施術時間が一番長かった月','minutes',monthData],['報酬が一番多かった月','pay',monthData]
  ];
  return specs.map(([label,key,entries])=>{
    const ranked=entries.filter(([,s])=>s[key]!=null).sort((a,b)=>b[1][key]-a[1][key]||b[0].localeCompare(a[0])).slice(0,5);
    return details(label+(ranked.length?' ／ '+metric(key,ranked[0][1][key]):''),ranked.map(([k,s],i)=>
      '<div class="lineitem">'+action((i+1)+'位 '+(k.length===7?labelMonth(k):k),'rank',data('key',k),'compact')+
      '<strong>'+metric(key,s[key])+'</strong></div>').join('')||'<p class="muted">記録なし</p>','rank-'+label);
  }).join('');
}
function review(){
  const year=reviewMonth.slice(0,4);
  const months=Array.from({length:12},(_,i)=>year+'-'+pad(i+1));
  const values=months.map(m=>calendarTotals(m)[chartMetric]);
  const peak=Math.max(1,...values.map(v=>Math.abs(v??0)));
  const chart='<div class="chart">'+months.map((m,i)=>action('<i style="--h:'+
    (values[i]==null?0:Math.max(2,Math.round(Math.abs(values[i])/peak*70)))+'px"></i><span>'+(i+1)+'月</span>','chart-month',
    data('month',m)+' aria-pressed="'+(reviewMonth===m)+'" aria-label="'+esc(labelMonth(m)+' '+metric(chartMetric,values[i]))+'"','bar')).join('')+'</div>';
  return '<h1>振り返り</h1>'+ad+panel('累計施術時間','<div class="value">'+mins(stats(state.rows).minutes)+'</div>','hero')+
    (state.showGoals&&state.goals.length?panel('目標・キャンペーン',state.goals.map(goalCard).join('')):'')+
    panel('月別の記録',field('表示月',input('reviewMonth',reviewMonth,'month','min="1900-01" max="2199-12"'))+displayStats(calendarTotals(reviewMonth))+'<p class="muted">月単位の追加・控除・保証は締め日の月に集計します。</p>')+
    panel(year+'年の記録',field('グラフの表示項目',select('chartMetric',opts({minutes:'施術時間',pay:'報酬',sales:'売上',requests:'指名件数'},chartMetric)))+
      chart+'<h3>年間合計</h3>'+displayStats(stats(state.rows.filter(r=>r.date.startsWith(year)),monthlyAdjustments(state.rows).filter(c=>c.closing.label.startsWith(year)))))+
    panel('自己ベスト',rankings());
}
const ruleConditions={weekday:'平日（月〜金）',weekend:'土曜日・日曜日',holiday:'設定した祝日',time:'時刻帯',period:'適用期間',goal:'目標達成後'};
const itemKinds={plus:'追加報酬',minus:'控除'};
const ranged=(x)=>grid(field('適用開始日（空欄で制限なし）',date('from',x.from)),field('適用終了日（空欄で制限なし）',date('to',x.to)));
const blankAttrs=s=>data('store',s.id);
function rateForm(s,p,v){
  return form('version',grid(field('報酬方式',select('method',opts(methods,v.method))),
    field('単価・歩合率',number('rate',v.rate,1e9,'any')))+ranged(v)+
    field('対象コース名（コース別固定のみ・任意）',text('course',v.course))+
    '<div class="row">'+saveButton(v.id?'単価を保存':'単価履歴を追加')+
    (v.id&&p.versions.length>1?action('削除','delete-version',data('store',s.id)+data('pattern',p.id)+data('id',v.id),'danger'):'')+'</div>',
    blankAttrs(s)+data('pattern',p.id)+data('id',v.id));
}
function patternList(s){
  return s.patterns.map(p=>details(esc(p.name)+(p.hidden?'（非表示）':''),
    form('pattern',grid(field('パターン名',text('name',p.name,'required')),check('hidden','非表示',p.hidden))+
    saveButton(),blankAttrs(s)+data('id',p.id))+
    versionWarnings(p).map(w=>'<p class="inline-error">'+w+'</p>').join('')+
    [...p.versions].sort((a,b)=>b.from.localeCompare(a.from)).map(v=>details(
      (v.from||'開始指定なし')+' 〜 '+(v.to||'終了指定なし')+' ／ '+esc(methods[v.method])+(['direct','timeOnly'].includes(v.method)?'':' '+fmt(v.rate)),
      rateForm(s,p,v),'ver-'+v.id)).join('')+
    details('単価履歴を追加',rateForm(s,p,{id:'',method:p.versions[0].method,rate:p.versions[0].rate,from:'',to:'',course:''}),'new-ver-'+p.id),
    'pat-'+p.id)).join('')+
    details('報酬パターンを追加',form('pattern',field('パターン名',text('name','','required'))+
      grid(field('報酬方式',select('method',opts(methods,'hour'))),field('単価・歩合率',number('rate','')))+saveButton('パターンを追加'),blankAttrs(s)),
      'new-pat-'+s.id);
}
function itemForm(s,i){
  return form('item',field('項目名',text('name',i.name,'required'))+
    grid(field('区分',select('type',opts(itemKinds,i.type))),field('計算単位',select('unit',opts(units,i.unit))),
      field('金額・割合',number('value',i.value)),field('割合の計算対象',select('basis',opts({input:'日報で入力した金額',sales:'調整後の施術売上',base:'基本報酬'},i.basis))),
      field('入力単位',select('scope',opts({day:'日報全体',line:'個別施術ごと（手入力の項目）'},i.scope))),
      field('件数の連動先（入力件数あたり）',select('requestKind',option('','件数を直接入力',i.requestKind??'')+state.kinds.filter(k=>k.request).map(k=>option(k.id,k.name,i.requestKind)).join(''))),check('hidden','日報で非表示',i.hidden))+
    ranged(i)+'<div class="row">'+saveButton(i.id?'項目を保存':'項目を追加')+'</div>',blankAttrs(s)+data('id',i.id));
}
function ruleForm(s,r){
  return form('rule',field('条件名',text('name',r.name,'required'))+
    grid(field('条件',select('condition',opts(ruleConditions,r.condition))),
      field('選択する報酬パターン',select('pattern',s.patterns.map(p=>option(p.id,p.name+(p.hidden?'（非表示）':''),r.pattern)).join(''))),
      field('優先度（大きい条件を優先）',number('priority',r.priority,1e6,'1')),
      field('達成条件の目標',select('goal',option('','指定なし',r.goal)+state.goals.filter(g=>!g.store||g.store===s.id).map(g=>option(g.id,g.name,r.goal)).join(''))))+
    ranged(r)+grid(field('時刻帯の開始',clockInput('start',r.start)),field('時刻帯の終了',clockInput('end',r.end)))+
    '<div class="row">'+saveButton(r.id?'条件を保存':'条件を追加')+
    (r.id?action('削除','delete-rule',blankAttrs(s)+data('id',r.id),'danger'):'')+'</div>',blankAttrs(s)+data('id',r.id));
}
function storeSettings(s){
  const g=s.guarantee;
  return details(esc(s.name)+(s.hidden?'（非表示）':''),form('store',
    grid(field('店舗名',text('name',s.name,'required')),field('締め日（月末は0）',number('closing',s.closing,31,'1')),
      field('端数処理（日次の最終報酬）',select('rounding',opts({round:'円未満を四捨五入',floor:'円未満を切り捨て',ceil:'円未満を切り上げ',none:'小数第2位まで'},s.rounding))),
      field('歩合・売上の税調整',select('tax',opts({asEntered:'入力額のまま',exclude:'税込入力 → 税抜に換算',include:'税抜入力 → 税込に換算'},s.tax))),
      field('税率（％）',number('taxRate',s.taxRate,100)),check('hidden','新規入力で非表示',s.hidden))+
    '<div class="row">'+saveButton()+(!state.rows.some(r=>r.store===s.id)?action('店舗を削除','delete-store',blankAttrs(s),'danger'):'')+'</div>',blankAttrs(s))+
    details('報酬パターン・単価変更履歴',patternList(s),'patterns-'+s.id)+
    details('追加報酬・控除',s.items.map(i=>details(esc(i.name)+(i.hidden?'（非表示）':''),itemForm(s,i),'item-'+i.id)).join('')+
      details('項目を追加',itemForm(s,{id:'',name:'',type:'plus',unit:'qty',basis:'input',scope:'day',value:'',hidden:false,from:'',to:''}),'new-item-'+s.id),'items-'+s.id)+
    details('報酬の自動切り替え',form('auto',check('auto','条件による自動切り替えを使う',s.auto)+
      '<p class="muted">優先度の大きい条件を選びます。同じ優先度なら登録順です。祝日は対象の日付を登録できます。</p>'+
      field('祝日の日付（1行に1日、YYYY-MM-DD）',area('holidays',s.holidays.join('\n')))+saveButton(),blankAttrs(s))+
      s.rules.map(r=>details(esc(r.name)+' ／ '+r.priority,ruleForm(s,r),'rule-'+r.id)).join('')+
      details('条件を追加',ruleForm(s,{id:'',name:'',pattern:s.patterns[0].id,condition:'weekday',priority:0,from:'',to:'',start:'',end:'',goal:''}),'new-rule-'+s.id),'auto-'+s.id)+
    details('最低保証',form('guarantee',
      grid(field('保証の単位',select('period',opts({none:'使わない',hour:'時間（60分あたり）',day:'日単位',month:'締め期間ごと'},g.period))),
        field('保証額（円）',number('rate',g.rate)),field('時間保証で使う時間',select('time',opts({work:'勤務時間',minutes:'施術時間'},g.time))),
        field('勤務時間が未入力のとき',select('missing',opts({skip:'報酬を保留',zero:'保証の対象時間を0分として計算'},g.missing))),
        field('保証と比較する報酬',select('compare',opts({base:'基本報酬のみ',plus:'基本報酬＋通常の追加報酬'},g.compare))))+
      '<p class="muted">保証との差額を追加し、控除を差し引きます。月単位の保証は締め期間の集計に表示します。</p>'+saveButton(),blankAttrs(s)),'guarantee-'+s.id),
    'store-'+s.id);
}
function goalForm(g){
  return form('goal',field('目標名',text('name',g.name,'required'))+
    grid(field('開始日',date('from',g.from,true)),field('終了日',date('to',g.to,true)),
      field('集計対象',select('store',storeOpts(g.store,true))),field('種類',select('metric',opts(metrics,g.metric))),
      field('目標値（時間は分、金額は円）',number('target',g.target,1e9,'any','required')),
      field('達成ボーナス（円・任意）',number('bonus',g.bonus)),
      field('全店舗目標のボーナス付与先',select('rewardStore',option('','店舗を選択',g.rewardStore)+state.stores.map(s=>option(s.id,s.name,g.rewardStore)).join(''))))+
    '<p class="muted">達成日の翌日以降の対象店舗の日報に反映します。ボーナスは1回です。過去の日報を自動で再計算しません。報酬の目標は日次報酬から達成ボーナスを除いて計算します。</p>'+
    '<div class="row">'+saveButton(g.id?'目標を保存':'目標を追加')+(g.id?action('削除','delete-goal',data('id',g.id),'danger'):'')+'</div>',
    data('id',g.id));
}
function setupExamples(){
  return '<ul class="guide-list"><li>1分あたり42.5円なら「1分単価」に42.5。施術80分なら3,400円です。</li>'+
    '<li>施術60分で2,400円なら「60分単価」に2400。</li>'+
    '<li>施術売上の45％なら「売上歩合」に45。日報の施術売上が8,000円なら3,600円です。</li>'+
    '<li>指名料や控除がなければ設定は不要です。店舗を掛け持ちする場合は店舗を追加し、契約ごとに設定します。</li></ul>';
}
function usage(){
  return '<div class="stack">'+
    '<p>施術ログ Fit Freeは、B面が制作した業務委託セラピスト向けの無料・非公式アプリです。特定の企業の公式アプリではありません。</p>'+
    details('はじめての設定例（架空）',setupExamples(),'guide-examples')+
    '<p class="muted">報酬は日報・設定から算出する目安です。計算対象の売上や税・丸め方などの契約条件により、実際の報酬と異なる場合があります。</p>'+
    '<p class="muted">分単価、60分単価、売上歩合、件数・コース別固定、直接入力に対応しています。指名・オプション・控除、時間・日・締め期間の最低保証も設定できます。報酬が不明なら「施術時間だけ記録」を選べます。</p>'+
    '<p class="muted">コースごとに単価が違う場合は、店舗の「報酬パターン」に追加して日報で選びます。日報を保存した時の単価は保持されます。新しい条件を過去の日報に適用したいときだけ、編集画面で「現在の設定を使う」を選びます。</p>'+
    '<p class="muted">月間売上の段階別歩合・達成後の月初へのさかのぼり、回数券の売上按分、契約固有の控除順・締め時の精算は自動計算の対象外です。確定済みの金額は「報酬の直接入力」で記録できます。</p>'+
    '<p class="muted">時間だけの記録は施術時間の合計に含め、報酬の合計から除きます。報酬を計算する記録に必要な金額などが未入力の場合は、報酬の集計を保留します。</p>'+privacyLink+'</div>';
}
function settings(){
  const kindEditor=k=>form('kind',grid(field('施術区分名',text('name',k.name,'required')),field('丸の色',input('color',k.color,'color')),
    check('request','指名件数・時間に含める',k.request),check('personal','個人指名時間に含める',k.personal),
    k.id==='free'?'':check('hidden','新規入力で非表示',k.hidden))+saveButton(k.id?'区分を保存':'区分を追加'),data('id',k.id));
  const stores=panel('店舗・報酬設定',state.stores.map(storeSettings).join('')+
    details('店舗を追加',form('new-store',field('店舗名',text('name','','required'))+
      basicRateFields()+saveButton('店舗を追加')),'add-store'));
  const goals=panel('目標・キャンペーン',form('show-goals',check('show','振り返りに表示',state.showGoals)+saveButton('表示設定を保存'))+
    state.goals.map(g=>details(esc(g.name),goalForm(g),'goal-'+g.id)).join('')+
    details('目標を追加',goalForm({id:'',name:'',from:now,to:monthEnd(now.slice(0,7)),store:'',metric:'minutes',target:'',bonus:'',rewardStore:''}),'new-goal'));
  const calendarSettings=panel('テーマ・カレンダー',form('appearance',field('テーマカラー',select('theme',opts(Object.fromEntries(Object.entries(themes).map(([k,v])=>[k,v[0]])),state.theme)))+
    grid(check('dots','施術区分の丸を表示',state.calendar.dots),check('minutes','施術時間を表示',state.calendar.minutes),check('pay','報酬目安を表示',state.calendar.pay))+
    saveButton('表示設定を保存'))+details('施術区分の名前・色',state.kinds.map(k=>details(esc(k.name),kindEditor(k),'kind-'+k.id)).join('')+
      details('区分を追加',kindEditor({id:'',name:'',color:'#8664a5',request:false,personal:false,hidden:false}),'new-kind'),'kind-settings'));
  const backup=panel('バックアップ・復元','<div class="row">'+action('JSONを保存','backup')+
    action('JSONから復元','restore')+'<input id="restore-file" type="file" accept=".json,application/json" class="hidden"></div>'+
    '<p class="muted actions">記録はこのブラウザーに保存されます。復元すると、このアプリの記録と設定がバックアップの内容に置き換わります。</p>');
  return '<h1>設定</h1>'+(readError?panel('保存データを読み込めませんでした','<p class="inline-error">JSONバックアップから復元できます。</p>'):'')+
    stores+goals+calendarSettings+backup+panel('使い方・注意事項',usage()+'<p class="muted">© 2026 B面（Bside）｜<a href="https://blackpepper-bside.github.io/terms.html">利用規約</a></p>')+
    '<footer class="muted">B面　施術ログ Fit Free Ver.1.0</footer>';
}
function render(){
  const expanded=[...app.querySelectorAll('details[open][data-key]')].map(x=>x.dataset.key).filter(Boolean);
  const [,accent,brand,soft]=themes[state.theme];
  for(const [k,v] of [['accent',accent],['brand',brand],['soft',soft]])document.documentElement.style.setProperty('--'+k,v);
  document.querySelector('meta[name=theme-color]').content=brand;
  app.innerHTML=({entry,month:monthScreen,review,settings})[tab]();
  for(const el of app.querySelectorAll('[data-form="setup"] select[name="method"], [data-form="new-store"] select[name="method"]'))syncBasicRate(el);
  for(const el of app.querySelectorAll('details[data-key]'))if(expanded.includes(el.dataset.key))el.open=true;
  for(const button of document.querySelectorAll('[data-tab]')){
    if(button.dataset.tab===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
  for(const label of app.querySelectorAll('[data-day-pay]')){
    const max=label.parentElement.clientWidth-5;
    let size=parseFloat(getComputedStyle(label).fontSize);
    while(label.scrollWidth>max&&size>5){size-=.4;label.style.fontSize=size+'px';}
  }
}
function rangeOf(f){
  const from=asText('from',f),to=asText('to',f);
  verify(!from||!to||from<=to,'適用開始日は終了日以前に設定してください。');
  return {from,to};
}
function rateOf(f){
  const method=asText('method',f),rate=asNumber('rate',f);
  if(['direct','timeOnly'].includes(method))return {method,rate:0};
  verify(rate!==null,'基本単価・歩合率を入力してください。');
  verify(method!=='commission'||rate<=100,'歩合率は0〜100％で入力してください。');
  return {method,rate:rate??0};
}
const editTypes={
  store:(s,f)=>{
    Object.assign(s,{name:asText('name',f),closing:asNumber('closing',f)??0,rounding:asText('rounding',f),tax:asText('tax',f),
      taxRate:asNumber('taxRate',f)??0,hidden:f.has('hidden')});
  },
  guarantee:(s,f)=>{s.guarantee={period:asText('period',f),rate:asNumber('rate',f)??0,time:asText('time',f),compare:asText('compare',f),missing:asText('missing',f)};},
  auto:(s,f)=>{
    s.auto=f.has('auto');
    s.holidays=[...new Set(asText('holidays',f).split(/\s+/).filter(Boolean))].sort();
    verify(s.holidays.every(isDate),'祝日を YYYY-MM-DD 形式で入力してください。');
  },
  pattern:(s,f,d)=>{
    const name=asText('name',f);
    if(d.id)Object.assign(by(s.patterns,d.id),{name,hidden:f.has('hidden')});
    else {const a=rateOf(f);s.patterns.push(makePattern(name,a.method,a.rate));}
    verify(s.patterns.some(p=>!p.hidden),'使用できるパターンを1つ以上残してください。');
  },
  version:(s,f,d)=>{
    const p=by(s.patterns,d.pattern), r={...rateOf(f),...rangeOf(f),course:asText('course',f)};
    if(d.id)Object.assign(by(p.versions,d.id),r);else p.versions.push({id:id(),...r});
  },
  item:(s,f,d)=>{
    const unit=asText('unit',f);
    const item={name:asText('name',f),type:asText('type',f),unit,value:asNumber('value',f)??0,basis:asText('basis',f),scope:asText('scope',f),
      requestKind:unit==='qty'?asText('requestKind',f):'',hidden:f.has('hidden'),...rangeOf(f)};
    if(d.id)Object.assign(by(s.items,d.id),item);else s.items.push({id:id(),...item});
  },
  rule:(s,f,d)=>{
    const condition=asText('condition',f);
    const r={name:asText('name',f),condition,pattern:asText('pattern',f),priority:asNumber('priority',f)??0,
      ...rangeOf(f),start:clock(asText('start',f)),end:clock(asText('end',f),true),goal:asText('goal',f)};
    verify(condition!=='time'||r.start&&r.end&&r.start!==r.end,'時刻帯の開始・終了を入力してください。');
    verify(condition!=='goal'||r.goal,'条件に使う目標を選択してください。');
    if(d.id)Object.assign(by(s.rules,d.id),r);else s.rules.push({id:id(),...r});
  }
};
async function saveSettings(el,f){
  const next=clone(state);
  const d=el.dataset;
  const type=d.form;
  const store=by(next.stores,d.store);
  if(editTypes[type]){
    if(['store','pattern','item','rule'].includes(type))verify(asText('name',f),'名前を入力してください。');
    editTypes[type](store,f,d);
    verify(next.stores.some(s=>!s.hidden),'入力可能な店舗を1つ以上残してください。');
  }else if(type==='setup'||type==='new-store'){
    const name=asText('name',f);
    verify(name,'店舗名を入力してください。');
    const r=rateOf(f);
    const s=makeStore(name,r.method,r.rate);
    if(type==='setup'&&r.method!=='timeOnly'){
      ['個人指名料','性別指名料','施設利用料','材料費','システム利用料'].forEach((name,i)=>{
        if(!f.has('use'+i))return;
        s.items.push({id:id(),name,type:i<2?'plus':'minus',unit:i<2?'qty':i===4?'pct':'hour',value:asNumber('val'+i,f)??0,
          basis:i===4?'base':'input',scope:'day',requestKind:i===0?'personal':i===1?'gender':'',hidden:false,from:'',to:''});
      });
    }
    next.stores.push(s);
  }else if(type==='appearance'){
    next.theme=asText('theme',f);
    for(const k of ['dots','minutes','pay'])next.calendar[k]=f.has(k);
  }else if(type==='kind'){
    verify(asText('name',f),'施術区分名を入力してください。');
    const k={name:asText('name',f),color:asText('color',f),request:f.has('request'),personal:f.has('personal'),hidden:f.has('hidden')};
    if(d.id)Object.assign(by(next.kinds,d.id),k);else next.kinds.push({id:id(),...k});
  }else if(type==='show-goals'){
    next.showGoals=f.has('show');
  }else if(type==='goal'){
    const g={name:asText('name',f),...rangeOf(f),store:asText('store',f),metric:asText('metric',f),target:asNumber('target',f),
      bonus:asNumber('bonus',f)??0,rewardStore:asText('rewardStore',f)};
    verify(g.name&&g.target>0,'目標名と0より大きい目標値を入力してください。');
    verify(!g.bonus||g.store||g.rewardStore,'全店舗目標のボーナスを付与する店舗を選んでください。');
    if(d.id)Object.assign(by(next.goals,d.id),g);else next.goals.push({id:id(),...g});
  }
  await update(next);
  if(!draft&&activeStores().length)load(now,activeStores()[0].id);
  if(draft&&!existing(draft.date,draft.store)&&(!storeBy(draft.store)||storeBy(draft.store).hidden))load(draft.date,activeStores()[0].id);
  render();
}
async function saveDaily(){
  const next=clone(state);
  const r=normalize(draft);
  verify(isDate(r.date),'日付を確認してください。');
  const input=r.mode==='detail'?r.details:r.lines;
  if(r.status==='work'){
    verify(input.length>0&&input.every(l=>l.minutes!=null),'施術時間を入力してください。施術なしの出勤は0分を入力します。');
    verify(sum(input,l=>l.minutes)<=1440,'合計施術時間は1440分以下で入力してください。');
  }
  r.snap=clone(settingsFor());
  r.calc=calculate(r,r.snap);
  const index=next.rows.findIndex(x=>x.date===r.date&&x.store===r.store);
  if(index<0)next.rows.push(r);else next.rows[index]=r;
  await update(next,'保存されました\nお疲れ様でした。');
  load(r.date,r.store);
  render();
}
function reflectEstimate(){
  const out=document.querySelector('#estimate');
  if(out)out.innerHTML=estimate();
  try{
    const lines=calculate(normalize(draft),settingsFor()).lines;
    for(const el of app.querySelectorAll('[data-selection]'))el.textContent=selectionLabel(lines[+el.dataset.selection]);
  }catch{/* Invalid clock values are shown in the estimate. */}
}
function changeDaily(el){
  const n=el.name;
  if(n==='date'||n==='store'){
    const d=n==='date'?el.value:draft.date;
    const s=n==='store'?el.value:draft.store;
    if(!isDate(d))return;
    if(dirty&&!confirm('未保存の入力を破棄して切り替えますか？')){el.value=n==='date'?draft.date:draft.store;return;}
    load(d,s);
    render();
    return;
  }
  const line=el.closest('[data-line]');
  const index=line?+line.dataset.line:null;
  const target=line?(draft.mode==='detail'?draft.details:draft.lines)[index]:draft;
  const value=el.type==='number'?num(el.value):el.value;
  if(n.startsWith('req:'))draft.requests[n.slice(4)]=value;
  else if(n.startsWith('item:'))target.items[n.slice(5)]=value;
  else if(['start','end','total','breaks'].includes(n))draft.work[n]=value;
  else if(n==='note')draft.memo=value;
  else target[n]=value;
  dirty=true;
  if(n==='pattern') render();
  else reflectEstimate();
}
function download(filename,content,type){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');
  a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function csvCell(v){
  let value=String(v??'');
  if(typeof v==='string'&&/^[\s\p{Cc}]*[=+\-@＝＋－＠]/u.test(value))value="'"+value;
  return '"'+value.replaceAll('"','""')+'"';
}
function csv(hourly){
  const records=monthRows(month,basis,storeFilter).sort((a,b)=>a.date.localeCompare(b.date));
  const output=[];
  if(hourly){
    const groups=new Map();
    const kindNames=new Map(state.kinds.map(k=>[k.id,k.name]));
    for(const r of records.filter(r=>r.status==='work'&&r.mode==='detail')){
      for(const l of r.calc.lines.filter(l=>l.input.time&&l.kind)){
        const hour=l.input.time.slice(0,2)+'時台';
        const key=[r.date,r.store,hour].join('/');
        if(!groups.has(key))groups.set(key,{date:r.date,store:storeBy(r.store).name,hour,counts:new Map()});
        const row=groups.get(key);
        kindNames.set(l.kind.id,l.kind.name);
        row.counts.set(l.kind.id,(row.counts.get(l.kind.id)??0)+1);
      }
    }
    verify(groups.size,'開始時刻を入力した個別施術がありません。');
    output.push(['日付','店舗','時間帯',...[...kindNames.values()].map(n=>n+'件数')]);
    for(const g of [...groups.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.hour.localeCompare(b.hour))){
      output.push([g.date,g.store,g.hour,...[...kindNames.keys()].map(k=>g.counts.get(k)??0)]);
    }
  }else{
    const adjustments=basis==='closing'?monthAdjust(month,storeFilter):[];
    verify(records.length,'出力する記録がありません。');
    output.push(['種別','日付・対象月','店舗','出勤区分','施術分','勤務分','指名件数','指名分','施術人数','売上円','基本報酬円',
      '報酬目安円','報酬パターン','施術区分','コース','施術開始','追加・控除内訳','メモ','締め期間開始','締め期間終了','勤務開始','勤務終了','休憩分','出勤日数','休日日数']);
    for(const r of records){
      const v=r.calc;
      output.push(['日別',r.date,storeBy(r.store).name,r.status==='off'?'休み':'出勤',v.minutes,v.work,v.requests,v.requestMinutes,v.count,v.sales,v.base,v.pay,
        null,null,null,null,v.components.map(c=>c.name+' '+signed(c)).join('／'),r.memo,v.closing.from,v.closing.to,r.work.start,r.work.end,r.work.breaks]);
      if(r.status==='work')for(const l of v.lines){
        output.push([r.mode==='detail'?'個別施術':'報酬内訳',r.date,storeBy(r.store).name,null,l.minutes,null,null,null,l.count,l.sales,l.base,null,l.pattern,
          r.mode==='detail'?l.kind?.name:null,l.input.course,l.input.time,null,l.input.memo,v.closing.from,v.closing.to]);
      }
    }
    for(const c of adjustments)output.push(['締め期間調整',month,storeBy(c.store).name,null,null,null,null,null,null,null,null,signed(c),null,null,null,null,c.name,null,c.closing.from,c.closing.to]);
    const total=stats(records,adjustments);
    output.push(['合計',month,storeBy(storeFilter)?.name,null,total.minutes,total.work,total.requests,total.requestMinutes,total.count,total.sales,null,total.pay,
      null,null,null,null,null,null,null,null,null,null,null,total.workDays,total.offDays]);
  }
  download('施術ログFitFree_'+month+(hourly?'_時間帯別':'')+'.csv','\ufeff'+output.map(r=>output[0].map((_,i)=>csvCell(r[i])).join(',')).join('\r\n')+'\r\n','text/csv;charset=utf-8');
}
async function restore(file){
  verify(file.size<=12*1024*1024,'バックアップが12MBを超えています。');
  let next;
  try{next=validate(JSON.parse(await file.text()));}catch{throw Error('このファイルは有効な施術ログ Fit Freeのバックアップではありません。');}
  if(!confirm('このアプリの記録と設定をバックアップの内容に置き換えますか？'))return;
  await update(next,'バックアップを復元しました。',true);
  if(activeStores().length)load(now,activeStores()[0].id);else draft=null;
  if(!storeBy(storeFilter))storeFilter='';
  render();
}
async function remove(type,d){
  const next=clone(state),s=by(next.stores,d.store);
  if(type==='delete-daily'){
    if(!confirm('この日報を削除しますか？'))return;
    next.rows=next.rows.filter(r=>r.date!==draft.date||r.store!==draft.store);
    await update(next,'日報を削除しました。');
    const fallback=storeBy(draft.store).hidden?activeStores()[0].id:draft.store;
    load(draft.date,fallback);
    render();
    return;
  }
  if(type==='delete-store'){
    verify(!next.rows.some(r=>r.store===s.id),'記録がある店舗は非表示にできます。');
    verify(activeStores().some(a=>a.id!==s.id),'入力可能な店舗を1つ以上残してください。');
    verify(!state.goals.some(g=>g.store===s.id||g.rewardStore===s.id),'この店舗を指定している目標の設定を先に変更してください。');
    if(!confirm(s.name+' を削除しますか？'))return;
    next.stores=next.stores.filter(x=>x.id!==s.id);
  }
  if(type==='delete-version'){
    if(!confirm('この単価の期間設定を削除しますか？'))return;
    const p=by(s.patterns,d.pattern);
    p.versions=p.versions.filter(v=>v.id!==d.id);
  }
  if(type==='delete-rule'){
    if(!confirm('この切り替え条件を削除しますか？'))return;
    s.rules=s.rules.filter(r=>r.id!==d.id);
  }
  if(type==='delete-goal'){
    verify(!next.stores.some(s=>s.rules.some(r=>r.goal===d.id)),'この目標を指定している切り替え条件を先に変更してください。');
    if(!confirm('この目標を削除しますか？'))return;
    next.goals=next.goals.filter(g=>g.id!==d.id);
  }
  await update(next,'削除しました。');
  if(draft&&!storeBy(draft.store))load(now,activeStores()[0].id);
  if(!storeBy(storeFilter))storeFilter='';
  render();
}
function monthTo(m){
  if(!/^\d{4}-\d\d$/.test(m)||m<'1900-01'||m>'2199-12')return;
  month=m;viewDate='';render();
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button[data-act],button[data-tab]');
  if(!b||writing)return;
  try{
    if(b.dataset.tab){move(b.dataset.tab);return;}
    const d=b.dataset,cmd=d.act;
    if(cmd.startsWith('delete-')){await remove(cmd,d);return;}
    if(cmd==='backup'){verify(!readError,'保存済みデータを読み込めません。');download('施術ログFitFree_'+now+'.json',JSON.stringify(state,null,2),'application/json');return;}
    if(cmd==='restore'){document.querySelector('#restore-file').click();return;}
    if(cmd==='csv'||cmd==='hourly'){csv(cmd==='hourly');return;}
    if(cmd==='print'){window.print();return;}
    if(cmd==='month-next'||cmd==='month-back'){monthTo(shiftMonth(month,cmd==='month-next'?1:-1));return;}
    if(cmd==='day'){viewDate=d.date;render();return;}
    if(cmd==='chart-month'){reviewMonth=d.month;render();return;}
    if(cmd==='rank'){month=d.key.slice(0,7);viewDate=d.key.length===10?d.key:'';basis='calendar';storeFilter='';move('month');return;}
    if(cmd==='open-record'){
      if(tab==='entry'&&dirty&&!confirm('未保存の入力を破棄して切り替えますか？'))return;
      load(d.date,d.store);tab='entry';window.scrollTo(0,0);render();return;
    }
    if(cmd==='counter'){
      const count=Math.min(1000,Math.max(0,(draft.requests[d.kind]??0)+Number(d.delta)));
      draft.requests[d.kind]=count;
      app.querySelector('input[name="req:'+d.kind+'"]').value=count;
      dirty=true;reflectEstimate();return;
    }
    if(cmd==='status')draft.status=d.value;
    if(cmd==='mode'){
      draft.mode=d.value;
      if(draft.mode==='detail'&&!draft.details.length)draft.details.push(makeLine());
    }
    if(cmd==='reprice')latest=!latest;
    const lines=draft.mode==='detail'?draft.details:draft.lines;
    if(cmd==='add-line'){if(lines.length>=(draft.mode==='detail'?300:150))throw Error('これ以上追加できません。');lines.push(makeLine());}
    if(cmd==='remove-line'&&lines.length>1)lines.splice(Number(d.index),1);
    else if(cmd==='remove-line'){lines[0]=makeLine();}
    dirty=true;render();
  }catch(error){toast(error.message,true);}
});
app.addEventListener('submit',async e=>{
  e.preventDefault();
  if(writing)return;
  try{
    if(e.target.dataset.form==='daily')await saveDaily();
    else await saveSettings(e.target,new FormData(e.target));
  }catch(error){toast(error.message,true);}
});
app.addEventListener('input',e=>{
  const el=e.target;
  if(el.closest('[data-form="daily"]')&&el.matches('input:not([type="date"]),textarea'))changeDaily(el);
});
app.addEventListener('change',async e=>{
  const el=e.target;
  try{
    if(el.id==='restore-file'){
      if(el.files[0])await restore(el.files[0]);
      el.value='';
    }else if(el.name==='method'&&['setup','new-store'].includes(el.form?.dataset.form))syncBasicRate(el);
    else if(el.closest('[data-form="daily"]')&&el.matches('select,input[type="date"]'))changeDaily(el);
    else if(el.closest('[data-form="daily"]')&&el.name==='time') {
      setTimeout(()=>{if(el.isConnected&&tab==='entry'&&!writing)render();},200);
    }else if(!el.closest('form')){
      if(el.name==='month'){monthTo(el.value);return;}
      if(el.name==='filter'){storeFilter=el.value;viewDate='';}
      if(el.name==='basis')basis=el.value;
      if(el.name==='reviewMonth'&&/^\d{4}-\d\d$/.test(el.value))reviewMonth=el.value;
      if(el.name==='chartMetric')chartMetric=el.value;
      render();
    }
  }catch(error){el.value='';toast(error.message,true);}
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
if(readError){tab='settings';toast('保存データを読み込めませんでした。',true);}
render();
