'use strict';
// The journal's search window is independent from the reporting period.
let bookScope='period',customRange=null,historyLimit=60,analysisPage='overview',mapMode='count';
const weekNames=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
function resetDesk(){
  resetJournalView();bookScope='period';customRange=null;historyLimit=60;analysisPage='overview';
  scheduleFilter='all';scheduleLimit=50;
}
const bookRange=()=>TradeSets.range({scope:bookScope,dates:customRange},interval(),weekNow());
function viewSwitch(go,choices,active,label){
  return `<div class="view-switch" role="group" aria-label="${label}">${choices.map(([key,name])=>
    `<button data-go="${go}:${key}" aria-pressed="${active===key}">${name}</button>`).join('')}</div>`;
}
function bookBar(){
  const tabs=viewSwitch('history',[['period','Период'],['whole','Вся история'],['range','Даты']],bookScope.startsWith('last')?'range':bookScope,'Диапазон поиска');
  const dates=bookScope.startsWith('last')?`<button class="date-range" data-go="history:range">${icon('calendar',17)}${bookScope.slice(4)} дней · ${bookRange().map(d=>dateText(d)).join(' – ')}${icon('down',16)}</button>`:bookScope==='range'?`<button class="date-range" data-go="history:range">${icon('calendar',17)}${customRange.map(d=>d.split('-').reverse().join('.')).join(' — ')}${icon('down',16)}</button>`:'';
  return `${tabs}${bookScope==='period'?monthBar():dates}`;
}
function chooseRange(){
  const [a,b]=bookScope.startsWith('last')?bookRange():customRange||interval();
  const attrs='type="date" min="1900-01-01" max="2199-12-31" required';
  modal('Даты поиска',`<form id="rangeForm"><div class="two">
      ${input('С','from',validDate(a)?a:'1900-01-01',attrs)}${input('По','to',validDate(b)?b:'2199-12-31',attrs)}</div>
    <div class="chips range-options">${[7,30,90].map(n=>`<button type="button" data-days="${n}">${n} дней</button>`).join('')}</div>
    <p class="calc-hint">Обе даты включены. Период календаря и аналитики сохранится.</p>
    <button class="primary full" type="submit">Применить</button></form>`);
  const form=$('#rangeForm'),f=form.elements;
  form.onclick=e=>{
    const days=e.target.closest('[data-days]')?.dataset.days;
    if(!days)return;
    f.to.value=weekNow();f.from.value=Model.addDays(f.to.value,1-Number(days));
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const a=f.from.value,b=f.to.value;
    if(!validDate(a)||!validDate(b)||a>b)return showError('Начало периода должно быть не позже конца.');
    customRange=[a,b];bookScope='range';historyLimit=60;closeSheet();render(true);
  };
}
function refreshRecords(){
  const result=filteredHistory();
  $('#setTitle').innerHTML=selectionName();
  $('#records').innerHTML=records(result);
  syncSelectionPlot(result);
}
function records({rows,totals}){
  const range=bookRange();
  if(!rows.length){
    if(subset||filter!=='all'||query||bookScope!=='period')
      return empty('Записей не найдено','Попробуйте изменить даты, запрос или фильтр.','Сбросить фильтры','reset');
    return empty('За этот период записей нет','Выберите «Вся история» или добавьте запись.','Новая запись','quick');
  }
  const info=totals.n?selectionSummary(rows,totals):`<div class="journal-total"><span>Найдено · ${rows.length}</span></div>`;
  if(journalMode==='stats'&&totals.n)return info+selectionStats(rows,totals)+journalTools(rows,totals);
  const plans=rows.slice(0,historyLimit).filter(t=>t.type==='plan');
  const sessions=plans.length?Ledger.sessions(plans,db().entries):null;
  const withYear=range[0].slice(0,4)!==range[1].slice(0,4)||bookScope==='range';
  const more=rows.length>historyLimit?`<button class="light full" data-go="moreHistory">Показать ещё · ${rows.length-historyLimit}</button>`:'';
  const html=rows.slice(0,historyLimit).map((t,i)=>{
    const head=i===0||rows[i-1].date!==t.date;
    const v=totals.days.get(t.date);
    const label=head?cap(dateText(t.date,{weekday:'short',day:'numeric',month:'long',...(withYear?{year:'numeric'}:{})})):'';
    const heading=head?`<div class="grouphead"><b>${label}</b><b class="${cls(v)}">${v===undefined?'':cash(v)}</b></div>`:'';
    if(t.type!=='plan')return heading+row(t,false);
    const session=sessions.get(t.date);
    return heading+`<button class="entry plan-row" data-go="day:${t.date}">
      ${planRing(session.done,t.tasks.length)}<span class="entrycopy"><strong>${esc(t.focus||'План дня')}</strong>
      <small class="${session.reached?'warn':''}">План · ${esc(sessionLabel(session)||grades[t.grade]||sessionStatus(session))}</small></span>
      ${filter==='plan'&&session.n?`<b class="${cls(session.pnl)}">${cash(session.pnl)}</b>`:''}${icon('next',17)}</button>`;
  }).join('');
  return info+journalTools(rows,totals)+html+more;
}
function analysisTabs(){
  return viewSwitch('analysisPage',[['overview','Обзор'],['reviews','Разбор'],['time','Время'],['strategy','Стратегии'],['plan','Планы']],analysisPage,'Раздел аналитики');
}
const slotLabel=(bin,h)=>weekNames[bin%7]+' · '+(h===undefined?pad(Math.floor(bin/7)*4)+':00–'+pad(Math.floor(bin/7)*4+3)+':59':pad(h)+':00–'+pad(h)+':59');
function timeHeatmap(trades){
  if(!trades.length)return `<section class="panel time-map">${empty('Нет закрытых сделок','Выберите другой период или запишите первую сделку.')}</section>`;
  const bins=Planner.timeMap(trades);
  const count=hidden||mapMode==='count';
  const peak=Math.max(1,...bins.map(b=>count?b.n:Math.abs(b.pnl)));
  const grid=bins.map((b,i)=>{
    const label=slotLabel(i)+', '+tradeCount(b.n)+(b.n&&!hidden?', '+cash(b.pnl):'');
    const intensity=b.n?10+Math.round(25*(count?b.n:Math.abs(b.pnl))/peak):0;
    const heading=i%7===0?`<small>${pad(i/7*4)}–${pad(i/7*4+3)}</small>`:'';
    return heading+`<button aria-label="${label}" data-go="timeBin:${i}" class="time-cell ${cls(b.pnl)}"
      style="--power:${intensity}%" ${b.n?'':'disabled'}>${b.n?count?b.n:cash(b.pnl,'tiny'):'·'}</button>`;
  }).join('');
  return `<section class="panel time-map"><div class="sectionhead"><h2>Время закрытия</h2>
      ${hidden?'':viewSwitch('mapMode',[['count','Сделки'],['pnl','Итог']],mapMode,'Показатель карты')}</div>
      <div class="heat-grid"><span></span>${weekNames.map(d=>`<small>${d}</small>`).join('')}${grid}</div>
      <div class="legend"><span><i></i>Прибыль</span><span><i></i>Убыток</span><span>· Нет сделок</span></div>
      <p class="calc-hint">${count?'В ячейках — число сделок.':'Суммы после комиссий округлены.'} Нажмите на ячейку, чтобы разобрать каждый час. Время местное, как в журнале.</p></section>`;
}
function timeBin(bin){
  const list=entries().filter(t=>Planner.matchesSlot(t,bin));
  if(!list.length)return;
  const total=stats(list),start=Math.floor(bin/7)*4;
  const rows=Array.from({length:4},(_,i)=>{
    const h=start+i;
    const b=stats(list.filter(t=>Planner.hour(t)===h));
    return `<button class="entry hour-row" data-go="hourTrades:${bin}:${h}" ${b.n?'':'disabled'}>
      <span class="entrycopy"><strong>${pad(h)}:00–${pad(h)}:59</strong>
      <small>${tradeCount(b.n)}${b.n?' · Винрейт '+ru(b.rate,1)+'%':''}</small></span>
      <b class="${cls(b.pnl)}">${b.n?cash(b.pnl):'—'}</b>${icon('next',16)}</button>`;
  }).join('');
  modal(slotLabel(bin),`<div class="daily"><span>${tradeCount(total.n)}</span><b class="${cls(total.pnl)}">${cash(total.pnl,'full')}</b></div>
    <p class="hint">Винрейт ${ru(total.rate,1)}% · Комиссии ${cash(total.fees,'plain')}</p>${rows}
    <button class="primary full" data-go="hourTrades:${bin}">Все сделки интервала</button>`);
}
function showHourlyTrades(bin,hour){
  const value=hour===undefined?bin:bin+'/'+hour;
  closeSheet();page='book';bookScope='period';filter='all';historyLimit=60;query='';
  subset={kind:'slot',value,label:slotLabel(bin,hour)};render(true);
}
