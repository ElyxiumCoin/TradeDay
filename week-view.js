'use strict';
let weekCursor='',weekMode='pnl',weekParent='calendar',weekReturn=false;
const weekNow=()=>example?demoDay():today();
const weekStart=()=>WeekBook.datesAt(weekCursor)[0];
const weekRange=(start,end=Model.addDays(start,6))=>{
  const part=d=>dateText(d)+(start.slice(0,4)!==end.slice(0,4)?' '+d.slice(0,4):'');
  return (monthOf(start)===monthOf(end)?Number(start.slice(-2)):part(start))+' – '+part(end)+
    (start.slice(0,4)===end.slice(0,4)?' '+end.slice(0,4):'');
};
function weekJumpButton(day){
  const focus=day&&!example&&WeekBook.note(db(),Model.week(day)[0])?.focus;
  return `<button data-go="openWeek" class="week-jump ${focus?'with-focus':''}">${icon('chart',17)}Моя неделя${focus?`<span>${esc(focus)}</span>`:''}${icon('next',15)}</button>`;
}
function weekTitle(start,end){
  const cross=start.slice(0,4)!==end.slice(0,4);
  const dates=(monthOf(start)===monthOf(end)?Number(start.slice(-2)):dateText(start))+' – '+dateText(end);
  const year=(cross?start.slice(0,4)+'–':'')+end.slice(0,4);
  return `<span class="weeklabel">${dates}<span>${year}</span></span>`;
}
function openWeek(day=focusDate()){
  if(!validDate(day))return;
  if(page==='calendar'||page==='chart')weekParent=page;
  closeSheet();page='week';weekCursor=day;weekReturn=false;subset=null;render(true);
}
function leaveWeek(){
  page=weekParent;weekReturn=false;render(true);
}
function changeWeek(n){
  const date=Model.addDays(weekCursor,7*n);
  if(validDate(date))openWeek(date);
}
function weekJournal(kind,key){
  const start=weekStart();
  closeSheet();customRange=[start,Model.addDays(start,6)];bookScope='range';
  historyLimit=60;query='';filter='trade';subset=null;
  if(kind==='day')customRange=[weekCursor,weekCursor];
  else if(kind==='event'||kind==='plan')filter=kind;
  else if(kind==='status'||kind==='mistake')subset={kind,value:key,label:reviewLabels[kind][key]};
  page='book';weekReturn=true;render(true);
}
function reviewWeek(){
  if(example)return;
  const {trades}=WeekBook.overview(own,weekCursor);
  const ids=trades.filter(t=>!t.reflection).map(t=>t.id).reverse();
  if(ids.length)reviewEditor(ids[0],{ids,index:0,day:''});
}
function weekHeader(){
  return `<div class="heading week-heading">
    ${action('leaveWeek','prev','Назад')}
    <h1>Моя неделя</h1><button class="week-archive" data-go="weekArchive">${icon('book',18)}Архив</button>
  </div>`;
}
function weekPicker(){
  modal('Перейти к неделе',`<form id="weekPicker">
    ${input('Любой день недели','date',weekCursor,'type="date" required min="1900-01-01" max="2199-12-31"')}
    <button type="submit" class="primary full">Открыть неделю</button>
    <button type="button" class="light full" data-go="openWeek:${weekNow()}">${example?'К неделе из примера':'Текущая неделя'}</button></form>`);
  $('#weekPicker').onsubmit=e=>{e.preventDefault();openWeek(e.currentTarget.elements.date.value)};
}
function weekAmount(cents){
  // Keep the sign on small results. The selected day shows the exact amount.
  const value=Math.abs(cents)/100;
  if(value<1)return value?sign(cents)+ru(value,2):'0';
  const n=Math.round(value);
  if(n<1000)return sign(cents)+n;
  const unit=Math.min(4,Math.floor(Math.log10(n)/3));
  const short=n/(1000**unit);
  const suffix=['','k','M','B','T'];
  if(Math.round(short)===1000&&unit<4)return sign(cents)+'1'+suffix[unit+1];
  return sign(cents)+ru(short,short<10&&short%1?1:0)+suffix[unit];
}
function weekChart(data){
  const {days,stats:st,start,end,comparison}=data;
  const mode=hidden&&weekMode==='pnl'?'count':weekMode;
  const {zero,rows}=WeekBook.bars(days,mode);
  const choices=[...(hidden?[]:[['pnl','Итог']]),['count','Сделки'],['progress','Прогресс']];
  const chart=days.map((d,i)=>{
    const {value,height,bottom}=rows[i],active=d.date===weekCursor;
    const percent=value===100?100:Math.min(99,Math.round(value));
    const label=value===null?'—':mode==='pnl'?weekAmount(value):mode==='count'?value:percent+'%';
    const aria=fullDate(d.date)+', '+tradeCount(d.n)+(hidden||!d.n?'':', '+cash(d.pnl,'full'))+', выполнено '+d.done+' из '+d.total;
    return `<button data-go="weekPick:${d.date}" class="wk-col ${mode==='pnl'?cls(d.pnl):mode}"
       aria-pressed="${active}" aria-label="${aria}" ${validDate(d.date)?'':'disabled'}>
      <span class="wk-label">${label}</span>
      <span class="wk-track">${value===null?'':`<i style="height:${height}%;bottom:${bottom}%" class="${value===0?'zero':''}"></i>`}</span>
      <span class="wk-day">${weekNames[i]}<b>${Number(d.date.slice(-2))}</b></span></button>`;
  }).join('');
  const d=days.find(t=>t.date===weekCursor);
  const matches=st.n&&comparison&&!hidden;
  return `<section class="panel wk-summary">
    <div class="wk-dates">
      <button class="wk-period" data-go="weekPicker">${weekTitle(start,end)}${icon('down',16)}</button>
      <button class="wk-current" data-go="openWeek:${weekNow()}">${example?'Демо':'Сегодня'}</button>
      ${[-1,1].map(n=>`<button class="iconbtn" data-go="weekStep:${n}" aria-label="${n<0?'Предыдущая':'Следующая'} неделя"
      ${validDate(Model.addDays(weekCursor,n*7))?'':'disabled'}>${icon(n<0?'prev':'next',18)}</button>`).join('')}
    </div>
    <div class="wk-total"><div><div class="kicker">После комиссий
      ${action('hide',hidden?'off':'eye',hidden?'Показать суммы':'Скрыть суммы','peek',17)}
      ${st.n&&validDate(end)?action('weekCard','share','Карточка недели','report-icon',17):''}</div>
      <strong>${st.n?cash(st.pnl,'full'):'—'}</strong></div>
      <div class="wk-rate"><small>Винрейт</small><b>${st.n?ru(st.rate,1)+'%':'—'}</b></div></div>
    ${matches?`<button class="wk-delta" data-go="weekCompare">
      <b class="${cls(comparison.delta)}">${cash(comparison.delta)}</b>
      <span>к прошлой неделе${comparison.through<end?' по '+dateText(comparison.through):''}</span>${icon('next',14)}</button>`:
    `<small class="wk-caption">${st.n?tradeCount(st.n)+' · Торговых дней '+st.days.size:'Закрытых сделок пока нет'}</small>`}
    <div class="wk-modes">${viewSwitch('weekMode',choices,mode,'График по дням')}</div>
    <div class="wk-plot" style="--baseline:${zero}%">${chart}</div>
    <div class="wk-focus" aria-live="polite">
    <button data-go="weekDay" class="wk-open-day">
      <span>${cap(dateText(d.date,{weekday:'long',day:'numeric',month:'long'}))}</span>
      <b class="${hidden?'':cls(d.pnl)}">${d.n?cash(d.pnl,'full'):'Мой день'}</b>${icon('next',16)}</button>
    <div class="wk-foot">
      ${d.n?`<button data-go="weekList:day">${tradeCount(d.n)}${icon('next',13)}</button>`:'<small>Нет сделок</small>'}
      <small>${d.total?'Готово '+d.done+' из '+d.total:d.plan?'Есть план':'Нет задач'}</small>
      ${d.events?`<small>События · ${d.events}</small>`:''}</div></div>
  </section>`;
}
function compareWeeks(){
  const {start,comparison:c}=WeekBook.overview(db(),weekCursor);
  if(!c)return;
  const rows=[['Чистый итог',s=>cash(s.pnl,'full')],['Сделки',s=>s.n],['Винрейт',s=>ru(s.rate,1)+'%'],
    ['Комиссии',s=>cash(s.fees,'plain')],['Просадка',s=>cash(s.drawdown,'plain')]];
  modal('Сравнение недель',`<p class="hint">Сравниваем одинаковые дни недели по датам закрытия сделок.</p>
    ${[[start,c.through,c.current],[c.start,c.end,c.previous]].map(([a,b,st])=>
      `<h3>${a===b?fullDate(a):weekRange(a,b)}</h3>${rows.map(([label,get])=>`<div class="pair"><span>${label}</span><b>${get(st)}</b></div>`).join('')}`).join('')}
    <button class="light full" data-go="weekStep:-1">Открыть прошлую неделю</button>`);
}
function weekBreakdown(data){
  const {counts:c,stats:st,reviews:r,sessions}=data;
  const pending=r.status.pending.n;
  const bars=[['Разбор сделок',r.status.done.n,st.n,'all'],['Задачи',c.checked,c.tasks,'plan'],['События',c.closed,c.events,'event']];
  const common=Object.entries(r.mistake).filter(([,row])=>row.n).sort((a,b)=>b[1].n-a[1].n).slice(0,3);
  const alerts=[...sessions.values()].filter(s=>s.exceeded).sort((a,b)=>a.plan.date.localeCompare(b.plan.date));
  return `<section class="panel wk-progress">
    <div class="sectionhead"><h2>Прогресс</h2><span class="wk-complete">${c.total?c.done+' из '+c.total:'Нет задач'}</span></div>
    ${bars.map(([name,n,max,key])=>`<button class="wk-check" data-go="weekList:${key}" ${max?'':'disabled'}><span>${name}</span>
      <span class="bar"><i style="width:${max?100*n/max:0}%"></i></span><b>${max?n+' / '+max:'—'}</b>${icon('next',15)}</button>`).join('')}
    ${pending&&!example?`<button class="primary full" data-go="weekReview">${icon('review',18)}Разобрать сделки · ${pending}</button>`:''}
    ${c.limits?`<p class="wk-limit ${c.over?'warn':''}">Дней с превышением лимитов · ${c.over} из ${c.limits}</p>
      ${alerts.map(s=>`<button class="pair" data-go="weekDay:${s.plan.date}"><span>${dateText(s.plan.date)}</span><b>${sessionLabel(s)}</b>${icon('next',15)}</button>`).join('')}`:''}
    </section>
    <section class="panel wk-results">
    <div class="sectionhead"><h2>Сделки <span class="tiny-count">${st.n}</span></h2>
    ${st.n?`<button class="link" data-go="weekList:all">В журнал ${icon('next',15)}</button>`:''}</div>
    ${st.n?`<div class="wk-outcomes">${[['В плюсе',st.won,'gain'],['В минусе',st.lost,'loss'],['В ноль',st.n-st.won-st.lost,'']].map(([l,n,cl])=>`<div><small>${l}</small><b class="${cl}">${n}</b></div>`).join('')}</div>
    <div class="pair"><span>Комиссии</span><b>${cash(st.fees,'plain')}</b></div>
    <div class="pair"><span>Макс. просадка</span><b>${cash(st.drawdown,'plain')}</b></div>
    ${common.length?`<h3>Частые ошибки</h3>
      ${common.map(([key,row])=>`<button class="pair" data-go="weekList:mistake:${key}">
        <span>${reviewLabels.mistake[key]}</span><b>${tradeCount(row.n)}</b>${icon('next',16)}</button>`).join('')}
      <p class="calc-hint">У одной сделки может быть несколько отметок.</p>`:''}
      ${[['pending','Без разбора'],['favorite','Избранное']].map(([key,name])=>r.status[key].n?`<button class="pair" data-go="weekList:status:${key}"><span>${name}</span>
        <b>${r.status[key].n}</b>${icon('next',15)}</button>`:'').join('')}`:
      '<p class="hint">Здесь появятся результаты закрытых сделок за неделю.</p>'}
    </section>`;
}
const noteFields=[['focus','Фокус недели','На чём сосредоточиться?'],['worked','Что получилось','Какие действия стоит повторить?'],['change','Что изменить','Что сделать иначе на следующей неделе?']];
function weekNotesCard(data){
  const n=data.note,prev=WeekBook.note(db(),Model.addDays(data.start,-7));
  const next=Model.addDays(data.start,7);
  const options=example?[]:WeekBook.copyOptions(db(),weekCursor);
  const available=options.filter(o=>!o.occupied);
  return `<section class="panel wk-notes">
    <div class="sectionhead"><h2>Дневник недели</h2>${example?'<small>Демо</small>':action('weekNote','edit','Редактировать дневник')}</div>
    ${n?noteFields.map(([k,name])=>n[k]?`<div class="wk-note"><small>${name}</small><p>${esc(n[k])}</p></div>`:'').join(''):
      '<p class="hint">Запишите цель на неделю. В конце отметьте, что получилось и что стоит изменить.</p>'}
    ${!n&&!example?`<button class="light full" data-go="weekNote">${icon('plus',17)}Добавить запись</button>`:''}
    ${!example&&!n?.focus&&prev?.change?`<button class="link wk-inherit" data-go="weekNote:previous">${icon('copy',17)}Взять вывод прошлой недели</button>`:''}
    </section>
    ${example?`<button class="primary full wk-personal" data-go="mine">Открыть личный журнал</button>`:validDate(next)?`<section class="panel wk-future">
    <div class="sectionhead"><h2>Следующая неделя</h2>${action('openWeek:'+next,'next','Открыть следующую неделю')}</div>
    <small>${weekRange(next)}</small>
    ${available.length?`<button class="primary full" data-go="weekCopy">${icon('copy',17)}Скопировать планы · ${available.length}</button>`:options.length?'<p class="hint">На соответствующие дни уже есть планы.</p>':''}
    <button class="light full" data-go="templates:${next}">${icon('tasks',18)}Выбрать шаблон</button>
    </section>`:''}`;
}
function weekView(){
  const data=WeekBook.overview(db(),weekCursor);
  return `<div class="wk-layout"><div>${weekChart(data)}${weekBreakdown(data)}</div><div>${weekNotesCard(data)}</div></div>`;
}


function editWeekNote(inherit=false){
  if(example)return;
  const start=weekStart(),current=WeekBook.note(own,start);
  const values={...current};
  if(inherit&&!values.focus)values.focus=WeekBook.note(own,Model.addDays(start,-7))?.change;
  modal('Дневник недели',`<form data-journal id="weekNoteForm">
    <p class="quick-account">${esc(own.name)} · ${weekRange(start)}</p>
    ${noteFields.map(([key,title,hint])=>`<label>${title}<textarea name="${key}" rows="${key==='focus'?2:3}" maxlength="1500" placeholder="${hint}">${esc(values[key]||'')}</textarea></label>`).join('')}
    <p class="calc-hint">Эти записи останутся в личном журнале и резервной копии. В карточку итогов они не попадут.</p>
    <button type="submit" class="primary full">Сохранить запись</button>
    ${current?`<button type="button" class="link danger full" id="weekRemove">Удалить запись</button>
    <div class="notice" hidden id="weekConfirm">Удалить эту запись? Сделки, планы и события сохранятся.
      <div class="buttons"><button type="button" class="light" id="weekKeep">Оставить</button>
      <button type="button" class="light danger" data-go="weekDrop">Удалить</button></div></div>`:''}</form>`);
  const form=$('#weekNoteForm');
  if(inherit)markEdited();
  if(current){
    $('#weekRemove').onclick=()=>{$('#weekConfirm').hidden=false;sheet.scrollTop=sheet.scrollHeight};
    $('#weekKeep').onclick=()=>{$('#weekConfirm').hidden=true};
    form.oninput=()=>{$('#weekConfirm').hidden=true};
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(form));
    if(!Object.values(fields).some(s=>s.trim()))return showError('Заполните хотя бы одно поле.');
    const before=own;
    try{
      await persist(WeekBook.saveNote(before,{...fields,start}));
      closeSheet();render();toast('Запись сохранена',before);
    }catch(err){showError(err.message)}
  };
}
async function removeWeekNote(){
  const before=own,start=weekStart();
  if(example||!WeekBook.note(before,start))return;
  await persist(WeekBook.removeNote(before,start));
  closeSheet();render();toast('Запись удалена',before);
}
function copyWeekPlans(){
  if(example)return;
  const options=WeekBook.copyOptions(own,weekCursor);
  if(!options.some(o=>!o.occupied))return;
  const start=Model.addDays(weekStart(),7);
  modal('Планы на неделю',`<form id="weekCopyForm">
    <h2>${weekRange(start)}</h2>
    <p class="hint">Скопируем цель, лимиты и задачи на те же дни недели. Отметки и итоги останутся в исходных планах.</p>
    ${options.map(o=>`<label class="checkbox wk-copy">
      <input type="checkbox" name="dates" value="${o.date}" ${o.occupied?'disabled':'checked'}>
      <span><b>${cap(dateText(o.to,{weekday:'long',day:'numeric',month:'long'}))}</b>
        <small>${o.occupied?'Уже есть план · пропустим':esc(o.plan.focus||o.plan.tasks.map(t=>t.label).join(' · ')||'Лимиты дня')}</small>
      </span></label>`).join('')}
    <button type="submit" class="primary full" id="copyConfirm"></button></form>`);
  const form=$('#weekCopyForm'),button=$('#copyConfirm');
  const selection=()=>new FormData(form).getAll('dates');
  function refresh(){
    const count=selection().length;
    button.textContent='Скопировать · '+count;button.disabled=!count;
  }
  form.onchange=refresh;refresh();
  form.onsubmit=async e=>{
    e.preventDefault();
    const before=own,dates=selection();
    try{
      await persist(WeekBook.copyPlans(before,weekCursor,dates));
      openWeek(Model.addDays(dates[0],7));
      toast('Скопировано планов · '+dates.length,before);
    }catch(err){showError(err.message)}
  };
}
function weekArchive(){
  const list=WeekBook.archive(db());
  let limit=20,notesOnly=false;
  modal('Архив недель',`<div class="wk-archive-tools">
    <label class="search">${icon('search',17)}<input type="search" id="weekQuery" placeholder="Дата или текст дневника" aria-label="Поиск по неделям"></label>
    <label class="checkbox"><input type="checkbox" id="notesOnly">Только с дневником</label></div>
    <div id="weekMatches"></div>`);
  const box=$('#weekMatches'),inputField=$('#weekQuery');
  const clean=s=>s.toLowerCase().replaceAll('ё','е').trim();
  const searchText=new Map();
  function indexRow(row){
    if(!searchText.has(row.start)){
      const dates=Model.week(row.start);
      searchText.set(row.start,clean([...dates,...dates.map(fullDate),...(row.note?Object.values(row.note):[])].join(' ')));
    }
    return searchText.get(row.start);
  }
  function showWeeks(){
    const term=clean(inputField.value);
    const matches=list.filter(row=>{
      if(notesOnly&&!row.note)return false;
      return !term||indexRow(row).includes(term);
    });
    box.innerHTML=`<p class="calc-hint">Недель с записями · ${matches.length}</p>`+
      matches.slice(0,limit).map(row=>`<button class="entry wk-archive-row" data-go="openWeek:${row.start}">
        <span class="entrycopy"><strong>${weekRange(row.start)}</strong>
        <small>${row.note?'Дневник · ':''}${row.n?tradeCount(row.n):'Планы · '+row.plans+' / События · '+row.events}</small></span>
        ${row.n?`<b class="${hidden?'':cls(row.pnl)}">${cash(row.pnl)}</b>`:''}${icon('next',15)}</button>`).join('')+
      (matches.length>limit?'<button class="light full" id="weekMore">Ещё недели</button>':'');
    if($('#weekMore'))$('#weekMore').onclick=()=>{limit+=20;showWeeks()};
  }
  inputField.oninput=()=>{limit=20;showWeeks()};
  $('#notesOnly').onchange=e=>{notesOnly=e.target.checked;limit=20;showWeeks()};
  showWeeks();
}

