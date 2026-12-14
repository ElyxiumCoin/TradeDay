'use strict';
// Weeks follow the local civil calendar. Amounts use the ledger's integer cents.
const WeekBook=((M,L,R)=>{
  function datesAt(day){
    if(!M.validDate(day))throw Error('Выберите дату недели.');
    return M.week(day);
  }
  const note=(db,start)=>db.weekNotes?.find(n=>n.start===start);
  function saveNote(db,values){
    const next=L.checkWeekNote(values);
    const list=(db.weekNotes||[]).filter(n=>n.start!==next.start);
    return {...db,weekNotes:[...list,next]};
  }
  function removeNote(db,start){
    const {weekNotes,...rest}=db;
    const keep=(weekNotes||[]).filter(n=>n.start!==start);
    return keep.length?{...rest,weekNotes:keep}:rest;
  }
  function overview(db,day,asOf=M.today()){
    const dates=datesAt(day),start=dates[0],end=dates[6],prior=M.addDays(start,-7);
    const through=asOf<end?asOf:end;
    const days=R.week(db,day);
    const entries=db.entries.filter(t=>t.date>=start&&t.date<=end).sort(M.sort);
    const trades=entries.filter(t=>t.type==='trade');
    const plans=db.plans.filter(p=>p.date>=start&&p.date<=end);
    const sessions=L.sessions(plans,trades);
    const stats=M.stats(trades),reviews=M.review.summarize(trades);
    const counts={tasks:0,checked:0,events:0,closed:0,done:0,total:0,limits:0,over:0};
    for(const c of days){
      const session=sessions.get(c.date);
      counts.done+=c.done;counts.total+=c.total;
      counts.tasks+=c.tasks;counts.checked+=session?.done||0;
      counts.events+=c.events;
      if(session?.plan.maxLoss||session?.plan.maxTrades)counts.limits++;
      if(session?.exceeded)counts.over++;
    }
    counts.closed=entries.filter(t=>t.type==='event'&&t.completed).length;
    // Compare the same weekdays only. Never treat an absent week as a $0 result.
    let comparison=null;
    if(start<=through&&M.validDate(prior)){
      const cutoff=M.addDays(through,-7);
      const previous=M.stats(db.entries.filter(t=>t.type==='trade'&&t.date>=prior&&t.date<=cutoff).sort(M.sort));
      const current=through===end?stats:M.stats(trades.filter(t=>t.date<=through));
      if(current.n&&previous.n)comparison={current,previous,start:prior,end:cutoff,through,delta:current.pnl-previous.pnl};
    }
    return {start,end,days,stats,trades,counts,reviews,sessions,comparison,note:note(db,start)};
  }
  // Bars share one baseline. Scale signed results on both sides of zero.
  function bars(days,metric){
    const values=days.map(d=>metric==='pnl'?d.n?d.pnl:null:metric==='count'?d.n:
      d.total?d.done*100/d.total:null);
    const low=Math.min(0,...values),high=metric==='progress'?100:Math.max(0,...values);
    const range=high-low||1,zero=-low*100/range;
    return {zero,rows:values.map(value=>({value,height:Math.abs(value)*100/range,
      bottom:Math.max(0,zero+Math.min(0,value)*100/range)}))};
  }
  function copyOptions(db,day){
    const dates=datesAt(day);
    const byDate=new Map(db.plans.map(p=>[p.date,p]));
    const options=[];
    for(const date of dates){
      const p=byDate.get(date),to=M.addDays(date,7);
      // Never turn a review-only day into an empty plan.
      if(!p||!(p.tasks.length||p.maxTrades||p.maxLoss||p.focus)||!M.validDate(to))continue;
      options.push({date,to,plan:p,occupied:byDate.has(to)});
    }
    return options;
  }
  function copyPlans(db,day,selection){
    const options=copyOptions(db,day);
    if(!Array.isArray(selection)||!selection.length)throw Error('Выберите хотя бы один план.');
    const wanted=new Set(selection);
    const rows=options.filter(o=>!o.occupied&&wanted.has(o.date));
    if(rows.length!==wanted.size)throw Error('План уже есть или даты изменились. Проверьте выбор.');
    if(db.entries.length+db.positions.length+db.flows.length+db.plans.length+rows.length>25000)
      throw Error('Для новых планов нет места на счёте.');
    const plans=rows.map(o=>L.copyPlan(o.plan,o.to));
    return {...db,plans:[...db.plans,...plans]};
  }
  function archive(db){
    const weeks=new Map();
    function find(date){
      const d=M.local(date),start=M.addDays(date,-((d.getDay()+6)%7));
      if(!weeks.has(start))weeks.set(start,{start,n:0,pnl:0,events:0,plans:0});
      return weeks.get(start);
    }
    for(const t of db.entries){
      const row=find(t.date);
      if(t.type==='event')row.events++;
      else{row.n++;row.pnl+=M.net(t)}
    }
    for(const p of db.plans)find(p.date).plans++;
    for(const n of db.weekNotes||[])find(n.start).note=n;
    return [...weeks.values()].sort((a,b)=>b.start.localeCompare(a.start));
  }
  return {overview,datesAt,bars,note,saveNote,removeNote,copyOptions,copyPlans,archive};
})(...(typeof module==='object'?[require('./model.js'),require('./ledger.js'),require('./routines.js')]:[Model,Ledger,Routines]));
if(typeof module==='object')module.exports=WeekBook;

