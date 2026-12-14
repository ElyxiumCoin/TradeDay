'use strict';
// CSV is handled entirely on-device. Only the review screen can commit rows.
const TradeCSV = ((M,L)=>{
  const aliases={
    date:['дата','date'],time:['время','time'],symbol:['инструмент','symbol','ticker','тикер'],
    side:['направление','side','direction'],gross:['результат до комиссии','gross','gross pnl','gross_pnl'],
    fee:['комиссия','fee','commission'],net:['итог','net','net pnl','net_pnl'],
    currency:['валюта','currency'],note:['заметка','note','notes'],strategy:['стратегия','strategy'],
    entry:['цена входа','entry','entry price','entry_price'],exit:['цена выхода','exit','exit price','exit_price'],
    favorite:['избранное','favorite'],grade:['план сделки','trade_grade'],mood:['эмоция','mood'],
    errors:['ошибки','mistakes'],lesson:['вывод','lesson'],
    quantity:['количество','quantity','qty'],opened:['открытие','opened'],
    entryFee:['комиссия за вход','entry_fee'],exitFee:['комиссия за выход','exit_fee']
  };
  const names=new Map(Object.entries(aliases).flatMap(([key,titles])=>titles.map(v=>[v,key])));
  const fail=message=>{throw Error(message)};
  const template='Дата;Время;Инструмент;Направление;Результат до комиссии;Комиссия;Валюта;Стратегия;Заметка';
  const maxBytes=5*1024*1024;
  function readTable(raw){
    if(typeof raw!=='string'||!raw.trim())fail('Выберите файл или вставьте таблицу вместе с заголовком.');
    if(raw.length>maxBytes||new TextEncoder().encode(raw).length>maxBytes)fail('Размер таблицы превышает 5 МБ.');
    if(raw.includes('\0')||raw.includes('\uFFFD'))fail('Сохраните таблицу в CSV с кодировкой UTF-8.');
    const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimStart();
    const head=text.split('\n',1)[0];
    const sep=[';','\t',','].find(s=>head.includes(s));
    if(!sep)fail('Первая строка должна содержать заголовки через точку с запятой, запятую или табуляцию.');
    let quoted=false,closed=false,value='',row=[],line=1,start=1;
    const rows=[];
    for(let i=0;i<=text.length;i++){
      const c=text[i]??'\n';
      if(quoted){
        if(c==='"'){
          if(text[i+1]==='"'){value+='"';i++}
          else{quoted=false;closed=true}
        }else{value+=c;if(c==='\n')line++}
      }else if(c===sep||c==='\n'){
        if(row.length>=100)fail('В строке больше 100 столбцов. Проверьте разделитель.');
        row.push(value);value='';closed=false;
        if(c==='\n'){
          if(row.some(x=>x.trim()))rows.push({line:start,cells:row});
          row=[];start=++line;
          if(rows.length>25001)fail('За один раз можно проверить до 25 000 сделок.');
        }
      }else if(c==='"'&&!value&&!closed)quoted=true;
      else if(c==='"'||closed)fail('Ошибка кавычек в строке '+start+'. Проверьте формат файла.');
      else value+=c;
    }
    if(quoted)fail('Не закрыты кавычки в строке '+start+'.');
    if(rows.length<2)fail('После заголовка должна быть хотя бы одна сделка.');
    return rows;
  }
  function money(value,label,signed=false){
    const s=value.trim().replace(/^−/,'-');
    const unsigned=signed?s.replace(/^[+-]/,''):s;
    if(!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d{1,2})?$/.test(unsigned))
      fail('Проверьте поле «'+label+'». Укажите сумму с точностью до сотых.');
    const result=M.cents(unsigned);
    if(!Number.isFinite(result))fail('Слишком большая сумма в поле «'+label+'».');
    return s.startsWith('-')?-result:result;
  }
  const fingerprint=t=>JSON.stringify([t.date,t.time,t.symbol.trim().toUpperCase(),t.side,t.gross,t.fee]);
  function parseTrade(data,currency,asOf){
    const val=k=>(data[k]||'').trim();
    const plain=k=>(data[k]||'').replace(/^'(?=\s*[=+@-])/,'');
    const date=val('date').replace(/^(\d\d)\.(\d\d)\.(\d{4})$/,'$3-$2-$1');
    const time=val('time').replace(/^(\d):/,'0$1:');
    if(!M.validDate(date)||date>asOf)fail('Укажите дату закрытия не позже сегодняшней.');
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))fail('Время нужно в формате ЧЧ:ММ.');
    if(val('currency')&&val('currency').toUpperCase()!==currency)fail('Валюта не совпадает с валютой счёта '+currency+'.');
    const symbol=plain('symbol').trim().toUpperCase();
    if(!symbol||symbol.length>24||/[\r\n]/.test(symbol))fail('Проверьте инструмент (до 24 знаков).');
    const side=val('side').toLowerCase();
    const direction=['лонг','long'].includes(side)?'long':['шорт','short'].includes(side)?'short':null;
    if(!direction)fail('Направление должно быть «Лонг» или «Шорт».');
    const t={type:'trade',date,time,symbol,side:direction,note:plain('note')};
    Object.assign(t,M.review.fromCSV(val('favorite'),val('grade'),val('mood'),val('errors'),plain('lesson')));
    const strategy=plain('strategy').trim();
    if(strategy.length>40||t.note.length>2000)fail('Стратегия или заметка слишком длинная.');
    if(strategy)t.strategy=strategy;
    if(val('opened'))t.opened=val('opened').replace(' ','T');
    const split=!!(val('entryFee')||val('exitFee'));
    const splitFee=split?money(val('entryFee'),'Комиссия за вход')+money(val('exitFee'),'Комиссия за выход'):0;
    t.fee=val('fee')?money(val('fee'),'Комиссия'):splitFee;
    if(split){
      if(splitFee!==t.fee||!t.opened)fail('Проверьте время открытия и сумму двух комиссий.');
      t.entryFee=money(val('entryFee'),'Комиссия за вход');
    }
    const net=val('net')?money(val('net'),'Итог',true):null;
    let gross=val('gross')?money(val('gross'),'Результат до комиссии',true):null;
    const entry=val('entry'),exit=val('exit'),quantity=val('quantity');
    if(entry||exit||quantity){
      const expected=M.priceResult(t.side,entry,exit,quantity);
      if(!Number.isFinite(expected))fail('Проверьте цены входа, выхода и количество.');
      if(gross!==null&&expected!==gross)fail('Результат отличается от расчёта по ценам.');
      t.prices={entry,exit,quantity};gross=expected;
    }
    if(gross===null&&net===null)fail('Укажите результат до комиссии, итог или цены с количеством.');
    t.gross=gross??(net+t.fee);
    if(net!==null&&net!==M.net(t))fail('Итог не совпадает с результатом за вычетом комиссии.');
    try{return M.validate({...M.fresh(),entries:[{...t,id:L.uniqueId()}]}).entries[0]}
    catch{fail('Проверьте время открытия, сумму и формат данных.')}
  }
  function review(text,account,asOf=M.today()){
    const [head,...lines]=readTable(text);
    const header=head.cells.map(s=>names.get(s.trim().toLowerCase()));
    const known=header.filter(Boolean);
    if(known.length!==new Set(known).size)fail('В таблице повторяются заголовки столбцов.');
    for(const name of ['date','time','symbol','side']){
      if(!known.includes(name))fail('Не найден столбец «'+aliases[name][0]+'». Сверьтесь с шаблоном.');
    }
    if(!known.includes('gross')&&!known.includes('net')&&!['entry','exit','quantity'].every(k=>known.includes(k)))
      fail('Нужен столбец «Результат до комиссии», «Итог» или цены входа и выхода с количеством.');
    const existing=new Map(),seen=new Set();
    for(const t of account.entries){
      if(t.type!=='trade')continue;
      const key=fingerprint(t);
      existing.set(key,(existing.get(key)||0)+1);
    }
    const result={rows:[],issues:[],matched:0,repeats:0,count:lines.length,implicit:0};
    for(const {line,cells} of lines){
      try{
        if(cells.length!==header.length)fail('Число полей отличается от заголовка.');
        const data={};
        header.forEach((k,i)=>{if(k)data[k]=cells[i]});
        const trade=parseTrade(data,account.currency,asOf);
        const key=fingerprint(trade),left=existing.get(key)||0;
        const repeat=seen.has(key);seen.add(key);
        if(left){existing.set(key,left-1);result.matched++;continue}
        if(repeat)result.repeats++;
        if(!data.currency?.trim())result.implicit++;
        result.rows.push({trade,line,repeat});
      }catch(err){result.issues.push({line,message:err.message})}
    }
    return result;
  }
  const selected=(result,includeRepeated=false)=>result.rows.filter(r=>!r.repeat||includeRepeated).map(r=>r.trade);
  return {template,maxBytes,review,selected};
})(typeof module==='object'?require('./model.js'):Model,typeof module==='object'?require('./ledger.js'):Ledger);
if(typeof module==='object')module.exports=TradeCSV;
