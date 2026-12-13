'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../model.js');
const sample=M.sample();
const basic={id:'one',date:'2026-12-13',time:'21:55',symbol:'BTC/USDT',gross:11505,fee:75,side:'short',note:'',type:'trade'};
test('Русская запись сумм, округление и ограничения',()=>{
  assert.equal(M.cents('115,05'),11505);
  assert.equal(M.cents('1 234,5'),123450);
  assert.equal(M.cents('0.07'),7);
  assert.equal(M.cents('0'),0);
  for(const bad of ['1.234','-1.2','1e8','Infinity','NaN','1.1.1','1234567890'])assert.ok(Number.isNaN(M.cents(bad)));
});
test('Каждый месяц с 1900 по 2199 начинается в верной колонке и содержит все даты',()=>{
  for(let y=1900;y<=2199;y++)for(let m=1;m<=12;m++){
    const ym=y+'-'+M.pad(m),{dates,len,offset}=M.grid(ym);
    assert.equal(M.local(dates[0]).getDay(),1);
    assert.equal(M.local(dates.at(-1)).getDay(),0);
    assert.equal(dates[offset],ym+'-01');
    assert.equal(dates.filter(d=>d.startsWith(ym)).length,len);
    assert.equal(new Set(dates).size,dates.length);
    assert.equal(M.shift(M.shift(ym,-1),1),ym);
  }
  assert.equal(M.grid('2024-02').len,29);
  assert.equal(M.grid('2100-02').len,28);
  assert.equal(M.validDate('2026-02-29'),false);
});
test('Комиссии, нулевые сделки, винрейт, накопленный результат и просадка',()=>{
  const stats=M.stats([basic,{...basic,gross:-11505},{...basic,date:'2026-12-14',gross:75}]);
  assert.deepEqual(stats.path,[0,11430,-150,-150]);
  assert.equal(stats.won,1);assert.equal(stats.lost,1);assert.equal(stats.rate,100/3);
  assert.equal(stats.drawdown,11580);assert.equal(stats.days.get(basic.date),-150);
  assert.equal(stats.fees,225);assert.equal(stats.days.size,2);
  assert.equal(M.stats([]).pnl,0);
});
test('Восстановление копии и проверка повреждённых записей',()=>{
  assert.deepEqual(M.validate(JSON.parse(JSON.stringify(sample.db))),sample.db);
  for(const entries of [[basic,basic],[{...basic,date:'2026-13-01'}],[{...basic,id:'bad"'}],[{...basic,time:'24:00'}],[{...basic,fee:-1}],[{...basic,gross:NaN}]])
    assert.throws(()=>M.validate({...M.fresh(),entries}));
});
test('Выгрузка журнала и защита полей CSV',()=>{
  const csv=M.csv({...M.fresh(),entries:[{...basic,note:'=1+1 "тест"'}]});
  assert.ok(csv.includes('115,05;0,75;114,30;USD'));
  assert.ok(csv.includes("'=1+1"));assert.ok(csv.includes('""тест""'));
});
test('Экспорт события, перенос строк и кириллица в iCalendar',()=>{
  const text=M.ics({...basic,title:'Заседание, отчёт; план',note:'Обзор графиков '.repeat(50)+'\nТест'});
  assert.match(text,/DTSTART:20261213T215500/);
  assert.ok(text.includes('Заседание\\, отчёт\\; план'));
  assert.ok(text.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
});
test('Пн–Вс с переходами года, 29 февраля и сменой времени',()=>{
  assert.deepEqual(M.week('2027-01-01'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
  assert.equal(M.week('2024-02-29')[6],'2024-03-03');
  assert.equal(M.addDays('2026-03-29',1),'2026-03-30');
  assert.equal(M.addDays('2026-10-25',-7),'2026-10-18');
});
test('Расчёт по ценам с точностью до восьми знаков и округлением до центов',()=>{
  assert.equal(M.priceResult('long','8.19','8,2','1.5'),2);
  assert.equal(M.priceResult('short','8.19','8.2','1.5'),-2);
  assert.equal(M.priceResult('short','125.50','100','3'),7650);
  assert.equal(M.priceResult('long','0.00000001','0.00000004','1 000 000'),3);
  assert.equal(M.priceResult('long','80000.12345677','80000.12345678','0.01'),0);
  assert.equal(M.priceResult('long','12','12','2'),0);
  for(const q of ['0','-1','NaN','1e8','1234567890123','1.000000001',''])assert.ok(Number.isNaN(M.priceResult('long','10','12',q)));
  assert.ok(Number.isNaN(M.priceResult('long','1','999999999','2')));
});
test('Копии 2.0 читаются, старые поля сохраняются, цены и цель проверяются',()=>{
  const old={version:1,currency:'UAH',capital:550000,entries:[basic]};
  const updated=M.validate(old);
  assert.equal(updated.goal,0);
  assert.deepEqual(updated.entries,[basic]);
  const trade={...basic,prices:{entry:'125.50',exit:'100',quantity:'3'},fee:45,gross:7650};
  const db={...updated,goal:55000,entries:[trade]};
  assert.deepEqual(M.validate(JSON.parse(JSON.stringify(db))),db);
  assert.equal(M.stats(db.entries).pnl,7605);
  assert.ok(M.csv(db).includes('"125,50";"100";"3"'));
  for(const goal of [-10,'15',1.25,1e11])assert.throws(()=>M.validate({...db,goal}));
  assert.throws(()=>M.validate({...db,entries:[{...trade,gross:7651}]}));
});
test('Быстрые инструменты отсортированы по дате без повторов и событий',()=>{
  const rows=[basic,{...basic,symbol:'AAPL',date:'2026-12-14'},{...basic,date:'2026-12-10'},{type:'event'}];
  assert.deepEqual(M.recentSymbols(rows),['AAPL','BTC/USDT','ETH/USDT','SOL/USDT']);
  assert.equal(rows[0],basic);
});
