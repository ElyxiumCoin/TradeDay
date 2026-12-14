'use strict';
const Model = (() => {
  const review=typeof module==='object'?require('./reflections.js'):Reflections;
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
  function addDays(day,n){
    const date=local(day);
    date.setDate(date.getDate()+n);
    return iso(date);
  }
  function week(day){
    const monday=addDays(day,-((local(day).getDay()+6)%7));
    return Array.from({length:7},(_,i)=>addDays(monday,i));
  }
  // Use fixed-point arithmetic until the final rounding to the nearest cent.
  const SCALE=100000000n;
  function decimal(text){
    const clean=String(text).trim().replace(/\s/g,'').replace(',','.');
    if(!/^(?:\d{1,12}(?:\.\d{0,8})?|\.\d{1,8})$/.test(clean))return null;
    const [a,b='']=clean.split('.');
    return BigInt(a||0)*SCALE+BigInt(b.padEnd(8,'0'));
  }
  function decimalText(units){
    const fraction=String(units%SCALE).padStart(8,'0').replace(/0+$/,'');
    return String(units/SCALE)+(fraction?'.'+fraction:'');
  }
  function priceResult(side,entry,exit,quantity){
    const a=decimal(entry),b=decimal(exit),q=decimal(quantity);
    if(!['long','short'].includes(side)||!a||!b||!q)return NaN;
    const diff=side==='long'?b-a:a-b;
    const units=(diff<0n?-diff:diff)*q;
    const factor=SCALE*SCALE/100n;
    const amount=(units+factor/2n)/factor;
    if(amount>=100000000000n)return NaN;
    return Number(diff<0n?-amount:amount);
  }
  function recentSymbols(entries){
    const typed=entries.filter(e=>e.type==='trade').sort(sort).reverse().map(e=>e.symbol);
    return Array.from(new Set([...typed,'BTC/USDT','ETH/USDT','SOL/USDT'])).slice(0,5);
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
  const fresh=()=>({version:1,currency:'USD',capital:0,goal:0,entries:[]});
  const validDate=d=>typeof d==='string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(d) && iso(local(d))===d;
  const reminders=[0,5,15,30,60,1440];
  function validate(db){
    const fail=()=>{throw Error('Неверный формат резервной копии TradeDay.')};
    const validAmount=v=>Number.isInteger(v)&&Math.abs(v)<1e11;
    if(!db||db.version!==1||!Object.hasOwn(currencies,db.currency)||typeof db.currency!=='string'||!validAmount(db.capital)||db.capital<0||!Array.isArray(db.entries)||db.entries.length>25000)fail();
    const goal=db.goal===undefined?0:db.goal;
    if(!validAmount(goal)||goal<0)fail();
    const ids=new Set(), result={...fresh(),currency:db.currency,capital:db.capital,goal};
    for(const t of db.entries){
      if(!t||typeof t.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(t.id)||ids.has(t.id)||!validDate(t.date)||typeof t.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)||typeof t.note!=='string'||t.note.length>2000)fail();
      ids.add(t.id);
      const {type,id,date,time,note,title,important,symbol,side,gross,fee}=t;
      if(type==='trade' && typeof symbol==='string'&&symbol.trim()&&symbol.length<=24&&['long','short'].includes(side)&&validAmount(gross)&&validAmount(fee)&&fee>=0){
        const row={id,type,date,time,note,symbol,side,gross,fee};
        if(t.strategy!==undefined){
          if(typeof t.strategy!=='string'||t.strategy.length>40)fail();
          if(t.strategy.trim())row.strategy=t.strategy.trim();
        }
        if(t.opened!==undefined){
          if(typeof t.opened!=='string'||!validDate(t.opened.slice(0,10))||!/^.{10}T([01]\d|2[0-3]):[0-5]\d$/.test(t.opened)||t.opened>date+'T'+time)fail();
          row.opened=t.opened;
        }
        if(t.positionId!==undefined){
          if(!t.opened||typeof t.positionId!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(t.positionId))fail();
          row.positionId=t.positionId;
        }
        if(t.entryFee!==undefined){
          if(!t.opened||!validAmount(t.entryFee)||t.entryFee<0||t.entryFee>fee)fail();
          row.entryFee=t.entryFee;
        }
        if(t.prices!==undefined){
          if(!t.prices||typeof t.prices!=='object')fail();
          const {entry,exit,quantity}=t.prices;
          if(![entry,exit,quantity].every(v=>typeof v==='string'&&v.length<=24)||
             priceResult(side,entry,exit,quantity)!==gross)fail();
          row.prices={entry,exit,quantity};
        }
        Object.assign(row,review.clean(t));
        result.entries.push(row);
      }
      else if(type==='event'&&typeof title==='string'&&title.trim()&&title.length<=100&&typeof important==='boolean'){
        const event={id,type,date,time,note,title,important};
        if(t.completed!==undefined&&typeof t.completed!=='boolean')fail();
        if(t.completed)event.completed=true;
        if(t.series!==undefined){
          if(typeof t.series!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(t.series))fail();
          event.series=t.series;
        }
        if(t.alarm!==undefined){
          if(!reminders.includes(t.alarm))fail();
          event.alarm=t.alarm;
        }
        result.entries.push(event);
      }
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
    return {month,db:{...fresh(),capital:2500000,goal:300000,entries}};
  }
  function csv(db,includePersonal=true){
    const value=v=>(v/100).toFixed(2).replace('.',',');
    const quote=v=>'"'+String(v).replace(/"/g,'""')+'"';
    const str=v=>quote(/^[\s\u0000-\u001f]*[=+@\-]/.test(v)?"'"+v:v);
    const extended=includePersonal&&db.entries.some(t=>t.type==='trade'&&(t.favorite||t.reflection));
    const rows=db.entries.filter(e=>e.type==='trade').sort(sort).map(t=>[t.date,t.time,str(t.symbol),t.side==='long'?'Лонг':'Шорт',value(t.gross),value(t.fee),value(net(t)),db.currency,str(includePersonal?t.note:''),...[t.prices?.entry,t.prices?.exit,t.prices?.quantity].map(v=>v?str(v.replace(/\s/g,'').replace('.',',')):''),str(t.strategy||''),str(t.opened||''),t.entryFee===undefined?'':value(t.entryFee),t.entryFee===undefined?'':value(t.fee-t.entryFee),...(extended?review.csvFields(t).map(str):[])].join(';'));
    return '\ufeffДата;Время;Инструмент;Направление;Результат до комиссии;Комиссия;Итог;Валюта;Заметка;Цена входа;Цена выхода;Количество;Стратегия;Открытие;Комиссия за вход;Комиссия за выход'+(extended?';Избранное;План сделки;Эмоция;Ошибки;Вывод':'')+'\r\n'+rows.join('\r\n');
  }
  function ics(input){
    const events=Array.isArray(input)?input:[input];
    const clean=v=>v.replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,'\\n').replace(/[;,]/g,'\\$&');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TradeDay//Calendar//RU','CALSCALE:GREGORIAN'];
    const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
    for(const event of events){
      lines.push('BEGIN:VEVENT','UID:'+event.id+'@tradeday.local','DTSTAMP:'+stamp,
        'DTSTART:'+event.date.replace(/-/g,'')+'T'+event.time.replace(':','')+'00',
        'DURATION:PT30M','SUMMARY:'+clean(event.title),'DESCRIPTION:'+clean(event.note));
      if(event.alarm&&reminders.includes(event.alarm)){
        lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+clean(event.title),
          'TRIGGER:-PT'+event.alarm+'M','END:VALARM');
      }
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR','');
    // iCalendar folds physical lines at 75 octets, never inside a code point.
    return lines.map(x=>{
      let out='',length=0;
      for(const c of x){
        const n=c.codePointAt(0),size=n<128?1:n<2048?2:n<65536?3:4;
        if(length+size>75){out+='\r\n ';length=1}
        out+=c;length+=size;
      }
      return out;
    }).join('\r\n');
  }
  return {decimal,decimalText,iso,today,local,monthOf,shift,grid,week,addDays,recentSymbols,priceResult,pad,cents,net,sort,stats,currencies,fresh,validate,validDate,sample,csv,ics,reminders,review};
})();
if(typeof module==='object')module.exports=Model;
