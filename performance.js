'use strict';
// Timestamps in a local journal have no UTC offset. Use the recorded clock
// readings for durations, including on devices in a different time zone.
const PerformanceBook=((M,L)=>{
  const stamp=(t)=>t.date+'T'+t.time;
  function minutes(opened,closed){
    if(!opened||!closed||opened>closed)return null;
    const diff=(Date.parse(closed+':00Z')-Date.parse(opened+':00Z'))/60000;
    return Number.isFinite(diff)?diff:null;
  }
  function earlier(date,time,offset){
    if(!M.validDate(date)||!time||!Number.isInteger(offset)||offset<0)return '';
    const result=Date.parse(date+'T'+time+':00Z')-offset*60000;
    if(!Number.isFinite(result))return '';
    const iso=new Date(result).toISOString().slice(0,16);
    return M.validDate(iso.slice(0,10))?iso:'';
  }
  function durationText(n){
    if(n===null)return 'Не указано';
    const days=Math.floor(n/1440),hours=Math.floor(n/60)%24,mins=n%60;
    return [days?days+' дн.':'',hours?hours+' ч':'',mins||!n?mins+' мин':''].filter(Boolean).join(' ');
  }
  const bands=[
    ['quick','Меньше 15 мин',15],['hour','15–59 мин',60],['short','От 1 до 4 ч',240],
    ['session','От 4 до 24 ч',1440],['swing','От 1 до 7 дней',10080],
    ['long','7 дней и дольше',Infinity],['unknown','Без времени входа',null]
  ];
  function bucket(t){
    if(t.type!=='trade')return '';
    const duration=minutes(t.opened,stamp(t));
    return duration===null?'unknown':bands.find(([, ,max])=>duration<max)[0];
  }
  function durations(entries){
    const groups=Object.fromEntries(bands.map(([key])=>[key,[]]));
    const values=[];
    for(const t of entries){
      if(t.type!=='trade')continue;
      const key=bucket(t);
      groups[key].push(t);
      if(key!=='unknown')values.push(minutes(t.opened,stamp(t)));
    }
    values.sort((a,b)=>a-b);
    const n=values.length;
    const median=n?Math.round((values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2):null;
    return {n,median,untracked:groups.unknown.length,
      rows:bands.map(([key,label])=>({key,label,...M.stats(groups[key])})).filter(row=>row.n)};
  }
  function transactions(account){
    return account.entries.filter(t=>t.type==='trade').concat(account.flows).sort(M.sort);
  }
  function balanceSeries(account,end,days){
    if(!M.validDate(end)||!Number.isInteger(days)||days<1||days>366)throw Error('Проверьте период.');
    const start=M.addDays(end,1-days);
    const opening=L.capital(account,start,true).total;
    const byDay=new Map(),rows=[];
    for(const t of transactions(account)){
      if(t.date<start||t.date>end)continue;
      if(!byDay.has(t.date))byDay.set(t.date,[]);
      byDay.get(t.date).push(t);
      rows.push(t);
    }
    let pnl=0,fees=0,credits=0,debits=0;
    const points=[];
    for(let n=0;n<days;n++){
      const date=M.addDays(start,n);
      const items=byDay.get(date)||[];
      let dayPnl=0,dayFees=0,dayFlows=0;
      for(const t of items){
        if(t.type==='trade'){dayPnl+=M.net(t);dayFees+=t.fee}
        else{
          dayFlows+=L.delta(t);
          if(t.type==='deposit')credits+=t.amount;
          else debits+=t.amount;
        }
      }
      pnl+=dayPnl;fees+=dayFees;
      points.push({date,items,dayPnl,dayFees,dayFlows,pnl,fees,balance:opening+pnl+credits-debits});
    }
    return {points,rows,start,end,opening,pnl,fees,credits,debits,closing:points.at(-1).balance};
  }
  function balanceCalendar(account,[start,end],annual=false){
    const map=new Map();
    let balance=account.capital;
    for(const t of transactions(account)){
      if(t.date>end)break;
      const change=t.type==='trade'?M.net(t):L.delta(t);
      balance+=change;
      if(t.date<start)continue;
      const key=annual?M.monthOf(t.date):t.date;
      const cell=map.get(key)||{change:0,flows:0,n:0};
      cell.change+=change;
      cell.balance=balance;
      if(t.type==='trade')cell.n++;else cell.flows++;
      map.set(key,cell);
    }
    return map;
  }
  // A trade only joins a position through an explicit reference. Matching
  // by symbol or minute would incorrectly group independent positions.
  function exits(data,id){
    const open=data.positions.find(p=>p.id===id);
    const rows=data.entries.filter(t=>t.type==='trade'&&t.positionId===id).sort(M.sort);
    const p=open||rows.at(-1);
    const totals=M.stats(rows);
    const closed=!open&&rows.some(t=>t.id===id);
    let units=0n,weighted=0n;
    const comparable=rows.length&&rows.every(t=>t.symbol===p.symbol&&t.side===p.side&&t.prices);
    if(comparable){
      for(const t of rows){
        const q=M.decimal(t.prices.quantity);
        units+=q;weighted+=q*M.decimal(t.prices.exit);
      }
    }
    return {open,rows,closed,totals,quantity:units?M.decimalText(units):null,
      avgExit:units?M.decimalText((weighted+units/2n)/units):null};
  }
  return {stamp,minutes,earlier,durationText,bands,bucket,durations,transactions,balanceSeries,balanceCalendar,exits};
})(typeof module==='object'?require('./model.js'):Model,typeof module==='object'?require('./ledger.js'):Ledger);
if(typeof module==='object')module.exports=PerformanceBook;
