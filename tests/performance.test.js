'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../model.js'),L=require('../ledger.js'),B=require('../performance.js'),CSV=require('../exchange.js');

const trade={type:'trade',symbol:'ABC',side:'long',note:'',date:'2024-02-29',time:'09:00',id:'a',gross:300,fee:50};
const event={type:'event',note:'',date:'2024-02-29',time:'08:00',title:'Планёрка',important:false,id:'e'};
const flow={type:'deposit',amount:1300,date:'2024-03-01',time:'10:05',note:'',id:'f'};
const position={symbol:'ABC',side:'long',id:'p',entry:'100',quantity:'4',fee:101,date:trade.date,time:'08:00',strategy:'A',note:''};
const blank=()=>({...L.defaultAccount(),positions:[position]});
const example=()=>L.account({...blank(),capital:10000,entries:[
  {...trade,id:'next',date:'2024-03-02',gross:5100},trade,event,{...trade,id:'b',gross:-120,time:'10:12'},
  {...trade,id:'earlier',date:'2024-02-14',gross:1050}
],flows:[flow,{...flow,id:'w',date:'2024-02-29',type:'withdraw',amount:500}]});
const close={date:trade.date,time:'12:00',exit:'110',fee:20,quantity:'1'};
const partial=()=>L.closePosition(blank(),'p',close);
const complete=()=>L.closePosition(partial(),'p',{...close,date:'2024-03-01',quantity:'3',exit:'98',fee:0});

test('Кривая счёта сохраняет остаток, разделяет переводы и результат и не добавляет будущие операции',()=>{
  const account=example(),before=JSON.stringify(account);
  const series=B.balanceSeries(account,'2024-03-01',3);
  assert.equal(series.opening,11000);
  assert.deepEqual(series.points.map(p=>[p.date,p.balance,p.pnl,p.fees,p.dayFlows]),[
    ['2024-02-28',11000,0,0,0],['2024-02-29',10580,80,100,-500],['2024-03-01',11880,80,100,1300]
  ]);
  assert.equal(series.closing,L.capital(account,series.end).total);
  assert.deepEqual(series.rows.map(t=>t.id),['a','w','b','f']);
  assert.equal(series.credits-series.debits,800);
  assert.equal(JSON.stringify(account),before);
});

test('Пустой счёт, дни без записей и нулевой результат не создают фиктивной прибыли',()=>{
  const a=blank(),empty=B.balanceSeries(a,'2024-03-01',365);
  assert.equal(empty.points.length,365);
  assert.ok(empty.points.every(p=>p.balance===0&&p.items.length===0));
  const data=B.balanceSeries({...a,entries:[{...trade,fee:trade.gross}]},trade.date,1);
  assert.equal(data.closing,0);
  assert.equal(data.fees,trade.gross);
  assert.throws(()=>B.balanceSeries(a,trade.date,0));
  assert.throws(()=>B.balanceSeries(a,'2023-02-29',30));
});

test('Сетка дня и года показывает остаток на конец интервала и знак изменения за интервал',()=>{
  const db=example(),range=['2024-02-28','2024-03-01'];
  const daily=B.balanceCalendar(db,range);
  assert.equal(daily.size,2);
  assert.deepEqual(daily.get(trade.date),{n:2,flows:1,change:-420,balance:10580});
  assert.deepEqual(daily.get(flow.date),{n:0,flows:1,change:1300,balance:11880});
  const months=B.balanceCalendar(db,['2024-01-01','2024-12-31'],true);
  assert.deepEqual(months.get('2024-02'),{n:3,flows:1,change:580,balance:10580});
  assert.equal(months.get('2024-03').balance,L.capital(db).total);
});

test('Дневные точки на графике совпадают с журналом на границах недель, месяцев и года',()=>{
  const db=L.demoAccount(M.sample()),end=db.entries.filter(t=>t.type==='trade').map(t=>t.date).sort().at(-1);
  for(const count of [7,30,90,365]){
    const s=B.balanceSeries(db,end,count);
    const map=B.balanceCalendar(db,[s.start,end]);
    for(const p of s.points){
      assert.equal(p.balance,L.capital(db,p.date).total);
      assert.equal(map.has(p.date),p.items.length>0);
      if(p.items.length)assert.equal(map.get(p.date).balance,p.balance);
    }
    assert.equal(s.pnl,L.capital(db,end).pnl-L.capital(db,s.start,true).pnl);
  }
});

test('Частичный выход хранит связь с остатком и не списывает оставшуюся комиссию дважды',()=>{
  const db=partial(),group=B.exits(db,'p');
  assert.equal(group.closed,false);
  assert.equal(group.quantity,'1');
  assert.equal(group.open.quantity,'3');
  assert.equal(group.open.fee,76);
  assert.equal(group.totals.fees,45);
  assert.equal(group.totals.pnl,955);
  assert.equal(group.rows[0].positionId,'p');
});

test('После полного выхода связь между частями и средневзвешенная цена остаются в JSON',()=>{
  const original=complete();
  const copy=L.appendBackup(L.fresh(),JSON.parse(JSON.stringify({...L.fresh(),accounts:[original]})));
  const group=B.exits(L.current(copy),'p');
  assert.equal(group.closed,true);
  assert.equal(group.open,undefined);
  assert.equal(group.rows.length,2);
  assert.equal(group.avgExit,'101');
  assert.equal(group.quantity,'4');
  assert.equal(group.totals.fees,121);
  assert.equal(group.totals.pnl,279);
  assert.equal(group.totals.pnl,L.capital(original).pnl);
});

test('Шорт с восьмью знаками в количестве учитывается в средней цене без потери точности',()=>{
  const start={...blank(),positions:[{...position,side:'short',quantity:'0.00000003'}]};
  const a=L.closePosition(start,'p',{...close,quantity:'0.00000001',exit:'98.00000001'});
  const b=L.closePosition(a,'p',{...close,quantity:'0.00000002',exit:'95'});
  const result=B.exits(b,'p');
  assert.equal(result.avgExit,'96');
  assert.equal(result.quantity,'0.00000003');
  assert.equal(result.totals.fees,141);
});

test('Одновременные входы по одному инструменту остаются независимыми, прежние записи не привязываются',()=>{
  let a=L.closePosition({...blank(),positions:[position,{...position,id:'q'}]},'p',close);
  a=L.closePosition(a,'q',close);
  const legacy={...a.entries[0],id:'legacy'};delete legacy.positionId;
  const db=L.account({...a,entries:[...a.entries,legacy]});
  assert.equal(B.exits(db,'p').rows.length,1);
  assert.equal(B.exits(db,'q').rows.length,1);
  assert.equal(B.exits(db,'legacy').rows.length,0);
  assert.deepEqual(L.account(db),db);
});

test('Не вычисляем среднюю цену после ручного изменения инструмента или удаления цен',()=>{
  const db=complete();
  for(const patch of [{symbol:'XYZ'},{prices:undefined}]){
    const group=B.exits({...db,entries:[{...db.entries[0],...patch},db.entries[1]]},'p');
    assert.equal(group.avgExit,null);
    assert.equal(group.totals.pnl,279);
  }
  const remaining=B.exits({...db,entries:db.entries.slice(0,1)},'p');
  assert.equal(remaining.closed,false);
  assert.equal(remaining.open,undefined);
});

test('Ссылка на позицию проверяется при чтении журнала, в CSV нет внутренних ключей',()=>{
  const db=complete(),t=db.entries[0];
  for(const id of ['','a:b','<b>',{},'0'.repeat(65)])assert.throws(()=>L.account({...db,entries:[{...t,positionId:id}]}));
  assert.throws(()=>L.account({...db,entries:[{...trade,positionId:'p'}]}));
  const csv=M.csv(db),rows=CSV.selected(CSV.review(csv,blank(),'2024-03-01'));
  assert.equal(rows.length,2);
  assert.equal(rows[0].positionId,undefined);
  assert.equal(rows[0].opened,t.opened);
  assert.equal(M.stats(rows).pnl,279);
});

test('Пресеты времени учитывают полночь, високосный день, Новый год и местные показания часов',()=>{
  assert.equal(B.earlier('2024-03-01','00:20',60),'2024-02-29T23:20');
  assert.equal(B.earlier('2025-01-01','00:10',15),'2024-12-31T23:55');
  assert.equal(B.earlier('1900-01-01','00:05',15),'');
  assert.equal(B.minutes('2024-03-31T01:30','2024-03-31T04:30'),180);
  assert.equal(B.minutes('2024-01-01T10:00','2024-01-01T09:59'),null);
  assert.equal(B.durationText(1501),'1 дн. 1 ч 1 мин');
  assert.equal(B.durationText(0),'0 мин');
});

test('Границы интервалов длительности однозначны, сделки без входа выделены отдельно',()=>{
  const list=[0,14,15,59,60,239,240,1439,1440,10079,10080].map(n=>({...trade,opened:B.earlier(trade.date,trade.time,n)}));
  const result=B.durations([...list,trade,event]);
  assert.equal(result.median,239);
  assert.equal(result.n,11);
  assert.equal(result.untracked,1);
  assert.deepEqual(result.rows.map(r=>r.n),[2,2,2,2,2,1,1]);
  assert.deepEqual(result.rows.map(r=>r.key),B.bands.map(([key])=>key));
  assert.equal(result.rows.reduce((sum,r)=>sum+r.pnl,0),12*M.net(trade));
  assert.equal(B.bucket(event),'');
  assert.equal(B.durations([trade]).median,null);
  assert.equal(B.durations([list[1],list[2]]).median,15);
});
