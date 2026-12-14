'use strict';
const glyphs={
 bookmark:'<path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4z"/>',
 compare:'<path d="M3 7h17M16 3l4 4-4 4M21 17H4m4-4-4 4 4 4"/>',
 star:'<path d="m12 2.6 2.9 6 6.6.9-4.8 4.7 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5-4.8-4.7 6.6-.9z"/>',
 review:'<circle cx="10.6" cy="10.6" r="7.8"/><path d="m7.2 10.5 2.4 2.4L14 8.5m2.3 7.8 5 5"/>',
 sliders:'<circle cx="15" cy="7" r="2.7"/><circle cx="9" cy="17" r="2.7"/><path d="M3 7h9m6 0h3M3 17h3m6 0h9"/>',
 list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1" stroke-width="2.3"/>',
 recurrence:'<path d="m15 2 4 4-4 4M19 6H8a5 5 0 0 0-5 5m6 11-4-4 4-4M5 18h11a5 5 0 0 0 5-5"/>',
 share:'<path d="M12 15V2m-5 5 5-5 5 5M6 10H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1"/>',
 importFile:'<path d="M12 3v12m-4-4 4 4 4-4M3 14v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/>',
 tasks:'<rect x="4" y="4" width="16" height="18" rx="3"/><rect x="8" y="2" width="8" height="4" rx="2" fill="var(--card)"/><path d="m8 13 3 3 5-6"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2h1"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 moon:'<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
 position:'<path d="M7 2v4m0 11v5M17 2v7m0 9v4"/><rect x="4" y="6" width="6" height="11" rx="1.5"/><rect x="14" y="9" width="6" height="9" rx="1.5"/>',
 wallet:'<path d="M20 7V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V6"/><path d="M21 13h-5a1.5 1.5 0 0 0 0 3h5"/>',
 minus:'<path d="M5 12h14"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7.5 3v4M16.5 3v4M8 14h.15M12 14h.15M16 14h.15M8 17.5h.15M12 17.5h.15"/>',
 book:'<path d="M5 18V5a2 2 0 012-2h12.5v18H7a2 2 0 110-4h12M5 18v1M9 7h6M9 10.5h4"/>',
 chart:'<path d="M4 20v-8M10 20V4M16 20V9M22 20V6" stroke-width="2.4"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 gear:'<path d="m10 2-.5 2.3-2.1 1.2-2.3-.7-2 3.5 1.8 1.6v3.8l-1.8 1.7 2 3.5 2.3-.7 2.1 1.2.5 2.4h4l.5-2.4 2.1-1.2 2.3.7 2-3.5-1.8-1.7V9.9l1.8-1.6-2-3.5-2.3.7-2.1-1.2L14 2z"/><circle cx="12" cy="12" r="3.3"/>',
 demo:'<path d="M9 3h6M10 3v6L4 19c-.5 1.2.2 2 1.4 2h13.2c1.2 0 2-1 1.4-2L14 9V3M8 13h8"/>',
 down:'<path d="m6 9 6 6 6-6"/>',prev:'<path d="m15 6-6 6 6 6"/>',next:'<path d="m9 6 6 6-6 6"/>',
 eye:'<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3.1"/>',
 off:'<path d="M3 3l18 18M10 5a11 11 0 0 1 12 7l-3 4M6 6q-3 2-4 6 5 9 14 6M10 10q-2 5 4 4"/>',
 up:'<path d="m5 16 12-12M7 4h10v10"/>',loss:'<path d="m5 6 12 12M7 18h10V8"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',check:'<path d="m5 12 4.5 4.5L19 7"/>',
 edit:'<path d="M15 5l4 4M4 20l5-1L21 7a1 1 0 0 0 0-1l-3-3a1 1 0 0 0-1 0L5 15z"/>',
 trash:'<path d="M4 6h16M6 6l1 14h10l1-14M9 6V3h6v3M10 10v6M14 10v6"/>',
 search:'<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 5 5"/>',
 export:'<path d="M12 3v12M7 10l5 5 5-5M4 14v6h16v-6"/>',
 file:'<path d="M14 3H5v18h14V8l-5-5v5h5M9 12h6M9 16h4"/>',
 person:'<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
 pin:'<path d="M12 21v-7M8 3h8l-1 6 4 5H5l4-5z"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
};
const icon=(id,size=20)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyphs[id]}</svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const cls=v=>v>0?'gain':v<0?'loss':'flat';
const ru=(n,f=0)=>Math.abs(n).toLocaleString('ru-RU',{minimumFractionDigits:f,maximumFractionDigits:f}).replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0');
const sign=n=>n<0?'−':n>0?'+':'';
const curr=()=>Model.currencies[db().currency];
function cash(n,mode='normal',currency=db().currency){
  if(hidden)return '••••';
  const a=Math.abs(n)/100;
  const short=mode==='cell'||mode==='tiny';
  let str=ru(a,mode==='full'?2:short&&a>=1?0:a%1?2:0);
  if(short && a>=1000){
    const k=a>=1e9?1e9:a>=1e6?1e6:1e3;
    str=ru(a/k,a/k<10&&a%k?1:0)+(k===1e3?'k':k===1e6?'M':'B');
  }
  return (mode==='plain'&&n>=0?'':sign(n))+(mode==='tiny'?'':Model.currencies[currency])+str;
}
const pct=n=>sign(n)+ru(n,Math.abs(n)%1?1:0)+'%';
const cap=s=>s.slice(0,1).toUpperCase()+s.slice(1);
const dateText=(day,opts={day:'numeric',month:'short'})=>Model.local(day).toLocaleDateString('ru-RU',opts).replace(/\.$/,'');
const monthText=m=>cap(dateText(m+'-01',{month:'long'}))+' '+m.slice(0,4);
const tradeCount=n=>n+' '+(n%100>=11&&n%100<=14?'сделок':n%10===1?'сделка':n%10>=2&&n%10<=4?'сделки':'сделок');
const direction=t=>t.side==='long'?'Лонг':'Шорт';
const action=(name,ico,label,cl='iconbtn',size=20)=>`<button type="button" data-go="${name}" class="${cl}" title="${label}" aria-label="${label}">${icon(ico,size)}</button>`;
const symbols={
 BTC:['#ff971d','<path fill="white" d="M21 10v3c4 .5 6 2 6 5 0 2-1 3-2.6 3.8 2.2.5 3.6 2 3.3 4-.2 3.5-3.4 4.2-6.7 4.2v3h-2v-3h-2v3h-2v-3h-4v-2.7h2V15.5h-2V13h4v-3h2v3h2v-3zm-4 5.7V20c2.8 0 5.2 0 5.2-2.1S20 15.7 17 15.7zm0 7v4.5c3.2 0 6 0 6-2.3s-2.8-2.2-6-2.2Z" transform="rotate(14 20 20) translate(-2 -4) scale(1.12)"/>'],
 ETH:['#607beb','<path d="M20 5 11 20l9 5.3 9-5.3Z" fill="white"/><path fill="#becbf9" d="m20 5 9 15-9 5.3z"/><path fill="#fff" d="m11 22 9 13 9-13-9 5.4z"/><path fill="#c5d0ff" d="m20 27.4 9-5.4-9 13z"/><path d="m11 20 9-4 9 4-9 5.3z" fill="#4359b4" opacity=".35"/>'],
 SOL:['#07080a','<path fill="#55efbb" d="M12.5 10.7H31l-3.5 4.4H9z"/><path fill="#66a8ed" d="M9 17.9h18.5l3.5 4.4H12.5z"/><path fill="#b065fa" d="M12.5 25H31l-3.5 4.4H9z"/>'],
 BNB:['#efb523','<path fill="white" d="m20 6 8 8-3.5 3.5-4.5-4.6-4.5 4.6L12 14zm-10 10 4 4-4 4-4-4zm20 0 4 4-4 4-4-4zm-10 0 4 4-4 4-4-4zm0 18-8-8 3.5-3.5 4.5 4.6 4.5-4.6L28 26z"/>'],
 XRP:['#343841','<path d="m10 12 6.5 6q3.5 3 7 0l6.5-6M10 29l6.5-6q3.5-3 7 0l6.5 6" fill="none" stroke="white" stroke-width="3"/>']
};
function coin(t){
  if(t.type==='event')return `<span class="coin eventicon">${icon(t.important?'pin':'calendar')}</span>`;
  const code=t.symbol.toUpperCase().replace(/[/_ -]?(USDT|USD|EUR|USDC)$/,'');
  if(!Object.hasOwn(symbols,code))return `<span class="coin">${esc(Array.from(code||t.symbol).slice(0,2).join(''))}</span>`;
  const [color,svg]=symbols[code];
  return `<svg class="coin" viewBox="0 0 40 40" aria-hidden="true" style="background:${color}">${svg}</svg>`;
}
function row(t,showDate=true){
  const is=t.type==='trade', v=is?Model.net(t):0;
  return `<button class="entry" data-go="item:${t.id}">${coin(t)}<span class="entrycopy"><strong>${tradeMarker(t)}${esc(is?t.symbol:t.title)}</strong><small>${is?direction(t):t.completed?'Выполнено':t.important?'Важное событие':'Событие'}<i>·</i>${showDate?dateText(t.date)+', ':''}${t.time}${is&&t.strategy&&!showDate?'<i>·</i>'+esc(t.strategy):''}</small></span>
    ${is?`<b class="${cls(v)}">${cash(v)}</b>`:icon('next',18)}</button>`;
}
function chart(trades,st,large=false){
  const w=480,h=large?210:130, p=12;
  const path=st.path;
  const max=Math.max(...path),min=Math.min(...path);
  const coords=path.map((v,i)=>[p+i*(w-2*p)/Math.max(1,path.length-1),max===min?h/2:p+(max-v)/(max-min)*(h-2*p)]);
  if(!st.n)coords.push([w-p,h/2]);
  let d='M'+coords[0].join(' ');
  for(let i=1;i<coords.length;i++){
    const [x,y]=coords[i],[prevX,prevY]=coords[i-1],delta=(x-prevX)*.26;
    d+=` C ${prevX+delta} ${prevY}, ${x-delta} ${y}, ${x} ${y}`;
  }
  const [endX,endY]=coords.at(-1),c=st.pnl<0?(lightTheme?'#c43452':'#ff737d'):(lightTheme?'#19885c':'#bafb67');
  return `<div class="graph ${large?'large':''}" data-chart>
  <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Накопленный результат за период, ${cash(st.pnl)}">
  <defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${c}" stop-opacity=".31"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>
  ${[.12,.5,.88].map(k=>`<path d="M0 ${h*k}h480" stroke="var(--grid-line,#ffffff1c)" stroke-dasharray="4 6"/>`).join('')}
  <path d="${d} L${endX} ${h} H${p}Z" fill="url(#wash)"/>
  <path d="${d}" stroke="${c}" stroke-width="2.3" fill="none" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
  </svg>
  <span class="endpoint" style="left:${endX/w*100}%;top:${endY/h*100}%;color:${c}"></span>
  <div class="guide" hidden></div><output hidden></output></div>`;
}
function connectChart(trades,st){
  const g=document.querySelector('[data-chart]');
  if(!g||!trades.length)return;
  const tip=g.querySelector('output'),guide=g.querySelector('.guide');
  function move(e){
    const rect=g.getBoundingClientRect(),n=trades.length;
    const i=Math.max(0,Math.min(n,Math.round(((e.clientX-rect.left)/rect.width-.025)/.95*n)));
    const x=(.025+.95*i/n)*100;
    tip.textContent=(i?dateText(trades[i-1].date)+' · ':'Старт · ')+cash(st.path[i]);
    tip.style.left='clamp(68px,'+x+'%, calc(100% - 68px))';
    guide.style.left=x+'%';tip.hidden=guide.hidden=false;
  }
  g.onpointermove=g.onpointerdown=move;
  g.onpointerleave=g.onpointercancel=()=>{guide.hidden=tip.hidden=true};
}
