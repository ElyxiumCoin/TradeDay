'use strict';
// Domain logic for accounts. Money stays in integer cents throughout.
const Ledger = ((M)=>{
  const sets=typeof module==='object'?require('./selections.js'):TradeSets;
  const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
  const validName=(s,len)=>typeof s==='string'&&s.trim()&&s.length<=len;
  const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<1e11;
  const uniqueId=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
  const invalid=()=>{throw Error('Некорректные данные счёта. Проверьте резервную копию.')};
  const positive=x=>typeof x==='string'&&x.length<=24&&M.priceResult('long',x,x,'1')===0;
  const defaultAccount=(id='primary',name='Основной')=>({...M.fresh(),id,name,positions:[],flows:[],plans:[]});
  const fresh=()=>({schema:4,active:'primary',accounts:[defaultAccount()]});
  const current=book=>book.accounts.find(a=>a.id===book.active);
  function checkedPlan(plan){
    const {date,focus,maxLoss,maxTrades,tasks,review,grade}=plan;
    if(!M.validDate(date)||typeof focus!=='string'||focus.length>500||!amount(maxLoss)||
      !Number.isInteger(maxTrades)||maxTrades<0||maxTrades>9999||!Array.isArray(tasks)||tasks.length>8||
      typeof review!=='string'||review.length>2000||!['','followed','mixed','missed'].includes(grade))invalid();
    const clean=tasks.map(t=>{
      if(!t||!validName(t.label,100)||typeof t.done!=='boolean')invalid();
      return {label:t.label.trim(),done:t.done};
    });
    if(!focus.trim()&&!maxLoss&&!maxTrades&&!clean.length&&!review.trim()&&!grade)invalid();
    return {date,focus:focus.trim(),maxLoss,maxTrades,tasks:clean,review:review.trim(),grade};
  }
  function copyPlan(plan,date){
    const {focus,maxLoss,maxTrades,tasks}=plan;
    return {date,focus,maxLoss,maxTrades,tasks:tasks.map(t=>({label:t.label,done:false})),grade:'',review:''};
  }
  // The intraday low is measured from zero after commissions. A later win
  // does not erase an earlier crossing. Equal timestamps keep insertion order.
  function sessions(plans,entries){
    const daily=new Map(plans.map(p=>[p.date,{plan:p,n:0,pnl:0,low:0,done:p.tasks.filter(t=>t.done).length}]));
    for(const t of entries.filter(t=>t.type==='trade'&&daily.has(t.date)).sort(M.sort)){
      const row=daily.get(t.date);
      row.n++;
      row.pnl+=M.net(t);
      row.low=Math.min(row.low,row.pnl);
    }
    for(const row of daily.values()){
      const {maxLoss,maxTrades}=row.plan;
      row.exceeded=(maxLoss>0&&-row.low>maxLoss)||(maxTrades>0&&row.n>maxTrades);
      row.reached=(maxLoss>0&&-row.low>=maxLoss)||(maxTrades>0&&row.n>=maxTrades);
    }
    return daily;
  }
  function checkedTemplate(t){
    if(!t||!validId(t.id)||!validName(t.name,40)||!Array.isArray(t.tasks))invalid();
    const {focus,maxTrades,maxLoss,tasks}=checkedPlan({
      date:'2000-01-01',focus:t.focus,maxTrades:t.maxTrades,maxLoss:t.maxLoss,grade:'',review:'',
      tasks:t.tasks.map(label=>({label,done:false}))
    });
    return {id:t.id,name:t.name.trim(),focus,maxTrades,maxLoss,tasks:tasks.map(t=>t.label)};
  }
  function checkWeekNote(row){
    if(!row||!M.validDate(row.start)||M.local(row.start).getDay()!==1)invalid();
    const clean={start:row.start};
    for(const key of ['focus','worked','change']){
      if(typeof row[key]!=='string'||row[key].length>1500)invalid();
      clean[key]=row[key].trim();
    }
    if(!clean.focus&&!clean.worked&&!clean.change)invalid();
    return clean;
  }
  function account(a){
    const db=M.validate(a);
    if(!validId(a.id)||!validName(a.name,32)||!Array.isArray(a.positions)||!Array.isArray(a.flows))invalid();
    if(!Array.isArray(a.plans)||a.entries.length+a.positions.length+a.flows.length+a.plans.length>25000)invalid();
    const dates=new Set();
    const plans=a.plans.map(p=>{
      if(!p||dates.has(p.date))invalid();
      dates.add(p.date);
      return checkedPlan(p);
    });
    const ids=new Set(a.entries.map(t=>t.id));
    function base(t){
      if(!t||!validId(t.id)||ids.has(t.id)||!M.validDate(t.date)||typeof t.time!=='string'||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)||typeof t.note!=='string'||t.note.length>2000)invalid();
      ids.add(t.id);
      return {id:t.id,date:t.date,time:t.time,note:t.note};
    }
    const flows=a.flows.map(t=>{
      const common=base(t);
      if(!['deposit','withdraw'].includes(t.type)||!amount(t.amount)||!t.amount)invalid();
      return {...common,type:t.type,amount:t.amount};
    });
    const positions=a.positions.map(t=>{
      const common=base(t);
      if(!validName(t.symbol,24)||!['long','short'].includes(t.side)||!positive(t.entry)||!positive(t.quantity)||
         !amount(t.fee)||typeof t.strategy!=='string'||t.strategy.length>40)invalid();
      return {...common,symbol:t.symbol,side:t.side,entry:t.entry,quantity:t.quantity,fee:t.fee,strategy:t.strategy};
    });
    if(a.templates!==undefined&&!Array.isArray(a.templates))invalid();
    const templates=(a.templates||[]).map(checkedTemplate);
    if(new Set(templates.map(t=>t.id)).size!==templates.length||
       new Set(templates.map(t=>t.name.toLowerCase())).size!==templates.length)invalid();
    if(a.weekNotes!==undefined&&!Array.isArray(a.weekNotes))invalid();
    const weekNotes=(a.weekNotes||[]).map(checkWeekNote);
    if(new Set(weekNotes.map(row=>row.start)).size!==weekNotes.length)invalid();
    const selections=sets.validateList(a.selections);
    return {...db,id:a.id,name:a.name.trim(),positions,flows,plans,
      ...(selections.length?{selections}:{}),
      ...(templates.length?{templates}:{}),...(weekNotes.length?{weekNotes}:{})};

  }
  function validate(source){
    if(!source || typeof source!=='object')invalid();
    if(source.schema===undefined && source.version===1){
      if(['accounts','positions','flows','active','plans','templates','weekNotes','selections'].some(key=>Object.hasOwn(source,key)))invalid();
      const data=M.validate(source);
      return {...fresh(),accounts:[{...defaultAccount(),...data}]};
    }
    if(![3,4].includes(source.schema)||!Array.isArray(source.accounts)||!source.accounts.length||!validId(source.active))invalid();
    const accounts=source.accounts.map(a=>account(source.schema===3?{plans:[],...a}:a));
    if(new Set(accounts.map(a=>a.id)).size!==accounts.length||!accounts.some(a=>a.id===source.active))invalid();
    if(new Set(accounts.map(a=>a.name.toLowerCase())).size!==accounts.length)invalid();
    return {schema:4,active:source.active,accounts};
  }
  // A copy always gets its own account. Never merge two histories by trade ID.
  function appendBackup(book,backup){
    const source=validate(backup);
    const names=new Set(book.accounts.map(a=>a.name.toLowerCase()));
    const copies=source.accounts.map(a=>{
      let name=a.name,n=1;
      while(names.has(name.toLowerCase())){
        const suffix=' ('+(++n)+')';
        name=a.name.slice(0,32-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+suffix;
      }
      names.add(name.toLowerCase());
      return {...a,name,id:uniqueId()};
    });
    return validate({...book,accounts:[...book.accounts,...copies],
      active:copies[source.accounts.findIndex(a=>a.id===source.active)].id});
  }
  function replace(book,a){
    if(a.id!==book.active)throw Error('Выбран другой счёт. Откройте запись заново.');
    return {...book,accounts:book.accounts.map(row=>row.id===a.id?a:row)};
  }
  const delta=t=>t.type==='deposit'?t.amount:-t.amount;
  function capital(db,until='',exclusive=false){
    const before=t=>!until||(exclusive?t.date<until:t.date<=until);
    let pnl=0,credits=0,debits=0;
    for(const t of db.entries)if(t.type==='trade'&&before(t))pnl+=M.net(t);
    for(const t of db.flows)if(before(t)){
      if(t.type==='deposit')credits+=t.amount;
      else debits+=t.amount;
    }
    return {pnl,credits,debits,total:db.capital+credits-debits+pnl};
  }
  function splitExit(p,quantity){
    const size=M.decimal(p.quantity),part=M.decimal(quantity);
    if(!size||!part||part>size)throw Error('Укажите объём больше нуля в пределах остатка позиции.');
    // Round the share of the remaining entry fee once. The final exit
    // receives the entire remainder, even after many small fills.
    const entryFee=Number((BigInt(p.fee)*part+size/2n)/size);
    return {quantity:M.decimalText(part),remaining:M.decimalText(size-part),entryFee};
  }
  function previewClose(p,end){
    const split=splitExit(p,end.quantity===undefined?p.quantity:end.quantity);
    const gross=M.priceResult(p.side,p.entry,end.exit,split.quantity);
    if(!Number.isFinite(gross))throw Error('Проверьте цену выхода и размер результата.');
    if(!amount(end.fee)||!amount(end.fee+split.entryFee))throw Error('Проверьте комиссию.');
    return {...split,gross,fee:split.entryFee+end.fee};
  }
  function closePosition(db,id,end){
    const p=db.positions.find(t=>t.id===id);
    if(!p)throw Error('Открытая позиция не найдена.');
    if(!M.validDate(end.date)||end.date+end.time<p.date+p.time)throw Error('Закрытие не может быть раньше открытия.');
    const {quantity,remaining,entryFee,gross,fee}=previewClose(p,end);
    const trade={id:remaining==='0'?id:uniqueId(),positionId:id,type:'trade',date:end.date,time:end.time,side:p.side,symbol:p.symbol,fee,entryFee,
      gross,prices:{entry:p.entry,exit:end.exit,quantity},opened:p.date+'T'+p.time,
      note:p.note,...(p.strategy?{strategy:p.strategy}:{})};
    const positions=remaining==='0'?db.positions.filter(x=>x.id!==id):
      db.positions.map(x=>x.id===id?{...p,quantity:remaining,fee:p.fee-entryFee}:x);
    return account({...db,positions,entries:[...db.entries,trade]});
  }
  function groups(trades,by){
    const grouped=new Map();
    for(const trade of trades){
      const key=by(trade);
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(trade);
    }
    return [...grouped].map(([key,rows])=>({key,stats:M.stats(rows)}));
  }
  function yearRows(trades,year){
    const months=new Map(groups(trades,t=>M.monthOf(t.date)).map(row=>[row.key,row.stats]));
    return Array.from({length:12},(_,i)=>{
      const key=year+'-'+M.pad(i+1);
      return {key,stats:months.get(key)||M.stats([])};
    });
  }
  function demoAccount(sample){
    const {month,db}=sample;
    const earlier=[];
    for(let i=1;i<=11;i++){
      const ym=M.shift(month,-i);
      const direction=i%4===2||i===9?-1:1;
      for(let j=1;j<=19;j++){
        const value=direction*(Math.round(Math.sin(17*i+2.7*j)*155)+32+3*i);
        earlier.push({id:'hist_'+i+'_'+j,symbol:['BTC/USDT','ETH/USDT','SOL/USDT'][j%3],date:ym+'-'+M.pad(j+2),time:'10:40',side:j%3?'long':'short',type:'trade',gross:100*value+125,fee:125,note:'',strategy:['Пробой','Откат','По тренду'][j%3]});
      }
    }
    const sampleReview=i=>{
      if(i%4===0||i%9===0)return {};
      const grade=['kept','partial','kept','outside','kept','kept','partial'][i%7];
      const mood=['calm','unsure','excited','calm','confident','rushed','fear'][i%7];
      const errors=grade==='kept'?[]:i%3===0?['lateIn','earlyOut']:i%3===1?['earlyIn']:['volume'];
      const lesson=grade==='kept'?'Сверил условия перед входом.':'Перед входом ещё раз сверить запись с планом дня.';
      return {reflection:{grade,mood,errors,lesson},...(i%5===0?{favorite:true}:{})};
    };
    const exits=db.entries.filter(t=>t.type==='trade'&&t.symbol==='BTC/USDT'&&t.side==='long').slice(-2);
    const withTiming=(t,i)=>{
      if(exits.some(x=>x.id===t.id)){
        return {...t,opened:exits[0].date+'T08:00',positionId:exits.at(-1).id,
          strategy:'Пробой',entryFee:50,prices:{entry:'65000',exit:((6500000+t.gross*10)/100).toFixed(2),quantity:'0.1'}};
      }
      if(t.type!=='trade'||i%8===0)return t;
      const length=[5,12,35,85,205,340,1620,11400,45,20,180][i%11];
      return {...t,opened:new Date(Date.parse(t.date+'T'+t.time+':00Z')-length*60000).toISOString().slice(0,16)};
    };
    return {...defaultAccount('demo','Демо'),...db,
      entries:db.entries.map((t,i)=>t.type==='trade'?{...t,...sampleReview(i),strategy:['Пробой','По тренду','Откат','Пробой','Диапазон'][i%5]}:t).concat(earlier).map(withTiming),
      plans:[2,7,14,16,21,24,28,M.grid(month).len].map((day,i)=>({
        date:month+'-'+M.pad(day),focus:['Разобрать сделки по BTC и ETH','Проверить уровни на графике','Следить за исполнением плана'][i%3],
        maxLoss:15000,maxTrades:i===7?4:3,
        tasks:['Проверить календарь событий','Записать условия входа','Подвести итоги'].map((label,n)=>({label,done:n<2||i%3===0})),
        review:i===7?'':'Записал причины входа и сверил комиссии.',grade:['followed','mixed','missed','followed','mixed','followed','followed',''][i]
      })),
      weekNotes:[{start:M.week(month+'-'+M.pad(M.grid(month).len))[0],
        focus:'Вести чек-лист и записывать причину каждого входа.',
        worked:'Стал отмечать комиссии сразу после закрытия.',
        change:'Завершать разбор сделок в тот же день.'}],
      templates:[{id:'examplePlan',name:'Начало дня',focus:'Сверить календарь и план',maxLoss:15000,maxTrades:4,
        tasks:['Проверить расписание','Записать условия входа','Разобрать сделки']}],
      positions:[
        {id:'exampleB',date:month+'-24',time:'14:25',symbol:'ETH/USDT',side:'long',entry:'2450',quantity:'0.8',fee:85,strategy:'Откат',note:'Пример открытой позиции'},
        {id:'exampleS',date:month+'-27',time:'10:10',symbol:'SOL/USDT',side:'short',entry:'158.4',quantity:'14',fee:110,strategy:'Пробой',note:''}
      ]};
  }
  return {checkedPlan,checkedTemplate,checkWeekNote,copyPlan,sessions,splitExit,previewClose,defaultAccount,fresh,current,account,validate,appendBackup,replace,uniqueId,delta,capital,closePosition,groups,yearRows,demoAccount};
})(typeof module==='object'?require('./model.js'):Model);
if(typeof module==='object')module.exports=Ledger;
