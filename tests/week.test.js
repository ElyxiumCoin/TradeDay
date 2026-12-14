'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const L=require('../ledger.js'),M=require('../model.js'),W=require('../week.js');
const R=require('../report.js');
const day='2026-12-14',tue='2026-12-15',sun='2026-12-20',next='2026-12-21';
const db=(entries=[],plans=[])=>({...L.defaultAccount(),entries,plans});
const trade=(date,id,gross,fee=0,time='11:50')=>({date,id,time,type:'trade',symbol:'BTC',gross,fee,side:'long',note:''});
const event=(date,id,completed=false)=>({date,id,time:'12:00',title:'Разбор',type:'event',note:'',important:false,...(completed?{completed}:{})});
const plan=date=>({date,focus:'Календарь',tasks:[{label:'Записать',done:true},{label:'Проверить',done:false}],
  grade:'mixed',review:'Было отклонение',maxLoss:1000,maxTrades:3});
const note={start:day,focus:'План',worked:'Заметка',change:'Сверять отчёт'};
test('Граница года и переходы на летнее время сохраняют местные дни недели',()=>{
  const d=W.datesAt('2027-01-02');
  a.equal(d[0],'2026-12-28');a.equal(d[6],'2027-01-03');
  a.equal(W.datesAt('2026-03-29')[0],'2026-03-23');
  a.equal(W.datesAt('2026-11-01')[0],'2026-10-26');
  a.throws(()=>W.datesAt('2026-02-29'));
  const data=W.overview(db([trade(d[6],'a',150),trade(d[0],'b',110),trade('2027-01-04','c',800)]),d[4]);
  a.equal(data.stats.n,2);a.equal(data.stats.pnl,260);
});
test('Результат недели учитывает порядок закрытия, комиссии и нулевые сделки',()=>{
  const input={...db([trade(tue,'c',90,90),trade(day,'b',-980,20,'17:45'),
    event(day,'meeting'),trade(day,'a',650,50,'08:30'),trade(next,'d',8000)]),
    capital:25000,flows:[{type:'deposit',id:'fund',amount:50000,date:day,time:'10:00',note:''}]};
  const snapshot=JSON.stringify(input);
  const {stats:s,days,trades}=W.overview(input,tue,sun);
  a.equal(s.pnl,-400);a.equal(s.fees,160);a.equal(s.drawdown,1000);
  a.equal(s.n,3);a.equal(s.won,1);a.equal(s.lost,1);
  a.deepEqual(trades.map(t=>t.id),['a','b','c']);
  a.equal(days[0].pnl,-400);a.equal(days[1].n,1);a.equal(days[2].n,0);
  a.equal(JSON.stringify(input),snapshot);
});
test('Неполная неделя сравнивается только по совпадающим дням',()=>{
  const x=db([trade('2026-12-07','a',10),trade('2026-12-08','b',500,50),
    trade('2026-12-09','c',750),trade(tue,'d',1000,40)]);
  const {comparison:c}=W.overview(x,sun,tue);
  a.equal(c.start,'2026-12-07');a.equal(c.end,'2026-12-08');a.equal(c.through,tue);
  a.equal(c.previous.pnl,460);a.equal(c.delta,500);
  a.equal(W.overview(x,day,next).comparison.delta,-250);
  a.equal(W.overview(x,next,tue).comparison,null);
  a.equal(W.overview(db([trade(day,'only',50)]),day,sun).comparison,null);
});
test('Готовность считает каждый разбор один раз, даже при нескольких ошибках',()=>{
  const reviewed={...trade(day,'a',-1200),reflection:{grade:'partial',errors:['earlyIn','volume'],lesson:'',mood:'calm'}};
  const x=db([reviewed,trade(day,'b',2200),event(day,'e',true),event(tue,'f'),
    event(next,'later'),trade(next,'other',100)],[plan(day),plan(next)]);
  const data=W.overview(L.account(x),day);
  a.deepEqual(data.counts,{tasks:2,checked:1,events:2,closed:1,done:3,total:6,limits:1,over:1});
  a.equal(data.reviews.status.pending.n,1);
  a.equal(data.reviews.mistake.volume.n,1);a.equal(data.reviews.mistake.earlyIn.n,1);
  a.equal(data.sessions.get(day).pnl,1000);
  a.equal(data.sessions.get(day).low,-1200);
});
test('Достижение лимита не помечается как превышение',()=>{
  const data=W.overview(db([trade(day,'a',-1000)],[plan(day)]),tue);
  a.equal(data.counts.over,0);a.ok(data.sessions.get(day).reached);
});
test('Столбцы учитывают общий ноль, различают отсутствие сделки и нулевой результат',()=>{
  const days=W.overview(db([trade(day,'a',-100),trade(tue,'b',300),trade(sun,'c',0)]),day).days;
  const {zero,rows}=W.bars(days,'pnl');
  a.equal(zero,25);a.deepEqual(rows[0],{value:-100,height:25,bottom:0});
  a.deepEqual(rows[1],{value:300,height:75,bottom:25});
  a.equal(rows[6].value,0);a.equal(rows[2].value,null);
  a.equal(W.bars(days,'count').rows[0].height,100);
  a.equal(W.bars(days.slice(0,1),'pnl').zero,100);
});
test('Пустые дни и частично выполненные задачи корректно масштабируются',()=>{
  const data=W.overview(db([],[plan(tue)]),day);
  const progress=W.bars(data.days,'progress');
  a.equal(progress.rows[0].value,null);a.equal(progress.rows[1].height,50);
  for(const key of ['pnl','progress','count']){
    const plot=W.bars(W.overview(db(),day).days,key);
    a.ok(plot.rows.every(b=>b.height===0&&Number.isFinite(b.bottom)));
  }
});
test('В дневнике одна запись на неделю. Правки и удаление не меняют исходные данные',()=>{
  const x=W.saveNote(db(),note),y=W.saveNote(x,{...note,focus:'  Новая цель '});
  a.equal(x.weekNotes[0].focus,'План');a.equal(y.weekNotes.length,1);
  a.equal(W.overview(y,sun).note.focus,'Новая цель');
  a.deepEqual(W.removeNote(y,day),db());a.equal(y.weekNotes.length,1);
  const z=W.saveNote(y,{...note,start:next});
  a.deepEqual(W.removeNote(z,next),y);
});
test('Проверка копии запрещает дубли, неверную дату начала и некорректный текст',()=>{
  for(const patch of [{start:tue},{start:'2026-02-29'},{focus:'',change:' ',worked:''},{worked:12},{change:null},{focus:'а'.repeat(1501)}])
    a.throws(()=>W.saveNote(db(),{...note,...patch}));
  for(const weekNotes of [[note,note],null,{},[null],['text']])a.throws(()=>L.account({...db(),weekNotes}));
  a.throws(()=>L.validate({...M.fresh(),weekNotes:[note]}));
});
test('Старые счета и дневники восстанавливаются отдельно, включая текст с разметкой',()=>{
  const old=db([event(day,'saved',true)],[plan(day)]);
  a.deepEqual(L.account(old),old);
  const original=W.saveNote(old,{...note,worked:'<пример> & проверка'});
  const backup={...L.fresh(),accounts:[original]};
  const restored=L.validate(JSON.parse(JSON.stringify(backup)));
  a.deepEqual(restored,backup);
  const merged=L.appendBackup(L.fresh(),restored);
  a.deepEqual(L.current(merged).weekNotes,original.weekNotes);
  a.equal(merged.accounts[0].weekNotes,undefined);
});
test('Архив включает недели с дневником, событиями, планами и сделками в порядке убывания',()=>{
  const x=W.saveNote(db([event('2026-12-01','e'),trade(tue,'t',500,30),
    trade(sun,'w',-200)],[plan(next)]),{...note,start:'2026-12-28'});
  const rows=W.archive(x);
  a.deepEqual(rows.map(r=>r.start),['2026-12-28',next,day,'2026-11-30']);
  a.equal(rows[0].note.worked,note.worked);a.equal(rows[1].plans,1);
  a.equal(rows[2].pnl,270);a.equal(rows[2].n,2);
  a.equal(rows[3].events,1);a.deepEqual(W.archive(db()),[]);
});
test('Копирование планов по выбранным дням оставляет исходные итоги и занятые дни',()=>{
  const x=db([],[plan(day),plan(tue),plan(sun),plan(next)]);
  const options=W.copyOptions(x,sun);
  a.equal(options.length,3);a.ok(options[0].occupied);
  const copied=W.copyPlans(x,tue,[tue,tue]);
  a.equal(x.plans.length,4);a.equal(copied.plans.length,5);
  a.deepEqual(copied.plans[3],plan(next));
  a.deepEqual(copied.plans[4],L.copyPlan(plan(tue),'2026-12-22'));
  a.deepEqual(copied.plans[4].tasks.map(t=>t.done),[false,false]);
  a.ok(copied.plans[1].tasks[0].done);
  a.equal(copied.plans[4].review,'');a.equal(copied.plans[4].grade,'');
  a.deepEqual(L.account(copied),copied);
});
test('При конфликте, отсутствии задач и нехватке места не создаются частичные копии',()=>{
  const onlyReview={...plan(sun),focus:'',maxTrades:0,maxLoss:0,tasks:[]};
  const x=db([],[plan(day),plan(tue),plan(next),onlyReview]);
  a.equal(W.copyOptions(x,day).length,2);
  for(const picks of [[],[day,tue],[sun],[next],null])a.throws(()=>W.copyPlans(x,day,picks));
  a.throws(()=>W.copyPlans({...x,entries:Array(24996)},day,[tue]),/места/);
  a.equal(x.plans.length,4);
  a.equal(W.copyOptions(db([],[plan('2199-12-31')]),'2199-12-31').length,0);
});
test('Недельная карточка исключает записи дневника, личные поля и скрытые суммы',()=>{
  const privateData=W.saveNote(db([{...trade(day,'secret',14502),note:'Детали'}]),note);
  const {start,end,trades}=W.overview(privateData,tue);
  const report=R.snapshot(trades,{kind:'week',start,end,currency:'USD',showMoney:false,demo:false});
  a.equal(report.cells.length,7);a.equal(report.n,1);
  a.doesNotMatch(JSON.stringify(report)+R.caption(report),/Детали|Заметка|Сверять|secret|14502|USD/);
});

