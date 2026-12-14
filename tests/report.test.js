'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../report.js'),M=require('../model.js');
const rows=[
  {date:'2026-10-01',time:'00:10',type:'trade',symbol:'SECRET',strategy:'Скальпинг',gross:101105,fee:105,note:'частная запись'},
  {date:'2026-10-01',time:'23:59',type:'trade',gross:-50,fee:100},
  {date:'2026-10-02',time:'10:00',type:'trade',gross:10,fee:10},
  {date:'2026-10-02',time:'08:00',type:'event',title:'Личное'},
  {date:'2026-09-30',time:'13:55',type:'trade',gross:500,fee:120}
];
const month={kind:'month',start:'2026-10-01',end:'2026-10-31',currency:'USD',demo:false,showMoney:true};
test('Сравнение ограничивает текущий месяц сегодняшним числом с учётом февраля',()=>{
  assert.deepEqual(R.periods('month','2024-03-01','2024-03-31','2024-03-30'),[
    ['2024-03-01','2024-03-30'],['2024-02-01','2024-02-29']]);
  assert.deepEqual(R.periods('month','2026-12-01','2026-12-31','2026-12-14')[1],['2026-11-01','2026-11-14']);
  assert.deepEqual(R.periods('month','2026-02-01','2026-02-28','2026-04-02')[1],['2026-01-01','2026-01-31']);
  assert.equal(R.periods('month','2027-01-01','2027-01-31','2026-12-14'),null);
});
test('Сравнение недели через Новый год и неполного високосного года',()=>{
  assert.deepEqual(R.periods('week','2026-12-28','2027-01-03','2027-01-01'),[
    ['2026-12-28','2027-01-01'],['2026-12-21','2026-12-25']]);
  assert.deepEqual(R.periods('year','2024-01-01','2024-12-31','2024-02-29')[1],['2023-01-01','2023-02-28']);
  assert.equal(R.periods('year','1900-01-01','1900-12-31','2000-01-01'),null);
});
test('Сортировка перед расчётом просадки, исключение событий и независимость периодов',()=>{
  const reversed=rows.slice().reverse();
  const [a,b]=R.compare(reversed,'month',month.start,month.end,'2026-12-01');
  assert.equal(a.pnl,100850);assert.equal(a.drawdown,150);assert.equal(a.n,3);
  assert.equal(a.fees,215);assert.equal(b.pnl,380);assert.equal(b.n,1);
  assert.equal(reversed[0].date,'2026-09-30');
});
test('Сводка исключает идентификаторы, инструменты, стратегии и заметки даже при показе сумм',()=>{
  const r=R.snapshot(rows,{...month,demo:true});
  assert.equal(r.pnl,100850);
  assert.equal(r.cells.length,35);assert.equal(r.cells[3].pnl,100850);assert.equal(r.cells[4].sign,0);
  assert.equal(r.won,1);assert.equal(r.lost,1);assert.equal(r.n,3);
  assert.match(R.caption(r),/ДЕМО/);assert.match(R.caption(r),/После комиссий/);
  assert.doesNotMatch(JSON.stringify(r),/SECRET|Скальпинг|частная запись|Личное/);
});
test('Скрытая карточка не содержит сумм, валюты или накопленных сумм',()=>{
  const r=R.snapshot(rows,{...month,showMoney:false});
  assert.deepEqual(r.path,[0,1,0,0]);assert.equal(r.cells[3].n,2);
  assert.doesNotMatch(JSON.stringify(r)+R.caption(r),/pnl|currency|USD|\$|100850|101105|SECRET|ДЕМО/);
  const scaled=rows.map(t=>({...t,gross:t.gross*5,fee:t.fee*5}));
  assert.deepEqual(R.snapshot(scaled,{...month,showMoney:false}),r);
});
test('Карточки дня, недели и года правильно обрабатывают границы интервалов',()=>{
  const d=R.snapshot(rows,{...month,kind:'day',end:month.start});
  assert.equal(d.cells.length,6);assert.equal(d.cells[0].n,1);assert.equal(d.cells.at(-1).pnl,-150);
  const w=R.snapshot(rows,{...month,kind:'week',start:'2026-09-28',end:'2026-10-04'});
  assert.equal(w.cells.length,7);assert.equal(w.cells[2].pnl,380);assert.equal(w.cells[3].pnl,100850);
  const y=R.snapshot(rows,{...month,kind:'year',start:'2026-01-01',end:'2026-12-31'});
  assert.equal(y.cells.length,12);assert.equal(y.cells[9].n,3);
  assert.equal(y.cells.reduce((sum,t)=>sum+t.pnl,0),y.pnl);
});
