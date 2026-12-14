'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const M=require('../model.js'),L=require('../ledger.js'),T=require('../selections.js'),P=require('../planner.js');
const day='2026-12-14',period=['2026-12-01','2026-12-31'];
const trade=(id,extra={})=>({type:'trade',id,date:day,time:'09:30',symbol:'BTC',strategy:'Пробой',
  side:'long',gross:10000,fee:400,note:'',...extra});
const reflection={grade:'partial',errors:['lateIn','volume'],mood:'rushed',lesson:'Проверить объём'};
const btc=trade('a',{reflection,favorite:true,opened:day+'T09:15'});
const short=trade('b',{side:'short',gross:-5000,fee:200,time:'10:57'});
const eth=trade('c',{symbol:'ETH',time:'11:30',gross:7500,fee:100});
const sol=trade('d',{symbol:'SOL',strategy:'',date:'2026-12-13',gross:300,fee:300});
const event={type:'event',id:'e',date:day,time:'09:00',title:'BTC',important:false,note:''};
const db={...L.defaultAccount(),entries:[btc,short,event,eth,sol]};
const spec={id:'one',name:'Утро',scope:'last30',query:'',rules:{symbol:['BTC','ETH'],strategy:['Пробой'],side:['long']}};
const select=(s,data=db)=>T.select(data,s,period,day,P.matches);
const rows=(rules,query='')=>select({...spec,rules,query});
test('Инструменты внутри группы объединяются, каждая другая группа обязательна',()=>{
  a.deepEqual(select(spec),[btc,eth]);
  a.deepEqual(rows({}),[btc,short,eth,sol]);
  a.deepEqual(rows({strategy:['']}),[sol]);
  a.deepEqual(rows({side:['short'],outcome:['win']}),[]);
  a.deepEqual(rows({symbol:['BTC']},'шорт 14.12.2026'),[short]);
});
test('Статус, избранное, эмоция, несколько ошибок и текст вывода',()=>{
  const rules={grade:['partial'],mood:['rushed'],favorite:['yes'],status:['errors'],mistake:['lateOut','volume']};
  a.deepEqual(rows(rules,'объем проверить'),[btc]);
  a.deepEqual(rows({...rules,mistake:['earlyIn']}),[]);
  a.deepEqual(rows({status:['pending']}),[short,eth,sol]);
  a.deepEqual(rows({status:['clear']}),[]);
  const clear=trade('f',{reflection:{...reflection,errors:[]}});
  a.equal(T.compile({status:['clear']})(clear),true);
});
test('Комиссии учитываются при определении результата, нулевые сделки не относятся к прибыльным',()=>{
  a.deepEqual(rows({outcome:['win','flat']}),[btc,eth,sol]);
  a.deepEqual(rows({outcome:['flat']}),[sol]);
  a.ok(T.compile({outcome:['loss']})(trade('g',{gross:99,fee:100})));
});
test('Дни недели, четырёхчасовые интервалы и время входа учитывают записанное местное время',()=>{
  a.deepEqual(rows({weekday:['0'],hours:['2'],duration:['hour']}),[btc]);
  a.deepEqual(rows({duration:['unknown'],weekday:['6']}),[sol]);
  a.deepEqual(rows({hours:['3']}),[]);
  a.equal(T.compile({duration:['quick']})({...btc,opened:day+'T09:16'}),true);
});
test('Фильтр, открытый из карты времени, сохраняет точность до часа',()=>{
  for(const value of ['14','14/9','14/10','14/11','41/23','0/0']){
    const saved=T.checked({...spec,rules:{slot:[value]}});
    a.deepEqual(select(saved),db.entries.filter(t=>P.matchesSlot(t,value)));
  }
  a.deepEqual(rows({slot:['14/10']}),[short]);
});
test('Скользящие даты включают сегодня и работают при смене года и в високосном феврале',()=>{
  a.deepEqual(T.range({scope:'last7'},period,'2027-01-03'),['2026-12-28','2027-01-03']);
  a.deepEqual(T.range(spec,period,'2024-03-01'),['2024-02-01','2024-03-01']);
  a.deepEqual(T.range({scope:'last90'},period,'2026-03-31'),['2026-01-01','2026-03-31']);
  a.deepEqual(T.range({scope:'period'},period,day),period);
  const entries=['2026-11-14','2026-11-15',day,'2026-12-15'].map((date,i)=>trade('p'+i,{date}));
  a.deepEqual(select(spec,{entries}),entries.slice(1,3));
  a.deepEqual(select({...spec,scope:'range',dates:[day,day]},{entries}),[entries[2]]);
  a.deepEqual(select({...spec,scope:'whole'},{entries}),entries);
});
test('Периоды сравнения имеют равную длину в календарных днях и не пересекаются',()=>{
  a.deepEqual(T.previous([day,day]),['2026-12-13','2026-12-13']);
  a.deepEqual(T.previous(['2024-03-01','2024-03-29']),['2024-02-01','2024-02-29']);
  a.deepEqual(T.previous(['2026-03-27','2026-04-02']),['2026-03-20','2026-03-26']);
  a.equal(T.previous(['1900-01-01','2199-12-31']),null);
});
test('Предпросмотр, журнал и выгрузка содержат одни и те же сделки',()=>{
  const account={...db,plans:[{date:day,tasks:[],focus:'BTC'}]};
  const search={...spec,query:'Лонг'};
  const preview=select(search,account);
  const history=P.history(account,T.range(search,period,day),'trade',search.query,T.compile(search.rules));
  a.deepEqual(history.rows.slice().reverse(),preview);
  a.deepEqual(history.totals,M.stats(preview));
  const csv=M.csv({...account,entries:preview},false);
  a.match(csv,/BTC/);a.match(csv,/ETH/);a.doesNotMatch(csv,/SOL|Шорт|Проверить объём/);
});
test('Группировка охватывает все сделки без событий, сохраняет общую сумму и порядок дней',()=>{
  const [first]=T.split(db.entries,'symbol');
  a.deepEqual(first,{value:'BTC',n:2,pnl:4400,fees:600,won:1,rate:50});
  a.deepEqual(T.split(db.entries,'weekday').map(g=>g.value),['0','6']);
  for(const key of ['strategy','symbol','side','weekday']){
    const groups=T.split(db.entries,key);
    a.equal(groups.reduce((total,g)=>total+g.pnl,0),11800);
    for(const g of groups)a.equal(g.n,rows({[key]:[g.value]}).length);
  }
});
test('Сравнение учитывает пересечение по ID, порядок закрытия и комиссии, не меняет исходный массив',()=>{
  const last=trade('last',{time:'13:30',gross:-1000,fee:0});
  const list=[last,short,btc,event,eth];
  const {left,right,shared}=T.compare(list,[event,eth,btc]);
  a.deepEqual(left.path,[0,9600,4400,11800,10800]);
  a.equal(left.drawdown,5200);a.equal(left.fees,700);
  a.equal(right.pnl,17000);a.equal(shared,2);a.equal(list[0],last);
  a.deepEqual(T.compare([],[]),{left:M.stats([]),right:M.stats([]),shared:0});
});
test('Название активной подборки зависит от условий и дат, порядок выбора не важен',()=>{
  a.equal(T.same(spec,{...spec,rules:{...spec.rules,symbol:['ETH','BTC']}}),true);
  for(const delta of [{scope:'period'},{query:'ETH'},{rules:{...spec.rules,symbol:['ETH']}}])
    a.equal(T.same(spec,{...spec,...delta}),false);
  const fixed={...spec,scope:'range',dates:period};
  a.equal(T.same(fixed,{...fixed,dates:[day,day]}),false);
});
test('Сохранение копирует условия, а новые сделки подхватываются при повторном открытии',()=>{
  const item={...spec,rules:{symbol:['ETH']}},saved=T.save(db,item);
  item.rules.symbol.push('BTC');
  a.deepEqual(select(saved.selections[0],saved),[eth]);
  const next=trade('next',{symbol:'ETH'});
  a.deepEqual(select(saved.selections[0],{...saved,entries:[...saved.entries,next]}),[eth,next]);
  const renamed=T.save(saved,{...spec,name:'  Пробой  '});
  a.equal(renamed.selections.length,1);a.equal(renamed.selections[0].name,'Пробой');
  a.equal(saved.selections[0].name,'Утро');
  a.deepEqual(T.remove(renamed,spec.id),db);a.equal(db.selections,undefined);
});
test('Счета независимы, JSON переносит условия и текст поиска, старые журналы остаются совместимыми',()=>{
  const saved=T.save(db,{...spec,query:'Пробой',scope:'range',dates:period});
  const backup=JSON.parse(JSON.stringify(L.replace(L.fresh(),saved)));
  const copy=L.appendBackup(L.fresh(),backup);
  a.equal(copy.accounts[0].selections,undefined);
  const active=L.current(copy);
  a.notEqual(active.id,saved.id);
  a.deepEqual(active.selections,saved.selections);
  a.deepEqual(select(active.selections[0],active),[btc,eth]);
  a.deepEqual(L.validate(L.fresh()),L.fresh());
  a.throws(()=>L.validate({...M.fresh(),selections:[spec]}));
});
test('Имена и ID подборок уникальны в пределах счёта',()=>{
  const first={...spec,name:'Мой счёт'};
  const other={...spec,id:'two',name:'МОЙ   счет'};
  a.throws(()=>T.save(T.save(db,first),other));
  a.throws(()=>T.validateList([first,other]));
  a.throws(()=>T.validateList([first,spec]));
  a.equal(T.save(db,other).selections[0].name,other.name);
});
test('Некорректные параметры в JSON отклоняются до записи данных',()=>{
  const invalid=[null,[],{side:['buy']},{symbol:[]},{strategy:[null]},{weekday:['7']},{hours:['00']},
    {status:['pending','done']},{slot:['14/6']},{slot:['42']},{favorite:[true]},{duration:['day']},
    {mistake:['lateIn','lateIn']},JSON.parse('{"__proto__":["any"]}'),{constructor:['BTC']}];
  for(const delta of [...invalid.map(rules=>({rules})),{id:'bad:field'},{query:'a'.repeat(501)},{name:' '},
    {scope:'last2'},{scope:'range',dates:[day,'2025-01-01']},{scope:'range',dates:[day,'2026-12-32']}]){
    const account={...db,selections:[{...spec,...delta}]};
    a.throws(()=>L.validate(L.replace(L.fresh(),account)));
  }
  a.throws(()=>T.validateList(null));
});
