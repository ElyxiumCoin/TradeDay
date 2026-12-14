'use strict';
function importTrades(source=''){
  const target=own;
  modal('Импорт сделок',`
    <p class="quick-account">Личный счёт · ${esc(target.name)} · ${target.currency}</p>
    <p class="hint">Загрузите CSV из TradeDay или вставьте таблицу с заголовками. Сначала вы увидите результат проверки. Файл обрабатывается на устройстве.</p>
    <div class="buttons transfer-buttons">
      <button type="button" class="light" id="csvPick">${icon('file',17)}Выбрать CSV</button>
      <button type="button" class="light" id="csvTemplate">${icon('export',17)}Шаблон</button>
    </div>
    <input type="file" hidden id="tradeFile" accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values">
    <form id="csvForm" data-journal>
      <label>Текст таблицы<textarea id="csvText" rows="5" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(TradeCSV.template)}"></textarea></label>
      <details class="csv-help">
        <summary>Какие столбцы нужны?</summary>
        <p>Дата (ГГГГ-ММ-ДД или ДД.ММ.ГГГГ), время (ЧЧ:ММ), инструмент и направление (лонг или шорт). Добавьте результат до комиссии, чистый итог или цены входа и выхода с количеством.</p>
        <p>Укажите комиссию положительным числом. Без неё расчёт использует ноль. Строки без валюты считаются в ${target.currency}. Конвертации нет.</p>
        <p>Разделители — точка с запятой, запятая и табуляция. Кодировка UTF-8, до 5 МБ. Заголовки на русском или английском. Поддерживается формат TradeDay, произвольные отчёты бирж могут потребовать правки.</p>
      </details>
      <button class="primary full">Проверить таблицу</button>
    </form>`);
  const field=$('#csvText'),file=$('#tradeFile');
  field.value=source;
  if(source)markEdited();
  $('#csvTemplate').onclick=()=>download('TradeDay-template.csv','\ufeff'+TradeCSV.template+'\r\n','text/csv');
  $('#csvPick').onclick=()=>file.click();
  file.onchange=async()=>{
    const f=file.files[0];file.value='';
    if(!f)return;
    try{
      if(f.size>TradeCSV.maxBytes)return showError('Размер файла превышает 5 МБ.');
      const text=await f.text();
      if(!field.isConnected||target!==own)return;
      field.value=text;
      markEdited();
      preview();
    }catch{if(field.isConnected)showError('Не удалось прочитать CSV. Вставьте текст таблицы.')}
  };
  function preview(){
    try{
      const result=TradeCSV.review(field.value,target);
      reviewTrades(result,field.value,target);
    }catch(err){showError(err.message)}
  }
  $('#csvForm').onsubmit=e=>{e.preventDefault();preview()};
}
function reviewTrades(result,source,target){
  const problems=result.issues;
  modal('Проверка CSV',`
    <p class="quick-account">Личный счёт · ${esc(target.name)} · ${target.currency}</p>
    <div class="check-grid"><div><small>Строк</small><strong>${result.count}</strong></div>
      <div><small>Уже есть</small><strong>${result.matched}</strong></div>
      <div><small>Ошибки</small><strong class="${problems.length?'loss':''}">${problems.length}</strong></div></div>
    ${result.matched?'<p class="calc-hint">Совпадения с журналом пропущены. Сверены дата, время, инструмент, направление, результат и комиссия.</p>':''}
    ${problems.length?`<details class="csv-help" open><summary>Строки с ошибками будут пропущены</summary>
      ${problems.slice(0,10).map(p=>`<p>${p.line} · ${esc(p.message)}</p>`).join('')}
      ${problems.length>10?'<p>Показаны первые 10 ошибок.</p>':''}</details>`:''}
    ${result.repeats?`<label class="checkbox"><input id="includeRepeat" type="checkbox">Добавить повторы из таблицы (${result.repeats})</label>
      <p class="calc-hint">Включите, если это отдельные сделки с одинаковыми параметрами.</p>`:''}
    ${result.implicit?`<p class="notice">Для строк без валюты будет использована ${target.currency}.</p>`:''}
    <div id="importRecap"></div>
    <button class="primary full" id="acceptTrades"></button>
    <button class="light full" id="changeTrades">Вернуться к таблице</button>`);
  const checkbox=$('#includeRepeat'),accept=$('#acceptTrades');
  const rows=()=>TradeCSV.selected(result,checkbox?.checked);
  function recap(){
    const records=rows(),st=stats([...records].sort(sort));
    const full=target.entries.length+target.positions.length+target.flows.length+target.plans.length+records.length>25000;
    accept.hidden=!records.length||full;
    accept.textContent='Добавить в журнал · '+records.length;
    $('#importRecap').innerHTML=full?'<p class="notice">На счёте получится больше 25 000 записей. Уменьшите таблицу.</p>':
      !records.length?'<p class="hint">Новых сделок для добавления нет.</p>':
      `<div class="daily"><span>${tradeCount(st.n)}</span><b class="${cls(st.pnl)}">${cash(st.pnl,'full',target.currency)}</b></div>
        <div class="import-list">${records.slice(0,40).map(t=>`<div class="pair"><span>${esc(t.symbol)} · ${direction(t)}
        <small>${t.date.split('-').reverse().join('.')} · ${t.time}</small></span>
        <b class="${cls(net(t))}">${cash(net(t),'normal',target.currency)}</b></div>`).join('')}</div>
        ${records.length>40?'<p class="calc-hint">Показаны первые 40 сделок. Итог рассчитан по всем выбранным строкам.</p>':''}`;
  }
  if(checkbox)checkbox.onchange=recap;
  recap();
  $('#changeTrades').onclick=()=>importTrades(source);
  accept.onclick=async()=>{
    if(busy||accept.hidden)return;
    if(target!==own)return showError('Счёт изменился. Откройте импорт заново.');
    const added=rows();
    if(!added.length)return;
    try{
      await persist({...target,entries:[...target.entries,...added]});
      closeSheet();resetDesk();example=false;page='book';filter='trade';query='';subset=null;
      selected=added.map(t=>t.date).sort().at(-1);month=monthOf(selected);
      weekly=false;yearly=false;saveView();render(true);
      toast('Добавлено сделок · '+added.length,target);
    }catch(err){showError(err.message)}
  };
}
