'use strict';
// Domain logic for accounts. Money stays in integer cents throughout.
const Ledger = ((M)=>{
  const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
  const validName=(s,len)=>typeof s==='string'&&s.trim()&&s.length<=len;
  const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<1e11;
  const uniqueId=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
  const invalid=()=>{throw Error('Некорректные данные счёта. Проверьте резервную копию.')};
  const positive=x=>typeof x==='string'&&x.length<=24&&M.priceResult('long',x,x,'1')===0;
  const defaultAccount=(id='primary',name='Основной')=>({...M.fresh(),id,name,positions:[],flows:[]});
  const fresh=()=>({schema:3,active:'primary',accounts:[defaultAccount()]});
  const current=book=>book.accounts.find(a=>a.id===book.active);
  function account(a){
    const db=M.validate(a);
    if(!validId(a.id)||!validName(a.name,32)||!Array.isArray(a.positions)||!Array.isArray(a.flows))invalid();
    if(a.entries.length+a.positions.length+a.flows.length>25000)invalid();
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
    return {...db,id:a.id,name:a.name.trim(),positions,flows};
  }
  function validate(source){
    if(!source || typeof source!=='object')invalid();
    if(source.schema===undefined && source.version===1){
      if(['accounts','positions','flows','active'].some(key=>Object.hasOwn(source,key)))invalid();
      const data=M.validate(source);
      return {...fresh(),accounts:[{...defaultAccount(),...data}]};
    }
    if(source.schema!==3||!Array.isArray(source.accounts)||!source.accounts.length||!validId(source.active))invalid();
    const accounts=source.accounts.map(account);
    if(new Set(accounts.map(a=>a.id)).size!==accounts.length||!accounts.some(a=>a.id===source.active))invalid();
    if(new Set(accounts.map(a=>a.name.toLowerCase())).size!==accounts.length)invalid();
    return {schema:3,active:source.active,accounts};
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
  function closePosition(db,id,end){
    const p=db.positions.find(t=>t.id===id);
    if(!p)throw Error('Открытая позиция не найдена.');
    if(!M.validDate(end.date)||end.date+end.time<p.date+p.time)throw Error('Закрытие не может быть раньше открытия.');
    const gross=M.priceResult(p.side,p.entry,end.exit,p.quantity);
    if(!Number.isFinite(gross))throw Error('Проверьте цену выхода и размер результата.');
    if(!amount(end.fee)||!amount(end.fee+p.fee))throw Error('Проверьте комиссию.');
    const trade={id,type:'trade',date:end.date,time:end.time,side:p.side,symbol:p.symbol,fee:p.fee+end.fee,
      gross,prices:{entry:p.entry,exit:end.exit,quantity:p.quantity},opened:p.date+'T'+p.time,
      note:p.note,...(p.strategy?{strategy:p.strategy}:{})};
    return account({...db,positions:db.positions.filter(x=>x.id!==id),entries:[...db.entries,trade]});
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
    return {...defaultAccount('demo','Демо'),...db,
      entries:db.entries.map((t,i)=>t.type==='trade'?{...t,strategy:['Пробой','По тренду','Откат','Пробой','Диапазон'][i%5]}:t).concat(earlier),
      positions:[
        {id:'exampleB',date:month+'-24',time:'14:25',symbol:'ETH/USDT',side:'long',entry:'2450',quantity:'0.8',fee:85,strategy:'Откат',note:'Пример открытой позиции'},
        {id:'exampleS',date:month+'-27',time:'10:10',symbol:'SOL/USDT',side:'short',entry:'158.4',quantity:'14',fee:110,strategy:'Пробой',note:''}
      ]};
  }
  return {defaultAccount,fresh,current,account,validate,appendBackup,replace,uniqueId,delta,capital,closePosition,groups,yearRows,demoAccount};
})(typeof module==='object'?require('./model.js'):Model);
if(typeof module==='object')module.exports=Ledger;
