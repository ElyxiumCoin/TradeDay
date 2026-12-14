'use strict';

const moneyLabel = (amount, currency, digits=2) => hidden?'••••':
  (amount<0?'−':'')+Model.currencies[currency]+ru(amount/100,digits);
const currencySelect = (currency,locked=false) => `<label>Валюта<select name="currency" ${locked?'disabled':''}>
  ${Object.entries(Model.currencies).map(([k,s])=>`<option value="${k}" ${currency===k?'selected':''}>${k} (${s})</option>`).join('')}
</select></label>`;
const dateFields=(date=today(),time='')=>{
  const now=new Date();
  return `<div class="two">${input('Дата','date',date,'type="date" min="1900-01-01" max="2199-12-31" required')}
    ${input('Время','time',time||pad(now.getHours())+':'+pad(now.getMinutes()),'type="time" required')}</div>`;
};
const positionById=id=>db().positions.find(t=>t.id===id);
const fieldNotes=note=>`<label>Заметка<textarea name="note" rows="2" maxlength="2000" placeholder="Необязательно">${esc(note||'')}</textarea></label>`;
const strategyFields=(value='')=>{
  const tags=Array.from(new Set([...own.entries,...own.positions].map(t=>t.strategy).filter(Boolean))).slice(-30).reverse();
  return `${input('Стратегия','strategy',value,'placeholder="Например, пробой" maxlength="40" list="strategyNames"')}
    <datalist id="strategyNames">${tags.map(t=>`<option value="${esc(t)}"></option>`).join('')}</datalist>`;
};
function mode(){
  const accounts=wallet.accounts.map(a=>{
    const active=!example&&a.id===wallet.active;
    return `<button class="choice ${active?'chosen':''}" data-go="account:${a.id}">
      <span class="account-mark">${Model.currencies[a.currency]}</span>
      <span><strong>${esc(a.name)}</strong><small>${a.currency} · ${moneyLabel(Ledger.capital(a).total,a.currency)}</small></span>
      ${active?icon('check'):icon('next',18)}</button>`;
  });
  modal('Мои счета',`${accounts.join('')}
    <button class="new-account" data-go="newaccount">${icon('plus',18)}Добавить счёт</button>
    <h3>Демонстрация</h3>
    <button class="choice ${example?'chosen':''}" data-go="demo">${icon('demo',22)}
      <span><strong>Демо</strong><small>Пример журнала за 12 месяцев</small></span>${example?icon('check'):''}</button>
    <p class="hint">У каждого счёта отдельный журнал. Данные хранятся на этом устройстве.</p>`);
}
function accountEditor(){
  modal('Новый счёт',`<form data-journal id="account-form">
    ${input('Название счёта','accountName','','required maxlength="32" placeholder="Например, Спот"')}
    <div class="two">${currencySelect(own.currency)}${input('Капитал','capital','','inputmode="decimal" placeholder="0,00" maxlength="14"')}</div>
    ${input('Цель на месяц','goal','','inputmode="decimal" maxlength="14" placeholder="Необязательно"')}
    <p class="hint">Введите суммы в выбранной валюте. Цель и капитал можно будет изменить в настройках.</p>
    <button class="primary full">Создать счёт</button></form>`);
  $('#account-form').onsubmit=async e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(e.target)),name=data.accountName.trim();
    if(!name||duplicateName(name))return showError('Укажите уникальное название счёта.');
    const capital=cents(data.capital||'0'),goal=cents(data.goal||'0');
    if(!Number.isFinite(capital+goal))return showError('Проверьте суммы. Допустимо до двух знаков после запятой.');
    const id=Ledger.uniqueId();
    const next={...Ledger.defaultAccount(id,name),capital,goal,currency:data.currency};
    try{
      await saveWallet({...wallet,active:id,accounts:[...wallet.accounts,next]});
      setMode(false);page='wallet';render(true);toast('Счёт создан');
    }catch(err){showError(err.message)}
  };
}
function duplicateName(name,except=''){
  return wallet.accounts.some(a=>a.id!==except&&a.name.toLowerCase()===name.toLowerCase());
}
async function chooseAccount(id){
  if(!wallet.accounts.some(a=>a.id===id))return;
  if(id!==wallet.active)await saveWallet({...wallet,active:id});
  setMode(false);
}
function accountSummary(){
  const data=db(), s=Ledger.capital(data);
  return `<section class="panel balance-panel">
    <div class="balance-label"><button data-go="mode">${esc(data.name)} ${icon('down',16)}</button>
    ${action('hide',hidden?'off':'eye','Скрыть или показать суммы','peek',19)}</div>
    <div class="account-balance">${moneyLabel(s.total,data.currency)}</div>
    <p class="balance-caption">Баланс по закрытым сделкам · ${data.currency}</p>
    <div class="fund-buttons">
      <button data-go="fund:deposit">${icon('plus',18)}Пополнение</button>
      <button data-go="fund:withdraw">${icon('minus',18)}Вывод</button>
    </div>
    ${example?'<p class="balance-note">Демо-счёт. Операцию можно записать только на личном счёте.</p>':''}
    <div class="balance-lines">
      ${[['Стартовый капитал',data.capital],['Пополнения',s.credits],['Выводы',-s.debits],['Результат сделок',s.pnl]].map(([title,v])=>`<div><small>${title}</small><strong class="${title==='Результат сделок'?cls(v):''}">${title==='Результат сделок'?cash(v):cash(v,'plain')}</strong></div>`).join('')}
    </div></section>`;
}
function flowList(){
  const data=db(),rows=[...data.flows].sort(sort).reverse();
  return `<section class="panel funds"><div class="sectionhead"><h2>Движение средств</h2>${action('fund:deposit','plus','Записать операцию')}</div>
   ${rows.map(t=>`<button class="entry" data-go="flow:${t.id}"><span class="coin flow-icon ${t.type}">${icon(t.type==='deposit'?'plus':'minus',20)}</span>
    <span class="entrycopy"><strong>${t.type==='deposit'?'Пополнение':'Вывод'}${t.note?' · '+esc(t.note):''}</strong><small>${t.date.split('-').reverse().join('.')} · ${t.time}</small></span><b>${cash(Ledger.delta(t))}</b></button>`).join('')||'<p class="hint">Здесь появится история пополнений и выводов. Они меняют баланс и не входят в прибыль по сделкам.</p>'}
   </section>`;
}
function positionsList(compact=false){
  const rows=[...db().positions].sort(sort).reverse();
  return `<section class="panel positions"><div class="sectionhead"><h2>Открытые позиции <span class="tiny-count">${rows.length}</span></h2>
    ${compact&&rows.length?`<button class="link" data-go="wallet">Все ${icon('next',16)}</button>`:action('position','plus','Записать открытую позицию')}</div>
    ${rows.length?rows.slice(0,compact?3:rows.length).map(t=>`<button class="entry" data-go="inspect:${t.id}">${coin(t)}
      <span class="entrycopy"><strong>${esc(t.symbol)}</strong>
      <small>${dateText(t.date)} · ${hidden?'••••':esc(t.quantity)} шт.</small></span>
      <span class="pos-side ${t.side}">${direction(t)}</span>${icon('next',16)}</button>`).join(''):
      `<p class="hint">Укажите цену входа и количество. После закрытия результат появится в календаре.</p>
      <button class="light full" data-go="position">${icon('plus',18)}Записать позицию</button>`}
    </section>`;
}
function portfolioPage(){
  return `<div class="portfolio-grid">${accountSummary()}${positionsList()}${flowList()}
    <section class="panel account-links"><h2>Управление</h2>
    <button data-go="mode">${icon('wallet')}Мои счета${icon('next',18)}</button>
    <button data-go="settings">${icon('gear')}Настройки и копии${icon('next',18)}</button>
    <p class="hint">Счёт ведётся вручную. Записи в TradeDay не отправляются на биржу.</p></section></div>`;
}
function flowForm(type,id){
  if(example&&id)return;
  const t=own.flows.find(r=>r.id===id);
  modal(t?'Изменить операцию':'Записать операцию',`<form id="flow-form" data-journal>
   <p class="notice">Личный счёт «${esc(own.name)}» · ${own.currency}</p>
   ${segment('type',[['deposit','Пополнение'],['withdraw','Вывод']],t?.type||type)}
   ${input('Сумма, '+Model.currencies[own.currency],'amount',t?t.amount/100:'','required inputmode="decimal" maxlength="14" placeholder="0,00"')}
   ${dateFields(t?.date,t?.time)}${fieldNotes(t?.note)}
   <p class="hint">Изменится только запись в журнале. Реального перевода денег не будет.</p>
   <div class="buttons">${t?action('removeFlow:'+id,'trash','Удалить операцию','light danger'):''}<button class="primary">Сохранить</button></div></form>`);
  $('#flow-form').onsubmit=async e=>{
    e.preventDefault();
    const v=Object.fromEntries(new FormData(e.target)),amount=cents(v.amount);
    if(!amount||!validDate(v.date)||v.date>today())return showError('Введите сумму больше нуля и дату не позднее сегодняшней.');
    const row={...v,amount,id:t?.id||Ledger.uniqueId()};
    const flows=t?own.flows.map(r=>r.id===id?row:r):[...own.flows,row];
    try{
      await persist({...own,flows});
      if(example){example=false;month=monthOf(today());selected='';saveView()}
      closeSheet();render();toast('Баланс обновлён');
    }catch(err){showError(err.message)}
  };
}
function positionForm(id,day){
  const p=id?positionById(id):null;
  if(id&&(!p||example))return;
  const currency=Model.currencies[own.currency];
  const decimal='inputmode="decimal" maxlength="24" placeholder="0,00" required';
  modal(p?'Изменить позицию':'Открытая позиция',`<form id="position-form" data-journal autocomplete="off">
    ${example?'<p class="notice">Позиция будет сохранена в ваш личный журнал.</p>':''}
    ${input('Инструмент','symbol',p?.symbol,'required maxlength="24" placeholder="BTC/USDT, AAPL…" autocapitalize="characters"')}
    <div class="chips presets">${Model.recentSymbols(own.entries).map(v=>`<button data-go="preset" type="button">${esc(v)}</button>`).join('')}</div>
    <div class="field">Направление${segment('side',[['long','Лонг'],['short','Шорт']],p?.side||'long')}</div>
    <div class="two">${input('Вход, '+currency,'entry',p?.entry,decimal)}${input('Количество','quantity',p?.quantity,decimal)}</div>
    ${input('Комиссия за вход, '+currency,'fee',p?.fee?p.fee/100:'','inputmode="decimal" placeholder="0,00" maxlength="14"')}
    ${dateFields(p?.date||day,p?.time)}${strategyFields(p?.strategy)}${fieldNotes(p?.note)}
    <p class="hint">Позиция появится в разделе «Счёт». Результат учитывается после закрытия.</p>
    <button class="primary full">Сохранить позицию</button></form>`);
  $('#position-form').onsubmit=async e=>{
    e.preventDefault();
    const v=Object.fromEntries(new FormData(e.target)),fee=cents(v.fee||'0');
    if(!v.symbol.trim()||!validDate(v.date)||v.date>today())return showError('Укажите инструмент и дату не позднее сегодняшней.');
    if(!Number.isFinite(Model.priceResult(v.side,v.entry,v.entry,v.quantity)+fee))return showError('Проверьте цену входа, количество и комиссию.');
    const row={...v,id:p?.id||Ledger.uniqueId(),fee,strategy:v.strategy.trim(),symbol:v.symbol.trim().toUpperCase().slice(0,24)};
    const positions=p?own.positions.map(r=>r.id===id?row:r):[...own.positions,row];
    try{
      await persist({...own,positions});
      if(example){month=monthOf(today());selected=''}
      example=false;saveView();closeSheet();page='wallet';render(true);toast('Позиция сохранена');
    }catch(err){showError(err.message)}
  };
}
function positionDetail(id){
  const p=positionById(id);if(!p)return;
  modal('Открытая позиция',`<div class="detail">${coin(p)}<h2>${esc(p.symbol)}</h2><span class="pos-side ${p.side}">${direction(p)}</span></div>
    <div class="pair"><span>Дата входа</span><b>${p.date.split('-').reverse().join('.')} · ${p.time}</b></div>
    <div class="pair"><span>Цена входа</span><b>${hidden?'••••':esc(p.entry)+' '+curr()}</b></div>
    <div class="pair"><span>Количество</span><b>${hidden?'••••':esc(p.quantity)}</b></div>
    <div class="pair"><span>Комиссия за вход</span><b>${cash(p.fee,'plain')}</b></div>
    ${p.strategy?`<div class="pair"><span>Стратегия</span><b>${esc(p.strategy)}</b></div>`:''}
    ${p.note?`<p class="note">${esc(p.note)}</p>`:''}
    <form data-journal id="exit-form" autocomplete="off">
    <div class="size-split">
      ${input('Закрыть, шт.','quantity',hidden?'':p.quantity,'required inputmode="decimal" maxlength="24" placeholder="Количество"')}
      <div class="fractions" ${hidden?'hidden':''}>${[25,50,75,100].map(percent=>`<button type="button" data-size="${percent}">${percent}%</button>`).join('')}</div>
      <small id="remaining"></small>
    </div>
    <div class="two">${input('Цена выхода, '+curr(),'exit','','required inputmode="decimal" maxlength="24" placeholder="0,00"')}${input('Комиссия, '+curr(),'fee','','inputmode="decimal" maxlength="14" placeholder="0,00"')}</div>
    <div class="total"><span>Результат после комиссий</span><b id="estimate">—</b></div>
    ${example?'<p class="notice">Пример для расчёта. Закрывать можно только свои позиции.</p>':`
      ${dateFields()}
      <p class="hint">Каждый выход создаёт сделку. Комиссия за вход делится пропорционально объёму, остаток позиции сохраняется. На бирже ничего не изменится.</p>
      <button class="primary full">Записать закрытие</button>
      <div class="buttons">${action('removePosition:'+p.id,'trash','Удалить позицию','light danger')}<button type="button" class="light" data-go="editPosition:${p.id}">Изменить вход</button></div>`}
    </form>`);
  const form=$('#exit-form');
  const fields=form.elements;
  const fractions=[...form.querySelectorAll('[data-size]')];
  const size=Model.decimal(p.quantity);
  for(const button of fractions){
    const qty=size*BigInt(button.dataset.size)/100n;
    button.disabled=!qty||hidden;
    button.onclick=()=>{
      fields.quantity.value=Model.decimalText(qty);
      markEdited();estimate();
    };
  }
  function estimate(){
    const quantity=fields.quantity.value;
    const units=Model.decimal(quantity);
    for(const button of fractions){
      const target=size*BigInt(button.dataset.size);
      button.classList.toggle('on',!!units&&units*100n===target);
    }
    $('#error').textContent='';
    const hint=$('#remaining');
    let result=NaN;
    try{
      const split=Ledger.splitExit(p,quantity);
      hint.textContent='Останется '+(hidden?'••••':split.remaining)+' шт. · Комиссия за вход '+cash(split.entryFee,'plain');
      const close=Ledger.previewClose(p,{quantity,exit:fields.exit.value,fee:cents(fields.fee.value||'0')});
      result=net(close);
    }catch(error){
      if(!units||units>size)hint.textContent='Укажите объём в пределах остатка.';
    }
    $('#estimate').className=cls(result);$('#estimate').textContent=Number.isFinite(result)?cash(result,'full'):'—';
  }
  form.oninput=estimate;estimate();
  form.onsubmit=async e=>{
    e.preventDefault();if(example)return;
    const v=Object.fromEntries(new FormData(form));
    if(v.date>today())return showError('Дата закрытия не может быть в будущем.');
    try{
      const before=own;
      const next=Ledger.closePosition(own,id,{...v,fee:cents(v.fee||'0')});
      await persist(next);closeSheet();month=monthOf(v.date);selected=v.date;page='calendar';render(true);
      const partial=next.positions.some(x=>x.id===id);
      const row=sessionFor(v.date);
      toast((partial?'Закрыто частично':'Позиция закрыта')+' · '+cash(net(next.entries.at(-1)),'full')+(row?.reached?' · '+sessionLabel(row):''),before);
    }catch(err){showError(err.message)}
  };
}
function askRemoval(id,kind){
  if(example||!own[kind].some(t=>t.id===id))return;
  const question=kind==='positions'?'Удалить позицию без фиксации результата?':'Удалить операцию и пересчитать баланс?';
  modal('Удалить запись?',`<p>${question}</p><div class="buttons"><button class="light" data-go="close">Отмена</button><button class="light danger" data-go="${kind==='positions'?'dropPosition':'dropFlow'}:${id}">Удалить</button></div>`);
}
async function removeRecord(id,kind){
  if(example||!own[kind].some(t=>t.id===id))return;
  const before=own;
  await persist({...own,[kind]:own[kind].filter(t=>t.id!==id)});
  closeSheet();render();toast('Запись удалена',before);
}

function yearCalendar(list){
  const months=Ledger.yearRows(list.filter(e=>e.type==='trade'),month.slice(0,4));
  const events=new Set(list.filter(e=>e.type==='event').map(e=>monthOf(e.date)));
  const peak=Math.max(...months.map(x=>Math.abs(x.stats.pnl)),1);
  const activity=Reflections.calendar(list,true);
  const cards=months.map(({key,stats:s})=>{
    const cell=activity.get(key);
    const opacity=calendarMetric==='win'&&cell?cell.won/cell.n:calendarMetric==='review'&&cell?cell.done/cell.n:hidden ? .5:Math.abs(s.pnl)/peak;
    const value=!cell?'—':calendarMetric==='win'?Math.round(100*opacity)+'%':calendarMetric==='review'?Reflections.progressLabel(cell,999):cash(s.pnl,'cell');
    return `<button class="year-month ${metricColor(cell,s.pnl)} ${key===month?'viewing':''}" data-go="drill:${key}" ${cell?`aria-label="${cap(dateText(key+'-01',{month:'long'}))}, ${tradeCount(s.n)}, ${metricLabel(cell,s.pnl)}"`:''} style="--power:${(.08+opacity*.17).toFixed(3)};--intensity:${metricIntensity(cell,s.pnl,peak)}%">
      <span>${cap(dateText(key+'-01',{month:'long'}))}${events.has(key)?'<i class="eventdot"></i>':''}</span>
      <strong>${value}</strong><small>${tradeCount(s.n)}</small>
      ${s.n&&(!hidden||calendarMetric!=='money')?`<span class="bar"><i style="width:${opacity*100}%"></i></span>`:''}</button>`;
  }).join('');
  return `<section class="panel calendar annual">${monthBar()}<div class="year-grid">${cards}</div>
    ${metricBar(false)}</section>`;
}
function extras(list){
  if(scheduleOpen)return `<div class="extra-panels schedule-positions">${positionsList(true)}</div>`;
  const events=list.filter(t=>t.type==='event');
  const now=new Date(),baseline=example?'':today()+pad(now.getHours())+':'+pad(now.getMinutes());
  const upcoming=events.filter(e=>e.date+e.time>=baseline);
  const visible=upcoming.length?upcoming.slice(0,3):events.slice(-3);
  return `<div class="extra-panels">${positionsList(true)}
    <section class="panel"><div class="sectionhead"><h2>${!example&&upcoming.length?'Ближайшие события':'События периода'}</h2>
      ${action('event','plus','Запланировать событие')}</div>
      ${visible.map(e=>row(e)).join('')||'<p class="hint">Добавьте событие или запланируйте разбор сделок. Дни с событиями отмечены в календаре.</p>'}
      ${events.length?'<button class="link see-events" data-go="events">Все события</button>':'<button class="light full" data-go="event">Запланировать событие</button>'}</section></div>`;
}
function comparePerformance(trades,section){
  if(!trades.length)return '';
  const labels=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  const days=Ledger.groups(trades,t=>(local(t.date).getDay()+6)%7);
  const series=labels.map((label,i)=>days.find(d=>d.key===i)?.stats||stats([]));
  const peak=Math.max(...series.map(s=>Math.abs(s.pnl)),1);
  const bars=series.map((s,i)=>{
    const height=hidden?0:Math.abs(s.pnl)/peak*46;
    return `<button class="weekday ${cls(s.pnl)}" data-go="weekday:${i}" ${s.n?'':'disabled'} aria-label="${labels[i]}, ${tradeCount(s.n)}, ${cash(s.pnl)}">
      <b>${s.n?cash(s.pnl,'tiny'):'—'}</b>
      <span class="tower"><i style="height:${height}%;${s.pnl>=0?'bottom':'top'}:50%"></i></span>
      <small>${labels[i]}</small></button>`;
  }).join('');
  if(section==='week')return `<section class="panel compare"><h2>По дням недели</h2><div class="weekday-chart">${bars}</div>
      <small>Нажмите на день, чтобы открыть его сделки.</small></section>`;
  const groups=Ledger.groups(trades,t=>t.strategy||'').sort((a,b)=>b.stats.pnl-a.stats.pnl);
  const rows=groups.map(({key,stats:s})=>`<button class="entry" data-go="strategy:${esc(encodeURIComponent(key))}">
    <span class="entrycopy"><strong>${esc(key||'Без стратегии')}</strong><small>${tradeCount(s.n)} · Винрейт ${ru(s.rate,1)}%</small></span>
    <b class="${cls(s.pnl)}">${cash(s.pnl)}</b>${icon('next',16)}</button>`).join('');
  return `<section class="panel compare"><h2>По стратегиям</h2>${rows}</section>`;
}
function journalSubset(t){
  if(!subset)return true;
  if(t.type!=='trade')return false;
  if(isReviewFilter())return Reflections.match(t,subset.kind,subset.value);
  if(subset.kind==='slot')return Planner.matchesSlot(t,subset.value);
  if(subset.kind==='weekday')return (local(t.date).getDay()+6)%7===Number(subset.value);
  return (t[subset.kind]||'')===subset.value;
}
function openGroup(kind,value){
  const label=kind==='weekday'?['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'][Number(value)]:value||'Без стратегии';
  bookScope='period';historyLimit=60;page='book';filter='all';query='';subset={kind,value,label};render(true);
}
