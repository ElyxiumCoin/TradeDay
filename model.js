'use strict';
const Model = (() => {
  const pad=n=>String(n).padStart(2,'0');
  const iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  const today=()=>iso(new Date());
  const local=d=>new Date(d+'T12:00:00');
  const monthOf=d=>d.slice(0,7);
  const shift=(ym,n)=>iso(new Date(+ym.slice(0,4),+ym.slice(5,7)-1+n,1)).slice(0,7);
  function grid(ym){
    const start=local(ym+'-01'), offset=(start.getDay()+6)%7;
    const len=new Date(start.getFullYear(),start.getMonth()+1,0).getDate();
    const dates=Array.from({length:Math.ceil((len+offset)/7)*7},(_,i)=>iso(new Date(start.getFullYear(),start.getMonth(),1-offset+i)));
    return {dates,len,offset};
  }
  function cents(raw){
    const text=String(raw).trim().replace(/\s/g,'').replace(',','.');
    if(!/^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/.test(text))return NaN;
    const [a,b='']=text.split('.');
    return Number(a)*100+Number(b.padEnd(2,'0'));
  }
  const sort=(a,b)=>(a.date+a.time).localeCompare(b.date+b.time);
  const net=t=>t.gross-t.fee;
  function stats(trades){
    let pnl=0,won=0,lost=0,gains=0,losses=0,fees=0,high=0,drawdown=0;
    const days=new Map(),path=[0];
    for(const t of trades){
      const v=net(t);
      fees+=t.fee;pnl+=v;path.push(pnl);
      if(v>0){won++;gains+=v}
      if(v<0){lost++;losses-=v}
      high=Math.max(high,pnl);
      drawdown=Math.max(drawdown,high-pnl);
      days.set(t.date,(days.get(t.date)||0)+v);
    }
    return {pnl,path,won,lost,gains,losses,fees,drawdown,days,n:trades.length,rate:trades.length?won*100/trades.length:0};
  }
  const currencies={USD:'$',USDT:'₮',EUR:'€',UAH:'₴',RUB:'₽'};
  const fresh=()=>({version:1,currency:'USD',capital:0,entries:[]});
  const validDate=d=>typeof d==='string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(d) && iso(local(d))===d;
  function validate(db){
    const fail=()=>{throw Error('Неверный формат резервной копии TradeDay.')};
    const validAmount=v=>Number.isInteger(v)&&Math.abs(v)<1e11;
    if(!db||db.version!==1||!Object.hasOwn(currencies,db.currency)||typeof db.currency!=='string'||!validAmount(db.capital)||db.capital<0||!Array.isArray(db.entries)||db.entries.length>25000)fail();
    const ids=new Set(), result={...fresh(),currency:db.currency,capital:db.capital};
    for(const t of db.entries){
      if(!t||typeof t.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(t.id)||ids.has(t.id)||!validDate(t.date)||typeof t.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)||typeof t.note!=='string'||t.note.length>2000)fail();
      ids.add(t.id);
      const {type,id,date,time,note,title,important,symbol,side,gross,fee}=t;
      if(type==='trade' && typeof symbol==='string'&&symbol.trim()&&symbol.length<=24&&['long','short'].includes(side)&&validAmount(gross)&&validAmount(fee)&&fee>=0)
        result.entries.push({id,type,date,time,note,symbol,side,gross,fee});
      else if(type==='event'&&typeof title==='string'&&title.trim()&&title.length<=100&&typeof important==='boolean')
        result.entries.push({id,type,date,time,note,title,important});
      else fail();
    }
    return result;
  }
  function sample(){
    let month=shift(monthOf(today()),-1);
    while(grid(month).dates.length!==35)month=shift(month,-1);
    const {len}=grid(month);
    const entries=[], tickers=['BTC/USDT','ETH/USDT','SOL/USDT','BNB/USDT','XRP/USDT'];
    const values=[
      [1,[98,74,-32]],[2,[-64,-28]],[3,[185,52]],[5,[93,-43,78]],[6,[210,-83,155]],
      [7,[-54,-102,32]],[8,[68,130]],[9,[-47,-32]],[11,[190,-91,135]],[12,[82,103]],
      [13,[-173,69,-82]],[14,[58,85]],[15,[180,-47,67,62]],[16,[140,-64,32]],
      [18,[-98,-44]],[19,[175,82]],[20,[90,-65,126]],[21,[-100,40,-28]],[22,[214,86]],
      [23,[84,-44,128]],[25,[-60,-37]],[26,[93,101]],[27,[112,-92,40]],
      [len-2,[-63,-49]],[len-1,[96,142]],[len,[84,-72,158]]];
    let i=0;
    for(const [day,list] of values){
      if([3,11,18,25,27].includes(day)||(len===28&&day===26&&list[0]===93)) continue;
      list.forEach((v,k)=>{
        const j=i++,fee=150+(j%9)*20;
        const symbol=day===len?tickers[2-k]:tickers[(j*7+day)%5];
        entries.push({id:'d'+j,type:'trade',date:month+'-'+pad(day),time:['09:35','12:10','16:42','18:25'][k],symbol,side:(day===len?k===1:j%3===0)?'short':'long',gross:Math.round(v*100)+fee,fee,note:''});
      });
    }
    for(const [day,time,title,important] of [[4,'10:00','План на неделю',false],[9,'15:30','Публикация данных по инфляции',true],[17,'11:00','Разбор сделок',false],[23,'20:00','Пресс-конференция регулятора',true],[len,'19:00','Подведение итогов месяца',false]])
      entries.push({id:'event'+day,type:'event',date:month+'-'+pad(day),time,title,important,note:''});
    return {month,db:{...fresh(),capital:2500000,entries}};
  }
  function csv(db){
    const value=v=>(v/100).toFixed(2).replace('.',',');
    const quote=v=>'"'+String(v).replace(/"/g,'""')+'"';
    const str=v=>quote(/^[\s\u0000-\u001f]*[=+@\-]/.test(v)?"'"+v:v);
    const rows=db.entries.filter(e=>e.type==='trade').sort(sort).map(t=>[t.date,t.time,str(t.symbol),t.side==='long'?'Лонг':'Шорт',value(t.gross),value(t.fee),value(net(t)),db.currency,str(t.note)].join(';'));
    return '\ufeffДата;Время;Инструмент;Направление;Результат до комиссии;Комиссия;Итог;Валюта;Заметка\r\n'+rows.join('\r\n');
  }
  function ics(event){
    const clean=v=>v.replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,'\\n').replace(/[;,]/g,'\\$&');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TradeDay//Calendar//RU','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+event.id+'@tradeday.local','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART:'+event.date.replace(/-/g,'')+'T'+event.time.replace(':','')+'00','DURATION:PT30M','SUMMARY:'+clean(event.title),'DESCRIPTION:'+clean(event.note),'END:VEVENT','END:VCALENDAR',''];
    return lines.map(x=>{let line='',out='';for(const c of x){if(new TextEncoder().encode(line+c).length>74){out+=line+'\r\n';line=' '}line+=c}return out+line}).join('\r\n');
  }
  return {iso,today,local,monthOf,shift,grid,pad,cents,net,sort,stats,currencies,fresh,validate,validDate,sample,csv,ics};
})();
if(typeof module==='object')module.exports=Model;
