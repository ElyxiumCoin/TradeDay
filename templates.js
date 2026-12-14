'use strict';
const byTemplate=id=>own.templates?.find(t=>t.id===id);
function templateList(day){
  if(example||!validDate(day))return;
  const templates=own.templates||[],p=planOf(day,own);
  const hasPlan=p&&(p.focus||p.tasks.length||p.maxTrades||p.maxLoss);
  modal('Шаблоны планов',`<p class="quick-account">${esc(own.name)} · ${fullDate(day)}</p>
    <p class="hint">Выберите один день или несколько недель. Существующие планы сохранятся.</p>
    ${templates.map(t=>`<div class="template-item"><button data-go="useTemplate:${day}:${t.id}">
      <i>${icon('tasks',20)}</i><span class="entrycopy"><strong>${esc(t.name)}</strong>
      <small>Задач · ${t.tasks.length}${t.maxTrades?' · Лимит сделок '+t.maxTrades:''}</small></span>${icon('next',16)}</button>
      ${action('editTemplate:'+day+':'+t.id,'edit','Изменить шаблон «'+esc(t.name)+'»')}</div>`).join('')}
    <button class="primary full" data-go="editTemplate:${day}">${icon('plus',18)}Новый шаблон</button>
    ${hasPlan?`<button class="light full" data-go="fromPlan:${day}">${icon('copy',17)}Из плана за ${dateText(day)}</button>`:''}
    <p class="calc-hint">В шаблон входят цель, лимиты и список задач. Отметки о выполнении и итоги дня остаются в исходном плане.</p>`);
}
function templateEditor(day,id,fromDay=false){
  if(example||!validDate(day))return;
  const old=id?byTemplate(id):null;
  if(id&&!old)return;
  const p=fromDay?planOf(day,own):null;
  const values=old||(p?Routines.asTemplate(p,'План','preview'):null)||{focus:'',maxTrades:0,maxLoss:0,tasks:[]};
  const labels=values.tasks;
  modal(old?'Изменить шаблон':'Новый шаблон',`<form id="templateForm" data-journal autocomplete="off">
    ${input('Название','name',old?.name,'required maxlength="40" placeholder="Например, Утро"')}
    <label>Цель дня<textarea name="focusText" rows="2" maxlength="500" placeholder="Необязательно">${esc(values.focus)}</textarea></label>
    <div class="two">
      ${input('Лимит сделок','maxTrades',values.maxTrades||'','inputmode="numeric" maxlength="4" placeholder="Без лимита"')}
      ${input('Лимит убытка, '+curr(),'maxLoss',values.maxLoss?values.maxLoss/100:'','inputmode="decimal" maxlength="14" placeholder="Без лимита"')}
    </div>
    <h3>Чек-лист</h3><div id="templateTasks"></div>
    <button type="button" class="link add-task" id="newTask">${icon('plus',16)}Добавить задачу</button>
    ${old?`<p class="calc-hint">Изменения применятся только к будущим копиям.</p>
      <button type="button" id="deleteTemplate" class="link danger remove-plan">Удалить шаблон</button>
      <div class="notice" hidden id="confirmTemplate">Удалить шаблон? Готовые планы сохранятся.
        <div class="buttons"><button type="button" id="keepTemplate" class="light">Оставить</button>
        <button type="button" class="light danger" data-go="dropTemplate:${day}:${id}">Удалить</button></div></div>`:''}
    <button class="primary full" type="submit">Сохранить шаблон</button></form>`);
  const form=$('#templateForm'),tasks=$('#templateTasks'),add=$('#newTask');
  function push(label){
    if(tasks.children.length>=8)return;
    tasks.insertAdjacentHTML('beforeend',`<div class="task-edit"><input type="text" maxlength="100" aria-label="Задача" value="${esc(label)}" placeholder="Введите задачу">
      <button type="button" aria-label="Убрать задачу" class="remove-task">${icon('close',17)}</button></div>`);
    add.hidden=tasks.children.length>=8;
  }
  (labels.length?labels:['']).forEach(push);
  add.onclick=()=>{push('');tasks.lastElementChild.querySelector('input').focus()};
  tasks.onclick=e=>{
    const btn=e.target.closest('.remove-task');if(!btn)return;
    btn.parentElement.remove();add.hidden=false;markEdited();
  };
  if(old){
    $('#deleteTemplate').onclick=()=>{$('#confirmTemplate').hidden=false;sheet.scrollTop=sheet.scrollHeight};
    $('#keepTemplate').onclick=()=>{$('#confirmTemplate').hidden=true};
    form.oninput=()=>{$('#confirmTemplate').hidden=true};
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const v=Object.fromEntries(new FormData(form));
    const row={id:old?.id||Ledger.uniqueId(),name:v.name.trim(),focus:v.focusText.trim(),
      maxTrades:Number(v.maxTrades),maxLoss:cents(v.maxLoss||'0'),tasks:[...tasks.querySelectorAll('input')].map(i=>i.value.trim()).filter(Boolean)};
    if(!row.name)return showError('Введите название шаблона.');
    if(!/^\d{0,4}$/.test(v.maxTrades)||!Number.isFinite(row.maxLoss))return showError('Проверьте лимиты.');
    if(!row.tasks.length&&!row.focus&&!row.maxLoss&&!row.maxTrades)return showError('Добавьте цель, задачу или лимит.');
    try{
      await persist(Routines.putTemplate(own,row));
      render();applyTemplateDialog(day,row.id,true);
    }catch(err){showError(err.message)}
  };
}
async function dropTemplate(day,id){
  if(example||!byTemplate(id))return;
  const before=own;
  await persist({...before,templates:before.templates.filter(t=>t.id!==id)});
  closeSheet();render();toast('Шаблон удалён',before);
}
function applyTemplateDialog(day,id,saved=false){
  const t=byTemplate(id);
  if(!t||example||!validDate(day))return;
  const single=weekNames.map((_,i)=>i),work=[0,1,2,3,4];
  modal('Планирование',`<form id="planSeries">
    ${saved?'<p class="template-ok">'+icon('check',17)+'Шаблон сохранён</p>':''}
    <h2>${esc(t.name)}</h2>
    ${t.focus?`<p class="hint">${esc(t.focus)}</p>`:''}
    ${t.tasks.length?`<ul class="template-preview">${t.tasks.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`:''}
    ${t.maxTrades||t.maxLoss?`<p class="calc-hint">Лимиты · ${[t.maxTrades?tradeCount(t.maxTrades):'',t.maxLoss?cash(t.maxLoss,'plain'):'' ].filter(Boolean).join(' · ')}</p>`:''}
    <div class="two">
      ${input('С','from',day,'type="date" min="1900-01-01" max="2199-12-31" required')}
      ${input('По','to',day,'type="date" min="1900-01-01" max="2199-12-31" required')}
    </div>
    <div class="time-presets">${[[1,'Один день'],[7,'7 дней'],[30,'30 дней']].map(([n,l])=>`<button type="button" data-span="${n}">${l}</button>`).join('')}</div>
    <div class="sectionhead"><h3>Дни недели</h3><button type="button" class="link" id="workdays">Будни</button><button type="button" class="link" id="everyday">Все</button></div>
    <div class="week-picker">${weekNames.map((label,i)=>`<button type="button" data-weekday="${i}" aria-pressed="true">${label}</button>`).join('')}</div>
    <output id="planPreview" aria-live="polite"></output>
    <button class="primary full" type="submit" id="confirmPlans">Добавить планы</button>
    <button class="light full" type="button" data-go="templates:${day}">К шаблонам</button></form>`);
  let days=single.slice();
  const form=$('#planSeries'),f=form.elements,output=$('#planPreview'),save=$('#confirmPlans');
  function preview(){
    $('#error').textContent='';save.disabled=true;save.textContent='Добавить планы';
    for(const b of form.querySelectorAll('[data-weekday]'))b.setAttribute('aria-pressed',String(days.includes(Number(b.dataset.weekday))));
    try{
      const {dates,skipped}=Routines.planDates(own,f.from.value,f.to.value,days);
      const display=dates.length>6?[...dates.slice(0,4),'',dates.at(-1)]:dates;
      const sameYear=dates[0]?.slice(0,4)===dates.at(-1)?.slice(0,4);
      output.innerHTML=`<strong>Новых планов · ${dates.length}</strong>
        ${display.length?`<small>${display.map(d=>d?dateText(d,sameYear?undefined:{day:'numeric',month:'short',year:'numeric'}):'…').join(' · ')}</small>`:''}
        <small>${skipped.length?'Уже есть план, пропустим · '+skipped.length:'Существующие планы сохранятся.'}</small>`;
      save.disabled=!dates.length;save.textContent=dates.length===1?'Добавить план':'Добавить планы · '+dates.length;
    }catch(err){output.textContent=err.message}
  }
  for(const b of form.querySelectorAll('[data-span]'))b.onclick=()=>{
    if(!validDate(f.from.value))return showError('Выберите начало периода.');
    f.to.value=Model.addDays(f.from.value,Number(b.dataset.span)-1);
    if(b.dataset.span==='1')days=single.slice();
    preview();
  };
  for(const b of form.querySelectorAll('[data-weekday]'))b.onclick=()=>{
    const n=Number(b.dataset.weekday);
    days=days.includes(n)?days.filter(i=>i!==n):[...days,n];preview();
  };
  $('#workdays').onclick=()=>{days=work.slice();preview()};
  $('#everyday').onclick=()=>{days=single.slice();preview()};
  form.oninput=preview;preview();
  form.onsubmit=async e=>{
    e.preventDefault();if(save.disabled)return;
    const before=own;
    try{
      const {data,dates}=Routines.applyTemplate(before,id,f.from.value,f.to.value,days);
      await persist(data);switchCalendar('desk',dates[0]);toast(dates.length===1?'План добавлен':'Добавлено планов · '+dates.length,before);
    }catch(err){showError(err.message)}
  };
}
function carryDialog(day){
  if(example)return;
  const {from,labels,room}=Routines.carryOptions(own,day);
  if(!labels.length||!room)return;
  modal('Незавершённые задачи',`<form id="carryForm">
    <p class="quick-account">${fullDate(from)} → ${fullDate(day)}</p>
    <p class="hint">Выберите задачи для нового дня. Исходный план и его отметки сохранятся.</p>
    ${labels.map((label,i)=>`<label class="checkbox"><input type="checkbox" name="pick" value="${i}" ${i<room?'checked':''}><span>${esc(label)}</span></label>`).join('')}
    <p class="calc-hint">Свободных мест в плане · ${room}</p>
    <button type="submit" class="primary full">Скопировать задачи</button></form>`);
  const f=$('#carryForm');
  f.onsubmit=async e=>{
    e.preventDefault();
    const selection=new FormData(f).getAll('pick').map(Number),before=own;
    try{
      await persist(Routines.carry(before,day,selection));
      closeSheet();render();toast('Скопировано задач · '+selection.length,before);
    }catch(err){showError(err.message)}
  };
}
