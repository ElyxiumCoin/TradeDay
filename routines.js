'use strict';
const Routines=((M,L)=>{
  const fold=text=>text.trim().toLowerCase().replace(/\s+/g,' ').replaceAll('ё','е');
  const notFound=()=>{throw Error('Запись не найдена. Откройте календарь заново.')};
  const assertDate=day=>{if(!M.validDate(day))throw Error('Проверьте дату.')};
  const emptyPlan=date=>({date,focus:'',tasks:[],maxLoss:0,maxTrades:0,grade:'',review:''});
  function asTemplate(plan,name,id){
    return L.checkedTemplate({id,name,focus:plan.focus,maxLoss:plan.maxLoss,maxTrades:plan.maxTrades,
      tasks:plan.tasks.map(t=>t.label)});
  }
  function putTemplate(db,template){
    const row=L.checkedTemplate(template),old=db.templates||[];
    if(old.some(t=>t.id!==row.id&&fold(t.name)===fold(row.name)))
      throw Error('Шаблон с таким названием уже есть.');
    return {...db,templates:old.some(t=>t.id===row.id)?old.map(t=>t.id===row.id?row:t):[...old,row]};
  }
  function planDates(db,from,to,weekdays){
    assertDate(from);assertDate(to);
    if(to<from)throw Error('Конец периода раньше начала.');
    if(!Array.isArray(weekdays)||!weekdays.length||weekdays.some(i=>!Number.isInteger(i)||i<0||i>6))
      throw Error('Выберите хотя бы один день недели.');
    const occupied=new Set(db.plans.map(p=>p.date)),dates=[],skipped=[];
    let count=0;
    for(let d=from;d<=to;d=M.addDays(d,1)){
      if(++count>366)throw Error('За один раз выберите не больше 366 дней.');
      if(!weekdays.includes((M.local(d).getDay()+6)%7))continue;
      (occupied.has(d)?skipped:dates).push(d);
    }
    if(!dates.length&&!skipped.length)throw Error('В этом периоде нет выбранных дней недели.');
    return {dates,skipped};
  }
  function applyTemplate(db,id,from,to,weekdays){
    const t=db.templates?.find(t=>t.id===id);
    if(!t)notFound();
    const {dates,skipped}=planDates(db,from,to,weekdays);
    if(!dates.length)throw Error('На все выбранные даты уже есть планы.');
    if(db.plans.length+db.entries.length+db.positions.length+db.flows.length+dates.length>25000)
      throw Error('Для этих планов нет места на счёте. Сократите период.');
    const plans=dates.map(date=>({...emptyPlan(date),focus:t.focus,maxTrades:t.maxTrades,maxLoss:t.maxLoss,
      tasks:t.tasks.map(label=>({label,done:false}))}));
    return {data:{...db,plans:[...db.plans,...plans]},dates,skipped};
  }
  // Copy labels only. A past day's checks and evaluation must stay intact.
  function carryOptions(db,date){
    assertDate(date);
    const previous=db.plans.filter(p=>p.date<date&&p.tasks.length).sort((a,b)=>b.date.localeCompare(a.date))[0];
    const current=db.plans.find(p=>p.date===date)||emptyPlan(date);
    const known=new Set(current.tasks.map(t=>fold(t.label))),labels=[];
    for(const task of previous?.tasks||[]){
      if(task.done||known.has(fold(task.label)))continue;
      known.add(fold(task.label));labels.push(task.label);
    }
    return {from:previous?.date,current,labels,room:8-current.tasks.length};
  }
  function carry(db,date,selection){
    const {current,labels,room}=carryOptions(db,date);
    const picked=[...new Set(selection)];
    if(!picked.length||picked.length>room||picked.some(i=>!Number.isInteger(i)||!labels[i]))
      throw Error('Проверьте выбранные задачи. В плане может быть до восьми задач.');
    if(!db.plans.includes(current)&&db.entries.length+db.plans.length+db.positions.length+db.flows.length>=25000)
      throw Error('Для нового плана нет места на счёте.');
    const tasks=[...current.tasks,...picked.map(i=>({label:labels[i],done:false}))];
    return {...db,plans:[...db.plans.filter(p=>p.date!==date),{...current,tasks}]};
  }
  function patchEvent(db,id,update){
    const event=db.entries.find(t=>t.id===id&&t.type==='event');
    if(!event)notFound();
    const next=update({...event});
    return {...db,entries:db.entries.map(t=>t===event?next:t)};
  }
  function toggleEvent(db,id){
    return patchEvent(db,id,t=>{
      if(t.completed)delete t.completed;else t.completed=true;
      return t;
    });
  }
  function moveEvent(db,id,date,time){
    assertDate(date);
    if(typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Проверьте время.');
    return patchEvent(db,id,t=>{
      if(t.completed)throw Error('Сначала верните событие в план.');
      if(t.date===date&&t.time===time)throw Error('Выберите другую дату или время.');
      if(db.entries.some(e=>e.type==='event'&&e.id!==id&&e.date===date&&e.time===time&&fold(e.title)===fold(t.title)))
        throw Error('В это время уже есть такое событие.');
      return {...t,date,time};
    });
  }
  function later(t,offset,now){
    const base=t.date+'T'+t.time;
    const stamp=offset==='day'?base:base<now?now:base;
    const result=new Date(Date.parse(stamp+':00Z')+(offset==='day'?1440:offset)*60000);
    const value=result.toISOString().slice(0,16);
    assertDate(value.slice(0,10));return value;
  }
  function week(db,day){
    const cells=M.week(day).map(date=>({date,tasks:0,events:0,n:0,pnl:0,done:0,total:0}));
    const byDate=new Map(cells.map(c=>[c.date,c]));
    for(const p of db.plans){
      const c=byDate.get(p.date);if(!c)continue;
      c.plan=true;c.tasks=p.tasks.length;c.total+=c.tasks;
      c.done+=p.tasks.filter(t=>t.done).length;
    }
    for(const t of db.entries){
      const c=byDate.get(t.date);if(!c)continue;
      if(t.type==='event'){c.events++;if(t.completed)c.done++}
      else{c.n++;c.pnl+=M.net(t);if(t.reflection)c.done++}
      c.total++;
    }
    return cells;
  }
  function upcoming(db,day,stamp){
    let next=null;
    for(const t of db.entries){
      if(t.type!=='event'||t.date!==day||t.completed||t.date+'T'+t.time<stamp)continue;
      if(!next||t.time<next.time||(t.time===next.time&&t.important&&!next.important))next=t;
    }
    return next;
  }
  function overview(db,day){
    assertDate(day);
    const days=week(db,day),active=days.find(s=>s.date===day);
    const items=db.entries.filter(t=>t.date===day).sort(M.sort);
    const events=items.filter(t=>t.type==='event'),trades=items.filter(t=>t.type==='trade');
    const pending=events.filter(e=>!e.completed);
    const plan=db.plans.find(p=>p.date===day);
    return {day,days,active,plan,events,pending,trades,stats:M.stats(trades),
      reviews:trades.filter(t=>!t.reflection).length,taskCount:plan?.tasks.filter(t=>!t.done).length||0};
  }
  return {asTemplate,putTemplate,planDates,applyTemplate,carryOptions,carry,toggleEvent,moveEvent,later,week,upcoming,overview};
})(typeof module==='object'?require('./model.js'):Model,typeof module==='object'?require('./ledger.js'):Ledger);
if(typeof module==='object')module.exports=Routines;
