'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../reflections.js'),M=require('../model.js'),L=require('../ledger.js');
const CSV=require('../exchange.js'),Planner=require('../planner.js'),Report=require('../report.js');
const trade={type:'trade',id:'a',date:'2026-11-10',time:'13:27',symbol:'BTC',side:'long',gross:900,fee:50,
  strategy:'Пробой',note:'Личный комментарий'};
const event={type:'event',id:'e',date:trade.date,time:'12:34',title:'Событие',note:'',important:false};
const reflection={grade:'partial',mood:'fear',errors:['earlyIn','volume'],lesson:'=вывод; "уровень"\nДождаться сигнала'};
const saved={...trade,favorite:true,reflection};
const loss={...trade,id:'b',side:'short',gross:25,fee:75,reflection:{grade:'kept',mood:'',errors:[],lesson:''}};
const flat={...trade,id:'c',date:'2026-11-11',gross:50};
const account=(...entries)=>({...L.defaultAccount(),entries});
const book=acct=>({...L.fresh(),accounts:[acct]});
const parse=(text,db=account())=>CSV.review(text,db,'2026-12-14');

test('Старые записи схемы 4 остаются без разбора, события не входят в очередь',()=>{
  const before=book(account(trade,event));
  const result=L.validate(JSON.parse(JSON.stringify(before)));
  assert.deepEqual(result,before);
  const [t,e]=L.current(result).entries;
  assert.ok(R.match(t,'status','pending'));
  assert.ok(!R.match(t,'status','clear'));
  assert.ok(!R.match(e,'status','pending'));
  assert.throws(()=>R.annotate(L.current(result),e.id,{favorite:true}));
});

test('Обновление оценок не затрагивает исходный счёт, комиссии и баланс',()=>{
  const before=account(trade,event);
  const next=R.annotate(before,'a',{favorite:true,reflection,gross:0,fee:0});
  assert.deepEqual(next,account(saved,event));
  assert.deepEqual(before,account(trade,event));
  assert.deepEqual(L.capital(next),L.capital(before));
  assert.notStrictEqual(next.entries[0].reflection.errors,reflection.errors);
  assert.deepEqual(R.annotate(next,'a',{favorite:false}).entries[0],{...trade,reflection});
  assert.deepEqual(R.annotate(next,'a',{reflection:undefined}).entries[0],{...trade,favorite:true});
});

test('Восстановление копии отдельным счётом сохраняет разборы и избранное',()=>{
  const old=book(account(trade)),backup=book(account(saved,loss,flat,event));
  const merged=L.validate(L.appendBackup(old,JSON.parse(JSON.stringify(backup))));
  assert.deepEqual(merged.accounts[0],L.current(old));
  assert.deepEqual(L.current(merged).entries,L.current(backup).entries);
});

test('Недопустимые ключи, повторные ошибки и слишком длинные выводы отклоняются',()=>{
  for(const patch of [{grade:'toString'},{grade:null},{mood:'other'},{errors:['__proto__']},{errors:{}},
    {errors:['volume','volume']},{lesson:'а'.repeat(1001)},{lesson:3}]){
    assert.throws(()=>L.validate(book(account({...saved,reflection:{...reflection,...patch}}))));
  }
  assert.throws(()=>R.clean({favorite:'false'}));
  assert.throws(()=>R.clean({reflection:null}));
  assert.equal(R.clean({reflection:{...reflection,lesson:'а'.repeat(1000)}}).reflection.lesson.length,1000);
});

test('Группировки используют чистый результат и учитывают каждую сделку один раз в итогах',()=>{
  const rows=[saved,event,loss,flat];
  const s=R.summarize(rows);
  assert.equal(s.n,3);
  assert.deepEqual(s.status.done,{n:2,won:1,total:800});
  assert.deepEqual(s.status.pending,{n:1,won:0,total:0});
  assert.deepEqual(s.status.clear,{n:1,won:0,total:-50});
  assert.deepEqual(s.status.errors,{n:1,won:1,total:850});
  assert.deepEqual(s.mistake.earlyIn,s.mistake.volume);
  assert.deepEqual(s.mood.fear,s.status.favorite);
  for(const [kind,dict] of Object.entries(R.dictionaries)){
    for(const key of Object.keys(dict)){
      const st=M.stats(rows.filter(t=>R.match(t,kind,key)));
      assert.deepEqual(s[kind][key],{n:st.n,won:st.won,total:st.pnl});
    }
  }
});

test('Дневной и годовой календарь исключают события, ноль после комиссии не является победой',()=>{
  const rows=[event,saved,loss,flat,{...trade,id:'d',date:'2026-12-01'}];
  const daily=R.calendar(rows);
  assert.deepEqual(daily.get(trade.date),{n:2,won:1,done:2});
  assert.deepEqual(daily.get(flat.date),{n:1,won:0,done:0});
  assert.deepEqual([...R.calendar(rows,true)],[['2026-11',{n:3,won:1,done:2}],['2026-12',{n:1,won:1,done:0}]]);
  assert.equal(R.calendar([event]).size,0);
});

test('В компактной сетке даже при 24 999 разборах из 25 000 остаётся виден незавершённый статус',()=>{
  const rows=Array(24999).fill(saved).concat(trade);
  const cell=R.calendar(rows).get(trade.date);
  assert.equal(R.summarize(rows).status.pending.n,1);
  assert.equal(R.progressLabel(cell,99),'99%');
  assert.equal(R.progressLabel({...cell,done:25000},99),'100%');
  assert.equal(R.progressLabel({done:3,n:8},99),'3/8');
  assert.equal(R.progress({done:0,n:0}),0);
});

test('Поиск по эмоции, ошибке, выводу и избранному совмещается с периодом и направлением',()=>{
  const rows=account(saved,loss,flat,event);
  const query='ЛИШНИЙ объем страх сигнала избранное BTC частично';
  const search=side=>Planner.history(rows,[trade.date,trade.date],side,query,t=>R.match(t,'mistake','earlyIn'));
  assert.deepEqual(search('long').rows,[saved]);
  assert.equal(search('short').totals.n,0);
  assert.equal(Planner.history(rows,[flat.date,flat.date],'all',query).totals.n,0);
});

test('Быстрый повтор даёт три последних уникальных варианта и не пересортировывает журнал',()=>{
  const second={...trade,id:'x',time:'15:12'},third={...trade,id:'y',time:'15:13',symbol:'SOL'};
  const rows=[trade,third,event,flat,loss,second];
  const initial=[...rows];
  assert.deepEqual(R.recent(rows).map(t=>t.id),['c','y','b']);
  assert.deepEqual(rows,initial);
  assert.equal(R.recent([trade,{...trade,prices:{}},{...trade,strategy:'Другая'}]).length,3);
});

test('CSV с личными полями сохраняет многострочный вывод и безопасное экранирование формул',()=>{
  const a=account(saved,{...flat,favorite:true},loss);
  const raw=M.csv(a);
  assert.match(raw,/'=вывод/);
  const result=parse(raw);
  assert.deepEqual(result.issues,[]);
  const restored=account(...CSV.selected(result));
  assert.deepEqual(restored.entries[0].reflection,reflection);
  assert.equal(restored.entries.at(-1).favorite,true);
  assert.equal(restored.entries.at(-1).reflection,undefined);
  assert.equal(M.csv(restored),raw);
  assert.equal(parse(raw,a).matched,3);
});

test('В выгрузке без личных полей остаются только торговые данные, повторный импорт не дублирует сделки',()=>{
  const a=account(saved),raw=M.csv(a,false);
  assert.doesNotMatch(raw,/Личный|вывод|Страх|Избранное|Разбор|Ранний вход|План сделки|Эмоция/i);
  const [row]=CSV.selected(parse(raw));
  assert.deepEqual(row,{...trade,note:'',id:row.id});
  assert.equal(parse(raw,a).matched,1);
});

test('CSV проверяет строки с некорректной или неполной оценкой, поддерживает ключи на английском',()=>{
  const first='date,time,symbol,side,gross,favorite,trade_grade,mood,mistakes,lesson';
  const line='2026-11-10,13:27,BTC,long,9,';
  const review=parse([first,line+'yes,partial,fear,earlyIn | volume,Текст',line+'no,,fear,,',line+'да,nope,,,',line+'нет,kept,,volume|volume,'].join('\n'));
  assert.deepEqual(review.issues.map(e=>e.line),[3,4,5]);
  const [row]=CSV.selected(review);
  assert.deepEqual(row.reflection,{...reflection,lesson:'Текст'});
  assert.ok(row.favorite);
});

test('В итогах для отправки нет личных отметок даже при открытых суммах',()=>{
  for(const showMoney of [true,false]){
    const opts={kind:'month',start:'2026-11-01',end:'2026-11-30',currency:'USD',demo:false,showMoney};
    assert.deepEqual(Report.snapshot([saved],opts),Report.snapshot([trade],opts));
  }
});
