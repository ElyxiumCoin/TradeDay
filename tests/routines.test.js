'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const L=require('../ledger.js');
const R=require('../routines.js');
const day='2026-12-14',next='2026-12-15',all=[0,1,2,3,4,5,6];
const morning={id:'temp',name:'Утро',focus:'Подготовка',tasks:['События','Итоги'],maxLoss:4500,maxTrades:3};
const done=label=>({label,done:true}),task=label=>({label,done:false});
const plan=(date,tasks)=>({date,tasks,focus:'План',maxLoss:0,maxTrades:0,grade:'followed',review:'Итог'});
const db=(plans=[],entries=[])=>({...L.defaultAccount(),templates:[morning],plans,entries});
const event={type:'event',id:'e',date:day,time:'14:10',title:'Разбор дня',important:false,note:'Сверить отчёт',series:'series',alarm:15};
const trade={type:'trade',id:'t',date:day,time:'11:25',symbol:'TEST',side:'long',gross:1500,fee:100,note:''};

test('У старых журналов нет обязательных новых полей',()=>{
  const legacy={...L.defaultAccount(),entries:[event,trade],plans:[plan(day,[done('A')])]};
  a.deepEqual(L.account(legacy),legacy);
  const old={...L.fresh(),schema:3};
  delete old.accounts[0].plans;
  a.deepEqual(L.validate(old),L.fresh());
  a.equal(R.overview(legacy,day).pending.length,1);
  a.equal(R.putTemplate(legacy,morning).templates.length,1);
  a.equal(legacy.templates,undefined);
});
test('Копия JSON переносит шаблоны и отметки событий в отдельный счёт',()=>{
  const record=R.toggleEvent(db([],[event]),'e');
  const book={...L.fresh(),accounts:[record]};
  a.deepEqual(L.validate(JSON.parse(JSON.stringify(book))),book);
  const merged=L.appendBackup(L.fresh(),book);
  a.equal(merged.accounts.length,2);
  a.deepEqual(merged.accounts[0],L.defaultAccount());
  a.deepEqual(L.current(merged).templates,[morning]);
  a.deepEqual(L.current(merged).entries,record.entries);
});
test('Ошибочные данные и повторные идентификаторы в копии отклоняются',()=>{
  for(const fields of [{tasks:Array(9).fill('A')},{tasks:[' ']},{tasks:[null]},{id:'a:b'},{name:' '},{maxLoss:-1},{maxTrades:1.2},{focus:1}]){
    a.throws(()=>L.account({...db(),templates:[{...morning,...fields}]}));
  }
  for(const templates of [null,{},[morning,morning],[morning,{...morning,id:'b',name:'УТРО'}]])
    a.throws(()=>L.account({...db(),templates}));
  a.throws(()=>L.account(db([],[{...event,completed:'true'}])));
  a.throws(()=>R.putTemplate(db(),{...morning,id:'new',name:'  утро '}),/уже есть/);
});
test('Из исходного плана копируются только условия и названия задач',()=>{
  const source=plan(day,[done('Отчёт'),task('Сверить')]);
  const template=R.asTemplate(source,'Мой план','b');
  a.deepEqual(template,{id:'b',name:'Мой план',focus:'План',maxLoss:0,maxTrades:0,tasks:['Отчёт','Сверить']});
  const updated=R.putTemplate(db([source]),template);
  const data=R.applyTemplate(updated,'b',next,'2026-12-16',all).data;
  a.deepEqual(data.plans[1],{...source,date:next,tasks:[task('Отчёт'),task('Сверить')],grade:'',review:''});
  data.plans[1].tasks[0].done=true;
  a.equal(data.plans[2].tasks[0].done,false);
  a.equal(updated.plans.length,1);
  const revised=R.putTemplate(data,{...template,tasks:['Другое']});
  a.equal(revised.templates.length,2);
  a.equal(revised.plans[1].tasks[0].label,'Отчёт');
});
test('Пропускаем старый план вместе с итогами и учитываем 29 февраля',()=>{
  const old=plan('2028-02-28',[done('Сохранить')]);
  const base=db([old]);
  const result=R.applyTemplate(base,'temp','2028-02-26','2028-03-01',[0,1,2,3,4]);
  a.deepEqual(result.dates,['2028-02-29','2028-03-01']);
  a.deepEqual(result.skipped,['2028-02-28']);
  a.deepEqual(result.data.plans[0],old);
  a.deepEqual(base.plans,[old]);
  a.deepEqual(L.account(result.data),result.data);
  a.throws(()=>R.applyTemplate(result.data,'temp','2028-02-26','2028-03-01',[0,1,2,3,4]),/уже есть/);
});
test('Планирование ограничено валидными датами, количеством дней и размером счёта',()=>{
  const x=db();
  a.equal(R.planDates(x,'2028-01-01','2028-12-31',all).dates.length,366);
  for(const args of [[next,day,all],[day,next,[]],[day,next,[7]],[day,day,[6]],
    ['2028-01-01','2029-01-01',all],['2026-02-29',day,all]])a.throws(()=>R.planDates(x,...args));
  a.throws(()=>R.applyTemplate(x,'unknown',day,next,all),/не найдена/);
  a.throws(()=>R.applyTemplate({...x,entries:Array(24999)},'temp',day,next,all),/места/);
  a.deepEqual(R.planDates(x,'2199-12-31','2199-12-31',all).dates,['2199-12-31']);
});
test('Перенос учитывает последний чек-лист, отметки, повторы, свободные места',()=>{
  const base=db([plan('2026-12-09',[task('Старый')]),plan(day,[
    done('Закрыто'),task('Дневной  отчёт'),task('A'),task('a'),task('B')]),plan(next,[done('Дневной отчет')])]);
  const options=R.carryOptions(base,next);
  a.deepEqual(options.labels,['A','B']);
  a.equal(options.from,day);a.equal(options.room,7);
  const changed=R.carry(base,next,[1,1]);
  a.deepEqual(changed.plans[2],{...base.plans[2],tasks:[done('Дневной отчет'),task('B')]});
  a.deepEqual(changed.plans[1],base.plans[1]);
  a.equal(base.plans[2].tasks.length,1);
  a.throws(()=>R.carry(base,next,[]));a.throws(()=>R.carry(base,next,[2]));
  const full=db([...base.plans.slice(0,2),plan(next,Array(8).fill(task('C')))]);
  a.throws(()=>R.carry(full,next,[0]));
});
test('Закрытый список не возвращает задачи более давних дней',()=>{
  const old=plan(day,[task('Сверить')]);
  const yesterday=plan(next,[done('A')]);
  a.deepEqual(R.carryOptions(db([yesterday,old]),'2026-12-16').labels,[]);
  const created=R.carry(db([old]),next,[0]);
  a.deepEqual(created.plans[1].tasks,[task('Сверить')]);
  a.equal(created.plans[1].grade,'');
  a.throws(()=>R.carry({...db([old]),entries:Array(24999)},next,[0]),/места/);
});
test('Отметка и возврат события никак не меняют соседние записи',()=>{
  const base=db([],[event,trade]);
  const after=R.toggleEvent(base,event.id);
  a.deepEqual(after.entries,[{...event,completed:true},trade]);
  a.equal(base.entries[0].completed,undefined);
  a.throws(()=>R.moveEvent(after,event.id,next,'13:00'),/верните/);
  a.deepEqual(R.toggleEvent(after,event.id),base);
  a.throws(()=>R.toggleEvent(base,trade.id));
});
test('Перенос одного повтора сохраняет напоминание, заметку, серию и исходную запись',()=>{
  const other={...event,id:'two',date:next,title:' Разбор  ДНЯ '};
  const base=db([],[event,other]);
  const moved=R.moveEvent(base,'e',next,'14:25');
  a.deepEqual(moved.entries,[{...event,date:next,time:'14:25'},other]);
  a.deepEqual(L.account(moved),moved);
  a.deepEqual(base.entries,[event,other]);
  a.throws(()=>R.moveEvent(base,'e',next,'14:10'),/уже есть/);
  a.throws(()=>R.moveEvent(base,'e',day,'14:10'),/другую/);
  a.throws(()=>R.moveEvent(base,'e',day,'24:00'),/время/);
});
test('Кнопки переноса учитывают полночь, прошедшее время и календарный день',()=>{
  a.equal(R.later(event,15,day+'T14:00'),day+'T14:25');
  a.equal(R.later(event,60,day+'T23:33'),next+'T00:33');
  a.equal(R.later({...event,date:'2026-12-31',time:'23:50'},15,day+'T12:00'),'2027-01-01T00:05');
  a.equal(R.later({...event,date:'2026-03-28'},'day',day+'T18:15'),'2026-03-29T14:10');
  a.throws(()=>R.later({...event,date:'2199-12-31'},'day',day+'T18:15'));
});
test('Ближайшее событие зависит от минуты, важности и статуса',()=>{
  const important={...event,important:true,id:'pin'};
  const base=db([],[trade,{...event,id:'next',date:next},{...event,id:'late',time:'18:20'},
    {...event,id:'done',time:'10:00',completed:true},event,important]);
  a.equal(R.upcoming(base,day,day+'T09:00').id,'pin');
  a.equal(R.upcoming(base,day,day+'T14:10').id,'pin');
  a.equal(R.upcoming(base,day,day+'T14:11').id,'late');
  a.equal(R.upcoming(base,day,day+'T18:21'),null);
});
test('За день считаются задачи, события, разборы и чистый результат без соседних дат',()=>{
  const reviewed={...trade,id:'closed',gross:-2000,reflection:{grade:'kept',mood:'',errors:[],lesson:''}};
  const base=db([plan(day,[task('A'),done('B')])],[
    event,reviewed,{...event,id:'done',time:'09:04',completed:true},trade,{...trade,date:next,id:'other'}]);
  const data=R.overview(L.account(base),day);
  a.equal(data.days.length,7);a.equal(data.days[0].date,day);
  a.equal(data.stats.pnl,-700);a.equal(data.active.pnl,-700);a.equal(data.active.n,2);
  a.equal(data.active.done,3);a.equal(data.active.total,6);
  a.equal(data.taskCount,1);a.equal(data.pending.length,1);a.equal(data.reviews,1);
  a.equal(data.events[0].id,'done');a.equal(data.days[1].pnl,1400);
  a.equal(R.overview(db(),day).active.total,0);
});

