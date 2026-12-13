'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../model.js');
const L=require('../ledger.js');

const stamp={date:'2026-02-27',time:'14:12',note:'Запись'};
const position={...stamp,id:'pos',symbol:'BTC/EUR',entry:'100',quantity:'2',fee:100,side:'long',strategy:'Пробой'};
const end={date:'2026-03-01',time:'08:00',exit:'130',fee:100};
const deposit={...stamp,id:'in',type:'deposit',amount:25000};
const debit={...stamp,id:'out',type:'withdraw',amount:4000,date:'2026-02-28'};
const setup=()=>({...L.defaultAccount('spot','Спот'),currency:'EUR',capital:100000,positions:[position],flows:[deposit]});
const roundTrip=value=>L.validate(JSON.parse(JSON.stringify(value)));

test('Перенос журнала 2.0 и 2.1 с событиями, целью, сделками и валютой',()=>{
  const {db}=M.sample();
  const old={...db,currency:'UAH'};
  const wallet=roundTrip(old);
  assert.equal(wallet.schema,4);
  assert.deepEqual(L.current(wallet),{...L.defaultAccount(),...old});
  assert.deepEqual(roundTrip(wallet),wallet);
  delete old.goal;
  assert.equal(L.current(roundTrip(old)).goal,0);
  assert.throws(()=>roundTrip({...old,accounts:[]}));
  assert.throws(()=>roundTrip(setup()));
});

test('При смене счёта журнал, валюта и результат того же инструмента остаются независимыми',()=>{
  const main={...L.defaultAccount(),positions:[position]};
  const wallet=roundTrip({schema:3,accounts:[main,setup()],active:'spot'});
  const next=roundTrip(L.replace(wallet,L.closePosition(L.current(wallet),position.id,end)));
  assert.equal(L.current(next).currency,'EUR');
  assert.equal(L.capital(L.current(next)).total,130800);
  const back=roundTrip({...next,active:main.id});
  assert.deepEqual(L.current(back),main);
  assert.equal(L.capital(L.current(back)).pnl,0);
  assert.throws(()=>L.replace(back,setup()));
});

test('Добавление копии отдельными счетами не затирает существующие данные',()=>{
  const wallet=roundTrip({schema:3,active:'spot',accounts:[L.defaultAccount(),setup()]});
  const before=JSON.stringify(wallet);
  const restored=L.appendBackup(wallet,wallet);
  assert.equal(JSON.stringify(wallet),before);
  assert.deepEqual(restored.accounts.slice(0,2),wallet.accounts);
  assert.deepEqual(restored.accounts.map(a=>a.name),['Основной','Спот','Основной (2)','Спот (2)']);
  assert.equal(new Set(restored.accounts.map(a=>a.id)).size,4);
  assert.deepEqual(L.current(restored).positions,setup().positions);
  assert.equal(L.current(restored).name,'Спот (2)');
  const again=L.appendBackup(restored,M.sample().db);
  assert.equal(L.current(again).name,'Основной (3)');
  assert.deepEqual(roundTrip(again),again);
});

test('Движение средств и открытая позиция не меняют доход по закрытым сделкам',()=>{
  const db={...setup(),flows:[deposit,debit]};
  assert.deepEqual(L.capital(db),{pnl:0,total:121000,credits:25000,debits:4000});
  assert.equal(L.delta(debit),-4000);
  assert.equal(L.delta(deposit),25000);
  assert.equal(L.capital(db,stamp.date,true).total,100000);
  assert.equal(L.capital(db,stamp.date).total,125000);
  const result=L.closePosition(db,position.id,end);
  assert.equal(L.capital(result,end.date,true).total,121000);
  assert.deepEqual(L.capital(result),{pnl:5800,total:126800,credits:25000,debits:4000});
});

test('Закрытие лонга учитывает обе комиссии ровно один раз и сохраняет время входа',()=>{
  const db=setup();
  const next=L.closePosition(db,position.id,end);
  const [t]=next.entries;
  assert.equal(db.positions.length,1);
  assert.equal(next.positions.length,0);
  assert.equal(t.opened,'2026-02-27T14:12');
  assert.equal(t.date,end.date);
  assert.equal(t.gross,6000);
  assert.equal(t.fee,200);
  assert.equal(M.net(t),5800);
  assert.equal(t.strategy,'Пробой');
  assert.equal(t.note,stamp.note);
  assert.deepEqual(t.prices,{entry:'100',exit:'130',quantity:'2'});
  assert.throws(()=>L.closePosition(next,position.id,end));
  assert.match(M.csv(next),/60,00;2,00;58,00;EUR/);
  assert.match(M.csv(next),/"Пробой";"2026-02-27T14:12"/);
  assert.deepEqual(L.account(next),next);
});

test('Шорт с дробным объёмом, комиссиями и выходом в день открытия',()=>{
  const db={...setup(),positions:[{...position,side:'short',quantity:'0,125',fee:25}]};
  const close={date:stamp.date,time:'14:13',exit:'80',fee:5};
  assert.equal(M.net(L.closePosition(db,position.id,close).entries[0]),220);
  assert.equal(M.net(L.closePosition(db,position.id,{...close,exit:'120'}).entries[0]),-280);
});

test('Ошибочная дата, цена или комиссия не закрывают позицию',()=>{
  const db=setup();
  for(const patch of [{date:stamp.date,time:'14:11'},{date:'2026-02-29'},{time:'28:00'},{exit:'0'},{fee:0.4},{fee:-1},{fee:1e11-1}]){
    assert.throws(()=>L.closePosition(db,position.id,{...end,...patch}));
  }
  assert.deepEqual(db,setup());
  const trade=L.closePosition(db,position.id,end).entries[0];
  assert.throws(()=>L.account({...db,positions:[],entries:[{...trade,opened:'2026-03-01T08:01'}]}));
});

test('При восстановлении отвергаются повреждённые структуры и совпадающие идентификаторы',()=>{
  const wallet=L.fresh();
  for(const patch of [{active:'missing'},{accounts:[]},{schema:5},{accounts:[L.defaultAccount(),L.defaultAccount()]},
    {accounts:[L.defaultAccount(),L.defaultAccount('second','основной')]}])assert.throws(()=>L.validate({...wallet,...patch}));
  const db=setup();
  for(const patch of [{flows:[{...deposit,id:position.id}]},{flows:[{...deposit,type:'trade'}]},
    {flows:[{...deposit,amount:0}]},{flows:[{...deposit,amount:-1}]},{positions:[{...position,quantity:'0'}]},
    {positions:[{...position,entry:'1e6'}]},{positions:[{...position,strategy:'s'.repeat(41)}]}])assert.throws(()=>L.account({...db,...patch}));
});

test('Годовые итоги по месяцам и стратегиям совпадают с журналом',()=>{
  const demo=L.account(L.demoAccount(M.sample()));
  const all=demo.entries.filter(t=>t.type==='trade').sort(M.sort);
  const year=all.at(-1).date.slice(0,4);
  const rows=L.yearRows(all,year);
  const trades=all.filter(t=>t.date.startsWith(year));
  assert.equal(rows.length,12);
  assert.equal(rows[0].key,year+'-01');
  assert.equal(rows[11].key,year+'-12');
  const byStrategy=L.groups(trades,t=>t.strategy);
  for(const group of [rows,byStrategy]){
    assert.equal(group.reduce((sum,m)=>sum+m.stats.pnl,0),M.stats(trades).pnl);
    assert.equal(group.reduce((sum,m)=>sum+m.stats.n,0),trades.length);
  }
  assert.ok(L.yearRows(all,'1900').every(row=>row.stats.n===0));
});
