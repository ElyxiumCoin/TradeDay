'use strict';
// The share surface only receives aggregate data, never account or trade details.
const TradingReport=((M)=>{
  const format=(day,opts)=>M.local(day).toLocaleDateString('ru-RU',opts).replace(/\.$/,'');
  const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
  const label=(kind,start,end)=>{
    if(kind==='year')return start.slice(0,4)+' год';
    if(kind==='month')return cap(format(start,{month:'long'}))+' '+start.slice(0,4);
    if(kind==='day')return format(start,{day:'numeric',month:'long'})+' '+start.slice(0,4);
    const part=d=>format(d,{day:'numeric',month:'short'})+' '+d.slice(0,4);
    if(start.slice(0,4)!==end.slice(0,4))return part(start)+' – '+part(end);
    return (M.monthOf(start)===M.monthOf(end)?Number(start.slice(-2)):format(start,{day:'numeric',month:'short'}))+' – '+part(end);
  };
  const shortDate=d=>d.split('-').reverse().join('.');
  function spanText(start,end){
    if(start===end)return shortDate(end);
    const a=shortDate(start);
    return (start.slice(0,4)===end.slice(0,4)?a.slice(0,5):a)+' – '+shortDate(end);
  }
  const through=(ym,day)=>ym+'-'+M.pad(Math.min(day,M.grid(ym).len));
  function periods(kind,start,end,asOf=M.today()){
    if(start>asOf)return null;
    const currentEnd=asOf<end?asOf:end;
    const priorEnd=M.addDays(start,-1);
    const priorStart=kind==='week'?M.addDays(start,-7):kind==='month'?M.shift(start.slice(0,7),-1)+'-01':
      kind==='year'?priorEnd.slice(0,4)+'-01-01':priorEnd;
    if(!M.validDate(priorStart))return null;
    let cutoff=priorEnd;
    if(currentEnd<end){
      if(kind==='week')cutoff=M.addDays(currentEnd,-7);
      if(kind==='month')cutoff=through(priorStart.slice(0,7),+currentEnd.slice(-2));
      if(kind==='year')cutoff=through(priorStart.slice(0,4)+currentEnd.slice(4,7),+currentEnd.slice(-2));
    }
    return [[start,currentEnd],[priorStart,cutoff]];
  }
  function compare(entries,kind,start,end,asOf){
    const ranges=periods(kind,start,end,asOf);
    if(!ranges)return null;
    return ranges.map(([a,b])=>{
      const trades=entries.filter(t=>t.type==='trade'&&t.date>=a&&t.date<=b).sort(M.sort);
      const {n,pnl,rate,drawdown,fees}=M.stats(trades);
      return {start:a,end:b,label:spanText(a,b),n,pnl,rate,drawdown,fees};
    });
  }
  function buckets(kind,start,end){
    if(kind==='year')return Array.from({length:12},(_,i)=>{
      const key=start.slice(0,4)+'-'+M.pad(i+1);
      return {key,label:cap(format(key+'-01',{month:'long'}))};
    });
    if(kind==='day')return Array.from({length:6},(_,i)=>({key:i,label:M.pad(i*4)+':00 – '+M.pad(i*4+3)+':59'}));
    const dates=kind==='week'?M.week(start):M.grid(M.monthOf(start)).dates;
    return dates.map(d=>d<start||d>end?null:{key:d,label:kind==='week'?cap(format(d,{weekday:'short'}))+' · '+Number(d.slice(-2)):String(Number(d.slice(-2)))});
  }
  function snapshot(entries,{kind,start,end,currency,demo,showMoney}){
    const trades=entries.filter(t=>t.type==='trade'&&t.date>=start&&t.date<=end).sort(M.sort);
    const st=M.stats(trades);
    const groups=new Map();
    for(const t of trades){
      const key=kind==='year'?M.monthOf(t.date):kind==='day'?Math.floor(+t.time.slice(0,2)/4):t.date;
      const row=groups.get(key)||{n:0,pnl:0};
      row.n++;row.pnl+=M.net(t);groups.set(key,row);
    }
    const cells=buckets(kind,start,end).map(b=>{
      if(!b)return null;
      const {n,pnl}=groups.get(b.key)||{n:0,pnl:0};
      return {label:b.label,n,sign:Math.sign(pnl),...(showMoney?{pnl}:{})};
    });
    const path=[0];
    for(const t of trades)path.push(path.at(-1)+(showMoney?M.net(t):Math.sign(M.net(t))));
    return {kind,title:label(kind,start,end),dateRange:spanText(start,end),demo:!!demo,
      n:st.n,won:st.won,lost:st.lost,rate:st.rate,path,cells,
      ...(showMoney?{currency,pnl:st.pnl}:{})};
  }
  function amount(cents,currency){
    const value=(Math.abs(cents)/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
    return (cents>0?'+':cents<0?'−':'')+M.currencies[currency]+value;
  }
  const percent=rate=>rate.toLocaleString('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
  function caption(r){
    const lines=['TradeDay'+(r.demo?' · ДЕМО':''),'Итоги · '+r.title];
    if(r.currency)lines.push('После комиссий  '+amount(r.pnl,r.currency));
    lines.push('Сделки  '+r.n,'В плюсе  '+r.won+'   /   В минусе  '+r.lost+'   /   В ноль  '+(r.n-r.won-r.lost),'Винрейт  '+(r.n?percent(r.rate):'—'));
    return lines.join('\n');
  }
  return {periods,compare,snapshot,caption,amount,percent};
})(typeof module==='object'?require('./model.js'):Model);
if(typeof module==='object')module.exports=TradingReport;
