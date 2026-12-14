'use strict';
let journalMode='list',breakdownBy='symbol',splitLimit=8;
const resetJournalView=()=>{journalMode='list';breakdownBy='symbol';splitLimit=8};
const scopeNames={period:'Период календаря',whole:'Вся история',last7:'Последние 7 дней',last30:'Последние 30 дней',last90:'Последние 90 дней',range:'Точные даты'};
const ruleNames={symbol:'Инструмент',strategy:'Стратегия',side:'Направление',outcome:'Итог',grade:'План сделки',status:'Разбор',
  favorite:'Избранное',mood:'Эмоция',mistake:'Ошибки',weekday:'Дни недели',hours:'Время закрытия',duration:'Длительность',slot:'Интервал'};
const ruleLabels={...reviewLabels,side:{long:'Лонг',short:'Шорт'},outcome:{win:'Прибыль',loss:'Убыток',flat:'В ноль'},
  weekday:weekNames,favorite:{yes:'Избранное'},duration:Object.fromEntries(PerformanceBook.bands)};
const builtInSets=[
  ['pending','Без разбора','review',{status:['pending']}],
  ['starred','Избранное','star',{favorite:['yes']}],
  ['errors','С ошибками','sliders',{status:['errors']}],
  ['flat','В ноль','minus',{outcome:['flat']}]
].map(([id,name,glyph,rules])=>({id,name,glyph,rules,scope:'whole',query:''}));
function ruleTitle(key,value){
  if(key==='hours')return pad(4*Number(value))+':00–'+pad(4*Number(value)+3)+':59';
  if(key==='slot'){
    const [bin,hour]=value.split('/').map(Number);
    return slotLabel(bin,hour);
  }
  if(key==='strategy')return value||'Без стратегии';
  if(key==='symbol')return value;
  return ruleLabels[key][value];
}
function currentRules(){
  const rules={};
  if(subset?.kind==='selection'){
    for(const [k,v] of Object.entries(subset.rules))rules[k]=v.slice();
  }else if(subset){
    if(subset.kind==='status'&&subset.value==='favorite')rules.favorite=['yes'];
    else rules[subset.kind]=[String(subset.value)];
  }
  return rules;
}
const asSubset=rules=>Object.keys(rules).length?{kind:'selection',rules}:null;
const specNow=()=>({scope:bookScope,dates:customRange,query,rules:currentRules()});
const setRows=spec=>TradeSets.select(db(),spec,interval(),weekNow(),Planner.matches);
function matchedSelection(){
  if(example||!db().selections||filter==='plan'||filter==='event'||filter==='all'&&!subset)return null;
  const spec=specNow();
  return db().selections.find(s=>TradeSets.same(s,spec));
}
function selectionName(){
  const match=matchedSelection();
  return match?`<button class="matched-set link" data-go="editSet:${match.id}">${icon('bookmark',16)}<span>${esc(match.name)}</span>${icon('edit',15)}</button>`:'';
}
function applySelection(spec,mode='list'){
  closeSheet();
  if(page!=='book')weekReturn=false;
  page='book';bookScope=spec.scope;customRange=spec.scope==='range'?spec.dates.slice():null;
  filter='trade';query=spec.query;subset=asSubset(spec.rules);
  historyLimit=60;splitLimit=8;journalMode=mode;render(true);
}
function quickFavorite(){
  const rules=currentRules();
  if(rules.favorite)delete rules.favorite;else rules.favorite=['yes'];
  if(rules.favorite)filter='trade';
  subset=asSubset(rules);historyLimit=60;splitLimit=8;render();
}
function ruleChips(){
  if(!subset)return '';
  if(subset.kind!=='selection')return `<button class="subset-tag" data-go="subsetOff">${esc(subset.label)}${icon('close',16)}</button>`;
  const items=Object.entries(subset.rules);
  return `<div class="set-chips">${items.map(([key,values])=>{
    const title=ruleTitle(key,values[0])+(values.length>1?' +'+(values.length-1):'');
    return `<button class="subset-tag" data-go="removeRule:${key}" aria-label="Снять фильтр «${esc(ruleNames[key])}»"><span>${esc(title)}</span>${icon('close',14)}</button>`;
  }).join('')}${items.length>1?'<button class="link" data-go="subsetOff">Снять все</button>':''}</div>`;
}
const quickGroups={win:'outcome',loss:'outcome',long:'side',short:'side'};
function chooseQuickFilter(key){
  const category=quickGroups[key];
  if(category){
    const rules=currentRules(),values=rules[category]||[];
    if(values.includes(key)){
      const rest=values.filter(v=>v!==key);
      if(rest.length)rules[category]=rest;else delete rules[category];
    }else rules[category]=[key];
    subset=asSubset(rules);filter='trade';
  }else{
    filter=key;
    if(key!=='trade')subset=null;
    if(key==='event'||key==='plan')journalMode='list';
  }
  historyLimit=60;splitLimit=8;render();
}
function setsButton(){
  return `<button data-go="sets" class="sets-button">${icon('bookmark',18)}Подборки</button>`;
}
function openSelections(){
  const items=db().selections||[];
  const shown=page==='book';
  function entry(s,base){
    const info=[scopeNames[s.scope],...Object.entries(s.rules).map(([k,v])=>v.map(x=>ruleTitle(k,x)).join(', ')),s.query].filter(Boolean).join(' · ');
    return `<div class="set-row"><button data-go="${base?'openBase':'openSet'}:${s.id}">
      <i>${icon(s.glyph||'bookmark',19)}</i><span class="entrycopy"><strong>${esc(s.name)}</strong>
      <small>${base?'Вся история':esc(info)}</small></span>${icon('next',16)}</button>
      ${base?'':action('editSet:'+s.id,'edit','Изменить подборку «'+esc(s.name)+'»')}</div>`;
  }
  modal('Подборки сделок',`<p class="quick-account">${esc(db().name)} · ${example?'Демо':db().currency}</p>
    ${!example?`<button class="primary full" data-go="saveSet">${icon('plus',17)}${shown?'Сохранить условия':'Создать подборку'}</button>
      <p class="calc-hint">Новые сделки появятся в подборке, если подойдут под её условия.</p>
      ${items.length?'<h3>Мои подборки</h3>'+items.map(s=>entry(s,false)).join(''):''}`:
      '<p class="hint">Сохранение подборок доступно в личном журнале.</p>'}
    <h3>Быстрый доступ</h3>${builtInSets.map(s=>entry(s,true)).join('')}
    <button class="light full" data-go="setFilters">${icon('sliders',18)}Настроить фильтры</button>`);
}
function setEditor(save=false,id){
  const existing=id?own.selections?.find(s=>s.id===id):null;
  if((save&&example)||(id&&!existing))return;
  const start=existing||(page==='book'?specNow():{scope:'period',rules:{},query:''});
  const rules=Object.fromEntries(Object.entries(start.rules).map(([k,v])=>[k,v.slice()]));
  const [from,to]=start.scope==='whole'?interval():TradeSets.range(start,interval(),weekNow());
  const attrs='type="date" min="1900-01-01" max="2199-12-31" required';
  const trades=db().entries.filter(t=>t.type==='trade');
  const options={...TradeSets.categories};
  for(const key of ['symbol','strategy']){
    const counts=new Map();
    for(const t of trades){const v=t[key]||'';counts.set(v,(counts.get(v)||0)+1)}
    const ranked=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a));
    options[key]=[...new Set([...(rules[key]||[]),...ranked])];
  }
  if(rules.slot)options.slot=rules.slot.slice();
  const fields=TradeSets.keys.filter(k=>options[k]?.length);
  const section=key=>`<div class="set-field" data-kind="${key}">
    <div class="sectionhead"><h3>${ruleNames[key]}</h3><button type="button" data-clear="${key}" class="link">Снять</button></div>
    ${options[key].length>12?`<input aria-label="Найти · ${ruleNames[key]}" type="search" data-lookup="${key}" placeholder="Поиск по списку">`:''}
    <div class="set-options" id="choices-${key}"></div></div>`;
  modal(existing?'Изменить подборку':save?'Новая подборка':'Фильтры сделок',`<form id="setForm" autocomplete="off">
    <div id="setIdentity" ${save?'':'hidden'}>
      ${input('Название','setName',existing?.name||'','maxlength="48" placeholder="Например, Утренние сделки"')}
    </div>
    <label>Период<select name="scope">${Object.entries(scopeNames).map(([k,v])=>`<option value="${k}" ${start.scope===k?'selected':''}>${v}</option>`).join('')}</select></label>
    <div id="setDates" class="two">${input('С','from',from,attrs)}${input('По','to',to,attrs)}</div>
    <p class="calc-hint" id="scopeHint"></p>
    ${input('Поиск в сделках','text',start.query,'type="search" maxlength="500" placeholder="Инструмент, заметка или вывод"')}
    <p class="calc-hint">Внутри группы достаточно одного совпадения. Между группами действуют все выбранные условия.</p>
    ${fields.filter(k=>['symbol','strategy','side','outcome'].includes(k)).map(section).join('')}
    ${[['Разбор и избранное',['status','favorite','grade','mood','mistake']],['Дни и время',['weekday','hours','duration','slot']]].map(([title,keys])=>
      `<details class="set-more" ${keys.some(k=>rules[k])?'open':''}><summary>${title}${icon('down',16)}</summary>
       ${keys.filter(k=>fields.includes(k)).map(section).join('')}</details>`).join('')}
    <button type="button" class="link set-reset" id="setReset">Очистить фильтры и поиск</button>
    ${existing?`<button type="button" class="link danger set-reset" id="deleteSet">Удалить подборку</button>
      <div class="notice" id="setConfirm" hidden>Удалить подборку? Все сделки сохранятся.
        <div class="buttons"><button type="button" class="light" id="setKeep">Оставить</button>
        <button type="button" class="light danger" data-go="dropSet:${existing.id}">Удалить</button></div></div>`:''}
    <div class="set-footer"><output id="setPreview" aria-live="polite"></output><div>
    ${!save&&!example?`<button type="button" id="setSaveAs" class="light" aria-label="Сохранить подборку">${icon('bookmark',21)}</button>`:''}
    <button type="submit" id="setApply" class="primary"></button></div></div>
    </form>`);
  const form=$('#setForm'),f=form.elements,preview=$('#setPreview'),apply=$('#setApply');
  form.querySelector('.set-footer').prepend($('#error'));
  const limits={};
  function read(){
    const scope=f.scope.value;
    const spec={scope,rules,query:f.text.value.trim()};
    if(scope==='range')spec.dates=[f.from.value,f.to.value];
    return spec;
  }
  function update(){
    const spec=read(),fixed=spec.scope==='range';
    f.from.disabled=f.to.disabled=$('#setDates').hidden=!fixed;
    $('#scopeHint').textContent=spec.scope.startsWith('last')?'Период сдвигается каждый день, включая сегодняшний.':
      fixed?'Обе даты включены.':spec.scope==='whole'?'Учитываем всю историю счёта.':'Следует за выбранной неделей, месяцем или годом в календаре.';
    $('#error').textContent='';
    if($('#setConfirm'))$('#setConfirm').hidden=true;
    apply.textContent=save?'Сохранить и открыть':'Применить';
    apply.disabled=fixed&&(!validDate(f.from.value)||!validDate(f.to.value)||f.from.value>f.to.value);
    if(apply.disabled){preview.textContent='Проверьте даты';return}
    const matched=setRows(spec);
    const pnl=matched.reduce((n,t)=>n+net(t),0);
    preview.innerHTML=`<span>${tradeCount(matched.length)}</span>${matched.length&&!hidden?`<b class="${cls(pnl)}">${cash(pnl,'full')}</b>`:''}`;
  }
  function redraw(key){
    const active=rules[key]||[],search=form.querySelector('[data-lookup="'+key+'"]')?.value.trim().toLowerCase();
    const container=$('#choices-'+key);
    const limit=limits[key]||12;
    const matches=options[key].map((v,i)=>({v,i})).filter(({v})=>!search||ruleTitle(key,v).toLowerCase().includes(search));
    form.querySelector('[data-clear="'+key+'"]').hidden=!active.length;
    container.innerHTML=matches.slice(0,limit).map(({v,i})=>
      `<button type="button" data-option="${i}" aria-pressed="${active.includes(v)}">${esc(ruleTitle(key,v))}</button>`).join('')||
        '<small>Нет совпадений</small>';
    if(matches.length>limit)container.insertAdjacentHTML('beforeend',`<button type="button" class="more-options" data-show>Ещё · ${matches.length-limit}</button>`);
  }
  function changed(){
    if(save)markEdited();
    update();
  }
  function naming(){
    save=true;$('#dlgtitle').textContent='Новая подборка';form.dataset.journal='';$('#setIdentity').hidden=false;
    if($('#setSaveAs'))$('#setSaveAs').hidden=true;
    update();sheet.scrollTop=0;f.setName.focus({preventScroll:true});
  }
  form.oninput=e=>{
    const key=e.target.dataset.lookup;
    if(key){limits[key]=12;redraw(key);return}
    if(e.target===f.setName){$('#error').textContent='';return}
    changed();
  };
  form.onclick=e=>{
    const btn=e.target.closest('button');if(!btn)return;
    const key=btn.closest('[data-kind]')?.dataset.kind;
    if(!key)return;
    if(btn.hasAttribute('data-show')){limits[key]=(limits[key]||12)+40;redraw(key);return}
    if(btn.hasAttribute('data-clear'))delete rules[key];
    else{
      const v=options[key][Number(btn.dataset.option)],old=rules[key]||[];
      const values=old.includes(v)?old.filter(x=>x!==v):key==='status'?[v]:[...old,v];
      if(values.length)rules[key]=values;else delete rules[key];
      // Removing incompatible review constraints keeps a pending-only search usable.
      if(key==='status'&&values[0]==='pending'){for(const other of ['mistake','mood','grade'])delete rules[other]}
      if(key==='status'&&values[0]==='clear')delete rules.mistake;
      if(values.length&&(['mistake','mood','grade'].includes(key)&&rules.status?.[0]==='pending'||key==='mistake'&&rules.status?.[0]==='clear'))delete rules.status;
    }
    for(const k of new Set([key,'status','grade','mood','mistake']))redraw(k);
    changed();
  };
  $('#setReset').onclick=()=>{
    for(const k of Object.keys(rules))delete rules[k];
    f.text.value='';for(const el of form.querySelectorAll('[data-lookup]'))el.value='';
    fields.forEach(redraw);changed();
  };
  if(existing){
    $('#deleteSet').onclick=()=>{$('#setConfirm').hidden=false;sheet.scrollTop=sheet.scrollHeight};
    $('#setKeep').onclick=()=>{$('#setConfirm').hidden=true};
  }
  if(save)form.dataset.journal='';
  if($('#setSaveAs'))$('#setSaveAs').onclick=naming;
  form.onsubmit=async e=>{
    e.preventDefault();if(apply.disabled)return;
    const spec=read();
    if(!save)return applySelection(spec,page==='book'?journalMode:'list');
    const name=f.setName.value.trim();
    if(!name){sheet.scrollTop=0;f.setName.focus();f.setName.setCustomValidity('Введите название');f.setName.reportValidity();f.setName.setCustomValidity('');return}
    const before=own;
    try{
      await persist(TradeSets.save(before,{...spec,name,id:existing?.id||Ledger.uniqueId()}));
      applySelection(spec);toast('Подборка сохранена',before);
    }catch(err){showError(err.message)}
  };
  fields.forEach(redraw);update();
}
async function dropSelection(id){
  if(example||!own.selections?.some(s=>s.id===id))return;
  const before=own;
  await persist(TradeSets.remove(before,id));closeSheet();render();toast('Подборка удалена',before);
}


function selectionSummary(rows,st){
  const tools=viewSwitch('journalMode',[['list','Записи · '+rows.length],['stats','Анализ']],journalMode,'Вид журнала');
  return `<div class="set-switch">${tools}${action('compareSet','compare','Сравнить подборки')}${example?'':action('saveSet','bookmark','Сохранить условия')}</div>
  <div class="journal-total set-total"><div><small>После комиссий</small><strong>${cash(st.pnl,'full')}</strong></div>
  <div><small>Сделки</small><b>${st.n}</b></div><div><small>Винрейт</small><b>${ru(st.rate,1)}%</b></div>
  ${action('hide',hidden?'off':'eye',hidden?'Показать суммы':'Скрыть суммы','peek',17)}</div>`;
}
function selectionPlot(trades,st){
  if(hidden)return '<p class="calc-hint">График скрыт вместе с суммами.</p>';
  const peak=Math.max(...st.path),low=Math.min(...st.path),span=peak-low;
  const y=value=>span?8+104*(peak-value)/span:60;
  const points=st.path.map((v,i)=>(400*i/st.n).toFixed(2)+','+y(v).toFixed(2)).join(' ');
  return `<div class="set-curve ${st.pnl<0?'negative':''}">
    <svg aria-hidden="true" viewBox="0 0 400 120" preserveAspectRatio="none">
      <defs><linearGradient id="filterWash" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".26"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      <path d="M0,30 H400 M0,60 H400 M0,90 H400" fill="none" stroke="var(--line)" stroke-dasharray="4 5"/>
      <path d="M0,${y(0)} H400" fill="none" stroke="var(--dim)" opacity=".48"/>
      <polygon points="0,120 ${points} 400,120" fill="url(#filterWash)"/>
      <polyline points="${points}" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" vector-effect="non-scaling-stroke"/>
    </svg>
    <i class="set-guide"></i><i class="set-dot"></i>
    <input id="setCursor" aria-label="Сделка по порядку закрытия" type="range" min="0" max="${st.n}" value="${st.n}">
    </div>
    <div class="set-axis"><small>${fullDate(trades[0].date)}</small><small>${fullDate(trades.at(-1).date)}</small></div>
    <button class="set-point" id="setPoint"></button>`;
}
function syncSelectionPlot({rows,totals}){
  const slider=$('#setCursor');
  if(!slider)return;
  const trades=rows.filter(t=>t.type==='trade').reverse();
  const peak=Math.max(...totals.path),low=Math.min(...totals.path);
  const plot=$('.set-curve'),point=$('#setPoint');
  slider.oninput=()=>{
    const i=Number(slider.value),t=trades[i-1],v=totals.path[i];
    const y=peak===low?60:8+104*(peak-v)/(peak-low);
    plot.style.setProperty('--cursor',i*100/trades.length+'%');
    plot.style.setProperty('--level',y*100/120+'%');
    point.disabled=i===0;
    if(!t){
      delete point.dataset.go;
      point.innerHTML=`<span><b>Начало</b><small>До первой сделки</small></span><span><b>${cash(0,'full')}</b></span>`;
      slider.setAttribute('aria-valuetext','Начало, до первой сделки');
      return;
    }
    point.dataset.go='item:'+t.id;
    point.innerHTML=`<span><b>${esc(t.symbol)} · ${cash(net(t),'full')}</b><small>${fullDate(t.date)} · ${t.time}</small></span>
      <span><b class="${cls(v)}">${cash(v,'full')}</b><small>Итог после ${i} из ${trades.length}</small></span>${icon('next',16)}`;
    slider.setAttribute('aria-valuetext',t.symbol+' · '+fullDate(t.date)+' · '+cash(v,'full'));
  };
  slider.oninput();
}
function breakdownRows(trades){
  const groups=TradeSets.split(trades,breakdownBy),max=Math.max(...groups.map(g=>g.n),1);
  return groups.slice(0,splitLimit).map((g,i)=>`<button class="set-split" data-go="setPart:${i}">
    <b>${esc(ruleTitle(breakdownBy,g.value))}</b><b class="${hidden?'':cls(g.pnl)}">${cash(g.pnl)}</b>
    <small>${tradeCount(g.n)} · Винрейт ${ru(g.rate,1)}%</small><span class="bar"><i style="width:${g.n*100/max}%"></i></span>
    ${icon('next',15)}</button>`).join('')+(groups.length>splitLimit?`<button data-go="moreParts" class="light full">Показать ещё · ${groups.length-splitLimit}</button>`:'');
}
function showBreakdownPart(i){
  const g=TradeSets.split(filteredHistory().rows,breakdownBy)[i];
  if(!g)return;
  const spec=specNow();
  spec.rules[breakdownBy]=[g.value];
  applySelection(spec);
}
function selectionStats(rows,st){
  const trades=rows.filter(t=>t.type==='trade').reverse();
  const split=[['symbol','Активы'],['strategy','Стратегии'],['side','Стороны'],['weekday','Дни']];
  return `<div class="set-report">
    <section class="set-curve-card"><div class="sectionhead"><h2>Накопленный итог</h2>
      <button class="link" data-go="compareSet">${icon('compare',16)}Сравнить</button></div>
      ${selectionPlot(trades,st)}
      <div class="set-metrics">${[['Комиссии',cash(st.fees,'plain')],['Средняя сделка',cash(Math.round(st.pnl/st.n))],
        ['Макс. просадка',cash(st.drawdown,'plain')],['В плюсе / минусе',st.won+' / '+st.lost]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
    </section>
    <section class="set-groups"><h2>По группам</h2>
      ${viewSwitch('breakdown',split,breakdownBy,'Группировка сделок')}
      <p class="calc-hint">Полоса показывает число сделок. Нажмите на группу, чтобы открыть её в журнале.</p>
      ${breakdownRows(trades)}</section></div>`;
}


function compareSelection(){
  const left=filteredHistory().rows.filter(t=>t.type==='trade');
  if(!left.length)return;
  const current=specNow(),title=matchedSelection()?.name||builtInSets.find(s=>TradeSets.same(s,current))?.name||'Текущая';
  const full={...current,name:'Все сделки за те же даты',query:'',rules:{}};
  const before=TradeSets.previous(bookRange());
  const options=[full];
  if(before)options.push({...current,scope:'range',name:'Те же условия за прошлый период',dates:before});
  options.push(...(db().selections||[]),...builtInSets);
  const initial=options.findIndex(s=>!TradeSets.same(s,current));
  const optionName=(s,i)=>before&&i===1?'Прошлый период':esc(s.name)+(i?' · '+scopeNames[s.scope]:'');
  modal('Сравнить подборки',`<p class="quick-account">${esc(db().name)} · ${db().currency}</p>
    <label>С чем сравнить<select id="setCompare">${options.map((s,i)=>`<option value="${i}" ${i===initial?'selected':''}>${optionName(s,i)}</option>`).join('')}</select></label>
    <div id="comparisonBody" aria-live="polite"></div>`);
  const field=$('#setCompare'),body=$('#comparisonBody');
  const periodText=spec=>spec.scope==='whole'?'Вся история':TradeSets.range(spec,interval(),weekNow()).map(fullDate).join(' – ');
  function compare(){
    const spec=options[Number(field.value)];
    const {left:l,right:r,shared}=TradeSets.compare(left,setRows(spec));
    const metrics=[['Сделки',s=>s.n],['Чистый итог',s=>cash(s.pnl,'full')],['Винрейт',s=>ru(s.rate,1)+'%'],['Средняя сделка',s=>cash(Math.round(s.pnl/s.n))],['Комиссии',s=>cash(s.fees,'plain')],['Просадка',s=>cash(s.drawdown,'plain')],['В плюсе',s=>s.won],['В минусе',s=>s.lost],['В ноль',s=>s.n-s.won-s.lost]];
    body.innerHTML=`<div class="set-keys"><p><i>А</i>${esc(title)} · ${periodText(current)}</p><p><i>Б</i>${esc(spec.name)} · ${periodText(spec)}</p></div>
      <table class="period-table set-table"><thead><tr><th>Показатель</th><th>А</th><th>Б</th></tr></thead>
      <tbody>${metrics.map(([title,fmt],i)=>`<tr><th>${title}</th>${[l,r].map(s=>`<td>${s.n||!i?fmt(s):'—'}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p class="calc-hint">${r.n?'Общих сделок · '+shared+'. Каждая колонка рассчитана отдельно.':'Во второй подборке нет сделок.'}</p>
      <button class="light full" id="openCompared">Открыть подборку Б</button>`;
    $('#openCompared').onclick=()=>applySelection(spec,'stats');
  }
  field.onchange=compare;compare();
}

