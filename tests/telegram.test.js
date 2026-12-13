'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const connect=require('../telegram.js');
function fixture({version=9.1,id=137,local=new Map(),device=new Map(),fail=false,delay=false}={}){
  const log=[], events={};
  const action=name=>(...args)=>log.push([name,...args]);
  const api={
    platform:'ios',initData:'local-fixture',initDataUnsafe:{user:{id,first_name:'Анна'}},
    isVersionAtLeast:v=>version>=Number(v),
    DeviceStorage:{
      getItem(k,cb){if(delay)return;cb(fail?'FAILED':null,device.get(k)??null)},
      setItem(k,v,cb){device.set(k,v);cb(null,true)}
    },
    BackButton:{show:action('show'),hide:action('hide'),onClick:fn=>events.back=fn},
    SettingsButton:{show:action('config'),onClick:fn=>events.settings=fn},
    HapticFeedback:{notificationOccurred:action('notify'),selectionChanged:action('tap')},
    setBackgroundColor:action('background'),setHeaderColor:action('header'),setBottomBarColor:action('bottom'),
    enableClosingConfirmation:action('protect'),disableClosingConfirmation:action('clean'),
    requestFullscreen:action('fullscreen'),exitFullscreen:action('normal'),
    ready:action('ready'),expand:action('expand'),hideKeyboard:action('keyboard')
  };
  const host={location:{hash:'#tgWebAppVersion='+version,pathname:'/TradeDay/'},
    localStorage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)},
    Telegram:{WebApp:api},document:{documentElement:{classList:{add:action('class')}}}};
  return {api,host,log,events,client:connect(host,50),local,device};
}
test('Telegram DeviceStorage сохраняет записи без копии в localStorage',async()=>{
  const {client,device,local}=fixture();
  assert.equal(await client.read(),'');assert.ok(client.device);
  await client.write('{"test":"данные"}','');
  assert.equal(local.size,0);
  const next=fixture({device}).client;
  assert.equal(await next.read(),'{"test":"данные"}');
  await assert.rejects(next.write('старое',''),/изменился/);
  assert.equal(await next.read(),'{"test":"данные"}');
});
test('Безопасный отказ при ошибке, тайм-ауте и отрицательном ответе',async()=>{
  await assert.rejects(fixture({fail:true}).client.read(),/недоступно/);
  await assert.rejects(fixture({delay:true}).client.read(),/Нет ответа/);
  const {api,client}=fixture();
  api.DeviceStorage.setItem=(key,v,cb)=>cb(null,false);
  await assert.rejects(client.write('1',''),/недоступно/);
});
test('Старые клиенты и браузер используют разные ключи',async()=>{
  const {client,local,host}=fixture({version:8.1});
  await client.write('user-one','');
  const two=fixture({version:8.1,id:904,local}).client;
  assert.equal(await two.read(),'');
  await two.write('user-two','');
  assert.equal(await client.read(),'user-one');
  host.location.hash='';host.Telegram={WebApp:{platform:'unknown',initData:''}};
  const browser=connect(host);
  assert.equal(browser.launched,false);assert.equal(await browser.read(),'');
  await browser.write('browser','');
  host.location.pathname='/TradeDay/index.html';assert.equal(await connect(host).read(),'browser');
  assert.equal(await two.read(),'user-two');
});
test('Отсутствующий SDK в Telegram не открывает журнал обычного браузера',async()=>{
  const {host}=fixture();delete host.Telegram;
  await assert.rejects(connect(host).read(),/через меню бота/);
  await assert.rejects(fixture({id:null,version:8}).client.read(),/через меню бота/);
});
test('Готовность, возврат, настройки, отклик и несохранённые изменения',()=>{
  const {client,events,log}=fixture();
  let back=0,settings=0;
  client.mount(()=>back++,()=>settings++);
  events.back();events.settings();
  assert.equal(back,1);assert.equal(settings,1);
  client.sync(false,false);client.sync(true,true);client.sync(true,true);client.sync(false,false);
  client.haptic('success');client.toggleFullscreen();client.keyboard();
  const keys=log.map(t=>t[0]);
  for(const k of ['ready','expand','config','header','background','bottom','show','protect','notify','fullscreen','keyboard'])
    assert.equal(keys.filter(v=>v===k).length,1,k);
  assert.equal(keys.filter(k=>k==='hide').length,2);
  assert.equal(client.label,'Анна');
});

test('Палитра окна Telegram следует выбранной теме на поддерживаемых клиентах',()=>{
  const {client,log}=fixture();
  client.mount(()=>{},()=>{},true);
  client.theme(false);
  assert.deepEqual(log.filter(([name])=>name==='header'),[['header','#f2f5f8'],['header','#0b0d10']]);
  assert.deepEqual(log.filter(([name])=>name==='bottom'),[['bottom','#ffffff'],['bottom','#14161a']]);
  const older=fixture({version:6.1});
  older.client.theme(true);
  assert.deepEqual(older.log,[['background','#f2f5f8']]);
});

