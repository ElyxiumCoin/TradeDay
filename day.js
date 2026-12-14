'use strict';
let deskOpen=false,deskLimit=8,deskEvents='pending',clockRefresh;
const onDesk=()=>page==='calendar'&&deskOpen;
const demoDay=()=>demo.month+'-'+pad(grid(demo.month).len);
const localNow=()=>{
  const now=new Date();
  return Model.iso(now)+'T'+pad(now.getHours())+':'+pad(now.getMinutes());
};
function calendarViews(){
  const choices=[['gridView','calendar','Сетка',!deskOpen&&!scheduleOpen],
    ['desk','sun','Мой день',deskOpen],['schedule','list','Список',scheduleOpen]];
  return `<div class="calendar-views" role="group" aria-label="Вид календаря">${choices.map(([key,glyph,label,active])=>
    `<button data-go="${key}" aria-pressed="${active}">${icon(glyph,17)}${label}</button>`).join('')}</div>`;
}
function switchCalendar(view,day){
  deskOpen=view==='desk';scheduleOpen=view==='schedule';
  scheduleLimit=50;scheduleFilter='all';deskLimit=8;deskEvents='pending';
  page='calendar';subset=null;
  if(day&&validDate(day)){selected=day;month=monthOf(day)}
  closeSheet();saveView();render(true);
}
function deskDay(date){
  if(!validDate(date))return;
  selected=date;month=monthOf(date);deskLimit=8;deskEvents='pending';
  closeSheet();render(true);
}
function chooseDeskDay(){
  modal('Перейти к дате',`<form id="deskDate">${input('Дата','date',focusDate(),'required type="date" min="1900-01-01" max="2199-12-31"')}
    <button class="primary full">Открыть день</button></form>`);
  $('#deskDate').onsubmit=e=>{e.preventDefault();deskDay(e.target.elements.date.value)};
}
function dayBanner({day,days,active,stats:st,events,reviews,taskCount}){
  const ref=example?demoDay():today();
  const title=cap(dateText(day,day.slice(0,4)===today().slice(0,4)?
    {weekday:'long',day:'numeric',month:'long'}:{weekday:'short',day:'numeric',month:'short',year:'numeric'}));
  const p=active.total?active.done/active.total:0;
  const items=active.total?active.done===active.total?'Всё готово':`Готово ${active.done} из ${active.total}`:'Нет задач';
  const counts=`Задач · ${taskCount}   Событий · ${events.filter(t=>!t.completed).length}   К разбору · ${reviews}`;
  return `<section class="panel day-head">
    <div class="desk-top"><button class="desk-title" data-go="deskDate">${title} ${icon('down',16)}</button>
    <button class="desk-today" data-go="deskDay:${ref}">${day===ref?(example?'Демо':'Сегодня'):example?'К демо-дате':'Сегодня'}</button></div>
    <div class="desk-strip">
     <button class="week-arrow" aria-label="Предыдущая неделя" data-go="deskStep:-7" ${validDate(Model.addDays(day,-7))?'':'disabled'}>${icon('prev',16)}</button>
     ${days.map(({date,pnl,n,events,plan,done,total},i)=>`<button class="strip-day" data-go="deskDay:${date}"
       aria-pressed="${date===day}" ${date===today()?'aria-current="date"':''} ${validDate(date)?'':'disabled'}
       aria-label="${fullDate(date)}, ${tradeCount(n)}, событий ${events}, выполнено ${done} из ${total}">
       <small>${weekNames[i]}</small><b>${Number(date.slice(-2))}</b>
       <span>${n?`<i class="${cls(pnl)}"></i>`:''}${events?'<i class="strip-event"></i>':''}${plan?'<i class="strip-plan"></i>':''}</span></button>`).join('')}
     <button class="week-arrow" aria-label="Следующая неделя" data-go="deskStep:7" ${validDate(Model.addDays(day,7))?'':'disabled'}>${icon('next',16)}</button>
    </div>
    <div class="desk-summary">
      <div class="desk-num"><div class="kicker">Итог дня ${action('hide',hidden?'off':'eye',hidden?'Показать суммы':'Скрыть суммы','peek',17)}
      ${st.n?action('report:'+day,'share','Карточка итогов','report-icon',17):''}</div>
      <strong>${cash(st.pnl,'full')}</strong><small>${tradeCount(st.n)} · Винрейт ${st.n?ru(st.rate,1)+'%':'—'}</small></div>
      <button class="desk-completion" aria-label="Готовность дня. ${counts}" data-go="deskProgress">
        <span style="--done:${p*100}%"><b>${active.total?Math.min(p===1?100:99,Math.round(p*100))+'%':'—'}</b></span><small>${items}</small></button>
    </div>
    ${!example&&events.some(e=>!e.completed)?'<div class="next-event"></div>':''}
    <div class="day-actions">
    ${example?`<button data-go="mine">${icon('wallet',17)}Мой журнал</button>`:
      day<=today()?`<button data-go="add:${day}">${icon('plus',18)}Сделка</button>`:
      `<button data-go="editPlan:${day}">${icon('tasks',17)}План дня</button>`}
    <button data-go="${example?'day:'+day:'event:'+day}">${icon(example?'calendar':'clock',17)}${example?'О дне':'Событие'}</button>
    <button data-go="balanceDay:${day}">${icon('wallet',17)}Баланс</button></div>
    ${weekJumpButton(day)}
  </section>`;
}
function deskProgress(){
  const day=focusDate(),{active,plan,events,pending,reviews,taskCount}=Routines.overview(db(),day);
  const steps=[['Задачи плана',taskCount,active.tasks],['События',pending.length,active.events],['Разбор сделок',reviews,active.n]];
  modal('Готовность дня',`<p class="quick-account">${fullDate(day)} · Выполнено ${active.done} из ${active.total}</p>
    ${steps.map(([label,left,n])=>`<div class="pair"><span>${label}</span><b>${n?n-left+' из '+n:'—'}</b></div>`).join('')}
    <p class="hint">Каждая выполненная задача, отмеченное событие и разобранная сделка дают по одному пункту. Суммы и открытые позиции на процент не влияют.</p>
    ${example?'<button class="primary full" data-go="mine">Открыть личный журнал</button>':
      `${reviews?`<button class="primary full" data-go="reviewBatch:day:${day}">Разобрать сделки · ${reviews}</button>`:''}
       ${day<=today()?`<button class="light full" data-go="reviewDay:${day}">${plan?.grade||plan?.review?'Изменить итоги дня':'Подвести итоги дня'}</button>`:''}`}`);
}
function deskPlan({day,plan}){
  const copy=!example&&Routines.carryOptions(own,day);
  return `<section class="panel desk-plan">
    ${plan?dayPlanPanel(day):`<div class="sectionhead"><h2>План дня</h2></div>
      <p class="hint">Укажите цель, задачи и личные лимиты на день.</p>
      <button class="light full" data-go="${example?'mine':'editPlan:'+day}">${icon('plus',18)}Создать план</button>`}
    ${example?'':`<div class="desk-plan-tools"><button data-go="templates:${day}">${icon('copy',17)}Шаблоны</button>
      ${copy.room&&copy.labels.length?`<button data-go="carry:${day}">${icon('recurrence',17)}Перенести · ${copy.labels.length}</button>`:
      day<=today()&&(!plan||plan.grade||plan.review)?`<button data-go="reviewDay:${day}">${icon('review',17)}Итоги дня</button>`:''}</div>`}
    </section>`;
}
function eventWhen(event,stamp){
  if(event.completed)return 'Выполнено';
  if(!stamp)return 'Запланировано';
  const start=event.date+'T'+event.time;
  if(start===stamp)return 'Сейчас';
  if(start<stamp)return 'Время прошло';
  if(event.date!==stamp.slice(0,10))return 'Запланировано';
  const delay=PerformanceBook.minutes(stamp,start);
  return 'Через '+PerformanceBook.durationText(delay);
}
function refreshDeskClock(){
  clearTimeout(clockRefresh);
  if(!onDesk()||example||document.hidden)return;
  const stamp=localNow();
  for(const el of document.querySelectorAll('.desk-event [data-when]')){
    const e={date:el.dataset.when.slice(0,10),time:el.dataset.when.slice(11)};
    el.textContent=eventWhen(e,stamp);
  }
  const next=$('.next-event');
  if(next){
    const day=focusDate(),event=Routines.upcoming(db(),day,stamp);
    if(next.dataset.id!==(event?.id||'')){
      next.dataset.id=event?.id||'';
      next.innerHTML=event?`<button data-go="item:${event.id}">${icon('clock',16)}
        <span>Далее в ${event.time}</span><b>${esc(event.title)}</b>${icon('next',15)}</button>`:'';
    }
    const label=next.querySelector('span');
    if(label)label.textContent=event.date+'T'+event.time===stamp?'Сейчас':'Далее в '+event.time;
  }
  if(!document.querySelector('[data-when]'))return;
  clockRefresh=setTimeout(refreshDeskClock,60100-Date.now()%60000);
}
function deskAgenda({day,events,pending}){
  const show=deskEvents==='all'?events:pending;
  const stamp=example?'':localNow();
  return `<section class="panel day-agenda">
    <div class="sectionhead"><h2>События <span class="tiny-count">${pending.length}</span></h2>
    ${events.length!==pending.length?`<button class="link" data-go="deskEvents">${deskEvents==='all'?'В плане':'Все · '+events.length}</button>`:''}
    ${example?'':action('event:'+day,'plus','Добавить событие')}</div>
    ${show.slice(0,deskLimit).map(t=>`<div class="desk-event ${t.important?'is-pinned':''} ${t.completed?'event-done':''}">
      <button data-go="item:${t.id}"><b>${t.time}</b>
      <span class="entrycopy"><strong>${esc(t.title)}</strong><small>${t.important?'<span>Важное · </span>':''}<span ${t.completed?'':`data-when="${t.date}T${t.time}"`}>${eventWhen(t,stamp)}</span></small></span></button>
      ${example?icon('next',15):`<button role="checkbox" aria-label="${esc(t.title)}" aria-checked="${!!t.completed}" data-go="completeEvent:${t.id}"><span>${t.completed?icon('check',15):''}</span></button>`}
    </div>`).join('')||`<p class="hint">${events.length?'Все события отмечены.':'На эту дату событий нет.'}</p>`}
    ${show.length>deskLimit?'<button class="link full" data-go="moreDesk">Показать ещё</button>':''}</section>`;
}
function deskTrades({day,trades,stats:st,reviews}){
  return `<section class="panel desk-trades"><div class="sectionhead"><h2>Сделки <span class="tiny-count">${st.n}</span></h2>
    ${trades.length?`<button class="link" data-go="dayJournal:${day}">В журнал ${icon('next',16)}</button>`:''}</div>
    ${trades.length?dayReviewButton(trades,day):'<p class="hint">Здесь появятся закрытые сделки за день.</p>'}
    ${trades.slice(-4).reverse().map(t=>row(t,false)).join('')}</section>`;
}
function deskView(){
  const data=Routines.overview(db(),focusDate());
  return `<div class="desk-area">
    <div class="desk-main">${dayBanner(data)}${deskAgenda(data)}${deskTrades(data)}</div>
    <div class="desk-side">${deskPlan(data)}${positionsList(true)}</div></div>`;
}
function showDayJournal(date){
  page='book';customRange=[date,date];bookScope='range';filter='trade';subset=null;query='';historyLimit=60;render(true);
}
function returnToDay(day){
  if(!onDesk())return daySheet(day);
  closeSheet();selected=day;month=monthOf(day);render();
}
async function completeEvent(id){
  if(example)return;
  const before=own,next=Routines.toggleEvent(own,id);
  await persist(next);
  closeSheet();render();toast(item(id).completed?'Событие выполнено':'Событие в плане',before);
}
function rescheduleEvent(id){
  const t=item(id);
  if(example||t?.type!=='event'||t.completed)return;
  modal('Перенести событие',`<form id="shiftEvent" data-journal>
    <p class="quick-account">${esc(t.title)} · ${fullDate(t.date)} в ${t.time}</p>
    ${dateFields(t.date,t.time)}
    <div class="time-presets"><button type="button" data-shift="15">+15 мин</button><button type="button" data-shift="60">+1 ч</button><button type="button" data-shift="day">+1 день</button></div>
    <p class="hint">Минуты и часы отсчитываются от времени события или текущего момента, если оно уже прошло. Кнопка «+1 день» сохраняет время.</p>
    <p class="calc-hint">Изменится только эта запись. Ранее добавленные события в календаре телефона останутся без изменений.</p>
    <button class="primary full">Сохранить перенос</button></form>`);
  const form=$('#shiftEvent');
  for(const b of form.querySelectorAll('[data-shift]'))b.onclick=()=>{
    try{
      const n=b.dataset.shift;
      const value=Routines.later(t,n==='day'?n:Number(n),localNow());
      form.elements.date.value=value.slice(0,10);form.elements.time.value=value.slice(11);
      markEdited();$('#error').textContent='';
    }catch(err){showError(err.message)}
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const before=own,{date,time}=Object.fromEntries(new FormData(form));
    try{
      await persist(Routines.moveEvent(own,id,date,time));
      closeSheet();render();toast('Перенесено на '+fullDate(date)+' · '+time,before);
    }catch(err){showError(err.message)}
  };
}
