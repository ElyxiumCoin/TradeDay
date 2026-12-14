'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../model.js'),L=require('../ledger.js'),P=require('../planner.js');
const event={type:'event',id:'one',title:'Разбор сделок',date:'2026-12-14',time:'17:20',important:true,note:'План',alarm:15};
const trade={type:'trade',id:'two',date:event.date,time:'03:59',fee:25,gross:500,side:'long',symbol:'BTC/USDT',note:'Пробой уровня',strategy:'Откат'};
const plan={date:'2026-12-13',focus:'Разобрать счёт',maxLoss:0,maxTrades:0,tasks:[{done:false,label:'Сверить отчёт'}],review:'',grade:'mixed'};
let seq=0;
const uid=()=>'test'+(++seq);
test('Конец месяца сохраняет исходный день после короткого месяца',()=>{
  assert.deepEqual(P.dates('2028-01-31','monthly',5),['2028-01-31','2028-02-29','2028-03-31','2028-04-30','2028-05-31']);
  assert.equal(P.dates('2099-12-31','monthly',3).at(-1),'2100-02-28');
});
test('Будни пропускают субботу и воскресенье, в том числе у первой даты',()=>{
  assert.deepEqual(P.dates('2026-12-12','business',2),['2026-12-14','2026-12-15']);
  assert.deepEqual(P.dates('2026-12-11','business',3),['2026-12-11','2026-12-14','2026-12-15']);
});
test('Расписание сохраняет календарные даты на стыке лет и при переводе часов',()=>{
  assert.deepEqual(P.dates('2026-12-31','weekly',2),['2026-12-31','2027-01-07']);
  assert.deepEqual(P.dates('2026-03-28','daily',3),['2026-03-28','2026-03-29','2026-03-30']);
  assert.equal(P.dates(event.date,'weekly',52).length,52);
  assert.deepEqual(P.dates(event.date,'once'),[event.date]);
});
test('Пределы расписания и неверный ввод',()=>{
  for(const n of [0,1,1.5,NaN,53,1e8])assert.throws(()=>P.dates(event.date,'daily',n));
  for(const rule of ['monthly','weekly','daily','business'])assert.throws(()=>P.dates('2199-12-31',rule,2));
  assert.throws(()=>P.dates('2026-02-29','monthly',3));
  assert.throws(()=>P.dates(event.date,'unknown',3));
});
test('Совпадения по названию, дате и времени пропускаются только для серии',()=>{
  const rows=P.batch([event,trade],{...event,title:' Разбор СДЕЛОК '},'weekly',3,uid);
  assert.equal(rows.length,2);
  assert.equal(rows[0].date,'2026-12-21');
  assert.equal(rows[0].series,rows[1].series);
  assert.notEqual(rows[0].id,rows[1].id);
  assert.deepEqual(P.batch([event],event,'once',1,uid),[event]);
  assert.equal(P.batch([event],{...event,time:'10:00'},'daily',2,uid).length,2);
  assert.throws(()=>P.batch([event,...rows],event,'weekly',3,uid));
});
test('Удаление от выбранного события сохраняет ранние даты и другие серии',()=>{
  const a=P.batch([],event,'daily',4,uid),b=P.batch([],event,'daily',4,uid);
  const all=[...b,...a,trade,event].reverse();
  assert.deepEqual(P.seriesEvents(all,a[2],true),a.slice(2));
  assert.deepEqual(P.seriesEvents(all,a[1]),a);
  assert.deepEqual(P.seriesEvents(all,event),[]);
  assert.deepEqual(P.seriesEvents(all,undefined),[]);
});
test('Серия, напоминания и старые одиночные события переживают JSON и добавление копии',()=>{
  const old={...event};delete old.alarm;
  const entries=[old,...P.batch([],event,'weekly',3,uid)];
  const wallet=L.fresh();wallet.accounts[0].entries=entries;
  assert.deepEqual(L.validate(JSON.parse(JSON.stringify(wallet))),wallet);
  assert.deepEqual(L.current(L.appendBackup(L.fresh(),wallet)).entries,entries);
  for(const edits of [{alarm:17},{series:0},{alarm:'60'},{series:'bad:<x>'},{series:''}])
    assert.throws(()=>L.account({...L.defaultAccount(),entries:[{...event,...edits}]}));
});
test('iCalendar экспортирует одну группу с напоминаниями, UTF-8 и экранированием',()=>{
  const rows=P.batch([],event,'weekly',3,uid);
  rows[0].note='Событие 🟢 '.repeat(26)+'\r\nEND:VEVENT\nBEGIN:VEVENT';
  delete rows[1].alarm;rows[2].alarm=1440;
  const file=M.ics(rows);
  assert.equal(file.split('\r\n').filter(s=>s==='BEGIN:VCALENDAR').length,1);
  assert.equal(file.split('\r\n').filter(s=>s==='BEGIN:VEVENT').length,3);
  assert.equal((file.match(/BEGIN:VALARM/g)||[]).length,2);
  assert.ok(file.includes('TRIGGER:-PT15M')&&file.includes('TRIGGER:-PT1440M'));
  assert.ok(file.includes('DTSTART:20261228T172000'));
  assert.ok(file.split('\r\n').every(s=>Buffer.byteLength(s)<=75));
  assert.ok(file.replaceAll('\r\n ','').includes('Событие 🟢 '.repeat(26)+'\\nEND:VEVENT\\nBEGIN:VEVENT'));
});
test('Карта часов относит понедельник и воскресенье к правильным ячейкам и учитывает комиссии',()=>{
  const trades=[trade,{...trade,time:'04:00',gross:25},{...trade,time:'23:59',date:'2026-12-20',gross:-200},event];
  const bins=P.timeMap(trades);
  assert.equal(bins.length,42);
  assert.equal(bins[0].pnl,475);assert.equal(bins[7].pnl,0);assert.equal(bins[7].n,1);
  assert.equal(bins[41].pnl,-225);assert.equal(bins.reduce((n,b)=>n+b.n,0),3);
  assert.equal(bins.reduce((n,b)=>n+b.pnl,0),M.stats(trades.slice(0,3)).pnl);
  assert.equal(P.matchesSlot(trade,'0/3'),true);
  assert.equal(P.matchesSlot(trade,'0/0'),false);
  assert.equal(P.matchesSlot(event,'28'),false);
});
test('Проверка всех 168 часов и детализации карты',()=>{
  const rows=M.week(event.date).flatMap(day=>Array.from({length:24},(_,h)=>({...trade,date:day,time:M.pad(h)+':00'})));
  const bins=P.timeMap(rows);
  for(const [i,b] of bins.entries()){
    assert.equal(b.n,4);
    const selected=rows.filter(t=>P.matchesSlot(t,i));
    assert.equal(selected.length,4);
    for(const row of selected)assert.equal(selected.filter(t=>P.matchesSlot(t,i+'/'+P.hour(row))).length,1);
  }
});
test('Общий поиск охватывает несколько лет, русские даты, заметки и задачи, итоги относятся только к сделкам',()=>{
  const account={...L.defaultAccount(),plans:[plan],entries:[event,trade,{...trade,id:'x',date:'2020-01-01',gross:-2}]};
  const find=(query,filter='all',from='1900-01-01')=>P.history(account,[from,'2026-12-14'],filter,query);
  assert.equal(find('сверить отчет').rows[0].type,'plan');
  assert.equal(find('разбор 14.12.2026').rows[0].id,event.id);
  assert.equal(find('ОТКАТ btc пробой ЛОНГ').rows.length,2);
  assert.equal(find('','loss').totals.pnl,-27);
  assert.equal(find('','event').totals.n,0);
  assert.equal(find('','all',event.date).totals.pnl,475);
  assert.equal(find('').rows.length,4);
  assert.equal(find('').totals.n,2);
  assert.deepEqual(account.entries.map(t=>t.id),['one','two','x']);
});
test('Поиск и фильтр времени работают вместе, включая границы дня',()=>{
  const account={plans:[plan],entries:[trade,event,{...trade,time:'04:00'}]};
  const result=P.history(account,[event.date,event.date],'trade','btc',t=>P.matchesSlot(t,'0/3'));
  assert.deepEqual(result.rows,[trade]);assert.equal(result.totals.pnl,475);
});
