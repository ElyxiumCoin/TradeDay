'use strict';
let balanceMode='balance',balanceDays=30,activityMode='period',activityLimit=15;
let timeMode='clock',balanceFocus='';
const balanceModes=[['balance','Баланс'],['pnl','Результат'],['fees','Комиссии']];
const balanceRanges=[['7','7 дней'],['30','30 дней'],['90','90 дней'],['365','365 дней']];
const fullDate=day=>day.split('-').reverse().join('.');
const getBalanceSeries=()=>PerformanceBook.balanceSeries(db(),example?demo.month+'-'+pad(grid(demo.month).len):today(),balanceDays);
function balanceText(v){
  return balanceMode==='balance'?moneyLabel(v,db().currency):balanceMode==='fees'?cash(v,'plain'):cash(v,'full');
}
function balanceCaption(series,point){
  const delta=point.balance-series.opening;
  const hint=balanceMode==='balance'?'с учётом переводов':balanceMode==='pnl'?'после комиссий':'по закрытым сделкам';
  return balanceMode==='balance'?`<b class="${cls(delta)}">${cash(delta)}</b> ${hint}`:
    `${dateText(series.start)} – ${dateText(point.date)} · ${hint}`;
}
function plotData(series){
  const values=series.points.map(p=>p[balanceMode]);
  // Plot one additional point at the opening so first-day changes are visible.
  const open=balanceMode==='balance'?series.opening:0;
  values.unshift(open);
  const high=Math.max(...values),low=Math.min(...values);
  return values.map((v,i)=>[Number((100*i/(values.length-1)).toFixed(3)),high===low?50:
    Number((91-82*(v-low)/(high-low)).toFixed(3))]);
}
function balancePlot(series){
  if(hidden)return '<p class="private-chart">'+icon('off',19)+'График скрыт вместе с суммами</p>';
  const coords=plotData(series),path='M'+coords.map(v=>v.join(',')).join(' L');
  const color=balanceMode==='fees'?'var(--amber)':balanceMode==='pnl'?'var(--sky)':'var(--lime)';
  const last=series.points.at(-1);
  return `<div class="balance-plot" style="--curve:${color};--x:100%;--y:${coords.at(-1)[1]}%">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="accountWash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      ${[10,50,90].map(y=>`<path d="M0 ${y}H100" stroke="var(--grid-line,#ffffff22)" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>`).join('')}
      <path d="${path}V100H0Z" fill="url(#accountWash)"/>
      <path d="${path}" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" fill="none"/>
    </svg>
    <i class="balance-guide"></i><i class="balance-dot"></i>
    <input type="range" aria-label="Дата на графике" id="balanceCursor" min="1" max="${series.points.length}" value="${series.points.length}" aria-valuetext="${fullDate(last.date)} · ${balanceText(last[balanceMode])}">
    </div>
    <div class="balance-axis"><small>${dateText(series.start)}</small><small>${dateText(series.points[Math.floor(series.points.length/2)].date)}</small><small>${dateText(last.date)}</small></div>`;
}
function pointSummary(point){
  return `<span><b>${fullDate(point.date)}</b><small>${point.items.length?'Операций · '+point.items.length:'Без операций'}</small></span>
    <span><small>За день</small><b class="${balanceMode==='fees'?'':cls(point.dayPnl+(balanceMode==='balance'?point.dayFlows:0))}">${balanceMode==='fees'?cash(point.dayFees,'plain'):cash(point.dayPnl+(balanceMode==='balance'?point.dayFlows:0))}</b></span>`;
}
function balanceDashboard(series){
  const data=db(),s=Ledger.capital(data),last=series.points.at(-1);
  return `<section class="panel balance-panel account-hero">
    <div class="balance-label"><button data-go="mode">${esc(data.name)} ${icon('down',16)}</button>
      <small>${data.currency}</small>${action('hide',hidden?'off':'eye',hidden?'Показать суммы':'Скрыть суммы','peek',20)}</div>
    ${viewSwitch('balanceMode',balanceModes,balanceMode,'Динамика счёта')}
    <div class="account-balance" id="balanceValue">${balanceText(last[balanceMode])}</div>
    <p class="balance-caption" id="balanceCaption">${balanceCaption(series,last)}</p>
    ${balancePlot(series)}
    <div class="account-ranges">${viewSwitch('balanceDays',balanceRanges,String(balanceDays),'Период графика')}</div>
    <div class="date-scrub">
      ${hidden?'':`<button id="curvePrev" aria-label="На день назад">${icon('prev',15)}</button>`}
      <button id="balanceDay" data-go="balanceDay:${last.date}">${pointSummary(last)}</button>
      ${hidden?'':`<button id="curveNext" aria-label="На день вперёд">${icon('next',15)}</button>`}
    </div>
    <div class="fund-buttons"><button data-go="fund:deposit">${icon('plus',18)}Пополнение</button><button data-go="fund:withdraw">${icon('minus',18)}Вывод</button></div>
    ${example?'<p class="balance-note">Демо · Пример за '+fullDate(series.end)+'. Операции записываются в личный счёт.</p>':''}
    <details class="balance-details"><summary>За всё время ${icon('down',16)}</summary>
      <div class="balance-lines">
        ${[['Стартовый капитал',data.capital],['Пополнения',s.credits],['Выводы',-s.debits],['Результат сделок',s.pnl]].map(([label,v])=>`<div><small>${label}</small><strong>${cash(v,label==='Результат сделок'?'full':'plain')}</strong></div>`).join('')}
      </div><p class="hint">Баланс по закрытым сделкам и переводам. Изменения цены открытых позиций не учитываются.</p>
    </details></section>`;
}
function connectBalancePlot(series){
  const slider=$('#balanceCursor');
  if(!slider)return;
  const plot=slider.parentElement,coords=plotData(series);
  function select(index){
    const point=series.points[index-1],[x,y]=coords[index];
    const value=balanceText(point[balanceMode]);
    balanceFocus=index===series.points.length?'':point.date;
    slider.value=index;
    $('#curvePrev').disabled=index<=1;
    $('#curveNext').disabled=index>=series.points.length;
    slider.setAttribute('aria-valuetext',fullDate(point.date)+' · '+value);
    plot.style.setProperty('--x',x+'%');plot.style.setProperty('--y',y+'%');
    $('#balanceValue').textContent=value;
    $('#balanceCaption').innerHTML=balanceCaption(series,point);
    $('#balanceDay').dataset.go='balanceDay:'+point.date;
    $('#balanceDay').innerHTML=pointSummary(point);
  }
  select(series.points.findIndex(p=>p.date===balanceFocus)+1||series.points.length);
  $('#curvePrev').onclick=()=>select(Math.max(1,Number(slider.value)-1));
  $('#curveNext').onclick=()=>select(Math.min(series.points.length,Number(slider.value)+1));
  slider.oninput=()=>select(Number(slider.value));
  function move(e){
    const rect=plot.getBoundingClientRect(),limit=series.points.length;
    const next=Math.max(1,Math.min(limit,Math.round((e.clientX-rect.left)/rect.width*limit)));
    if(next!==Number(slider.value))select(next);
  }
  slider.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();slider.setPointerCapture(e.pointerId);move(e);
  };
  slider.onpointermove=e=>{if(slider.hasPointerCapture(e.pointerId))move(e)};
}
function activityRow(t){
  if(t.type==='trade')return row(t,false);
  const credit=t.type==='deposit';
  return `<button class="entry" data-go="flow:${t.id}"><span class="coin flow-icon ${t.type}">${icon(credit?'plus':'minus',20)}</span>
    <span class="entrycopy"><strong>${credit?'Пополнение':'Вывод'}</strong><small>${t.time}${t.note?' · '+esc(t.note):''}</small></span>
    <b>${cash(Ledger.delta(t))}</b></button>`;
}
function activityCard(series){
  const choices=[['period','За период'],['all','Все'],['flows','Переводы']];
  const list=(activityMode==='all'?PerformanceBook.transactions(db()):activityMode==='flows'?[...db().flows].sort(sort):series.rows.slice()).reverse();
  const content=list.slice(0,activityLimit).map((t,i)=>{
    const date=i&&list[i-1].date===t.date?'':`<button class="activity-date" data-go="balanceDay:${t.date}">${fullDate(t.date)}${icon('next',14)}</button>`;
    return date+activityRow(t);
  }).join('');
  return `<section class="panel activity-card"><div class="sectionhead"><h2>История счёта <span class="tiny-count">${list.length}</span></h2></div>
    ${viewSwitch('activity',choices,activityMode,'История счёта')}
    ${content||`<p class="hint">${activityMode==='flows'?'Здесь будут все пополнения и выводы.':activityMode==='period'?'За выбранный период операций нет.':'Здесь будут сделки, пополнения и выводы.'}</p>`}
    ${list.length>activityLimit?`<button class="light full" data-go="moreActivity">Показать ещё · ${list.length-activityLimit}</button>`:''}</section>`;
}
function balanceDay(day,limit=30){
  const series=PerformanceBook.balanceSeries(db(),day,1);
  const p=series.points[0];
  const rows=[['На начало дня',series.opening],['Пополнения',series.credits],['Выводы',-series.debits],
    ['До комиссий',p.dayPnl+p.dayFees],['Комиссии',-p.dayFees],['Чистый результат',p.dayPnl],['На конец дня',p.balance]];
  modal(fullDate(day),`<div class="daily"><span>Изменение баланса</span><b class="${cls(p.dayPnl+p.dayFlows)}">${cash(p.dayPnl+p.dayFlows,'full')}</b></div>
    ${rows.map(([title,v],i)=>`<div class="pair"><span>${title}</span><b>${i===0||i===6?moneyLabel(v,db().currency):cash(v,'full')}</b></div>`).join('')}
    <button class="light full" data-go="openDate:${day}">${icon('calendar',18)}День в календаре</button>
    <h3>Операции за день · ${p.items.length}</h3>
    ${p.items.slice(0,limit).map(activityRow).join('')||'<p class="hint">Баланс за день не изменился.</p>'}
    ${p.items.length>limit?`<button class="light full" data-go="balanceDay:${day}:${limit+30}">Показать ещё</button>`:''}`);
}
function dayAccount(day){
  const current=db(),opened=current.positions.filter(t=>t.date===day),flows=current.flows.filter(t=>t.date===day);
  if(!flows.length&&!opened.length)return '';
  return `<h3>Счёт</h3>${flows.length?`<button class="entry" data-go="balanceDay:${day}">${icon('wallet')}<span class="entrycopy">Переводы · ${flows.length}</span><b>${cash(flows.reduce((sum,t)=>sum+Ledger.delta(t),0))}</b>${icon('next',16)}</button>`:''}
    ${opened.map(t=>`<button class="entry" data-go="inspect:${t.id}">${coin(t)}<span class="entrycopy"><strong>${esc(t.symbol)}</strong><small>Открыта · ${t.time} · ${direction(t)}</small></span>${icon('next',16)}</button>`).join('')}`;
}

function positionLink(id){
  if(!id)return '';
  const exits=db().entries.filter(t=>t.positionId===id);
  if(!exits.length)return '';
  return `<button class="exit-bridge" data-go="exitHistory:${id}">${icon('position',19)}
    <span>История выходов · ${exits.length}</span><b>${cash(exits.reduce((sum,t)=>sum+net(t),0))}</b>${icon('next',15)}</button>`;
}
function exitHistory(id,limit=30){
  const {open,closed,rows,totals,quantity,avgExit}=PerformanceBook.exits(db(),id);
  if(!rows.length)return;
  const position=open||rows.at(-1);
  const status=open?'Открыта':closed?'Закрыта':'Остатка в журнале нет';
  modal('История выходов',`<div class="detail">${coin(position)}<h2>${esc(position.symbol)}</h2><span class="pos-side ${position.side}">${direction(position)}</span></div>
   <div class="pair"><span>Позиция</span><b>${status}</b></div>
   ${quantity?`<div class="pair"><span>Закрыто, шт.</span><b>${hidden?'••••':quantity}</b></div>
     <div class="pair"><span>Средняя цена выхода</span><b>${hidden?'••••':avgExit+' '+curr()}</b></div>`:''}
   ${open?`<div class="pair"><span>Остаток, шт.</span><b>${hidden?'••••':esc(open.quantity)}</b></div>`:''}
   <div class="pair"><span>Комиссии</span><b>${cash(totals.fees,'plain')}</b></div>
   <div class="daily"><span>Чистый результат</span><b class="${cls(totals.pnl)}">${cash(totals.pnl,'full')}</b></div>
   <p class="hint">Учтены сохранённые выходы за всё время. Средняя цена взвешена по объёму. Изменение записей не пересчитывает остаток.</p>
   ${open?`<button class="light full" data-go="inspect:${id}">Открыть позицию ${icon('next',16)}</button>`:''}
   <h3>Выходы · ${rows.length}</h3>
   <div class="exit-list">${rows.slice(0,limit).map(t=>`<button class="entry" data-go="item:${t.id}">
     <i></i><span class="entrycopy"><strong>${fullDate(t.date)} · ${t.time}</strong><small>${hidden||!t.prices?esc(t.symbol):esc(t.prices.quantity)+' × '+esc(t.prices.exit)} · ${durationFor(t)}</small></span>
     <b class="${cls(net(t))}">${cash(net(t))}</b>${icon('next',14)}</button>`).join('')}</div>
   ${rows.length>limit?`<button class="light full" data-go="exitHistory:${id}:${limit+30}">Показать ещё</button>`:''}`);
}
function durationFor(t){
  return PerformanceBook.durationText(PerformanceBook.minutes(t.opened,PerformanceBook.stamp(t)));
}
function openingFields(t,day){
  const locked=!!t?.positionId||t?.entryFee!==undefined;
  if(locked)return `<p class="calc-hint">Вход · ${fullDate(t.opened.slice(0,10))} в ${t.opened.slice(11)}</p>`;
  const opened=t?.opened;
  return `<div class="opening">
    <label class="checkbox"><input type="checkbox" name="trackOpen" ${opened?'checked':''}>Время входа <small>Необязательно</small></label>
    <fieldset id="openFields" ${opened?'':'hidden disabled'}>
      <div class="two">${input('Дата входа','entryDate',opened?.slice(0,10)||day,'type="date" min="1900-01-01" max="2199-12-31" required')}
      ${input('Время входа','entryTime',opened?.slice(11)||'','type="time" required')}</div>
      <div class="time-presets">${[[5,'5 мин'],[15,'15 мин'],[60,'1 ч'],[240,'4 ч'],[1440,'1 дн.']].map(([n,label])=>`<button type="button" data-held="${n}">${label}</button>`).join('')}</div>
      <p id="openHelp" class="calc-hint"></p>
    </fieldset></div>`;
}
function setupOpening(f){
  if(!f.elements.trackOpen)return;
  const fields=f.elements;
  for(const b of f.querySelectorAll('[data-held]')){
    b.onclick=()=>{
      const start=PerformanceBook.earlier(fields.date.value,fields.time.value,Number(b.dataset.held));
      if(!start)return showError('Сначала укажите дату и время выхода.');
      fields.entryDate.value=start.slice(0,10);fields.entryTime.value=start.slice(11);
      markEdited();$('#error').textContent='';previewOpening(f);
    };
  }
}
function previewOpening(f){
  const fields=f.elements;
  if(!fields.trackOpen)return;
  const active=fields.trackOpen.checked;
  $('#openFields').hidden=$('#openFields').disabled=!active;
  if(!active)return;
  const start=fields.entryDate.value+'T'+fields.entryTime.value;
  const end=fields.date.value+'T'+fields.time.value;
  const mins=PerformanceBook.minutes(start,end);
  $('#openHelp').textContent=mins===null?'Укажите время входа или выберите длительность.':'В сделке · '+PerformanceBook.durationText(mins);
  for(const b of f.querySelectorAll('[data-held]'))b.setAttribute('aria-pressed',String(mins===Number(b.dataset.held)));
}
function timeAnalysis(trades){
  const tabs=viewSwitch('timeMode',[['clock','Часы закрытия'],['duration','Время в сделке']],timeMode,'Группировка времени');
  if(timeMode==='clock')return `<div class="time-choice">${tabs}</div>`+timeHeatmap(trades)+comparePerformance(trades,'week');
  if(!trades.length)return `<div class="time-choice">${tabs}</div><section class="panel duration-report">${empty('За период сделок нет','Выберите другой период или добавьте сделку.')}</section>`;
  const result=PerformanceBook.durations(trades);
  return `<div class="time-choice">${tabs}</div>
    <section class="panel duration-report">
      <div class="duration-lead"><i>${icon('clock',26)}</i><span><small>Медиана времени в сделке</small>
        <strong>${result.n?PerformanceBook.durationText(result.median):'Нет данных'}</strong></span></div>
      <div class="duration-ratio"><span>Указан вход</span><b>${result.n} из ${trades.length}</b></div>
      <span class="bar"><i style="width:${100*result.n/trades.length}%"></i></span>
      <p class="hint">Время считается по местным дате и часам. Для каждой части позиции учитывается свой выход.</p>
      <h3>Длительность</h3>
      ${result.rows.map(r=>`<button class="analysis-row" data-go="durationTrades:${r.key}">
        <strong>${r.label}</strong><b class="${cls(r.pnl)}">${cash(r.pnl)}</b>
        <span class="bar"><i style="width:${100*r.n/trades.length}%"></i></span>
        <small>${tradeCount(r.n)} · Винрейт ${ru(r.rate,1)}%</small>${icon('next',15)}</button>`).join('')}
      <p class="calc-hint">Суммы после комиссий. Нажмите на интервал, чтобы открыть сделки.${result.untracked?' Время входа можно добавить при редактировании.':''}</p>
    </section>`;
}
function openDurationTrades(key){
  const band=PerformanceBook.bands.find(b=>b[0]===key);
  if(!band)return;
  page='book';bookScope='period';filter='all';historyLimit=60;query='';
  subset={kind:'duration',value:key,label:band[1]};render(true);
}
