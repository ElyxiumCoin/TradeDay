'use strict';
// Only the balance view includes deposits and withdrawals.
let calendarMetric='money',reviewGroup='mistake';
const reviewLabels=Reflections.dictionaries;
const isReviewFilter=()=>!!subset&&Object.hasOwn(reviewLabels,subset.kind);

function compactBalance(v,tiny=false){
  if(hidden)return '••••';
  const amount=Math.abs(v)/100;
  const [scale,unit]=amount>=1e12?[1e12,'T']:amount>=1e9?[1e9,'B']:amount>=1e6?[1e6,'M']:amount>=1e3?[1e3,'k']:[1,''];
  const places=unit?(amount/scale<100&&amount%scale?1:0):amount<10&&amount%1?2:0;
  return (v<0?'−':'')+(tiny?'':curr())+ru(amount/scale,places)+unit;
}
function calendarDisplay(s,money,small){
  if(calendarMetric==='balance'){
    money=compactBalance(s.balance);
    small=compactBalance(s.balance,true);
  }
  if(calendarMetric==='money'||calendarMetric==='balance')return `<span class="dval"><span>${money}</span><span>${small}</span></span>`;
  return `<span class="cell-detail">${calendarMetric==='win'?Math.round(100*s.won/s.n)+'%':Reflections.progressLabel(s,99)}</span>`;
}
function metricColor(s,pnl){
  if(!s)return '';
  if(calendarMetric==='balance')return cls(s.change);
  if(calendarMetric==='money')return cls(pnl);
  if(calendarMetric==='win')return 'win-cell';
  return s.done===s.n?'complete-cell':s.done?'partial-cell':'pending-cell';
}
function metricIntensity(s,pnl,peak){
  if(!s)return 0;
  if(calendarMetric==='win')return 8+Math.round(29*s.won/s.n);
  if(calendarMetric==='review')return 12+Math.round(15*s.done/s.n);
  return hidden?16:10+Math.round(17*Math.abs(calendarMetric==='balance'?s.change:pnl)/peak);
}
function metricLabel(s,pnl){
  if(calendarMetric==='win')return 'винрейт '+ru(100*s.won/s.n,1)+'%';
  if(calendarMetric==='review')return 'разобрано '+s.done+' из '+s.n;
  if(calendarMetric==='balance')return 'баланс '+cash(s.balance,'plain')+', изменение '+cash(s.change);
  return cash(pnl);
}
function metricBar(hasPlans){
  const choices=[['money','Итог'],['balance','Баланс'],['win','Винрейт'],['review','Разбор']];
  const labels=calendarMetric==='review'?'<span><i></i>Готово</span><span><i></i>В работе</span><span><i></i>Без разбора</span>':
    calendarMetric==='balance'?'<span><i></i>Рост</span><span><i></i>Снижение</span><span class="balance-key">С учётом переводов</span>':
    calendarMetric==='win'?'<span class="win-key"><i></i>Доля прибыльных сделок</span>':
    '<span><i></i>Прибыль</span><span><i></i>Убыток</span>';
  return `<div class="calendar-options">${viewSwitch('metric',choices,calendarMetric,'Показатель в календаре')}
    <div class="legend key-${calendarMetric}">${labels}
    ${calendarMetric==='review'||calendarMetric==='balance'?'':`<span><i class="eventdot"></i>Событие</span>`}
    ${hasPlans&&calendarMetric==='money'?'<button class="plan-key" data-go="plans"><i></i>Планы</button>':''}</div></div>`;
}
function starToggle(t){
  if(example&&!t.favorite)return '';
  return `<button type="button" data-go="star:${t.id}" class="star-toggle" aria-pressed="${!!t.favorite}" aria-label="${t.favorite?'Убрать из избранного':'Добавить в избранное'}" ${example?'disabled':''}>${icon('star',22)}</button>`;
}
async function toggleFavorite(id){
  const t=item(id);
  if(example||t?.type!=='trade')return;
  const scroll=sheet.scrollTop;
  await persist(Reflections.annotate(own,id,{favorite:!t.favorite}));
  render();
  if(sheet.open){detail(id);sheet.scrollTop=scroll}
  else toast(t.favorite?'Убрано из избранного':'В избранном');
}
function reviewSummary(t){
  const r=t.reflection;
  if(!r)return example?'':`<button class="light full review-cta" data-go="reflect:${t.id}">${icon('review',19)}Разобрать сделку${icon('next',16)}</button>`;
  const bits=[Reflections.grades[r.grade],Reflections.moods[r.mood],...r.errors.map(k=>Reflections.mistakes[k])].filter(Boolean);
  return `<section class="review-summary">
    <div class="sectionhead"><h3>Разбор сделки</h3>${example?'':action('reflect:'+t.id,'edit','Изменить разбор')}</div>
    <div class="reflection-labels">${bits.map(s=>`<span>${esc(s)}</span>`).join('')}</div>
    ${r.lesson?`<p>${esc(r.lesson)}</p>`:''}</section>`;
}
function tradeMarker(t){
  if(t.type!=='trade')return '';
  return (t.favorite?`<i class="star-label">${icon('star',14)}</i>`:'')+
    (t.reflection?`<i class="review-label" title="Сделка разобрана">${icon('check',14)}</i>`:'');
}
function reviewQueue(scope,date){
  if(example)return;
  const list=scope==='book'?filteredHistory().rows:entries().filter(t=>scope!=='day'||t.date===date).reverse();
  const ids=list.filter(t=>t.type==='trade'&&!t.reflection).map(t=>t.id);
  if(!ids.length)return showError('Все сделки в этой подборке уже разобраны.');
  reviewEditor(ids[0],{ids,index:0,day:scope==='day'?date:''});
}
function reviewEditor(id,queue=null){
  const t=item(id);
  if(example||t?.type!=='trade')return;
  const r=t.reflection;
  const choices=(dict,field,chosen,kind='radio')=>`<div class="review-inputs ${field}">
    ${Object.entries(dict).map(([key,text])=>`<label><input type="${kind}" name="${field}" value="${key}" ${chosen.includes(key)?'checked':''}><span>${text}</span></label>`).join('')}</div>`;
  const next=queue&&queue.index+1<queue.ids.length;
  modal('Разбор сделки',`<form id="reviewForm" data-journal autocomplete="off">
    <div class="review-identity">${coin(t)}<span class="entrycopy"><strong>${esc(t.symbol)}</strong><small>${direction(t)} · ${t.date.split('-').reverse().join('.')} · ${t.time}</small></span>
      <b class="${cls(net(t))}">${cash(net(t),'full')}</b></div>
    ${queue?`<div class="queue-progress"><small>Сделка ${queue.index+1} из ${queue.ids.length}</small><span class="bar"><i style="width:${100*(queue.index+1)/queue.ids.length}%"></i></span></div>`:''}
    ${t.strategy||t.note?`<details class="source-note"><summary>${t.strategy?esc(t.strategy):'Заметка к сделке'}</summary><p>${esc(t.note||'Заметки нет')}</p></details>`:''}
    <fieldset><legend>Как прошла сделка?</legend><p role="alert" class="error" id="gradeWarning" hidden>Выберите один из трёх вариантов.</p>${choices(Reflections.grades,'grade',[r?.grade])}</fieldset>
    <fieldset><legend>Эмоция</legend>${choices(Reflections.moods,'mood',[r?.mood],'checkbox')}</fieldset>
    <fieldset><legend>Ошибки <small>Можно выбрать несколько</small></legend>${choices(Reflections.mistakes,'errors',r?.errors||[],'checkbox')}</fieldset>
    <label>Вывод<textarea name="lesson" rows="2" maxlength="1000" placeholder="Что повторить или изменить?">${esc(r?.lesson||'')}</textarea></label>
    <label class="checkbox favorite-option"><input name="favorite" type="checkbox" ${t.favorite?'checked':''}>${icon('star',18)}В избранное</label>
    ${r?`<button class="link danger clear-reflection" type="button" id="removeReflection">Удалить разбор</button>
      <div class="notice" id="removePrompt" hidden>Удалить только разбор? Сама сделка и избранное сохранятся.
        <div class="buttons"><button class="light" type="button" id="cancelRemove">Отмена</button>
        <button class="light danger" type="button" data-go="clearReview:${id}">Удалить</button></div></div>`:''}
    <div class="review-save ${next?'multi':''}">${next?'<button type="submit" class="light">Сохранить</button>':''}
      <button type="submit" class="primary" value="${next?'next':'save'}">${next?'Сохранить и далее':'Сохранить разбор'}${next?icon('next',17):''}</button></div>
    </form>`);
  const form=$('#reviewForm');
  if(r){
    $('#removeReflection').onclick=()=>{$('#removePrompt').hidden=false;sheet.scrollTop=sheet.scrollHeight};
    $('#cancelRemove').onclick=()=>{$('#removePrompt').hidden=true};
  }
  form.oninput=e=>{
    $('#error').textContent='';
    if(e.target.name==='grade')$('#gradeWarning').hidden=true;
    if(r)$('#removePrompt').hidden=true;
    if(e.target.name==='mood'&&e.target.checked){
      for(const input of form.querySelectorAll('[name=mood]'))if(input!==e.target)input.checked=false;
    }
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    const fields=new FormData(form),grade=fields.get('grade');
    if(!grade){
      client.haptic('error');
      $('#gradeWarning').hidden=false;
      form.querySelector('.grade input').focus({preventScroll:true});
      $('#gradeWarning').scrollIntoView({block:'center'});
      return;
    }
    const reflection={grade,mood:fields.get('mood')||'',errors:fields.getAll('errors'),lesson:fields.get('lesson').trim()};
    try{
      await persist(Reflections.annotate(own,id,{favorite:fields.has('favorite'),reflection}));
      render();
      if(next&&e.submitter?.value==='next'){
        const index=queue.index+1;
        return reviewEditor(queue.ids[index],{...queue,index});
      }
      if(!queue)return detail(id);
      if(queue.day)return returnToDay(queue.day);
      closeSheet();toast(next?'Разбор сохранён':'Подборка разобрана');
    }catch(err){showError(err.message)}
  };
}
async function clearReview(id){
  if(example||!item(id)?.reflection)return;
  const before=own;
  await persist(Reflections.annotate(own,id,{reflection:undefined}));
  closeSheet();render();toast('Разбор удалён',before);
}
function dayReviewButton(trades,day){
  const pending=trades.filter(t=>!t.reflection).length;
  if(!trades.length)return '';
  const title='Разобрано '+(trades.length-pending)+' из '+trades.length;
  const content=`${planRing(trades.length-pending,trades.length)}<span>${title}</span>`;
  return !example&&pending?`<button class="review-start" data-go="reviewBatch:day:${day}">${content}<b>Разобрать</b>${icon('next',15)}</button>`:
    `<div class="review-start">${content}<b>${example?'Демо':'Готово'}</b></div>`;
}

function reviewStats(trades){
  if(!trades.length)return `<section class="panel review-report">${empty('Пока нет сделок','Добавьте сделку или выберите другой период.')}</section>`;
  const s=Reflections.summarize(trades),done=s.status.done.n,pending=s.status.pending.n;
  const groups=s[reviewGroup],labels=reviewLabels[reviewGroup];
  const sorted=Object.keys(groups).filter(k=>groups[k].n>0).sort((a,b)=>groups[b].n-groups[a].n);
  const cards=[['pending','К разбору'],['errors','С ошибками'],['favorite','Избранное']];
  const percent=Reflections.progress({done,n:s.n});
  const hint={mistake:'Одна сделка может иметь несколько отметок. Итоги строк не суммируются.',
    mood:'Показаны только сделки, для которых вы отметили эмоцию.',
    grade:'Оценка сделки ведётся отдельно от оценки дня.'}[reviewGroup];
  return `<section class="panel review-report">
    <div class="review-count"><div class="review-donut" style="--done:${percent}%"><b>${percent}%</b></div>
      <div><h2>Разбор сделок</h2><p>Готово ${done} из ${s.n}</p>
        ${example?'<small>Пример на демо-счёте</small>':pending?`<button class="link" data-go="reviewBatch:period">${done?'Продолжить':'Начать'} разбор ${icon('next',17)}</button>`:'<small>Все сделки разобраны</small>'}</div>
    </div>
    <div class="review-counters">${cards.map(([k,title])=>`<button data-go="reviewList:status:${k}" ${!s.status[k].n?'disabled':''}>
      <small>${title}</small><strong>${s.status[k].n}</strong></button>`).join('')}</div>
    </section>
    <section class="panel review-report">
      ${viewSwitch('reviewGroup',[['mistake','Ошибки'],['mood','Эмоции'],['grade','План сделки']],reviewGroup,'Группировка разбора')}
      ${sorted.map(key=>{
        const row=groups[key];
        return `<button class="analysis-row" data-go="reviewList:${reviewGroup}:${key}">
          <strong>${labels[key]}</strong><b class="${cls(row.total)}">${cash(row.total)}</b>
          <span class="bar"><i style="width:${row.n/done*100}%"></i></span>
          <small>${tradeCount(row.n)} · Винрейт ${ru(row.won*100/row.n,1)}%</small>
          ${icon('next',15)}</button>`;
      }).join('')||`<p class="hint">${done?'За этот период таких отметок нет.':'Разберите первую сделку, чтобы увидеть статистику.'}</p>`}
      ${sorted.length?`<p class="calc-hint">Суммы после комиссий. ${hint}</p>`:''}</section>`;
}
function filterReviews(kind,key,fromReport=false){
  if(!Object.hasOwn(reviewLabels,kind)||!Object.hasOwn(reviewLabels[kind],key))return;
  if(fromReport){page='book';filter='all';query='';bookScope='period';resetJournalView()}
  if(filter==='plan'||filter==='event')filter='all';
  if(!fromReport){
    const rules=currentRules();
    for(const k of ['grade','mood','mistake','status','favorite'])delete rules[k];
    if(kind==='status'&&key==='favorite')rules.favorite=['yes'];
    else rules[kind]=[key];
    subset=asSubset(rules);
  }else subset={kind,value:key,label:reviewLabels[kind][key]};
  historyLimit=60;closeSheet();render(true);
}
function reviewFilters(){
  const rules=currentRules();
  for(const key of ['grade','mood','mistake','status','favorite'])delete rules[key];
  const rows=Planner.history(db(),bookRange(),filter==='event'||filter==='plan'?'trade':filter,query,TradeSets.compile(rules)).rows;
  const stats=Reflections.summarize(rows);
  const block=(kind,title)=>`<h3>${title}</h3><div class="review-filters">
    ${Object.entries(reviewLabels[kind]).map(([k,label])=>`<button type="button" data-go="reviewSet:${kind}:${k}"
      aria-pressed="${k==='favorite'?!!currentRules().favorite:!!currentRules()[kind]?.includes(k)}" ${stats[kind][k].n?'':'disabled'}>${label}<b>${stats[kind][k].n}</b></button>`).join('')}</div>`;
  modal('Фильтр сделок',`<p class="calc-hint">Выберите одну отметку взамен других отметок разбора и избранного. Остальные фильтры сохранятся.</p>
    ${subset?`<button class="light full" data-go="clearSelection">Снять все условия</button>`:''}
    ${block('status','Разбор и избранное')}${block('grade','План сделки')}${block('mood','Эмоция')}${block('mistake','Ошибки')}`);
}
function filteredHistory(){
  const test=subset?.kind==='selection'?TradeSets.compile(subset.rules):journalSubset;
  return Planner.history(db(),bookRange(),filter,query,test);
}
function journalTools(rows,totals){
  if(!totals.n)return '';
  const pending=rows.filter(t=>t.type==='trade'&&!t.reflection).length;
  return `<div class="review-tools">
    ${!example&&pending?`<button data-go="reviewBatch:book">${icon('review',17)}Разобрать · ${pending}</button>`:
      `<button data-go="reviewFilters">${icon('review',17)}Разобрано · ${totals.n-pending}</button>`}
    ${!example&&pending?`<button data-go="reviewFilters" aria-label="Фильтр по отметке">${icon('review',16)}Отметки</button>`:''}
    <button data-go="downloadMatches">${icon('export',16)}CSV · ${totals.n}</button></div>`;
}
function exportMatching(){
  const rows=filteredHistory().rows.filter(t=>t.type==='trade').reverse();
  if(!rows.length)return;
  const active=db(),name='TradeDay-'+(example?'demo-':'')+rows[0].date+'_'+rows.at(-1).date+'.csv';
  modal('Экспорт подборки',`<div class="daily"><b>${tradeCount(rows.length)}</b><span>${active.currency}</span></div>
    <p class="hint">${esc(active.name)} · ${rows[0].date.split('-').reverse().join('.')} — ${rows.at(-1).date.split('-').reverse().join('.')}</p>
    <p>В файл войдут все найденные сделки, включая строки за пределами экрана. CSV содержит суммы, инструменты и стратегии.</p>
    <label class="checkbox"><input type="checkbox" id="includePrivate">Заметки, избранное и разборы</label>
    ${hidden?'<p class="notice">Суммы скрыты на экране. В файле они будут видны.</p>':''}
    <button class="primary full" id="exportMatches">${icon('export',18)}Сохранить CSV</button>`);
  $('#exportMatches').onclick=()=>download(name,Model.csv({...active,entries:rows},$('#includePrivate').checked),'text/csv').catch(e=>showError(e.message));
}
function recentTrades(day){
  if(example)return '';
  const templates=Reflections.recent(own.entries);
  if(!templates.length)return '';
  return `<section class="recent-picks"><h3>Повторить сделку</h3><small>Суммы и цены заполняются заново</small>
    <div>${templates.map(t=>`<button data-go="recentTrade:${t.id}:${day}">${coin(t)}<strong>${esc(t.symbol)}</strong>
    <span class="${t.side}">${direction(t)}</span><small>${esc(t.strategy||(t.prices?'По ценам':'По сумме'))}</small></button>`).join('')}</div></section>`;
}
