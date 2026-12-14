'use strict';
// Closed-trade annotations are optional. Day plans have their own assessment.
const Reflections=(()=>{
  const grades={kept:'По плану',partial:'Частично',outside:'Вне плана'};
  const moods={calm:'Спокойствие',confident:'Уверенность',unsure:'Сомнение',excited:'Азарт',fear:'Страх',rushed:'Спешка'};
  const mistakes={earlyIn:'Ранний вход',lateIn:'Поздний вход',earlyOut:'Ранний выход',lateOut:'Поздний выход',
    volume:'Лишний объём',limit:'Превышен лимит',revenge:'Отыгрыш',impulse:'Импульсивная сделка'};
  const statuses={pending:'Без разбора',done:'Разобраны',errors:'С ошибками',clear:'Без отметок ошибок',favorite:'Избранное'};
  const dictionaries={grade:grades,mood:moods,mistake:mistakes,status:statuses};
  const known=(dict,k)=>typeof k==='string'&&Object.hasOwn(dict,k);
  function clean(t){
    const bad=()=>{throw Error('Проверьте оценку, эмоцию, отметки ошибок и вывод по сделке.')};
    const fields={};
    if(t.favorite!==undefined&&typeof t.favorite!=='boolean')bad();
    if(t.favorite)fields.favorite=true;
    if(t.reflection===undefined)return fields;
    if(!t.reflection||typeof t.reflection!=='object'||Array.isArray(t.reflection))bad();
    const {grade,mood,errors,lesson}=t.reflection;
    if(!known(grades,grade)||!(mood===''||known(moods,mood))||typeof lesson!=='string'||lesson.length>1000||
      !Array.isArray(errors)||errors.length>Object.keys(mistakes).length||new Set(errors).size!==errors.length||
      errors.some(v=>!known(mistakes,v)))bad();
    fields.reflection={grade,mood,errors:[...errors],lesson:lesson.trim()};
    return fields;
  }
  function annotate(data,id,fields){
    const old=data.entries.find(t=>t.id===id&&t.type==='trade');
    if(!old)throw Error('Сделка не найдена.');
    const {favorite,reflection,...base}=old;
    const next={...base,...clean({favorite,reflection,...fields})};
    return {...data,entries:data.entries.map(t=>t===old?next:t)};
  }
  function describe(t){
    const r=t.reflection;
    return [t.favorite?'Избранное':'',...(r?[grades[r.grade],moods[r.mood],...r.errors.map(k=>mistakes[k]),r.lesson]:[])];
  }
  function match(t,kind,key){
    if(t.type!=='trade')return false;
    const r=t.reflection;
    switch(kind){
      case 'grade':return r?.grade===key;
      case 'mood':return r?.mood===key;
      case 'mistake':return !!r?.errors.includes(key);
      case 'status':
        if(key==='favorite')return !!t.favorite;
        if(key==='pending')return !r;
        if(key==='done')return !!r;
        if(key==='errors')return !!r?.errors.length;
        if(key==='clear')return r?.errors.length===0;
    }
    return false;
  }
  function summarize(rows){
    const empty=()=>({n:0,won:0,total:0});
    const groups={};
    for(const [kind,dict] of Object.entries(dictionaries)){
      groups[kind]=Object.fromEntries(Object.keys(dict).map(k=>[k,empty()]));
    }
    let n=0;
    for(const t of rows){
      if(t.type!=='trade')continue;
      n++;
      const r=t.reflection,net=t.gross-t.fee;
      const count=row=>{row.n++;row.total+=net;if(net>0)row.won++};
      if(t.favorite)count(groups.status.favorite);
      if(!r){count(groups.status.pending);continue}
      count(groups.status.done);
      count(groups.status[r.errors.length?'errors':'clear']);
      count(groups.grade[r.grade]);
      if(r.mood)count(groups.mood[r.mood]);
      for(const key of r.errors)count(groups.mistake[key]);
    }
    return {...groups,n};
  }
  function calendar(rows,annual=false){
    const map=new Map();
    for(const t of rows){
      if(t.type!=='trade')continue;
      const date=annual?t.date.slice(0,7):t.date;
      if(!map.has(date))map.set(date,{n:0,won:0,done:0});
      const s=map.get(date);
      s.n++;
      if(t.gross>t.fee)s.won++;
      if(t.reflection)s.done++;
    }
    return map;
  }
  // Don't report 100% when even one trade is still waiting for review.
  const progress=({done,n})=>n===0?0:done===n?100:Math.min(99,Math.round(100*done/n));
  const progressLabel=(cell,limit)=>cell.n>limit?progress(cell)+'%':cell.done+'/'+cell.n;
  function recent(rows){
    const seen=new Set(),out=[];
    for(const t of rows.filter(t=>t.type==='trade').sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).reverse()){
      const key=JSON.stringify([t.symbol,t.side,t.strategy,!!t.prices]);
      if(seen.has(key))continue;
      seen.add(key);out.push(t);
      if(out.length===3)break;
    }
    return out;
  }
  // Labels make CSV readable in spreadsheets, keys are also accepted on import.
  function csvFields(t){
    const r=t.reflection;
    return [t.favorite?'Да':'',r?grades[r.grade]:'',r?moods[r.mood]||'':'',r?r.errors.map(k=>mistakes[k]).join(' | '):'',r?.lesson||''];
  }
  function fromCSV(favorite,grade,mood,errors,lesson){
    const normalize=s=>s.trim().toLowerCase();
    const decode=(dict,s)=>{
      const k=Object.keys(dict).find(k=>normalize(k)===normalize(s)||normalize(dict[k])===normalize(s));
      if(!k)throw Error('Неизвестная отметка разбора. Сверьтесь с экспортом TradeDay.');
      return k;
    };
    const f=normalize(favorite);
    if(!['','0','1','нет','да','false','true','yes','no'].includes(f))throw Error('Для избранного укажите «Да» или «Нет».');
    const data={favorite:['да','yes','true','1'].includes(f)};
    if(grade||mood||errors||lesson.trim()){
      if(!grade)throw Error('Добавьте оценку сделки в столбце «План сделки».');
      data.reflection={grade:decode(grades,grade),mood:mood?decode(moods,mood):'',
        errors:errors?errors.split('|').map(s=>decode(mistakes,s)):[],lesson};
    }
    return clean(data);
  }
  return {grades,moods,mistakes,statuses,dictionaries,clean,annotate,describe,match,summarize,calendar,progress,progressLabel,recent,csvFields,fromCSV};
})();
if(typeof module==='object')module.exports=Reflections;
