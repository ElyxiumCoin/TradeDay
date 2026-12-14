'use strict';
// Timetables use wall-clock dates, like existing event records. Materialise a bounded
// series once so each occurrence can be edited, removed and exported on its own.
const Planner=(M=>{
  function dates(start,rule,count){
    if(!M.validDate(start)||!['once','daily','business','weekly','monthly'].includes(rule))
      throw Error('Проверьте дату и периодичность.');
    if(rule==='once')return [start];
    if(!Number.isInteger(count)||count<2||count>52)throw Error('Укажите от 2 до 52 событий.');
    const days=[];
    for(let i=0;days.length<count;i++){
      let day;
      if(rule==='monthly'){
        const month=M.shift(M.monthOf(start),i);
        day=month+'-'+M.pad(Math.min(Number(start.slice(-2)),M.grid(month).len));
      }else day=M.addDays(start,i*(rule==='weekly'?7:1));
      if(!M.validDate(day))throw Error('Расписание выходит за пределы календаря.');
      if(rule==='business'&&[0,6].includes(M.local(day).getDay()))continue;
      days.push(day);
    }
    return days;
  }
  function newDates(existing,record,days){
    const key=t=>t.title.trim().toLowerCase();
    const occupied=new Set(existing.filter(t=>t.type==='event'&&t.time===record.time&&key(t)===key(record)).map(t=>t.date));
    return days.filter(day=>!occupied.has(day));
  }
  function batch(entries,record,rule,count,makeID){
    const days=dates(record.date,rule,count);
    if(rule==='once')return [record];
    const series=makeID();
    const available=newDates(entries,record,days);
    if(!available.length)throw Error('Все эти события уже есть в календаре.');
    return available.map(date=>({...record,date,id:makeID(),series}));
  }
  function seriesEvents(entries,event,futureOnly=false){
    if(!event?.series||event.type!=='event')return [];
    return entries.filter(e=>e.type==='event'&&e.series===event.series&&(!futureOnly||M.sort(e,event)>=0)).sort(M.sort);
  }
  // Group by local weekday and four-hour closing interval. Detailed hour
  // information is calculated only for the cell the user opens.
  const hour=t=>Number(t.time.slice(0,2));
  const slot=t=>Math.floor(hour(t)/4)*7+(M.local(t.date).getDay()+6)%7;
  function timeMap(trades){
    const bins=Array.from({length:42},()=>[]);
    for(const t of trades)if(t.type==='trade')bins[slot(t)].push(t);
    return bins.map(rows=>M.stats(rows));
  }
  function matchesSlot(t,value){
    const [bin,h]=String(value).split('/');
    return t.type==='trade'&&slot(t)===Number(bin)&&(h===undefined||hour(t)===Number(h));
  }
  const normalize=v=>String(v).toLowerCase().replaceAll('ё','е');
  function matches(text){
    const terms=normalize(text).trim().split(/\s+/).filter(Boolean);
    return t=>{
      if(!terms.length)return true;
      const extra=t.type==='trade'?[t.symbol,t.strategy,t.side,t.side==='long'?'лонг':'шорт','сделка',t.opened,...M.review.describe(t)]:
        t.type==='event'?[t.title,'событие',t.completed?'выполнено':'в плане',t.important?'важное':'']:
        ['план',t.focus,t.review,({followed:'по плану',mixed:'с отклонениями',missed:'вне плана'})[t.grade],...t.tasks.map(x=>x.label)];
      const body=normalize([t.date,t.date.split('-').reverse().join('.'),t.time,t.note,...extra].join(' '));
      return terms.every(term=>body.includes(term));
    };
  }
  function history(account,range,filter,text,inSubset=()=>true){
    const [from,to]=range;
    const inRange=t=>t.date>=from&&t.date<=to;
    const search=matches(text);
    const rows=account.entries.filter(t=>inRange(t)&&inSubset(t)&&(
      filter==='all'||filter===t.type||filter===t.side||
      (t.type==='trade'&&(filter==='win'?M.net(t)>0:filter==='loss'?M.net(t)<0:false))
    )&&search(t));
    if(filter==='all'||filter==='plan'){
      for(const p of account.plans){
        if(!inRange(p))continue;
        const row={...p,type:'plan',time:''};
        if(inSubset(row)&&search(row))rows.push(row);
      }
    }
    const sorted=rows.sort(M.sort);
    return {totals:M.stats(sorted.filter(t=>t.type==='trade')),rows:sorted.reverse()};
  }
  return {dates,newDates,batch,seriesEvents,hour,slot,timeMap,matchesSlot,matches,history};
})(typeof module==='object'?require('./model.js'):Model);
if(typeof module==='object')module.exports=Planner;
