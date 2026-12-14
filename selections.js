'use strict';
// A saved selection describes a query. Never store snapshots of trades or balances in it.
const TradeSets=(M=>{
  const scopes=['period','whole','range','last7','last30','last90'];
  const keys=['symbol','strategy','side','outcome','status','favorite','grade','mood','mistake','weekday','hours','duration','slot'];
  const categories={
    side:['long','short'],outcome:['win','loss','flat'],favorite:['yes'],
    status:['pending','done','errors','clear'],weekday:['0','1','2','3','4','5','6'],hours:['0','1','2','3','4','5'],
    duration:['quick','hour','short','session','swing','long','unknown'],
    grade:Object.keys(M.review.grades),mood:Object.keys(M.review.moods),mistake:Object.keys(M.review.mistakes)
  };
  function validValue(key,v){
    if(typeof v!=='string')return false;
    if(key==='symbol')return v.trim().length>0&&v.length<=24;
    if(key==='strategy')return v.length<=40;
    if(key==='slot'){
      if(!/^(0|[1-9]\d?)(\/(0|[1-9]\d?))?$/.test(v))return false;
      const [bin,h]=v.split('/').map(Number);
      return bin<42&&(h===undefined||Math.floor(h/4)===Math.floor(bin/7));
    }
    return categories[key]?.includes(v);
  }
  function checked(s){
    const bad=()=>{throw Error('Проверьте условия сохранённой подборки.')};
    if(!s||typeof s.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(s.id)||
      typeof s.name!=='string'||!s.name.trim()||s.name.length>48||
      typeof s.query!=='string'||s.query.length>500||!scopes.includes(s.scope)||
      !s.rules||typeof s.rules!=='object'||Array.isArray(s.rules))bad();
    const out={id:s.id,name:s.name.trim(),query:s.query.trim(),scope:s.scope,rules:{}};
    if(s.scope==='range'){
      if(!Array.isArray(s.dates)||s.dates.length!==2||!s.dates.every(M.validDate)||s.dates[1]<s.dates[0])bad();
      out.dates=s.dates.slice();
    }
    for(const [key,values] of Object.entries(s.rules)){
      if(!keys.includes(key)||!Array.isArray(values)||!values.length||new Set(values).size!==values.length||
        values.some(v=>!validValue(key,v))||(['slot','status'].includes(key)&&values.length>1))bad();
      out.rules[key]=values.slice();
    }
    return out;
  }
  const nameKey=s=>s.trim().toLowerCase().replace(/\s+/g,' ').replaceAll('ё','е');
  function validateList(list){
    if(list===undefined)return [];
    if(!Array.isArray(list))throw Error('Некорректный список подборок.');
    const clean=list.map(checked);
    if(new Set(clean.map(s=>s.id)).size!==list.length||new Set(clean.map(s=>nameKey(s.name))).size!==list.length)
      throw Error('В резервной копии повторяются подборки.');
    return clean;
  }
  function save(db,item){
    const saved=checked(item),old=db.selections||[];
    if(old.some(s=>s.id!==saved.id&&nameKey(s.name)===nameKey(saved.name)))
      throw Error('Подборка с таким названием уже есть.');
    return {...db,selections:[saved,...old.filter(s=>s.id!==saved.id)]};
  }
  function remove(db,id){
    const {selections=[],...rest}=db;
    const remaining=selections.filter(s=>s.id!==id);
    return remaining.length?{...rest,selections:remaining}:rest;
  }
  function range(spec,period,now){
    if(spec.scope==='period')return period;
    if(spec.scope==='whole')return ['1900-01-01','2199-12-31'];
    if(spec.scope==='range')return spec.dates;
    if(!scopes.includes(spec.scope)||!M.validDate(now))throw Error('Проверьте период.');
    return [M.addDays(now,1-Number(spec.scope.slice(4))),now];
  }
  function previous([a,b]){
    if(!M.validDate(a)||!M.validDate(b)||a>b)return null;
    const days=1+(Date.parse(b)-Date.parse(a))/86400000;
    const from=M.addDays(a,-days);
    return M.validDate(from)?[from,M.addDays(a,-1)]:null;
  }
  function same(a,b){
    if(a.scope!==b.scope||a.query.trim()!==b.query.trim())return false;
    if(a.scope==='range'&&a.dates.some((date,i)=>date!==b.dates[i]))return false;
    return keys.every(k=>{
      const x=a.rules[k]||[],y=b.rules[k]||[];
      if(x.length!==y.length)return false;
      if(!x.length)return true;
      const values=new Set(x);
      return y.every(v=>values.has(v));
    });
  }
  function value(t,key){
    switch(key){
      case 'outcome':return M.net(t)>0?'win':M.net(t)<0?'loss':'flat';
      case 'weekday':return String((M.local(t.date).getDay()+6)%7);
      case 'hours':return String(Math.floor(Number(t.time.slice(0,2))/4));
      case 'favorite':return t.favorite?'yes':'';
      case 'grade':case 'mood':return t.reflection?.[key];
      case 'strategy':return t.strategy||'';
      case 'duration':return (typeof module==='object'?require('./performance.js'):PerformanceBook).bucket(t);
      default:return t[key];
    }
  }
  // A trade must match every category, and at least one selected value in each category.
  function compile(rules){
    const tests=Object.entries(rules).map(([key,items])=>{
      const selected=new Set(items);
      if(key==='mistake')return t=>t.reflection?.errors.some(v=>selected.has(v));
      if(key==='status')return t=>M.review.match(t,'status',items[0]);
      if(key==='slot'){
        const [bin,hour]=items[0].split('/').map(Number);
        return t=>Number(value(t,'weekday'))===bin%7&&Number(value(t,'hours'))===Math.floor(bin/7)&&
          (hour===undefined||Number(t.time.slice(0,2))===hour);
      }
      return t=>selected.has(value(t,key));
    });
    return t=>t.type==='trade'&&tests.every(fn=>fn(t));
  }
  function select(db,spec,period,now,matchText){
    const [a,b]=range(spec,period,now),test=compile(spec.rules),matches=matchText(spec.query);
    return db.entries.filter(t=>t.date>=a&&t.date<=b&&test(t)&&matches(t));
  }
  function split(trades,key){
    const groups=new Map();
    for(const t of trades){
      if(t.type!=='trade')continue;
      const v=value(t,key);
      if(!groups.has(v))groups.set(v,[]);
      groups.get(v).push(t);
    }
    return [...groups].map(([v,items])=>{
      const {n,pnl,rate,fees,won}=M.stats(items);
      return {value:v,n,pnl,rate,fees,won};
    }).sort((a,b)=>key==='weekday'?Number(a.value)-Number(b.value):b.n-a.n||b.pnl-a.pnl);
  }
  function compare(left,right){
    const trades=rows=>rows.filter(t=>t.type==='trade').sort(M.sort);
    const a=trades(left),b=trades(right),ids=new Set(a.map(t=>t.id));
    return {left:M.stats(a),right:M.stats(b),shared:b.filter(t=>ids.has(t.id)).length};
  }
  return {keys,scopes,categories,checked,validateList,save,remove,range,previous,same,compile,select,split,compare};
})(typeof module==='object'?require('./model.js'):Model);
if(typeof module==='object')module.exports=TradeSets;

