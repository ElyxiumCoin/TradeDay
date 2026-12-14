'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('Все локальные ресурсы страницы и манифеста входят в автономную версию с единым номером',async()=>{
  const html=read('index.html');
  const manifest=JSON.parse(read('app.webmanifest'));
  const scripts=[...html.matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1].split('?')[0]);
  assert.ok(scripts.indexOf('./reflections.js')>=0&&scripts.indexOf('./reflections.js')<scripts.indexOf('./model.js'));
  assert.equal(scripts.at(-1),'./app.js');
  const paths=new Set(['./','./index.html',...manifest.icons.map(i=>i.src)]);
  for(const [,asset] of (html+read('app.js')).matchAll(/(?:href|src)="(\.\/[^"]+)"/g))paths.add(asset);
  const installed=new Set(),handlers={};
  let cacheName,activated=false,install;
  const scope='https://example.org/TradeDay/';
  const self={registration:{scope},addEventListener:(type,fn)=>handlers[type]=fn,skipWaiting:()=>{activated=true}};
  const caches={open:key=>{cacheName=key;return {put:url=>installed.add(url)}}};
  const fetch=async url=>{
    const file=url.split('?')[0];
    if(file!=='./')assert.ok(fs.statSync(path.join(__dirname,'..',file)).isFile());
    return {ok:true,headers:{get:()=>file.endsWith('.html')?'text/html':null}};
  };
  vm.runInNewContext(read('sw.js'),{self,caches,fetch,URL});
  handlers.install({waitUntil:p=>{install=p}});
  await install;
  assert.equal(activated,true);
  assert.deepEqual(installed,paths);
  for(const asset of installed){
    if(asset==='./'||asset==='./index.html')continue;
    assert.ok(asset.endsWith('?v='+cacheName.split(':v').at(-1)),asset);
  }
});
