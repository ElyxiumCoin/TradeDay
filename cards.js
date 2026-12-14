'use strict';
const periodKind=()=>yearly?'year':weekly?'week':'month';
function periodComparison(){
  const comparison=TradingReport.compare(db().entries,periodKind(),...interval());
  if(!comparison)return '';
  const [now,prior]=comparison;
  if(!prior.n&&!now.n)return '';
  const rows=[
    ['Чистый итог','pnl',v=>cash(v)],
    ['Сделки','n',v=>String(v)],
    ['Винрейт','rate',v=>TradingReport.percent(v)],
    ['Комиссии','fees',v=>cash(v,'plain')],
    ['Макс. просадка','drawdown',v=>cash(v,'plain')]
  ];
  const diff=now.pnl-prior.pnl;
  return `<section class="panel period-comparison">
    <div class="sectionhead"><h2>Сравнение периодов</h2>
      <button data-go="previousReport" class="link">${icon('prev',16)}Прошлый</button></div>
    <div class="compare-keys"><span><i></i>${now.label}</span><span><i></i>${prior.label}</span></div>
    ${now.n&&prior.n?`<div class="delta-box"><small>Разница в результате</small><strong class="${cls(diff)}">${cash(diff,'full')}</strong></div>`:
    '<p class="calc-hint">В одном из периодов нет закрытых сделок.</p>'}
    <table class="period-table"><thead><tr><th>Показатель</th><th><i></i>Выбранный</th><th><i></i>Прошлый</th></tr></thead>
    <tbody>${rows.map(([title,key,fmt])=>`<tr><th>${title}</th>${[now,prior].map(t=>`<td class="${key==='pnl'?cls(t.pnl):''}">${t.n||key==='n'?fmt(t[key]):'—'}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${now.end!==interval()[1]?'<p class="calc-hint">Текущий период сравнивается с теми же датами прошлого периода до сегодняшнего дня включительно.</p>':''}
    </section>`;
}
function drawSummaryCard(canvas,r,isLight,mark){
  const c=canvas.getContext('2d');
  const W=1080,H=1350;
  canvas.width=W;canvas.height=H;
  const colors=isLight?{
    bg:'#f5f8fa',ink:'#112535',sub:'#536778',pos:'#077855',neg:'#ba2948',flat:'#526779',panel:'#ffffff',
    green:'#daf4e8',red:'#fce3e7',blank:'#e7eef2',line:'#d6e0e6',brand:'#0d8455',tint:'#d7f7de'
  }:{
    bg:'#0b0f13',ink:'#f4f8fa',sub:'#a7b4c1',pos:'#60ebb3',neg:'#ff8794',flat:'#c4ced8',panel:'#1a2026',
    green:'#133b33',red:'#43232c',blank:'#171e24',line:'#2c363e',brand:'#c0fc6a',tint:'#1c372c'
  };
  const a=colors;
  const color=n=>n>0?a.pos:n<0?a.neg:a.flat;
  function box(x,y,w,h,rad,fill){
    const radius=Math.min(rad,w/2,h/2);
    c.beginPath();c.moveTo(x+radius,y);
    c.arcTo(x+w,y,x+w,y+h,radius);c.arcTo(x+w,y+h,x,y+h,radius);
    c.arcTo(x,y+h,x,y,radius);c.arcTo(x,y,x+w,y,radius);
    c.closePath();c.fillStyle=fill;c.fill();
  }
  function label(s,x,y,sz,fill=a.ink,weight=600,align='left',limit=960){
    c.font=weight+' '+sz+'px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
    c.textAlign=align;c.textBaseline='middle';c.fillStyle=fill;c.fillText(String(s),x,y,limit);
  }
  function line(x,y,x2,y2,fill=a.line){
    c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);
    c.strokeStyle=fill;c.lineWidth=2;c.stroke();
  }
  c.fillStyle=a.bg;c.fillRect(0,0,W,H);
  const light=c.createRadialGradient(930,50,0,930,50,680);
  light.addColorStop(0,a.tint);light.addColorStop(1,a.bg+'00');
  c.fillStyle=light;c.fillRect(0,0,W,760);
  c.save();c.beginPath();c.arc(106,100,49,0,Math.PI*2);c.clip();
  c.drawImage(mark,57,51,98,98);c.restore();
  label('TradeDay',174,101,48,a.ink,750);
  const tag=r.demo?'ДЕМО':({day:'ДЕНЬ',month:'МЕСЯЦ',week:'НЕДЕЛЯ',year:'ГОД'})[r.kind];
  box(820,68,200,64,32,a.panel);label(tag,920,102,27,a.brand,700,'center');
  line(60,179,1020,179);
  label(r.title,60,245,46,a.ink,650);
  const monetary=!!r.currency;
  const headline=monetary?TradingReport.amount(r.pnl,r.currency):TradingReport.percent(r.rate);
  label(headline,55,349,88,monetary?color(r.pnl):a.brand,700,'left',550);
  label(monetary?'После комиссий · '+r.currency:'Винрейт',61,423,30,a.sub,500);
  const path=r.path,hi=Math.max(...path),lo=Math.min(...path);
  const chartColor=path.at(-1)<0?a.neg:a.brand;
  const points=path.map((v,i)=>[647+i*357/Math.max(path.length-1,1),hi===lo?323:271+(hi-v)/(hi-lo)*103]);
  const wash=c.createLinearGradient(0,258,0,400);
  wash.addColorStop(0,chartColor+'57');wash.addColorStop(1,chartColor+'00');
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.lineWidth=6;c.lineJoin='round';c.strokeStyle=chartColor;c.stroke();
  c.lineTo(1004,400);c.lineTo(647,400);c.closePath();c.fillStyle=wash;c.fill();
  c.beginPath();c.arc(...points.at(-1),9,0,Math.PI*2);c.fillStyle=chartColor;c.fill();
  label(monetary?'Накопленный итог':'Баланс побед и потерь',825,424,25,a.sub,500,'center',377);
  box(60,483,960,155,29,a.panel);
  const metrics=[['Сделки',r.n,a.ink],['В плюсе',r.won,a.pos],['В минусе',r.lost,a.neg],monetary?['Винрейт',TradingReport.percent(r.rate),a.ink]:['В ноль',r.n-r.won-r.lost,a.ink]];
  metrics.forEach(([title,value,tone],i)=>{
    const x=180+240*i;
    if(i)line(x-120,513,x-120,608);
    label(title,x,531,28,a.sub,500,'center');label(value,x,590,44,tone,680,'center',218);
  });
  const monthGrid=r.kind==='month',weekGrid=r.kind==='week';
  const cols=monthGrid||weekGrid?7:3;
  const rows=r.cells.length/cols,gap=9;
  const top=monthGrid?738:690;
  const w=(960-(cols-1)*gap)/cols,h=(1190-top-(rows-1)*gap)/rows;
  if(monthGrid)['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].forEach((d,i)=>label(d,60+i*(w+gap)+w/2,695,26,a.sub,550,'center'));
  const peak=Math.max(1,...r.cells.map(b=>b?(monetary?Math.abs(b.pnl):b.n):0));
  r.cells.forEach((cell,i)=>{
    if(cell===null)return;
    const x=60+i%cols*(w+gap),y=top+Math.floor(i/cols)*(h+gap),cx=x+w/2;
    const tone=color(cell.sign);
    const v=monetary?cell.pnl:cell.n;
    const value=monetary?compactSigned(v):String(v);
    box(x,y,w,h,Math.min(21,h/5),cell.sign>0?a.green:cell.sign<0?a.red:a.blank);
    if(weekGrid){
      label(cell.label,cx,y+47,25,a.ink,600,'center',w-8);
      const bar=Math.abs(v)/peak*151;
      line(x+15,y+h/2,x+w-15,y+h/2,a.sub+'60');
      if(bar)box(cx-22,y+h/2-(v>=0?bar:0),44,bar,10,tone);
      label(cell.n?value:'—',cx,y+h-45,30,tone,700,'center',w-12);
    }else if(monthGrid){
      label(cell.label,cx,y+h*(cell.n ? .27 : .5),h<74?23:26,cell.n?a.ink:a.sub,550,'center');
      if(cell.n)label(value,cx,y+h*.72,h<74?25:29,tone,700,'center',w-10);
    }else{
      label(cell.label,cx,y+h*.29,28,a.ink,550,'center',w-18);
      label(cell.n?value:'—',cx,y+h*.7,39,tone,700,'center',w-22);
    }
  });
  line(60,1232,1020,1232);
  label(monetary?'Итоги в '+r.currency+' · округлено':'Количество сделок',60,1286,27,a.sub,500,'left',510);
  box(605,1275,21,21,6,a.pos);label('Прибыль',640,1287,26,a.sub,550);
  box(839,1275,21,21,6,a.neg);label('Убыток',874,1287,26,a.sub,550);
}
function compactSigned(v){
  const abs=Math.abs(v)/100;
  const scale=abs>=1e9?1e9:abs>=1e6?1e6:abs>=1e3?1e3:1;
  const suffix=scale===1?'':scale===1e3?'k':scale===1e6?'M':'B';
  return sign(v)+(abs&&abs<.01?'<0,01':(abs/scale).toLocaleString('ru-RU',{maximumFractionDigits:abs<1?2:scale>1?1:0}))+suffix;
}
function openReport(day,monday){
  if(day&&!validDate(day))return;
  const [start,end]=monday?[monday,Model.addDays(monday,6)]:day?[day,day]:interval();
  const data=db(),kind=monday?'week':day?'day':periodKind();
  const trades=data.entries.filter(t=>t.type==='trade'&&t.date>=start&&t.date<=end);
  if(!trades.length)return showError('За этот период нет закрытых сделок.');
  const filename='TradeDay-'+start+(day?'':'_'+end)+'.png';
  const demo=example;
  modal('Карточка итогов',`<div class="post-options">
    <button type="button" class="post-theme" id="cardTheme"></button>
    <label class="checkbox"><input type="checkbox" id="postAmounts" ${hidden?'disabled':demo?'checked':''}>Показать суммы</label>
    </div>
    <div class="post-preview"><img id="cardImage" alt="Предпросмотр итогов" hidden>
    <span id="postLoading">Готовим карточку…</span></div>
    <p class="calc-hint">${hidden?'Суммы скрыты в приложении. ':''}Имя, счёт и заметки не попадут в отчёт. Для отправки выберите получателя на устройстве.</p>
    <div class="buttons post-actions"><button id="copyPost" class="light" disabled>${icon('copy',18)}Текст</button>
      <button id="sendPost" class="primary" disabled>Сохранить PNG</button></div>
    <textarea id="postText" aria-label="Текст отчёта" rows="6" readonly hidden></textarea>
    <p class="calc-hint">Можно также удерживать картинку для сохранения.</p>`);
  const image=$('#cardImage'),loading=$('#postLoading'),toggle=$('#postAmounts'),theme=$('#cardTheme');
  const send=$('#sendPost'),copy=$('#copyPost'),fallback=$('#postText');
  let light=lightTheme,revision=0,file,shareable;
  async function build(){
    const id=++revision;
    send.disabled=copy.disabled=true;
    image.hidden=true;loading.hidden=false;fallback.hidden=true;fallback.value='';
    theme.innerHTML=icon(light?'moon':'sun',18)+(light?'Тёмный фон':'Светлый фон');
    try{
      const r=TradingReport.snapshot(trades,{kind,start,end,currency:data.currency,demo,showMoney:!hidden&&toggle.checked});
      const logo=document.querySelector('.brand img');
      if(!logo.complete||!logo.naturalWidth)await logo.decode();
      if(!image.isConnected||id!==revision)return;
      const canvas=document.createElement('canvas');
      drawSummaryCard(canvas,r,light,logo);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!image.isConnected||id!==revision)return;
      if(!blob)throw Error();
      file=new File([blob],filename,{type:'image/png'});
      shareable=false;
      try{shareable=!!(navigator.share&&navigator.canShare?.({files:[file]}))}catch{}
      send.innerHTML=icon(shareable?'share':'export',18)+(shareable?'Поделиться':'Сохранить PNG');
      image.src=canvas.toDataURL('image/png');image.hidden=false;loading.hidden=true;
      fallback.value=TradingReport.caption(r);
      image.alt=fallback.value;send.disabled=copy.disabled=false;
    }catch{if(image.isConnected&&id===revision)loading.textContent='Не удалось создать картинку. Откройте приложение заново.'}
  }
  theme.onclick=()=>{light=!light;build()};
  toggle.onchange=build;
  send.onclick=async()=>{
    if(!shareable)return downloadLocal(filename,file);
    try{await navigator.share({files:[file]})}
    catch(err){if(err.name!=='AbortError'&&image.isConnected){shareable=false;send.textContent='Сохранить PNG';showError('Отправка недоступна. Сохраните изображение.')}} 
  };
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(fallback.value);copy.textContent='Скопировано'}
    catch{fallback.hidden=false;fallback.focus();fallback.select()}
  };
  build();
}
