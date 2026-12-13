'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const L=require('../ledger.js');
const M=require('../model.js');
const day='2026-12-13';
const plan={date:day,focus:'Цель',maxLoss:10000,maxTrades:2,tasks:[{label:'Проверить календарь',done:true}],review:'Вывод',grade:'mixed'};
const position={id:'xyz',date:'2026-12-12',time:'12:45',symbol:'XYZ',side:'long',entry:'100',quantity:'4',fee:103,strategy:'Сетка',note:'Тест'};
const entry=(gross,time='12:00',fee=0)=>({type:'trade',gross,fee,date:day,time});
const end={date:day,time:'18:10',exit:'120',fee:10};
const account=(p=position)=>({...L.defaultAccount(),positions:[p],plans:[plan]});
const roundTrip=db=>L.current(L.validate(JSON.parse(JSON.stringify(L.replace(L.fresh(),db)))));

test('Перенос всех счетов версии 3 с позициями, операциями и активным счётом',()=>{
  const legacy={schema:3,active:'other',accounts:[
    {...L.defaultAccount(),...M.sample().db},
    {...L.defaultAccount('other','Евро'),currency:'EUR',positions:[position],flows:[
      {id:'f',type:'deposit',amount:20000,date:day,time:'11:30',note:'Тест'}
    ]}
  ]};
  for(const a of legacy.accounts)delete a.plans;
  const before=JSON.stringify(legacy);
  const result=L.validate(legacy);
  assert.equal(result.schema,4);
  assert.equal(result.active,'other');
  assert.deepEqual(result.accounts,legacy.accounts.map(a=>({...a,plans:[]})));
  assert.equal(JSON.stringify(legacy),before);
  assert.throws(()=>L.validate({...legacy,schema:4}));
});

test('План копируется на другой день без прежней оценки, выводов и выполненных задач',()=>{
  const next=L.copyPlan(plan,'2026-12-14');
  assert.equal(next.maxLoss,plan.maxLoss);
  assert.equal(next.maxTrades,plan.maxTrades);
  assert.equal(next.review,'');assert.equal(next.grade,'');
  assert.equal(next.tasks[0].done,false);
  assert.equal(plan.tasks[0].done,true);
  const db={...account(),plans:[plan,next]};
  assert.deepEqual(roundTrip(db),db);
  const copied=L.appendBackup(L.fresh(),L.replace(L.fresh(),db));
  assert.deepEqual(L.current(copied).plans,db.plans);
});

test('Проверка копий отклоняет повторные даты, неверные лимиты и повреждённые задачи',()=>{
  for(const patch of [{date:'2026-02-29'},{grade:'unknown'},{maxTrades:1.2},{maxTrades:10000},{maxLoss:-1},{maxLoss:1e11},
    {tasks:[{label:'',done:false}]},{tasks:Array(9).fill(plan.tasks[0])},{tasks:[{label:'Тест',done:1}]},{focus:5},{review:'a'.repeat(2001)}]){
    assert.throws(()=>L.checkedPlan({...plan,...patch}));
  }
  assert.throws(()=>roundTrip({...account(),plans:[plan,plan]}));
});

test('Прибыльное закрытие дня не отменяет превышения лимита с учётом комиссии',()=>{
  const entries=[entry(20000,'14:00'),entry(-9999,'10:00',2),{...entry(9000),date:'2026-12-14'},
    {type:'event',date:day,time:'09:00'}];
  const result=L.sessions([plan],entries).get(day);
  assert.deepEqual(result,{plan,pnl:9999,n:2,low:-10001,done:1,reached:true,exceeded:true});
  assert.equal(entries[0].gross,20000);
  const exact=L.sessions([plan],[entry(-10000)]).get(day);
  assert.equal(exact.exceeded,false);
  assert.equal(exact.reached,true);
});

test('Лимит количества отличает достижение от превышения и может быть отключён',()=>{
  const inspect=(patch,list)=>L.sessions([{...plan,...patch}],list).get(day);
  const trades=[entry(1),entry(1)];
  const extra=[...trades,entry(-1000000)];
  assert.ok(inspect({},trades).reached);
  assert.ok(!inspect({},trades).exceeded);
  assert.ok(inspect({maxLoss:0},extra).exceeded);
  assert.ok(!inspect({maxLoss:0,maxTrades:0},extra).reached);
  assert.equal(inspect({},[]).low,0);
});

test('Частичный выход, сохранение и полное закрытие учитывают все комиссии один раз',()=>{
  const first=roundTrip(L.closePosition(account(),'xyz',{...end,quantity:'1'}));
  const trade=first.entries[0];
  assert.notEqual(trade.id,position.id);
  assert.equal(M.net(trade),1964);
  assert.equal(trade.entryFee,26);
  assert.equal(first.positions[0].quantity,'3');
  assert.equal(first.positions[0].fee,77);
  assert.equal(first.positions[0].id,'xyz');
  const full=roundTrip(L.closePosition(first,'xyz',{...end,exit:'110',fee:0}));
  assert.equal(full.positions.length,0);
  assert.equal(full.entries.length,2);
  assert.equal(full.entries[1].entryFee,77);
  assert.equal(M.stats(full.entries).fees,113);
  assert.equal(L.capital(full).pnl,4887);
  assert.equal(L.sessions(full.plans,full.entries).get(day).n,2);
  assert.match(M.csv(first),/;0,26;0,10$/);
  assert.throws(()=>roundTrip({...first,entries:[{...trade,entryFee:trade.fee+1}]}));
});

test('Шорт с точностью до восьми знаков делится без дрейфа количества',()=>{
  const p={...position,entry:'200000',side:'short',quantity:'0,00001001',fee:7};
  let db=account(p);
  let total=0n;
  for(const quantity of ['0,000001','0.000004','0.000005','0.00000001']){
    const close={...end,exit:'100000',quantity,fee:1};
    const preview=L.previewClose(db.positions[0],close);
    db=roundTrip(L.closePosition(db,'xyz',close));
    const last=db.entries.at(-1);
    assert.equal(M.net(last),M.net(preview));
    total+=M.decimal(last.prices.quantity);
    assert.equal(total+M.decimal(db.positions[0]?.quantity||'0'),M.decimal(p.quantity));
    assert.equal(db.entries.reduce((n,t)=>n+t.entryFee,0)+(db.positions[0]?.fee||0),7);
  }
  assert.equal(db.positions.length,0);
  assert.equal(M.stats(db.entries).fees,11);
  assert.equal(new Set(db.entries.map(t=>t.id)).size,4);
});

test('Частичное закрытие отвергает лишний и некорректный объём без изменения счёта',()=>{
  const db=account();
  for(const quantity of ['4.00000001','0','-0,1','0.000000001','',null,'1e-3','Infinity']){
    assert.throws(()=>L.closePosition(db,'xyz',{...end,quantity}));
  }
  assert.deepEqual(db,account());
  assert.equal(M.decimalText(M.decimal('999999999999.99999999')),'999999999999.99999999');
  assert.equal(M.decimalText(M.decimal('0.00000001')),'0.00000001');
});

