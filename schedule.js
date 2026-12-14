'use strict';

let scheduleOpen=false, scheduleFilter='all',scheduleLimit=50;
const reminderText=['Без напоминания','За 5 минут','За 15 минут','За 30 минут','За час','За сутки'];
const reminderLabel=alarm=>reminderText[Model.reminders.indexOf(alarm||0)];
function eventOptions(t){
  return `${t?'':`<div class="repeat-controls">
    <label>Повтор<select name="recurrence">
      <option value="once">Один раз</option><option value="daily">Каждый день</option>
      <option value="business">По будням</option><option value="weekly">Каждую неделю</option>
      <option value="monthly">Каждый месяц</option>
    </select></label>
    <label id="repeatCount" hidden>Всего событий<input name="instances" inputmode="numeric" maxlength="2" value="4" disabled></label>
    </div><output id="repeatPreview" class="repeat-preview" hidden></output>`}
    ${t?.series?'<p class="notice">Изменения коснутся только этого события серии.</p>':''}
    <label>Напоминание в календаре телефона<select name="alarm">
    ${Model.reminders.map(a=>`<option value="${a}" ${a===t?.alarm?'selected':''}>${reminderLabel(a)}</option>`).join('')}
    </select></label>
    <p class="calc-hint">Время местное. Чтобы получить напоминание, добавьте файл .ics в календарь телефона. Бот уведомления не отправляет.</p>`;
}
function updateRepeat(form,trade){
  const f=form.elements;
  if(!f.recurrence)return;
  const multiple=!trade&&f.recurrence.value!=='once';
  const preview=$('#repeatPreview');
  preview.hidden=$('#repeatCount').hidden=f.instances.disabled=!multiple;
  if(!multiple)return;
  try{
    const dates=Planner.dates(f.date.value,f.recurrence.value,Number(f.instances.value));
    const available=Planner.newDates(own.entries,{title:f.title.value,time:f.time.value},dates);
    const show=available.length<=5?available:[...available.slice(0,3),null,available.at(-1)];
    const differentYears=available[0]?.slice(0,4)!==available.at(-1)?.slice(0,4);
    preview.innerHTML=`<strong>Будет добавлено · ${available.length}</strong>
      <span>${show.map(d=>d?dateText(d,differentYears?{day:'numeric',month:'short',year:'numeric'}:undefined):'…').join(' · ')}</span>
      ${available.length<dates.length?`<span>Совпадения пропускаются · ${dates.length-available.length}</span>`:''}
      ${f.recurrence.value==='monthly'&&+f.date.value.slice(-2)>28?'<span>В коротком месяце берём последний день.</span>':''}`;
    $('#save').textContent='Добавить события · '+available.length;
  }catch(e){preview.textContent=e.message}
}
function eventDetails(t){
  const series=Planner.seriesEvents(db().entries,t);
  return `${example?'':`<div class="event-controls">
    <button data-go="completeEvent:${t.id}" class="light">${icon(t.completed?'recurrence':'check',18)}${t.completed?'Вернуть в план':'Выполнено'}</button>
    ${t.completed?'':`<button data-go="shiftEvent:${t.id}" class="light">${icon('clock',17)}Перенести</button>`}
    </div>`}
    <div class="pair"><span>Статус</span><b>${t.completed?'Выполнено':'В плане'}</b></div>
    <div class="pair"><span>Важность</span><b>${t.important?'Высокая':'Обычная'}</b></div>
    ${t.alarm?`<div class="pair"><span>Напоминание в .ics</span><b>${reminderLabel(t.alarm)}</b></div>`:''}
    ${series.length>1?`<button class="pair" data-go="series:${t.id}"><span>Событий в серии</span><b>${series.length}</b>${icon('next',16)}</button>`:''}`;
}
function openSeries(id){
  const t=item(id),events=Planner.seriesEvents(db().entries,t);
  if(example||!events.length)return;
  modal('Серия событий',`<p class="quick-account">${events.length} · ${dateText(events[0].date)} — ${dateText(events.at(-1).date,{day:'numeric',month:'short',year:'numeric'})}</p>
    <button class="light full" data-go="exportSeries:${id}">${icon('export',18)}В календарь телефона (.ics)</button>
    <p class="calc-hint">Файл содержит все события этой серии, включая заметки. Удаление в TradeDay не меняет календарь телефона.</p>
    <div class="series-list">${events.map(e=>`<button data-go="item:${e.id}" class="entry ${e.id===id?'current-event':''}">
      <span class="entrycopy"><strong>${esc(e.title)}</strong><small>${e.date.split('-').reverse().join('.')} · ${e.time}</small></span>
      ${e.id===id?icon('check',17):icon('next',17)}</button>`).join('')}</div>
    <button class="light danger full" data-go="askSeries:${id}">Удалить серию…</button>`);
}
function askSeriesRemoval(id){
  const t=item(id),events=Planner.seriesEvents(db().entries,t);
  if(example||!events.length)return;
  const from=Planner.seriesEvents(db().entries,t,true);
  modal('Удалить события?',`<p>От выбранного события и далее, включая ${t.date.split('-').reverse().join('.')} в ${t.time}, или всю серию? Файлы, добавленные в календарь телефона, сохранятся.</p>
    ${from.length!==events.length?`<button class="light danger full" data-go="dropSeries:${id}:from">Начиная с выбранного · ${from.length}</button>`:''}
    <button class="light danger full" data-go="dropSeries:${id}:all">Всю серию · ${events.length}</button>
    <button class="light full" data-go="series:${id}">Отмена</button>`);
}
async function dropSeries(id,scope){
  if(example||!['all','from'].includes(scope))return;
  const ids=new Set(Planner.seriesEvents(own.entries,item(id),scope==='from').map(e=>e.id));
  if(!ids.size)return;
  const before=own;
  await persist({...own,entries:own.entries.filter(e=>!ids.has(e.id))});
  closeSheet();render();toast('Удалено событий · '+ids.size,before);
}
function exportEvents(events){
  if(example||!events.length)return;
  const name='TradeDay-'+events[0].date+(events.length>1?'_'+events.at(-1).date:'')+'.ics';
  return download(name,Model.ics(events),'text/calendar');
}
function scheduled(list){
  const events=list.filter(e=>e.type==='event'&&(scheduleFilter!=='pinned'||e.important)&&(scheduleFilter!=='pending'||!e.completed));
  if(scheduleFilter!=='all')return events;
  return [...events,...plansInView().map(p=>({...p,type:'plan',time:''}))].sort(sort);
}
function scheduleRows(data){
  if(!data.length)return empty(scheduleFilter==='pinned'?'Нет важных событий':scheduleFilter==='pending'?'Нет незавершённых событий':'Расписание пусто',
    'Выберите другую дату или добавьте событие.','Новое событие','event');
  const schedule=data.slice(0,scheduleLimit);
  let prev='';
  return schedule.map(t=>{
    const head=prev!==t.date;
    prev=t.date;
    const plan=t.type==='plan',done=plan?t.tasks.filter(x=>x.done).length:0;
    const title=plan?t.focus||'План дня':t.title;
    const when=t.date===today()?'Сегодня':cap(dateText(t.date,{weekday:'short'}));
    return `${head?`<button class="schedule-day" data-go="day:${t.date}">${when} · ${dateText(t.date,{day:'numeric',month:'long'})}${icon('next',15)}</button>`:''}
    <button class="timeline-row ${t.completed?'event-done':''} ${plan?'is-plan':t.important?'is-pinned':''}" data-go="${plan?'day:'+t.date:'item:'+t.id}">
    <b>${plan?'План':t.time}</b><i></i><span class="entrycopy"><strong>${esc(title)}</strong>
    <small>${plan?(t.tasks.length?'Задачи · '+done+' из '+t.tasks.length:grades[t.grade]||'План дня'):
      [t.completed?'Выполнено':t.important?'Важное':'Событие',t.series?'Серия':'',t.alarm?reminderLabel(t.alarm):''].filter(Boolean).join(' · ')}</small></span>
    ${icon(plan?'tasks':t.completed?'check':t.important?'pin':t.series?'recurrence':'clock',18)}</button>`;
  }).join('')+(schedule.length<data.length?`<button class="light full" data-go="moreSchedule">Показать ещё · ${data.length-schedule.length}</button>`:'');
}
function scheduleView(list){
  const data=scheduled(list),events=data.filter(t=>t.type==='event');
  return `<section class="panel calendar schedule">${monthBar()}
    <div class="sectionhead"><h2>Расписание</h2>
      <button class="link" data-go="event">${icon('plus',17)}Событие</button></div>
    <div class="chips schedule-filters">${[['all','Всё'],['events','События'],['pinned','Важные'],['pending','В плане']].map(([k,label])=>
      `<button class="${scheduleFilter===k?'on':''}" aria-pressed="${scheduleFilter===k}" data-go="scopeSchedule:${k}">${label}</button>`).join('')}</div>
    ${!example&&events.length?`<button class="link agenda-export" data-go="exportSchedule">${icon('export',16)}В календарь телефона · ${events.length}</button>`:''}
    <div id="scheduleRows">${scheduleRows(data)}</div></section>`;
}
function confirmScheduleExport(){
  const events=scheduled(entries()).filter(e=>e.type==='event');
  if(example||!events.length)return;
  modal('Экспорт расписания',`<p>Событий в файле .ics — ${events.length}. В него войдут время, названия, заметки и напоминания выбранных событий. Планы дня останутся в TradeDay.</p>
    <p class="hint">Уведомления зависят от настроек календаря телефона. Если добавить файл повторно, в календаре могут появиться дубликаты.</p>
    <button class="primary full" id="saveSchedule">Сохранить .ics</button>`);
  $('#saveSchedule').onclick=()=>exportEvents(events).catch(e=>showError(e.message));
}
