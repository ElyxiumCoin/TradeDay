'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const CSV=require('../exchange.js'),M=require('../model.js'),L=require('../ledger.js');
const asOf='2026-12-14';
const parse=(s,db=L.defaultAccount())=>CSV.review(s,db,asOf);
const h='date,time,symbol,side,gross,fee';
const trade='2026-01-01,09:00,XYZ,long,12.00,1.00';
test('Экспорт и обратный импорт длинного журнала с повторной проверкой',()=>{
  const demo=L.demoAccount(M.sample());
  const text=M.csv(demo);
  const review=CSV.review(text,L.defaultAccount(),'2199-12-31');
  assert.deepEqual(review.issues,[]);
  const entered={...L.defaultAccount(),entries:CSV.selected(review,true)};
  assert.equal(M.csv(entered),text);
  assert.equal(CSV.review(text,entered,'2199-12-31').matched,entered.entries.length);
});
test('Повторяющиеся реальные закрытия требуют явного выбора и не дублируют импорт',()=>{
  const text=[h,trade,trade,trade].join('\n');
  const result=parse(text);
  assert.equal(result.repeats,2);assert.equal(CSV.selected(result).length,1);
  const some=parse(text,{...L.defaultAccount(),entries:CSV.selected(result)});
  assert.equal(some.matched,1);assert.equal(CSV.selected(some).length,0);
  assert.equal(CSV.selected(some,true).length,2);
  const all=parse(text,{...L.defaultAccount(),entries:CSV.selected(result,true)});
  assert.equal(all.matched,3);assert.equal(CSV.selected(all,true).length,0);
});
test('Кавычки, переносы строк, разделители внутри полей и защита CSV сохраняют смысл',()=>{
  const note='=значение; "заметка"\nТекст';
  const text='\ufeff'+CSV.template+'\r\n14.12.2026;8:31;BTC;Шорт;−12,00;0,25;USD;Тест;"=значение; ""заметка""\r\nТекст"\r\n';
  const [t]=CSV.selected(parse(text));
  assert.equal(t.note,note);assert.equal(t.time,'08:31');assert.equal(t.side,'short');assert.equal(M.net(t),-1225);
  const exported=M.csv({...M.fresh(),entries:[t]});
  assert.ok(exported.includes("'=значение"));
  assert.equal(CSV.selected(parse(exported))[0].note,note);
});
test('Импорт закрытия сохраняет цены, время открытия и раздельные комиссии',()=>{
  const p={id:'abc',date:'2026-11-03',time:'18:31',entry:'12.5',symbol:'ETH',side:'long',strategy:'Тест',quantity:'2',note:'',fee:5};
  const db=L.closePosition({...L.defaultAccount(),positions:[p]},'abc',{date:'2026-11-04',time:'22:08',exit:'13.50',quantity:'1',fee:1});
  const result=parse(M.csv(db));
  assert.equal(result.issues.length,0);
  const [t]=CSV.selected(result);
  assert.equal(t.entryFee,3);assert.equal(t.fee,4);assert.equal(t.gross,100);assert.equal(t.prices.entry,'12,5');
  assert.equal(t.opened,'2026-11-03T18:31');assert.equal(t.strategy,'Тест');
});
test('Табуляция, расчёт по ценам или по чистому результату и строка без валюты',()=>{
  const text='date\ttime\tsymbol\tside\tentry\texit\tqty\tfee\tnet\n2026-01-01\t12:00\tETH\tshort\t100\t80\t0,4\t0.30\t7.70\n2026-01-02\t13:00\tETH\tlong\t\t\t\t1\t-50';
  const result=parse(text);assert.equal(result.implicit,2);
  assert.deepEqual(CSV.selected(result).map(t=>t.gross),[800,-4900]);
});
test('Ошибки формата и валюты не затрагивают годные строки или исходный счёт',()=>{
  const db=L.defaultAccount();
  const text=[h+',currency',trade+',USD',trade+',EUR',trade.replace('long','buy')+',USD',trade.replace('2026','2027')+',USD',trade.replace('12.00','0.001')+',USD',trade+',USD,extra'].join('\n');
  const res=parse(text,db);
  assert.equal(res.rows.length,1);
  assert.deepEqual(res.issues.map(x=>x.line),[3,4,5,6,7]);
  assert.deepEqual(db,L.defaultAccount());
});
test('Неоднозначные заголовки, неверные кавычки и повреждённая кодировка не принимаются',()=>{
  for(const s of ['',h,h+',gross\n'+trade+',1',h+'\n"'+trade,h+'\n'+trade+'\u0000','a,b\n1,2',h+'\n"X"1,2,3,4,5,6'])
    assert.throws(()=>parse(s));
});
test('Неверная сумма, неравные комиссии и несовпадение цен требуют исправления',()=>{
  const data=[h+',net,entry,exit,quantity',trade+',10,,,',trade+',11,1,2,1',trade+',11,1,,1',trade+',11,1,13,1'].join('\n');
  const result=parse(data);
  assert.equal(result.issues.length,3);assert.equal(result.rows.length,1);
});
