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
