'use strict';
const $=s=>document.querySelector(s);
const {pad,today,monthOf,local,shift,grid,cents,net,sort,stats,validDate}=Model;
const client=connectTradeDay(window);
const prefs=client.prefs();
let wallet=Ledger.fresh(),own=Ledger.current(wallet),demo=Model.sample(),blocked=false,raw='';
demo.db=Ledger.demoAccount(demo);
let lightTheme=prefs.light===true;
function applyTheme(){
  document.documentElement.classList.toggle('daylight',lightTheme);
  document.querySelector('meta[name="theme-color"]').content=lightTheme?'#f2f5f8':'#0b0d10';
}
applyTheme();
let yearly=prefs.yearly===true,subset=null;
function useWallet(next){
  if(undoState)hideToast();
  wallet=next;own=Ledger.current(wallet);
}
deskOpen=prefs.desk===true;
scheduleOpen=!deskOpen&&prefs.schedule===true;
if(['money','win','review','balance'].includes(prefs.metric))calendarMetric=prefs.metric;
let compactSummary=typeof prefs.compact==='boolean'?prefs.compact:null;
const isCompact=()=>compactSummary??(scheduleOpen||window.matchMedia('(max-width:540px) and (max-height:730px)').matches);
let example=false,hidden=!!prefs.hide,loaded=false,busy=false,dirty=false,
    page='calendar',month=monthOf(today()),selected='',query='',filter='all',toastTimer,chosenYear,draft,imported;
let currentMonth=monthOf(today()),weekly=!yearly&&prefs.weekly===true;
const sheet=$('#sheet'), db=()=>example?demo.db:own;
const views=[['calendar','Календарь'],['book','Журнал'],['chart','Аналитика'],['wallet','Счёт']];
function focusDate(){
  if(selected&&monthOf(selected)===month)return selected;
  if(example&&month===demo.month)return demo.month+'-'+pad(grid(demo.month).len);
  return month===monthOf(today())?today():month+'-01';
}
function interval(){
  if(yearly)return [month.slice(0,4)+'-01-01',month.slice(0,4)+'-12-31'];
  if(!weekly)return [month+'-01',month+'-'+pad(grid(month).len)];
  const dates=Model.week(focusDate());
  return [dates[0],dates[6]];
}
function entries(){
  const [start,end]=interval();
  return db().entries.filter(t=>t.date>=start&&t.date<=end).sort(sort);
}
function jump(n){
  if(!weekly)return switchMonth(shift(month,yearly?12*n:n));
  const day=Model.addDays(focusDate(),7*n);
  if(validDate(day)){selected=day;month=monthOf(day);render()}
}
const item=id=>db().entries.find(t=>t.id===id);
let undoState=null;
function hideToast(){
  clearTimeout(toastTimer);
  undoState=null;
  const el=$('#toast');
  el.classList.remove('visible');
  el.querySelector('button')?.remove();
}
function toast(message,before=null){
  hideToast();
  const el=$('#toast');
  el.textContent=message;
  if(before){
    undoState={before,after:wallet};
    el.insertAdjacentHTML('beforeend','<button data-go="undo" type="button">Отменить</button>');
  }
  el.classList.add('visible');
  toastTimer=setTimeout(hideToast,before?10000:3500);
}
async function undoAction(){
  const state=undoState;
  if(!state||example||sheet.open||state.after!==wallet||state.before.id!==wallet.active)return;
  await persist(state.before);
  render();toast('Изменение отменено');
}
function saveView(){
  client.savePrefs({demo:example,hide:hidden,weekly,yearly,light:lightTheme,schedule:scheduleOpen,desk:deskOpen,compact:compactSummary,metric:calendarMetric});
}
function syncControls(){
  client.sync(sheet.open || page!=='calendar',dirty||busy);
}
function requestClose(){
  if(busy)return;
  if(!dirty)return closeSheet();
  if($('#discard')){ $('#discard').remove();return; }
  $('.sheetbody').insertAdjacentHTML('afterbegin',
    '<div id="discard" role="alert">Закрыть без сохранения?<div class="buttons"><button type="button" class="light" data-go="stay">Продолжить</button><button type="button" class="light danger" data-go="discard">Закрыть</button></div></div>');
  sheet.scrollTop=0;$('#discard button').focus({preventScroll:true});
}
function onBack(){
  if(!loaded||busy)return;
  if(sheet.open)return requestClose();
  if(page==='week')return leaveWeek();
  if(page==='book'&&weekReturn)return openWeek(weekCursor);
  if(page!=='calendar'){page='calendar';subset=null;filter='all';query='';render(true)}
}
function markEdited(){dirty=true;$('#discard')?.remove();syncControls()}
sheet.addEventListener('input',e=>{
  if(e.target.closest('#entryform,#prefs,#pasteText,#goalForm,[data-journal]'))markEdited();
});
function persist(record){
  return saveWallet(Ledger.replace(wallet,record));
}
async function saveWallet(next){
  if(busy||!loaded)throw Error('Дождитесь завершения операции.');
  if(blocked)throw Error('Ошибка чтения журнала. Сначала сохраните копию в настройках.');
  const checked=Ledger.validate(next),json=JSON.stringify(checked);
  busy=true;sheet.setAttribute('aria-busy','true');sheet.inert=true;syncControls();
  try{
    await client.write(json,raw);
    useWallet(checked);raw=json;dirty=false;client.haptic('success');
  }finally{
    busy=false;sheet.inert=false;sheet.removeAttribute('aria-busy');syncControls();
  }
}
function setMode(d){
  resetDesk();weekCursor='';weekMode='pnl';weekReturn=false;weekParent='calendar';deskLimit=8;deskEvents='pending';
  activityLimit=15;activityMode='period';timeMode='clock';balanceMode='balance';balanceFocus='';
  hideToast();
  example=d;subset=null;saveView();month=example?demo.month:monthOf(today());selected='';filter='all';query='';page='calendar';closeSheet();render(true);
}
function header(){
  const active=page==='week'?'chart':page;
  const tabs=views.map(([id,label])=>`<button data-go="${id}" class="${active===id?'active':''}" ${active===id?'aria-current="page"':''}>${icon(id)}${label}</button>`);
  $('#mainnav').innerHTML=tabs.join('');
  tabs.splice(2,0,'<button class="quickadd" data-go="quick" aria-label="Новая запись">'+icon('plus',26)+'</button>');
  $('#mobile').innerHTML=tabs.join('');
  $('#toptools').innerHTML=`<button class="mode" data-go="mode">${icon(example?'demo':'wallet',17)}<span class="username">${esc(db().name)}</span>${icon('down',15)}</button>${action('theme',lightTheme?'moon':'sun',lightTheme?'Тёмная тема':'Светлая тема','iconbtn theme-toggle',20)}${action('settings','gear','Настройки','iconbtn settings',21)}`;
}
function periodLabel(){
  if(yearly)return month.slice(0,4)+' год';
  if(!weekly)return monthText(month);
  const [a,b]=interval();
  const same=monthOf(a)===monthOf(b);
  const year=a.slice(0,4)===b.slice(0,4)?b.slice(0,4):a.slice(0,4)+'–'+b.slice(0,4);
  const span=(same?+a.slice(8):dateText(a))+' – '+dateText(b);
  return `<span class="weeklabel">${span}<span>${year}</span></span>`;
}
function monthBar(){
  return `<div class="monthbar"><button data-go="months" class="monthname">${periodLabel()}${icon('down',18)}</button>
  <div class="period" role="group" aria-label="Период"><button data-go="period:month" aria-pressed="${!weekly&&!yearly}">Месяц</button><button data-go="period:week" aria-pressed="${weekly}">Неделя</button><button data-go="period:year" aria-pressed="${yearly}">Год</button>
    </div>
  <div class="pager"><button data-go="today" class="today">Сегодня</button>${action('prev','prev',weekly?'Предыдущая неделя':yearly?'Предыдущий год':'Предыдущий месяц','iconbtn',19)}${action('next','next',weekly?'Следующая неделя':yearly?'Следующий год':'Следующий месяц','iconbtn',19)}</div></div>`;
}
function calendar(list,st){
  const dates=weekly?Model.week(focusDate()):grid(month).dates;
  const map=new Map();
  for(const t of list){
    if(!map.has(t.date))map.set(t.date,{count:0,event:false});
    const info=map.get(t.date);
    if(t.type==='event')info.event=true;else info.count++;
  }
  const balances=calendarMetric==='balance';
  const activity=balances?PerformanceBook.balanceCalendar(db(),interval()):Reflections.calendar(list);
  const topDay=Math.max(1,...Array.from(balances?activity.values():st.days.values(),v=>Math.abs(balances?v.change:v)));
  const planned=Ledger.sessions(plansInView(),list);
  const accountDates=new Set([...db().flows,...db().positions].map(t=>t.date));
  const cells=dates.map(day=>{
    const session=planned.get(day),cell=activity.get(day);
    const {count=0,event}=map.get(day)||{};
    const v=st.days.get(day)||0,other=!weekly&&monthOf(day)!==month,
      active=selected?selected===day:day===(example?demo.month+'-'+pad(grid(demo.month).len):today());
    const hasActivity=!other&&accountDates.has(day);
    const label=dateText(day,{day:'numeric',month:'long',year:'numeric'})+(cell?', '+tradeCount(count)+', '+metricLabel(cell,v):'')+(hasActivity?', есть записи счёта':'')+(event?', есть событие':'')+(session?', есть план дня':'');
    return `<button class="day ${other?'outside':metricColor(cell,v)} ${active?'selected':''}" style="--intensity:${metricIntensity(cell,v,topDay)}%" data-go="${balances&&cell?'balanceDay':'day'}:${day}" aria-label="${label}" ${day===today()?'aria-current="date"':''}>
      <span class="number">${+day.slice(-2)}</span>${session?`<i class="plan-dot ${session.reached?'limit':''}"></i>`:''}${event?'<i class="eventdot"></i>':''}
      ${cell?`${calendarDisplay(cell,cash(v,'cell'),cash(v,'tiny'))}<span class="count">${count?tradeCount(count):'Перевод'}</span>`:
        hasActivity?`<span class="day-wallet">${icon('wallet',14)}</span>`:''}</button>`;
  }).join('');
  return `<section class="panel calendar ${weekly?'weekly':''}">${monthBar()}
    <div class="week">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span>'+d+'</span>').join('')}</div>
    <div class="grid ${dates.length===42?'six-weeks':''}" style="--rows:${dates.length/7}">${cells}</div>
    ${metricBar(planned.size)}
    ${weekly?weeklyAgenda(dates,list,st,balances?activity:null):''}</section>`;
}
function weeklyAgenda(dates,list,st,balances){
  const peak=Math.max(1,...Array.from(st.days.values(),v=>Math.abs(v)));
  return `<div class="agenda"><div class="sectionhead"><h2>По дням</h2>${weekJumpButton()}</div>${dates.map(day=>{
    const rows=list.filter(t=>t.date===day);
    const trades=rows.filter(t=>t.type==='trade');
    const events=rows.filter(t=>t.type==='event');
    const v=st.days.get(day)||0;
    const account=balances?.get(day);
    if(account)return `<button class="agenda-day" data-go="balanceDay:${day}"><span class="when">${cap(dateText(day,{weekday:'short',day:'numeric',month:'short'}))}</span>
      <span class="agenda-info">За день · ${cash(account.change)}</span><b class="${cls(account.change)}">${cash(account.balance,'plain')}</b></button>`;
    const title=events.length?esc(events.map(e=>e.title).join(' · ')):trades.length?tradeCount(trades.length):'Нет записей';
    return `<button class="agenda-day" data-go="day:${day}" ${!validDate(day)?'disabled':''}>
      <span class="when">${cap(dateText(day,{weekday:'short',day:'numeric',month:'short'}))}</span>
      <span class="agenda-info"><small>${events.length?'<i class="eventdot"></i>':''}${title}</small>
      ${trades.length&&!hidden?`<span class="bar"><i class="${cls(v)}" style="width:${100*Math.abs(v)/peak}%"></i></span>`:''}</span>
      <b class="${cls(v)}">${trades.length?cash(v):icon(events.length?'next':'plus',18)}</b></button>`;
  }).join('')}</div>`;
}
function goalProgress(pnl){
  if(weekly||yearly||hidden)return '';
  const goal=db().goal||0;
  const percent=goal?Math.min(100,Math.max(0,100*pnl/goal)):0;
  const inside=`<span class="goal-label">${icon('target',16)}Цель месяца</span><b>${goal?(pnl>=goal?'Достигнута':ru(Math.floor(percent))+'%')+' · '+cash(goal,'plain'):'Задать'}</b>
    ${goal?`<span class="bar"><i style="width:${percent}%"></i></span>`:''}`;
  return example?`<div class="goal">${inside}</div>`:`<button class="goal" data-go="goal">${inside}</button>`;
}
function editGoal(){
  if(example)return;
  modal('Цель на месяц',`<form id="goalForm">
    ${input('Чистая прибыль, '+curr(),'goal',own.goal?own.goal/100:'','inputmode="decimal" maxlength="14" placeholder="0,00"')}
    <p class="hint">Каждый месяц прогресс начинается с нуля. Сумма цели общая для всех месяцев. Чтобы убрать её, очистите поле.</p>
    <button class="primary full" type="submit">Сохранить цель</button></form>`);
  $('#goalForm').onsubmit=async e=>{
    e.preventDefault();
    const goal=cents(e.target.elements.goal.value||'0');
    if(!Number.isFinite(goal))return showError('Введите сумму с точностью до сотых.');
    try{await persist({...own,goal});closeSheet();render();toast(goal?'Цель сохранена':'Цель убрана')}catch(error){showError(error.message)}
  };
}
function summary(trades,st){
  const [start,end]=interval();
  const data=db(), base=Ledger.capital(data,start,true).total;
  const flows=data.flows.some(f=>f.date>=start&&f.date<=end);
  const funded=data.capital>0||data.flows.some(f=>f.type==='deposit'&&f.date<start);
  const percent=funded&&!flows&&base>0&&st.n&&!hidden?`<span class="badge ${cls(st.pnl)}" title="Результат относительно баланса на начало периода">${st.pnl?icon(st.pnl>0?'up':'loss',15):''}${ru(100*st.pnl/base,2)}%</span>`:'';
  if(!example&&!data.entries.length&&!data.plans.length&&!data.positions.length&&!data.flows.length&&!blocked)return `<section class="panel summary starter">
    <div class="start-caption"><span class="kicker">Личный журнал · ${esc(data.currency)}</span>
      <h2>Первая запись</h2><p>Добавьте сделку или составьте план на день.</p></div>
    <img src="./avatar.jpg?v=11.0.0" width="104" height="104" alt="">
    <div class="start-choices"><button class="primary" data-go="quick">${icon('plus',18)}Добавить</button>
      <button class="light" data-go="demo">${icon('demo',17)}Посмотреть демо</button></div>
    </section>`;
  const compact=isCompact();
  return `<section class="panel summary ${compact?'is-compact':''}">
    <button class="fold-summary" aria-expanded="${!compact}" aria-label="${compact?'Развернуть сводку':'Свернуть сводку'}" data-go="fold">${icon('down',16)}</button>
    <div class="sumtop"><div class="kicker">Итог за ${weekly?'неделю':yearly?'год':'месяц'} ${action('hide',hidden?'off':'eye',hidden?'Показать суммы':'Скрыть суммы','peek',17)}${st.n?action('report','share','Карточка итогов','report-icon',17):''}</div>
    <div class="value ${Math.abs(st.pnl)>9999999?'longval':''}">${cash(st.pnl,'full')}${percent}</div></div>
    ${st.n?chart(trades,st):`<button class="first-trade" data-go="add">${icon('plus',17)}Сделка</button>`}
    <div class="metrics"><div><small>Сделки</small><b>${st.n}</b></div><div><small>Винрейт</small><b>${st.n?ru(st.rate,1)+'%':'—'}</b></div>
    <div><small>В плюсе / минусе</small><b><span class="gain">${st.won}</span><em>/</em><span class="loss">${st.lost}</span></b></div></div>
    ${goalProgress(st.pnl)}
    ${dayLauncher()}
    </section>`;
}
function empty(title,descr,button='Добавить сделку',go='add'){
  return `<div class="empty">${icon('book',31)}<strong>${title}</strong><p>${descr}</p><button class="light" data-go="${go}">${button}</button></div>`;
}
function latest(trades,list){
  if(!trades.length&&!example&&!db().entries.length&&!db().plans.length&&!db().positions.length&&!db().flows.length)
    return `<section class="panel latest getting-started"><h2>Начало работы</h2>
      <button class="entry" data-go="settings">${icon('wallet')}<span class="entrycopy"><strong>Настроить счёт</strong><small>Название, валюта и стартовый капитал</small></span>${icon('next',17)}</button>
      <button class="entry" data-go="importTrades">${icon('importFile')}<span class="entrycopy"><strong>Перенести сделки</strong><small>Загрузить историю из CSV</small></span>${icon('next',17)}</button></section>`;
  const events=scheduleOpen?[]:list.filter(e=>e.type==='event');
  return `<section class="panel latest"><div class="sectionhead"><h2>${!trades.length&&events.length?'События':'Последние сделки'}</h2><button class="link" data-go="book">Все ${icon('next',16)}</button></div>
    <div class="items">${trades.length?trades.slice(-4).reverse().map(e=>row(e)).join(''):events.length?events.slice(0,3).map(e=>row(e)).join(''):empty('Сделок пока нет','Выберите дату в календаре или добавьте первую сделку.')}</div></section>`;
}
function journal(){
  const rules=currentRules();
  const on=k=>quickGroups[k]?!!rules[quickGroups[k]]?.includes(k):(subset?'trade':filter)===k;
  const filters=[['all','Все'],['trade','Сделки'],['event','События'],['plan','Планы'],['win','Прибыль'],['loss','Убыток'],['long','Лонг'],['short','Шорт']];
  return `<section class="panel journal">${weekReturn?`<button class="wk-return link" data-go="openWeek:${weekCursor}">${icon('prev',16)}Моя неделя · ${weekRange(weekStart())}</button>`:''}${bookBar()}<div class="filters"><div class="review-search"><label class="search">${icon('search',18)}<input id="search" maxlength="500" autocomplete="off" placeholder="Поиск" type="search" aria-label="Поиск по записям" value="${esc(query)}"></label>
  <button class="iconbtn star-toggle" aria-label="Избранные сделки" aria-pressed="${!!rules.favorite}" data-go="favorites">${icon('star',19)}</button>
  <button class="iconbtn match-filter" data-go="setFilters" aria-label="Фильтры сделок" aria-pressed="${!!subset}">${icon('sliders',19)}Фильтры</button></div>
  <div class="chips">${filters.map(([k,l])=>`<button data-go="filter:${k}" class="${on(k)?'on':''}" aria-pressed="${on(k)}">${l}</button>`).join('')}</div></div>
  <div id="setTitle"></div>${ruleChips()}
  <div id="records"></div></section>`;
}
function analysis(trades,st){
  const nav=`<section class="panel analytics">${monthBar()}${analysisTabs()}`;
  if(analysisPage==='reviews')return nav+'</section>'+reviewStats(trades);
  if(analysisPage==='time')return nav+'</section>'+timeAnalysis(trades);
  if(analysisPage==='plan')return nav+'</section>'+(disciplineReport(trades)||
    `<section class="panel discipline">${empty('Планов пока нет','Запишите задачи и лимиты на день, чтобы отслеживать выполнение.',example?'Мой календарь':'Создать план',example?'mine':'editPlan:'+focusDate())}</section>`);
  if(analysisPage==='strategy')return nav+'</section>'+breakdown(trades,st)+comparePerformance(trades,'strategies')+instrumentsPanel(trades);
  const ordered=[...st.days].sort((a,b)=>b[1]-a[1]),best=ordered[0],worst=ordered.at(-1);
  const pairs=[['Сделки',st.n],['Винрейт',st.n?ru(st.rate,1)+'%':'—'],['Прибыльные дни',[...st.days.values()].filter(x=>x>0).length+' / '+st.days.size],['Комиссии',cash(st.fees,'plain')],['Средняя сделка',st.n?cash(Math.round(st.pnl/st.n)):'—'],['Макс. просадка',cash(st.drawdown,'plain')]];
  return `${nav}<div class="analysisBody">
    <div><div class="kicker">Накопленный результат ${action('hide',hidden?'off':'eye','Скрыть или показать суммы','peek',17)}</div><div class="value">${cash(st.pnl,'full')}</div>
    ${chart(trades,st,true)}<small>По порядку закрытия сделок, после комиссий</small></div>
    <div class="stats">${pairs.map(([label,val])=>`<div><small>${label}</small><strong>${val}</strong></div>`).join('')}</div></div></section>
    <button class="analysis-sets" data-go="sets">${icon('bookmark',20)}<span>Подборки сделок<small>Фильтры и сравнение результатов</small></span>${icon('next',16)}</button>
    ${periodComparison()}
    <section class="panel result-table"><h2>Итоги ${weekly?'недели':yearly?'года':'месяца'}</h2>${[['Прибыльные сделки',st.gains],['Убыточные сделки',-st.losses],['Чистый результат',st.pnl]].map(([l,v])=>`<div class="pair"><span>${l}</span><b class="${cls(v)}">${cash(v)}</b></div>`).join('')}
    ${best?`<button class="pair" data-go="day:${best[0]}"><span>Лучший день · ${dateText(best[0])}</span><b class="${cls(best[1])}">${cash(best[1])}</b></button>`:''}
    ${worst&&worst!==best?`<button class="pair" data-go="day:${worst[0]}"><span>Худший день · ${dateText(worst[0])}</span><b class="${cls(worst[1])}">${cash(worst[1])}</b></button>`:''}
    <p class="hint">Винрейт — доля прибыльных сделок среди всех закрытых. Просадка считается от предыдущего максимума внутри выбранного периода.</p></section>`;
}
function instrumentsPanel(trades){
  const groups=new Map();
  for(const t of trades){
    if(!groups.has(t.symbol))groups.set(t.symbol,[]);
    groups.get(t.symbol).push(t);
  }
  const instruments=[...groups].map(([key,items])=>[key,stats(items)]).sort((a,b)=>b[1].pnl-a[1].pnl);
  return `<section class="panel instruments"><h2>По инструментам</h2>${instruments.map(([symbol,s])=>`<button class="entry" data-go="find:${esc(encodeURIComponent(symbol))}">${coin({symbol})}<span class="entrycopy"><strong>${esc(symbol)}</strong><small>${tradeCount(s.n)} · Винрейт ${ru(s.rate,1)}%</small></span><b class="${cls(s.pnl)}">${cash(s.pnl)}</b></button>`).join('')||empty('Нет сделок','Статистика появится после первой записи.')}</section>`;
}
function breakdown(trades,st){
  if(!st.n)return '';
  const bars=[['long','Лонг'],['short','Шорт']].map(([side,label])=>{
    const group=stats(trades.filter(t=>t.side===side));
    const wins=group.rate,losses=group.n?100*group.lost/group.n:0;
    return `<div class="side-row"><span><strong>${label}</strong><b class="${cls(group.pnl)}">${group.n?cash(group.pnl):'—'}</b></span>
      <span class="bar"><i class="gain" style="width:${wins}%"></i><i class="loss" style="width:${losses}%"></i></span>
      <small>${tradeCount(group.n)}${group.n?' · Винрейт '+ru(wins,1)+'%':''}</small></div>`;
  }).join('');
  const avgWin=st.won?cash(Math.round(st.gains/st.won)):'—';
  const avgLoss=st.lost?cash(-Math.round(st.losses/st.lost)):'—';
  return `<section class="panel breakdown"><h2>Лонг и шорт</h2><div class="sides">${bars}</div>
    <div class="averages"><span><small>Средняя прибыль</small><b class="gain">${avgWin}</b></span>
    <span><small>Средний убыток</small><b class="loss">${avgLoss}</b></span>
    <span><small>Профит-фактор</small><b>${st.losses?ru(st.gains/st.losses,2):'—'}</b></span></div></section>`;
}
function render(top=false){
  if(!loaded)return;
  if(page!=='book')resetJournalView();
  header();syncControls();
  const list=page==='week'?[]:entries(),trades=list.filter(t=>t.type==='trade'),st=stats(trades);
  const series=page==='wallet'?getBalanceSeries():null;
  const title={calendar:'Календарь трейдера',book:'Журнал',chart:'Аналитика',wallet:'Мой счёт'}[page];
  const tool=page==='chart'?`<div class="wk-analytics-tools">${weekJumpButton()}${st.n?action('report','share','Карточка итогов','report-icon',18):''}</div>`:
    page==='book'?`<div class="set-actions">${setsButton()}<button class="set-import" data-go="importTrades" aria-label="Импорт CSV">${icon('importFile',18)}<span>Импорт CSV</span></button></div>`:'';
  const heading=page==='week'?weekHeader():`<div class="heading ${page}"><h1>${title}</h1>${page==='calendar'?calendarViews():tool}<button class="primary add" data-go="${page==='wallet'?'position':'quick'}">${icon('plus',21)}${page==='wallet'?'Записать позицию':'Новая запись'}</button></div>`;
  $('#app').innerHTML=`${heading}
    ${blocked?'<p class="error">Не удалось прочитать журнал. Откройте настройки, чтобы сохранить исходный файл.</p>':''}
    ${page==='week'?weekView():onDesk()?deskView():page==='calendar'?`<div class="overview ${scheduleOpen?'planning':''}">${scheduleOpen?scheduleView(list):yearly?yearCalendar(list):calendar(list,st)}${summary(trades,st)}${latest(trades,list)}</div>${extras(list)}`:page==='book'?journal():page==='wallet'?portfolioPage(series):analysis(trades,st)}`;
  refreshDeskClock();
  if(series)connectBalancePlot(series);
  else connectChart(trades,st);
  $('#app').classList.toggle('is-wallet',page==='wallet');
  if($('#search')){
    refreshRecords();
    $('#search').oninput=e=>{query=e.target.value;historyLimit=60;splitLimit=8;refreshRecords()};
  }
  if(top)window.scrollTo(0,0);
}
function modal(title,body,back='close'){
  sheet.innerHTML=`<div class="sheethead"><h2 id="dlgtitle">${esc(title)}</h2>${action(back,'close','Закрыть')}</div><div class="sheetbody">${body}<div id="error" role="alert"></div></div>`;
  if(!sheet.open){sheet.showModal();document.body.classList.add('modal')}
  dirty=false;syncControls();sheet.scrollTop=0;
  sheet.querySelector('button')?.focus({preventScroll:true});
}
function closeSheet(){
  if(busy)return;
  if(sheet.open){sheet.close();client.keyboard()}
  sheet.innerHTML='';document.body.classList.remove('modal');draft=null;dirty=false;syncControls();
}
sheet.oncancel=e=>{e.preventDefault();requestClose()};
sheet.addEventListener('click',e=>{
  if(e.target!==sheet)return;
  const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)requestClose();
});
function showError(message){
  client.haptic('error');
  if(!sheet.open)return toast(message);
  $('#error').textContent=message;$('#error').scrollIntoView({block:'nearest'});
}
function pickMonth(year=+month.slice(0,4)){
  chosenYear=year;
  const months=Array.from({length:12},(_,i)=>year+'-'+pad(i+1));
  const marked=new Set([...db().entries,...db().plans].map(t=>monthOf(t.date)));
  modal('Перейти к месяцу',`<div class="yearbar">${action('yearprev','prev','Предыдущий год')}<strong>${year}</strong>${action('yearnext','next','Следующий год')}</div>
    <div class="monthgrid">${months.map(m=>`<button data-go="pick:${m}" class="${month===m?'on':''}">${monthText(m).split(' ')[0]}${marked.has(m)?'<i></i>':''}</button>`).join('')}</div>`);
}
function daySheet(day){
  if(!validDate(day))return;
  month=monthOf(day);selected=day;render();
  const accountDay=dayAccount(day);
  const list=entries().filter(t=>t.date===day),trades=list.filter(t=>t.type==='trade'),events=list.filter(t=>t.type==='event'),st=stats(trades);
  modal(cap(dateText(day,{weekday:'short',day:'numeric',month:'long'})),`
    <div class="day-step">${action('day:'+Model.addDays(day,-1),'prev','Предыдущий день')}
      <b>${day.split('-').reverse().join('.')}</b>${action('day:'+Model.addDays(day,1),'next','Следующий день')}</div>
    ${trades.length?`<div class="daily daily-report"><span>${tradeCount(st.n)}</span><b class="${cls(st.pnl)}">${cash(st.pnl,'full')}</b>${action('report:'+day,'share','Итоги дня','report-icon',18)}</div>`:''}
    ${dayReviewButton(trades,day)}
    ${dayPlanPanel(day)}
    ${!onDesk()?`<button class="link open-desk" data-go="desk:${day}">${icon('sun',16)}Открыть «Мой день»${icon('next',15)}</button>`:''}
    ${events.length?`<h3>События</h3>${events.map(t=>row(t,false)).join('')}`:''}
    ${trades.length?`<h3>Сделки</h3>${trades.map(t=>row(t,false)).join('')}`:''}
    ${accountDay}
    ${list.length||accountDay||planOf(day)?'':'<p class="hint">На этот день пока нет записей.</p>'}
    <div class="buttons"><button class="light" data-go="event:${day}">${icon('calendar',18)}Событие</button>${day<=today()?`<button class="primary" data-go="add:${day}">${icon('plus',19)}Сделка</button>`:''}</div>`);
}
function detail(id){
  const t=item(id);if(!t)return;
  const is=t.type==='trade';
  modal(is?'Сделка':'Событие',`<div class="detail">${coin(t)}<h2>${esc(is?t.symbol:t.title)}</h2>${is?starToggle(t):''}</div>
  <div class="pair"><span>Дата и время</span><b>${t.date.split('-').reverse().join('.')} · ${t.time}</b></div>
  ${is?`<div class="pair"><span>Направление</span><b>${direction(t)}</b></div>
  ${t.strategy?`<div class="pair"><span>Стратегия</span><b>${esc(t.strategy)}</b></div>`:''}
  ${t.opened?`<div class="pair"><span>Дата входа</span><b>${t.opened.slice(0,10).split('-').reverse().join('.')} · ${t.opened.slice(11)}</b></div>
  <div class="pair"><span>В сделке</span><b>${durationFor(t)}</b></div>`:''}
  ${t.prices?`<div class="pair"><span>Вход</span><b>${hidden?'••••':esc(t.prices.entry)}</b></div>
  <div class="pair"><span>Выход</span><b>${hidden?'••••':esc(t.prices.exit)}</b></div>
  <div class="pair"><span>Количество</span><b>${hidden?'••••':esc(t.prices.quantity)}</b></div>`:''}
  <div class="pair"><span>До комиссии</span><b>${cash(t.gross,'full')}</b></div>
  ${t.entryFee!==undefined?`<div class="pair"><span>Комиссия за вход</span><b>${cash(t.entryFee,'plain')}</b></div>
  <div class="pair"><span>Комиссия за выход</span><b>${cash(t.fee-t.entryFee,'plain')}</b></div>`:`<div class="pair"><span>Комиссия</span><b>${cash(t.fee,'plain')}</b></div>`}
  <div class="pair"><span>Чистый результат</span><b class="${cls(net(t))}">${cash(net(t),'full')}</b></div>`:
  eventDetails(t)}
  ${is?positionLink(t.positionId)+reviewSummary(t):''}
  ${t.note?`<p class="note">${esc(t.note)}</p>`:''}
  ${example?'<p class="hint">Пример записи. В личном журнале можно редактировать и удалять записи.</p><button class="primary full" data-go="mine">Открыть мой журнал</button>':
  `${!is?`<button class="light full" data-go="ics:${id}">${icon('calendar')}Сохранить в календарь (.ics)</button>${t.series?`<button class="light full" data-go="series:${id}">${icon('recurrence',18)}Управлять серией</button>`:''}`:''}
  ${is?`<button class="light full" data-go="repeat:${id}">${icon('plus',18)}Ещё сделка по ${esc(t.symbol)}</button>`:''}
  <div class="buttons">${action('delete:'+id,'trash','Удалить запись','light danger')}<button class="primary" data-go="edit:${id}">${icon('edit',18)}Изменить</button></div>`}`);
}
const input=(label,name,value='',attrs='')=>`<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
function segment(name,items,value){
  return `<div class="segment">${items.map(([id,label])=>`<label class="opt-${id}"><input type="radio" name="${name}" value="${id}" ${id===value?'checked':''}><span>${label}</span></label>`).join('')}</div>`;
}
function form(type,day,id,template=null){
  const now=new Date(),t=id?item(id):null;
  if(id&&(example||!t))return;
  const defDate=day||(example||(type==='trade'&&focusDate()>today())?today():focusDate());
  draft={id,type};
  const is=type==='trade',c=Model.currencies[own.currency];
  const decimals='inputmode="decimal" required maxlength="24" placeholder="0,00"';
  const byPrice=!!(t?.prices||template?.prices);
  modal(t?'Изменить запись':'Новая запись',`<form id="entryform" autocomplete="off">
    ${t?'':`<div class="entry-types">${segment('type',[['trade','Сделка'],['event','Событие']],type)}<button type="button" class="position-tab" data-go="newPosition">Позиция</button></div>`}
    ${example?'<p class="notice">Запись попадёт в ваш журнал. Демо-сделки останутся отдельно.</p>':''}
    <div class="two">${input('Дата','date',t?.date||defDate,'type="date" min="1900-01-01" max="2199-12-31" required')}${input('Время','time',t?.time||pad(now.getHours())+':'+pad(now.getMinutes()),'type="time" required')}</div>
    <fieldset id="tradefields" ${!is?'hidden disabled':''}>
      ${input('Инструмент','symbol',t?.symbol||template?.symbol,'maxlength="24" placeholder="BTC/USDT, AAPL, EUR/USD…" autocapitalize="characters" required')}
      <div class="chips presets">${Model.recentSymbols(own.entries).map(v=>`<button data-go="preset" type="button">${esc(v)}</button>`).join('')}</div>
      <div class="field">Направление${segment('side',[['long','Лонг'],['short','Шорт']],t?.side||template?.side||'long')}</div>
      <div class="field">Результат до комиссии${segment('method',[['amount','По сумме'],['prices','По ценам']],byPrice?'prices':'amount')}</div>
      <fieldset id="manual">${segment('outcome',[['win','Прибыль'],['loss','Убыток']],t?.gross<0?'loss':'win')}</fieldset>
      <fieldset id="quoted">
        <div class="two">${input('Вход, '+c,'entry',t?.prices?.entry,decimals)}${input('Выход, '+c,'exit',t?.prices?.exit,decimals)}</div>
        <p class="calc-hint">Укажите количество единиц актива. Цены должны быть в валюте журнала.</p>
      </fieldset>
      <div class="two">
        <fieldset id="amountField">${input('Сумма, '+c,'gross',t?.gross!=null?Math.abs(t.gross)/100:'','inputmode="decimal" required maxlength="14" placeholder="0,00"')}</fieldset>
        <fieldset id="quantityField">${input('Количество','quantity',t?.prices?.quantity,decimals)}</fieldset>
        ${input('Комиссия, '+c,'fee',t?.fee?t.fee/100:'','inputmode="decimal" maxlength="14" placeholder="0,00"')}</div>
      <div class="total"><span>Чистый результат</span><b id="preview"></b></div>
      ${t?.opened?'<p class="calc-hint">Редактируется только эта сделка. Объём открытой позиции останется прежним. Если изменить комиссию, сохранится только общая сумма.</p>':''}
      ${openingFields(t,t?.date||defDate)}
      ${strategyFields(t?.strategy||template?.strategy)}
    </fieldset>
    <fieldset id="eventfields" ${is?'hidden disabled':''}>
      ${input('Название события','title',t?.title,'required maxlength="100" placeholder="Например, отчёт компании"')}
      <label class="checkbox"><input type="checkbox" name="important" ${t?.important?'checked':''}>Важное событие</label>
      ${eventOptions(t)}
    </fieldset>
    <label>Заметка<textarea name="note" rows="2" maxlength="2000" placeholder="Необязательно">${esc(t?.note)}</textarea></label>
    <button type="submit" class="primary full" id="save"></button>
  </form>`);
  const f=$('#entryform');
  setupOpening(f);
  function preview(){
    const fields=f.elements;$('#error').textContent='';
    draft.type=t?t.type:fields.namedItem('type').value;
    const trade=draft.type==='trade';
    $('#tradefields').hidden=$('#tradefields').disabled=!trade;
    $('#eventfields').hidden=$('#eventfields').disabled=trade;
    $('#save').textContent=t?'Сохранить изменения':trade?'Сохранить сделку':'Сохранить событие';
    updateRepeat(f,trade);
    if(trade)previewOpening(f);
    const trackTime=trade&&(t?.positionId||t?.entryFee!==undefined||fields.trackOpen?.checked);
    fields.date.parentElement.firstChild.textContent=trackTime?'Дата выхода':'Дата';
    fields.time.parentElement.firstChild.textContent=trackTime?'Время выхода':'Время';
    const priced=fields.method.value==='prices';
    for(const id of ['manual','amountField','quoted','quantityField']){
      const group=$('#'+id);
      group.hidden=group.disabled=priced===(id==='manual'||id==='amountField');
    }
    const gross=priced?Model.priceResult(fields.side.value,fields.entry.value,fields.exit.value,fields.quantity.value):
      cents(fields.gross.value||'0')*(fields.outcome.value==='loss'?-1:1);
    const v=gross-cents(fields.fee.value||'0');
    $('#preview').className=cls(v);
    $('#preview').textContent=Number.isFinite(v)?sign(v)+c+ru(v/100,2):'—';
  }
  f.oninput=preview;preview();
  f.onsubmit=async e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(f));
    if(!validDate(data.date))return showError('Проверьте дату.');
    const record={id:id||globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2),type:draft.type,date:data.date,time:data.time,note:data.note.trim()};
    if(draft.type==='trade'){
      if(data.date>today()&&t?.date!==data.date)return showError('Дата закрытия не может быть в будущем. Для планов выберите «Событие».');
      const priced=data.method==='prices',fee=cents(data.fee||'0');
      const gross=priced?Model.priceResult(data.side,data.entry,data.exit,data.quantity):
        cents(data.gross)*(data.outcome==='loss'?-1:1);
      if(priced){
        if(!Number.isFinite(gross))return showError('Введите положительные цены и количество с точностью до 8 знаков после запятой. Результат должен быть меньше миллиарда.');
        record.prices={entry:data.entry.trim(),exit:data.exit.trim(),quantity:data.quantity.trim()};
      }
      if(!data.symbol.trim())return showError('Введите инструмент.');
      if(t)Object.assign(record,Reflections.clean(t));
      if(data.strategy?.trim())record.strategy=data.strategy.trim();
      if(t?.positionId||t?.entryFee!==undefined||data.trackOpen){
        const start=(t?.positionId||t?.entryFee!==undefined)?t.opened:data.entryDate+'T'+data.entryTime;
        if(!validDate(start.slice(0,10))||PerformanceBook.minutes(start,PerformanceBook.stamp(record))===null)
          return showError('Укажите вход не позднее даты и времени закрытия.');
        record.opened=start;
        if(t?.positionId)record.positionId=t.positionId;
        if(t?.entryFee!==undefined&&fee===t.fee)record.entryFee=t.entryFee;
      }
      if(!Number.isFinite(gross+fee))return showError('Введите сумму и комиссию без знака, до 9 цифр и двух знаков после запятой.');
      Object.assign(record,{symbol:data.symbol.trim().toUpperCase().slice(0,24),side:data.side,gross,fee});
    }else{
      if(!data.title.trim())return showError('Введите название события.');
      Object.assign(record,{title:data.title.trim(),important:!!data.important});
      if(t?.series)record.series=t.series;
      if(t?.completed)record.completed=true;
      if(Number(data.alarm))record.alarm=Number(data.alarm);
    }
    try{
      const before=own;
      const batch=!id&&record.type==='event'&&data.recurrence!=='once';
      const added=batch?Planner.batch(own.entries,record,data.recurrence,Number(data.instances),Ledger.uniqueId):[record];
      if(batch&&own.entries.length+own.plans.length+own.flows.length+own.positions.length+added.length>25000)
        return showError('Недостаточно места для этой серии. Уменьшите число событий.');
      await persist({...own,entries:id?own.entries.map(x=>x.id===id?record:x):[...own.entries,...added]});
      const stayInJournal=record.type==='trade'&&(subset||query||bookScope!=='period'||journalMode==='stats'||filter==='trade');
      if(page==='book'&&!example&&(id||stayInJournal)){
        closeSheet();render();
        const status=record.type==='trade'?sessionFor(record.date):null;
        if(status?.reached)return toast('Сохранено · '+sessionLabel(status));
        const visible=filteredHistory().rows.some(t=>t.id===record.id);
        if(!visible)return toast('Сохранено · запись не подходит под фильтры');
        return toast(id?'Изменения сохранены':'Сделка добавлена');
      }
      if(record.type==='event')scheduleFilter='all';
      if(batch){deskOpen=false;scheduleOpen=true;scheduleLimit=50;page='calendar'}
      if(record.type==='trade'&&page!=='book')scheduleOpen=false;
      bookScope='period';historyLimit=60;
      example=false;subset=null;saveView();if(page==='wallet')page='calendar';
      if(page==='week')weekCursor=added[0].date;
      month=monthOf(added[0].date);selected=added[0].date;query='';filter='all';closeSheet();render(true);
      if(batch)return toast('Добавлено событий · '+added.length,before);
      const status=record.type==='trade'?sessionFor(record.date):null;
      toast(status?.reached?'Сохранено · '+sessionLabel(status):id?'Изменения сохранены':record.type==='trade'?'Сделка добавлена':'Событие добавлено');
    }catch(err){showError(err.message)}
  };
}
function settings(){
  const locked=own.templates?.some(p=>p.maxLoss>0)||own.plans.some(p=>p.maxLoss>0)||own.entries.some(t=>t.type==='trade')||own.flows.length>0||own.positions.length>0;
  modal('Настройки',`<form id="prefs">
    <h3>${client.label?esc(client.label)+' · ':''}Личный счёт</h3>
    ${input('Название счёта','accountName',own.name,'required maxlength="32"')}
    <div class="two">${currencySelect(own.currency,locked)}
    ${input('Стартовый капитал','capital',own.capital?own.capital/100:'','inputmode="decimal" placeholder="0,00" maxlength="14"')}</div>
    <p class="hint">${locked?'Для смены валюты создайте новый счёт. ':''}Доходность в процентах доступна при положительном стартовом балансе и отсутствии пополнений и выводов за период.</p>
    <button type="submit" class="primary full">Сохранить настройки</button></form>
    <h3>Личные данные</h3>
    <p class="hint">Записи хранятся только ${client.device?'в Telegram на этом устройстве':client.launched?'в локальном хранилище этого клиента Telegram':'в этом браузере или установленном веб-приложении'}. Перед очисткой данных, удалением приложения или сменой устройства сохраните копию. В JSON входят все личные счета, подборки и дневники недель. В CSV входят сделки выбранного личного счёта. Оба файла содержат суммы, заметки и разборы. Для выгрузки без заметок и разборов выберите CSV в журнале.</p>
    <div class="actions"><button data-go="backup">${icon('export')}Сохранить все счета (.json)</button>
    <button data-go="restore">${icon('file')}Загрузить копию</button>
    ${client.launched?'<button data-go="paste">Восстановить из текста</button>':''}
    <button data-go="importTrades">${icon('importFile')}Импортировать сделки (.csv)</button>
    <button data-go="csv">${icon('book')}Выгрузить сделки (.csv)</button></div>
    ${client.can('8.0')?`<h3>Telegram</h3><div class="actions"><button data-go="fullscreen">${icon('calendar')}${client.fullscreen()?'Выйти из полноэкранного режима':'На весь экран'}</button></div>`:''}
    ${!client.launched?'<h3>На iPhone</h3><p class="hint">В Safari выберите «Поделиться» → «На экран Домой». Установите приложение перед вводом данных или перенесите их через копию.</p>':''}
    <small>TradeDay · 11.0${client.launched?' · Telegram':''}</small>`);
  $('#prefs').onsubmit=async e=>{
    e.preventDefault();const f=e.target.elements,capital=cents(f.capital.value||'0');
    if(!Number.isFinite(capital))return showError('Укажите положительную сумму с точностью до сотых или оставьте поле пустым.');
    const name=f.accountName.value.trim();
    if(!name||duplicateName(name,own.id))return showError('Выберите другое название счёта.');
    try{
      await persist({...own,name,capital,currency:locked?own.currency:f.currency.value});
      if(example)setMode(false);else{closeSheet();render()}
      toast('Настройки сохранены')
    }catch(err){showError(err.message)}
  };
}
function downloadLocal(name,blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;sheet.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
async function download(name,text,mime){
  const blob=new Blob([text],{type:mime});
  if(navigator.share&&navigator.canShare){
    try{
      const file=new File([blob],name,{type:mime});
      if(navigator.canShare({files:[file]})){await navigator.share({files:[file]});return}
    }catch(e){if(e.name==='AbortError')return}
  }
  if(!client.launched){downloadLocal(name,blob);return}
  modal('Экспорт данных',`<p>${esc(name)}</p><p class="hint">Если Telegram не сохраняет файл, скопируйте текст и сохраните его на устройстве. В нём могут быть личные данные.</p>
    <textarea id="exportText" readonly aria-label="Данные для экспорта"></textarea>
    <div class="buttons"><button class="light" id="copy">Копировать</button><button class="primary" id="download">Скачать</button></div>`);
  $('#exportText').value=text;
  $('#download').onclick=()=>downloadLocal(name,blob);
  $('#copy').onclick=async()=>{
    const field=$('#exportText');
    try{await navigator.clipboard.writeText(text);if($('#copy'))$('#copy').textContent='Скопировано'}
    catch{field.focus();field.select();showError('Выберите «Скопировать» в меню выделенного текста.')}
  };
}
function reviewBackup(text){
  try{
    if(!text||text.length>20*1024*1024)throw Error();
    imported=Ledger.validate(JSON.parse(text));
    const count=imported.accounts.reduce((n,a)=>n+a.entries.length+a.flows.length+a.positions.length+a.plans.length,0);
    const templates=imported.accounts.reduce((n,a)=>n+(a.templates?.length||0),0);
    const notes=imported.accounts.reduce((n,a)=>n+(a.weekNotes?.length||0),0);
    const saved=imported.accounts.reduce((n,a)=>n+(a.selections?.length||0),0);
    modal('Резервная копия',`<p>Счетов в копии — ${imported.accounts.length}. Записей — ${count}.${templates?' Шаблонов — '+templates+'.':''}${notes?' Записей в дневнике недели — '+notes+'.':''}${saved?' Подборок — '+saved+'.':''}</p>
      ${blocked?'':`<button class="primary full" data-go="append">Добавить как новые счета</button>
        <p class="hint">Все текущие счета сохранятся. Если названия совпадают, к копии добавится номер.</p>`}
      <button class="light full" data-go="replaceAll">Заменить все счета…</button>
      <button class="light full" data-go="settings">Отмена</button>`);
  }catch{imported=null;showError('Не удалось открыть файл. Выберите копию TradeDay в формате JSON.')}
}
$('#restore').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
    if(file.size>20*1024*1024)throw Error();
    reviewBackup(await file.text());
  }catch{showError('Не удалось прочитать файл резервной копии.')}
};
function switchMonth(m){
  if(!validDate(m+'-01'))return;
  closeSheet();month=m;selected='';scheduleLimit=50;historyLimit=60;render();
}
document.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-go]');if(!btn)return;
  const [go,id,ix]=btn.dataset.go.split(':');
  if(go==='retry'){window.location.reload();return}
  if(!loaded||busy)return;
  if(['calendar','chart','book','day','add','event','filter','hide','prev','next'].includes(go))client.haptic('select');
  if(views.some(v=>v[0]===go)){weekReturn=false;if(go==='wallet')balanceFocus='';if(go==='book'){resetJournalView();bookScope='period';historyLimit=60}subset=null;page=go;query='';filter='all';render(true);return}
  try{
    switch(go){
      case 'prev':case 'next':scheduleLimit=50;historyLimit=60;jump(go==='prev'?-1:1);break;
      case 'period':scheduleLimit=50;historyLimit=60;weekly=id==='week';yearly=id==='year';saveView();client.haptic('select');render();break;
      case 'goal':editGoal();break;
      case 'report':openReport(id);break;
      case 'previousReport':jump(-1);window.scrollTo(0,0);break;
      case 'importTrades':importTrades();break;
      case 'today':if(example)setMode(false);switchMonth(monthOf(today()));selected=today();render();break;
      case 'months':pickMonth();break;
      case 'pick':case 'drill':if(yearly){yearly=false;saveView()}switchMonth(id);window.scrollTo(0,0);break;
      case 'account':await chooseAccount(id);break;
      case 'newaccount':accountEditor();break;
      case 'fund':flowForm(id);break;
      case 'flow':flowForm(null,id);break;
      case 'removeFlow':askRemoval(id,'flows');break;
      case 'removePosition':askRemoval(id,'positions');break;
      case 'dropFlow':await removeRecord(id,'flows');break;
      case 'dropPosition':await removeRecord(id,'positions');break;
      case 'position':positionForm(null,id);break;
      case 'theme':lightTheme=!lightTheme;applyTheme();client.theme(lightTheme);saveView();render();break;
      case 'quick':quickActions();break;
      case 'undo':await undoAction();break;
      case 'editPlan':case 'reviewDay':editPlan(id,go==='reviewDay');break;
      case 'toggleTask':await toggleTask(id,ix);break;
      case 'plans':bookScope='period';historyLimit=60;page='book';filter='plan';subset=null;query='';render(true);break;
      case 'removePlan':
        if(!example&&planOf(id))modal('Удалить план?',`<p>План, задачи и выводы за ${dateText(id)} будут удалены. Сделки и события останутся.</p>
          <div class="buttons"><button class="light" data-go="day:${id}">Отмена</button><button class="light danger" data-go="dropPlan:${id}">Удалить</button></div>`);
        break;
      case 'dropPlan':await deletePlan(id);break;
      case 'newPosition':{
        if(dirty){
          if(!$('#replaceDraft')){
            $('.sheetbody').insertAdjacentHTML('afterbegin','<div class="notice" id="replaceDraft">Открыть позицию и сбросить черновик?<div class="buttons"><button class="light" data-go="keepDraft">Остаться</button><button class="light" data-go="position">Открыть</button></div></div>');sheet.scrollTop=0;
          }
        }else positionForm(null,$('#entryform').elements.date.value);
        break;
      }
      case 'keepDraft':$('#replaceDraft')?.remove();break;
      case 'inspect':positionDetail(id);break;
      case 'editPosition':positionForm(id);break;
      case 'events':bookScope='period';historyLimit=60;page='book';subset=null;filter='event';query='';render(true);break;
      case 'strategy':case 'weekday':openGroup(go,decodeURIComponent(id));break;
      case 'subsetOff':subset=null;render();break;
      case 'yearprev':case 'yearnext':pickMonth(Math.min(2199,Math.max(1900,chosenYear+(go==='yearprev'?-1:1))));break;
      case 'mode':mode();break;
      case 'demo':case 'mine':setMode(go==='demo');break;
      case 'hide':hideToast();balanceFocus='';hidden=!hidden;saveView();render();break;
      case 'day':daySheet(id);break;
      case 'item':detail(id);break;
      case 'close':requestClose();break;
      case 'discard':closeSheet();break;
      case 'stay':$('#discard')?.remove();break;
      case 'fullscreen':if(!dirty)closeSheet();client.toggleFullscreen();break;
      case 'paste':modal('Загрузить копию','<label>Текст резервной копии JSON<textarea id="pasteText" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label><button class="primary full" data-go="review">Проверить копию</button>');break;
      case 'review':reviewBackup($('#pasteText').value);break;
      case 'add':case 'event':form(go==='event'?'event':'trade',id);break;
      case 'preset':btn.closest('form').elements.symbol.value=btn.textContent;markEdited();client.haptic('select');break;
      case 'repeat':if(!example&&item(id)?.type==='trade')form('trade',today(),null,item(id));break;
      case 'edit':if(!example)form(item(id).type,null,id);break;
      case 'delete':if(!example&&item(id))modal('Удалить запись?',`<p>Запись «${esc(item(id).symbol||item(id).title)}» будет удалена из журнала. ${item(id).opened?'Остаток позиции не изменится.':''}</p><div class="buttons"><button class="light" data-go="item:${id}">Отмена</button><button class="light danger" data-go="confirm:${id}">Удалить</button></div>`);break;
      case 'confirm':if(!example&&item(id)){
        const before=own;
        await persist({...own,entries:own.entries.filter(t=>t.id!==id)});
        closeSheet();render();toast('Запись удалена',before);
      }break;
      case 'balanceMode':balanceMode=id;render();break;
      case 'balanceDays':balanceFocus='';balanceDays=Number(id);activityMode='period';activityLimit=15;render();break;
      case 'activity':activityMode=id;activityLimit=15;render();break;
      case 'moreActivity':activityLimit+=30;render();break;
      case 'balanceDay':balanceDay(id,Number(ix)||30);break;
      case 'openDate':page='calendar';scheduleOpen=false;deskOpen=false;if(yearly)yearly=false;saveView();daySheet(id);window.scrollTo(0,0);break;
      case 'exitHistory':exitHistory(id,Number(ix)||30);break;
      case 'timeMode':timeMode=id;render();break;
      case 'durationTrades':openDurationTrades(id);break;
      case 'metric':calendarMetric=id;saveView();render();break;
      case 'reviewGroup':reviewGroup=id;render();break;
      case 'reflect':reviewEditor(id);break;
      case 'star':await toggleFavorite(id);break;
      case 'clearReview':await clearReview(id);break;
      case 'reviewBatch':reviewQueue(id,ix);break;
      case 'reviewFilters':reviewFilters();break;
      case 'reviewList':filterReviews(id,ix,true);break;
      case 'reviewSet':filterReviews(id,ix);break;
      case 'clearSelection':closeSheet();subset=null;historyLimit=60;render();break;
      case 'favorites':quickFavorite();break;
      case 'setFilters':setEditor();break;
      case 'saveSet':setEditor(true);break;
      case 'editSet':setEditor(true,id);break;
      case 'dropSet':await dropSelection(id);break;
      case 'sets':openSelections();break;
      case 'openSet':case 'openBase':{
        const spec=(go==='openSet'?db().selections:builtInSets)?.find(s=>s.id===id);
        if(spec)applySelection(spec,page==='chart'?'stats':'list');
      }break;
      case 'removeRule':{
        const rules=currentRules();delete rules[id];subset=asSubset(rules);historyLimit=60;render();
      }break;
      case 'journalMode':journalMode=id;splitLimit=8;render();break;
      case 'compareSet':compareSelection();break;
      case 'breakdown':breakdownBy=id;splitLimit=8;render();break;
      case 'setPart':showBreakdownPart(Number(id));break;
      case 'moreParts':splitLimit+=24;render();break;
      case 'downloadMatches':exportMatching();break;
      case 'recentTrade':if(!example&&item(id)?.type==='trade')form('trade',ix,null,item(id));break;
      case 'history':if(id==='range')chooseRange();else{bookScope=id;historyLimit=60;render(true)}break;
      case 'moreHistory':historyLimit+=60;refreshRecords();break;
      case 'analysisPage':analysisPage=id;render(true);break;
      case 'mapMode':mapMode=id;render();break;
      case 'timeBin':timeBin(Number(id));break;
      case 'hourTrades':showHourlyTrades(id,ix);break;
      case 'filter':{
        historyLimit=60;
        const left=btn.parentElement.scrollLeft;
        chooseQuickFilter(id);
        const rail=$('.filters .chips');
        if(rail){rail.scrollLeft=left;rail.querySelector('.on')?.scrollIntoView({inline:'nearest',block:'nearest'})}
        break;
      }
      case 'reset':resetJournalView();historyLimit=60;bookScope='period';query='';filter='all';subset=null;render();break;
      case 'find':openGroup('symbol',decodeURIComponent(id));break;
      case 'settings':settings();break;
      case 'ics':await exportEvents([item(id)]);break;
      case 'series':openSeries(id);break;
      case 'askSeries':askSeriesRemoval(id);break;
      case 'dropSeries':await dropSeries(id,ix);break;
      case 'exportSeries':await exportEvents(Planner.seriesEvents(db().entries,item(id)));break;
      case 'exportSchedule':confirmScheduleExport();break;
      case 'fold':compactSummary=!isCompact();saveView();render();break;
      case 'openWeek':openWeek(id);break;
      case 'leaveWeek':leaveWeek();break;
      case 'weekPicker':weekPicker();break;
      case 'weekPick':weekCursor=id;render();break;
      case 'weekMode':weekMode=id;render();break;
      case 'weekStep':changeWeek(Number(id));break;
      case 'weekDay':weekReturn=false;switchCalendar('desk',id||weekCursor);break;
      case 'weekCompare':compareWeeks();break;
      case 'weekNote':editWeekNote(id==='previous');break;
      case 'weekDrop':await removeWeekNote();break;
      case 'weekCopy':copyWeekPlans();break;
      case 'weekArchive':weekArchive();break;
      case 'weekReview':reviewWeek();break;
      case 'weekList':weekJournal(id,ix);break;
      case 'weekCard':openReport(undefined,weekStart());break;
      case 'desk':case 'gridView':case 'schedule':switchCalendar(go,id);break;
      case 'deskDay':deskDay(id);break;
      case 'deskDate':chooseDeskDay();break;
      case 'deskStep':deskDay(Model.addDays(focusDate(),Number(id)));break;
      case 'deskProgress':deskProgress();break;
      case 'dayJournal':showDayJournal(id);break;
      case 'deskEvents':deskEvents=deskEvents==='pending'?'all':'pending';deskLimit=8;render();break;
      case 'moreDesk':deskLimit+=16;render();break;
      case 'templates':templateList(id);break;
      case 'editTemplate':templateEditor(id,ix);break;
      case 'fromPlan':templateEditor(id,null,true);break;
      case 'dropTemplate':await dropTemplate(id,ix);break;
      case 'useTemplate':applyTemplateDialog(id,ix);break;
      case 'carry':carryDialog(id);break;
      case 'completeEvent':await completeEvent(id);break;
      case 'shiftEvent':rescheduleEvent(id);break;
      case 'scopeSchedule':scheduleFilter=id;scheduleLimit=50;render();break;
      case 'moreSchedule':scheduleLimit+=50;$('#scheduleRows').innerHTML=scheduleRows(scheduled(entries()));break;
      case 'backup':download('TradeDay-'+today()+'.json',blocked?raw:JSON.stringify(wallet,null,2),'application/json');break;
      case 'csv':if(!own.entries.some(e=>e.type==='trade'))return showError('В личном журнале пока нет сделок.');download('TradeDay-'+today()+'.csv',Model.csv(own),'text/csv');break;
      case 'restore':$('#restore').click();break;
      case 'replaceAll':if(imported){
        modal('Заменить все счета?',`<p>Текущие личные счета и их записи будут удалены. Останутся только данные из копии. Отменить замену нельзя.</p>
          <div class="buttons"><button class="light" data-go="settings">Отмена</button>
          <button class="light danger" data-go="apply">Заменить</button></div>`);
      }break;
      case 'append':case 'apply':if(imported){
        const old=blocked;
        if(go==='apply')blocked=false;
        try{await saveWallet(go==='append'?Ledger.appendBackup(wallet,imported):imported)}
        catch(error){blocked=old;throw error}
        imported=null;setMode(false);
        if(own.entries.length||own.plans.length){
          selected=[...own.entries,...own.plans].map(t=>t.date).sort().at(-1);month=monthOf(selected);render();
        }
        toast(go==='append'?'Счета из копии добавлены':'Журнал восстановлен');
      }break;
    }
  }catch(err){showError(err.message)}
});
let swipe;
document.addEventListener('touchstart',e=>{swipe=e.target.closest('.grid,.year-grid,.desk-strip,.wk-plot')&&e.touches.length===1?e.touches[0]:null},{passive:true});
document.addEventListener('touchend',e=>{
  if(!swipe)return;
  const dx=e.changedTouches[0].clientX-swipe.clientX,dy=e.changedTouches[0].clientY-swipe.clientY;
  if(Math.abs(dx)>68&&Math.abs(dx)>2*Math.abs(dy)){
    if(page==='week')changeWeek(dx<0?1:-1);
    else if(onDesk())deskDay(Model.addDays(focusDate(),dx<0?7:-7));else jump(dx<0?1:-1);
  }
  swipe=null;
},{passive:true});
window.addEventListener('storage',e=>{
  if(!loaded||!client.browserKey||e.key!==client.browserKey||busy)return;
  if(dirty)return showError('Журнал изменился в другой вкладке. Скопируйте черновик и откройте приложение заново.');
  if(sheet.open)closeSheet();
  raw=e.newValue||'';
  try{useWallet(e.newValue?Ledger.validate(JSON.parse(e.newValue)):Ledger.fresh());blocked=false;render();toast('Данные обновлены в другой вкладке')}catch{blocked=true;render()}
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden||sheet.open)return;
  if(currentMonth!==monthOf(today())&&month===currentMonth&&!example){month=monthOf(today());selected=''}
  currentMonth=monthOf(today());render();
});
async function start(){
  client.mount(onBack,()=>{if(loaded&&!sheet.open)settings()},lightTheme);
  try{
    raw=await client.read();
  }catch(error){
    $('#app').innerHTML=`<div class="startup" role="alert"><strong>Журнал недоступен</strong><p>${esc(error.message)}</p><button class="primary" data-go="retry">Повторить</button></div>`;
    return;
  }
  if(raw){
    try{useWallet(Ledger.validate(JSON.parse(raw)))}catch{blocked=true}
  }
  example=!raw&&!blocked&&(prefs.demo??!client.launched);
  if(example)month=demo.month;
  loaded=true;render();
}
start();
if(!client.launched&&'serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
