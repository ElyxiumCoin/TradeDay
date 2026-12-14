'use strict';

const grades={followed:'По плану',mixed:'С отклонениями',missed:'Вне плана'};
const planOf=(day,data=db())=>data.plans.find(p=>p.date===day);
const plansInView=()=>{
  const [from,to]=interval();
  return db().plans.filter(p=>p.date>=from&&p.date<=to).sort((a,b)=>b.date.localeCompare(a.date));
};
const sessionFor=(day,data=db())=>{
  const plan=planOf(day,data);
  return plan?Ledger.sessions([plan],data.entries).get(day):null;
};
const sessionLabel=row=>row.exceeded?'Лимит превышен':row.reached?'Лимит достигнут':'';
function sessionStatus(row){
  if(!row)return 'Создать';
  if(row.reached)return sessionLabel(row);
  if(row.plan.tasks.length)return row.done+' из '+row.plan.tasks.length;
  return grades[row.plan.grade]||'Открыть';
}
function planRing(done,total){
  const arc=total?done/total*100:0;
  return `<svg class="task-ring" viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
    <circle cx="18" cy="18" r="15" stroke="currentColor" opacity=".19"/>
    <circle cx="18" cy="18" r="15" pathLength="100" stroke="currentColor" stroke-dasharray="${arc} 100" transform="rotate(-90 18 18)"/>
    <path d="m11.5 18 4.5 4.5 8.5-9" stroke="currentColor" stroke-linejoin="round"/></svg>`;
}
function dayLauncher(){
  const day=focusDate(),row=sessionFor(day);
  const when=day===today()?'сегодня':dateText(day);
  return `<button class="day-launch ${row?.reached?'warn':''}" data-go="${row||example?'day':'editPlan'}:${day}">
    ${row?.plan.tasks.length?planRing(row.done,row.plan.tasks.length):icon('tasks',20)}
    <strong>План на ${when}</strong><span>${sessionStatus(row)}</span>${icon('next',16)}</button>`;
}
function quickActions(){
  const date=example?today():focusDate();
  const actions=[
    ['add:'+(date>today()?today():date),'chart','Закрытая сделка','Записать результат и комиссию'],
    ['position:'+(date>today()?today():date),'position','Открытая позиция','Сохранить вход и объём'],
    ['event:'+date,'calendar','Событие','Добавить в календарь'],
    ['editPlan:'+date,'tasks','План дня','Задачи, лимиты и итоги'],
    ['importTrades','importFile','Импорт CSV','Загрузить несколько сделок']
  ];
  modal('Новая запись',`<p class="quick-account">Личный счёт · ${esc(own.name)} · ${own.currency}</p>
    <div class="quick-menu">${actions.map(([go,ico,label,description])=>`<button data-go="${go}"><i>${icon(ico,22)}</i>
    <span><strong>${label}</strong><small>${description}</small></span>${icon('next',18)}</button>`).join('')}</div>`);
}
function dayPlanPanel(day){
  const row=sessionFor(day);
  if(!row){
    if(example)return '<button class="light full" data-go="mine">Перейти к личному календарю</button>';
    return `<button class="plan-add full" data-go="editPlan:${day}">${icon('tasks',20)}Создать план дня${icon('plus',18)}</button>`;
  }
  const p=row.plan;
  const meter=(label,value,max,used)=>`<div class="one-limit ${used>=max?'warn':''}"><small>${label}</small>
    <strong>${value}</strong><span class="bar"><i style="width:${Math.min(100,used/max*100)}%"></i></span></div>`;
  return `<section class="session-card">
    <div class="sectionhead"><h2>План дня</h2>${example?'<small>Демо</small>':action('editPlan:'+day,'edit','Изменить план')}</div>
    ${p.focus?`<p>${esc(p.focus)}</p>`:''}
    ${p.maxLoss||p.maxTrades?`<div class="limit-grid">
      ${p.maxTrades?meter('Сделки',row.n+' / '+p.maxTrades,p.maxTrades,row.n):''}
      ${p.maxLoss?meter('Убыток за день',cash(-row.low,'plain')+' / '+cash(p.maxLoss,'plain'),p.maxLoss,-row.low):''}
    </div><small class="limit-help">${row.reached?`<b class="warn">${sessionLabel(row)}. </b>`:''}Убыток рассчитан по самой низкой точке результата с начала дня.</small>`:''}
    ${p.tasks.length?`<div class="task-list">${p.tasks.map((task,i)=>`<button type="button" role="checkbox" aria-checked="${task.done}" data-go="toggleTask:${day}:${i}" ${example?'disabled':''}>
      <i>${task.done?icon('check',15):''}</i><span>${esc(task.label)}</span></button>`).join('')}</div>`:''}
    ${p.grade?`<span class="grade ${p.grade}">${grades[p.grade]}</span>`:''}
    ${p.review?`<p class="review">${esc(p.review)}</p>`:''}
    ${!example&&day<=today()&&!p.grade&&!p.review?`<button class="link finish-day" data-go="reviewDay:${day}">Подвести итоги ${icon('next',16)}</button>`:''}
  </section>`;
}
function taskEditor(t={label:'',done:false}){
  return `<div class="task-edit"><input type="checkbox" aria-label="Выполнено" ${t.done?'checked':''}>
    <input type="text" maxlength="100" aria-label="Задача" placeholder="Введите задачу" value="${esc(t.label)}">
    ${action('removeTask','close','Убрать задачу','remove-task',17)}</div>`;
}
function editPlan(day,review=false){
  if(!validDate(day))return;
  const old=planOf(day,own);
  const previous=own.plans.filter(p=>p.date<day&&(p.focus||p.tasks.length||p.maxTrades||p.maxLoss)).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const p=old||{date:day,focus:'',maxLoss:0,maxTrades:0,tasks:[],grade:'',review:''};
  const options=Object.entries(grades).map(([v,label])=>`<option value="${v}" ${p.grade===v?'selected':''}>${label}</option>`);
  modal('План на '+dateText(day,{day:'numeric',month:'long'}),`<form id="planForm" data-journal>
    <p class="quick-account">${esc(own.name)} · ${day.split('-').reverse().join('.')}</p>
    ${!old?`<button type="button" class="light full" id="reusePlan">${icon('copy',18)}${previous?'Скопировать план за '+dateText(previous.date):'Добавить пример задач'}</button>`:''}
    <label>Цель дня<textarea name="focusText" maxlength="500" rows="2" placeholder="На чём сосредоточиться?">${esc(p.focus)}</textarea></label>
    <div class="two">
      ${input('Лимит сделок','maxTrades',p.maxTrades||'','placeholder="Без лимита" maxlength="4" inputmode="numeric"')}
      ${input('Лимит убытка, '+Model.currencies[own.currency],'maxLoss',p.maxLoss?p.maxLoss/100:'','placeholder="Без лимита" maxlength="14" inputmode="decimal"')}
    </div>
    <p class="calc-hint">Лимиты служат для самопроверки. Каждое частичное закрытие считается отдельной сделкой.</p>
    <h3>Чек-лист</h3><div id="taskEditors">${p.tasks.length?p.tasks.map(taskEditor).join(''):taskEditor()}</div>
    <button type="button" class="link add-task" id="addTask">${icon('plus',17)}Добавить задачу</button>
    <section id="dayReview" ${day>today()?'hidden':''}>
      <h3>Итоги дня</h3>
      <label>Как прошёл день?<select name="grade"><option value="">Без оценки</option>${options.join('')}</select></label>
      <label>Выводы<textarea name="review" maxlength="2000" rows="3" placeholder="Что получилось и что изменить завтра?">${esc(p.review)}</textarea></label>
    </section>
    ${old?`<button class="link danger remove-plan" type="button" data-go="removePlan:${day}">${icon('trash',17)}Удалить план</button>`:''}
    <button class="primary full" type="submit">Сохранить план</button>
  </form>`);
  const form=$('#planForm'),tasks=$('#taskEditors');
  const update=()=>{$('#addTask').hidden=tasks.children.length>=8};
  update();
  if(review)$('#dayReview').scrollIntoView({block:'center'});
  if($('#reusePlan'))$('#reusePlan').onclick=e=>{
    if(previous){
      const copy=Ledger.copyPlan(previous,day);
      form.elements.focusText.value=copy.focus;
      form.elements.maxLoss.value=copy.maxLoss?copy.maxLoss/100:'';
      form.elements.maxTrades.value=copy.maxTrades||'';
      tasks.innerHTML=copy.tasks.map(taskEditor).join('');
    }else{
      tasks.innerHTML=['Проверить календарь событий','Записать условия входа','Разобрать результаты'].map(label=>taskEditor({label})).join('');
    }
    e.currentTarget.hidden=true;update();markEdited();
  };
  const disableCopy=()=>{if($('#reusePlan'))$('#reusePlan').hidden=true};
  form.oninput=disableCopy;
  $('#addTask').onclick=()=>{
    if(tasks.children.length>=8)return;
    tasks.insertAdjacentHTML('beforeend',taskEditor());
    tasks.lastElementChild.querySelector('[type=text]').focus();
    update();disableCopy();
  };
  tasks.onclick=e=>{
    const button=e.target.closest('[data-go="removeTask"]');
    if(!button)return;
    button.parentElement.remove();update();markEdited();disableCopy();
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const v=Object.fromEntries(new FormData(form));
    const maxLoss=cents(v.maxLoss||'0');
    if(!/^\d{0,4}$/.test(v.maxTrades)||!Number.isFinite(maxLoss))return showError('Проверьте лимиты. Число сделок должно быть целым, сумму укажите без знака.');
    const list=[...tasks.children].map(node=>({label:node.querySelector('[type=text]').value.trim(),done:node.querySelector('[type=checkbox]').checked})).filter(t=>t.label);
    const plan={date:day,focus:v.focusText.trim(),tasks:list,maxLoss,maxTrades:Number(v.maxTrades),grade:v.grade,review:v.review.trim()};
    if(!plan.focus&&!plan.tasks.length&&!plan.maxLoss&&!plan.maxTrades&&!plan.grade&&!plan.review)return showError('Заполните хотя бы одно поле плана.');
    try{
      await persist({...own,plans:[...own.plans.filter(x=>x.date!==day),plan]});
      if(example){example=false;saveView();page='calendar'}
      if(page==='book'){subset=null;query='';filter='plan'}
      closeSheet();daySheet(day);
    }catch(err){showError(err.message)}
  };
}
async function toggleTask(day,index){
  const row=planOf(day);
  if(example||!row?.tasks[index])return;
  const tasks=row.tasks.map((t,i)=>i===Number(index)?{...t,done:!t.done}:t);
  const scroll=sheet.scrollTop;
  await persist({...own,plans:own.plans.map(p=>p.date===day?{...p,tasks}:p)});
  daySheet(day);sheet.scrollTop=scroll;
}
async function deletePlan(day){
  if(example||!planOf(day))return;
  await persist({...own,plans:own.plans.filter(p=>p.date!==day)});
  daySheet(day);
}
function planRows(list){
  const q=query.trim().toLowerCase();
  const found=plansInView().filter(p=>[p.date,p.focus,p.review,grades[p.grade],...p.tasks.map(t=>t.label)].join(' ').toLowerCase().includes(q));
  if(!found.length)return q?empty('Планов не найдено','Измените запрос или сбросьте поиск.','Сбросить','reset'):
    empty('Планов пока нет','Выберите день в календаре, чтобы составить план.',example?'Мой календарь':'Создать план',example?'mine':'editPlan:'+focusDate());
  return [...Ledger.sessions(found,list).values()].map(r=>`<button class="entry plan-row" data-go="day:${r.plan.date}">
    ${planRing(r.done,r.plan.tasks.length)}<span class="entrycopy">
    <strong>${cap(dateText(r.plan.date,{weekday:'short',day:'numeric',month:'long'}))}</strong>
    <small class="${r.reached?'warn':''}">${esc(sessionLabel(r)||grades[r.plan.grade]||r.plan.focus||sessionStatus(r))}</small></span>
    <b class="${cls(r.pnl)}">${r.n?cash(r.pnl):'—'}</b>${icon('next',17)}</button>`).join('');
}
function disciplineReport(trades){
  const rows=[...Ledger.sessions(plansInView(),trades).values()];
  if(!rows.length)return '';
  const past=rows.filter(r=>r.plan.date<=today());
  const tasks=past.flatMap(r=>r.plan.tasks),done=tasks.filter(t=>t.done).length;
  const limited=past.filter(r=>r.plan.maxTrades||r.plan.maxLoss);
  const graded=past.filter(r=>r.plan.grade);
  const ratio=(n,total)=>total?n+' / '+total:'—';
  return `<section class="panel discipline">
    <div class="sectionhead"><h2>Дисциплина</h2><button class="link" data-go="plans">Все планы ${icon('next',16)}</button></div>
    <div class="discipline-stats">${planRing(done,tasks.length)}
      <div><small>Задачи</small><b>${ratio(done,tasks.length)}</b></div>
      <div><small>Дни по плану</small><b>${ratio(graded.filter(r=>r.plan.grade==='followed').length,graded.length)}</b></div>
      <div><small>Превышения</small><b>${ratio(limited.filter(r=>r.exceeded).length,limited.length)}</b></div>
    </div>
    <p class="calc-hint">До сегодняшнего дня включительно. Дни по плану считаются среди дней с оценкой, превышения — среди дней с лимитами.</p>
    ${limited.filter(r=>r.exceeded).slice(0,3).map(r=>`<button class="pair" data-go="day:${r.plan.date}"><span>${dateText(r.plan.date)} · Лимит превышен</span><b class="${cls(r.pnl)}">${cash(r.pnl)}</b></button>`).join('')}
  </section>`;
}
