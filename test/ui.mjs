/* 虛構日期的介面檢查。需要本機 google-chrome。 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import {spawn} from 'child_process';
import {fileURLToPath} from 'url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const forbidden=/夜子時|時區|鐘錶時間|換日比對/;

function serve(){
 return new Promise(resolve=>{
  const s=http.createServer((req,res)=>{
   let u=decodeURIComponent(req.url.split('?')[0]);
   if(u.endsWith('/'))u+='index.html';
   const fp=path.normalize(path.join(root,u));
   if(!fp.startsWith(root)){res.writeHead(403);res.end();return;}
   fs.readFile(fp,(err,buf)=>{
    if(err){res.writeHead(404);res.end('missing');return;}
    const ext=path.extname(fp);
    const types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.woff':'font/woff'};
    res.writeHead(200,{'content-type':types[ext]||'application/octet-stream','cache-control':'no-store'});
    res.end(buf);
   });
  });
  s.listen(0,'127.0.0.1',()=>resolve(s));
 });
}

function cdp(ws){
 let n=0; const wait=new Map(); const hooks=[];
 ws.addEventListener('message',ev=>{
  const m=JSON.parse(ev.data);
  if(m.id&&wait.has(m.id)){const {ok,bad}=wait.get(m.id);wait.delete(m.id);m.error?bad(new Error(JSON.stringify(m.error))):ok(m.result||{});}
  else hooks.forEach(fn=>fn(m));
 });
 return {
  on:fn=>hooks.push(fn),
  send(method,params={}){return new Promise((ok,bad)=>{const id=++n;wait.set(id,{ok,bad});ws.send(JSON.stringify({id,method,params}));});}
 };
}

async function waitJson(port){
 for(let i=0;i<50;i++){
  try{return await fetch('http://127.0.0.1:'+port+'/json/version').then(r=>r.json());}catch(e){await new Promise(r=>setTimeout(r,200));}
 }
 throw new Error('chrome 除錯埠沒有回應');
}

const problems=[];
function fail(msg){problems.push(msg);console.error('FAIL',msg);}
function ok(msg){console.log('OK',msg);}

const server=await serve();
const base='http://127.0.0.1:'+server.address().port+'/';
const port=9333+Math.floor(Math.random()*500);
const userDir=fs.mkdtempSync('/tmp/shishen-chrome-');
const chrome=spawn('google-chrome',[
 '--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',
 '--remote-debugging-port='+port,'--user-data-dir='+userDir,'about:blank'
],{stdio:'ignore'});
let ws;
try{
 const ver=await waitJson(port);
 console.log('chrome',ver.Browser);
 let created;
 try{created=await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent('about:blank'),{method:'PUT'}).then(r=>r.json());}
 catch(e){created=await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent('about:blank')).then(r=>r.json());}
 ws=new WebSocket(created.webSocketDebuggerUrl);
 await new Promise((res,rej)=>{ws.addEventListener('open',res);ws.addEventListener('error',rej);});
 const c=cdp(ws);
 const logs=[];
 c.on(m=>{
  if(m.method==='Runtime.exceptionThrown')logs.push('EXC '+m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')logs.push('CONSOLE '+m.params.args.map(a=>a.value||a.description||'').join(' '));
  if(m.method==='Log.entryAdded'&&/error|warning/.test(m.params.entry.level)&&/favicon/i.test(m.params.entry.text)==false&&/net::ERR_FILE/i.test(m.params.entry.text)==false){
   if(m.params.entry.level==='error'&&!/favicon/i.test(m.params.entry.text))logs.push('LOG '+m.params.entry.text);
  }
 });
 await c.send('Page.enable');
 await c.send('Runtime.enable');
 await c.send('Log.enable');
 await c.send('Page.setLifecycleEventsEnabled',{enabled:true});

 async function open(url,width,height,mobile){
  logs.length=0;
  await c.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:!!mobile});
  const loaded=new Promise(resolve=>{
   const fn=m=>{if(m.method==='Page.loadEventFired'){resolve();}};
   c.on(fn);
  });
  await c.send('Page.navigate',{url});
  await Promise.race([loaded,new Promise((_,rej)=>setTimeout(()=>rej(new Error('載入逾時 '+url)),15000))]);
  await new Promise(r=>setTimeout(r,300));
 }

 async function ev(expr){
  const r=await c.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw new Error(r.exceptionDetails.text+'\n'+JSON.stringify(r.exceptionDetails.exception||''));
  return r.result.value;
 }

 async function shot(name){
  const r=await c.send('Page.captureScreenshot',{format:'png'});
  const fp='/tmp/'+name+'.png';
  fs.writeFileSync(fp,Buffer.from(r.data,'base64'));
  return fp;
 }

 const cities=['臺北','臺中','高雄','香港','北京','上海','烏魯木齊','東京','新加坡','倫敦','紐約','洛杉磯','波特蘭','溫哥華','雪梨','奧克蘭','自訂經度'];
 async function layout(label){
  const info=await ev(`(()=>{
   const t=document.body.innerText, bad=(t.match(${forbidden})||[])[0]||'';
   const rules=document.getElementById('rules')?document.getElementById('rules').textContent:'';
   const opts=[...document.querySelectorAll('#city option')].map(o=>o.textContent);
   const nav=!!document.getElementById('rg-nav-host');
   return {bad,rules,opts,nav,tz:!!document.getElementById('tz'),lz:!!document.getElementById('lz'),
    city:document.getElementById('city').value,lon:document.getElementById('lon').value,
    overflow:document.documentElement.scrollWidth-window.innerWidth,iw:window.innerWidth,sw:document.documentElement.scrollWidth,
    labelW:document.querySelector('label').getBoundingClientRect().width};
  })()`);
  if(info.bad)fail(label+' 出現禁用字樣 '+info.bad);
  if(info.tz||info.lz)fail(label+' 仍有時區或夜子時控制項');
  for(const s of ['地方平時照輸入使用','0:00 換日','交節氣依出生地經度換算地方平時','東經 70° 以西日柱干支進一位（日期不動）']){
   if(!info.rules.includes(s))fail(label+' 說明缺少「'+s+'」');
  }
  for(const name of cities)if(!info.opts.includes(name))fail(label+' 城市缺少 '+name);
  if(info.city!=='121.5654'||info.lon!=='121.5654')fail(label+' 預設不是臺北 121.5654：'+info.city+' '+info.lon);
  if(!info.nav)fail(label+' 沒有共用導覽列');
  if(info.overflow>1)fail(label+' 橫向溢出 '+info.overflow+'px（內寬 '+info.iw+'，捲動寬 '+info.sw+'）');
  else ok(label+' 版面無橫向溢出，預設臺北');
  const noise=logs.filter(x=>!/favicon/i.test(x));
  if(noise.length)fail(label+' 主控台錯誤：'+noise.join(' | '));
  else ok(label+' 無主控台錯誤');
 }

 await open(base,1280,800,false);
 await layout('桌面');
 const desk=await shot('shishen-desktop');
 console.log('screenshot',desk);

 await open(base,390,844,true);
 await layout('手機');
 const phone=await shot('shishen-mobile');
 console.log('screenshot',phone);

 async function chart(lon,date,time,cityValue){
  return ev(`(async()=>{
   document.getElementById('mD').click();
   const city=document.getElementById('city');
   const want=${JSON.stringify(cityValue)};
   city.value=[...city.options].some(o=>o.value===want)?want:'';
   city.dispatchEvent(new Event('change'));
   const lon=document.getElementById('lon');
   lon.value=${JSON.stringify(String(lon))};
   lon.dispatchEvent(new Event('input'));
   document.getElementById('bd').value=${JSON.stringify(date)};
   document.getElementById('bt').value=${JSON.stringify(time)};
   document.getElementById('sex').value='男';
   document.getElementById('go').click();
   const blob=window.__SX.buildDocx(window.__SX.blocks(),'測試');
   const xml=await blob.text();
   return {pn:document.getElementById('pn').innerText,out:document.getElementById('out').innerText,
    url:location.search,xml:xml.includes('地方平時')&&xml.includes(String(Math.abs(${JSON.stringify(lon)}))),city:city.options[city.selectedIndex].textContent,lon:lon.value,
    err:document.getElementById('pn').innerText};
  })()`);
 }

 const cases=[
  [-122.68,'2026-10-07','22:10','-122.68','丙午','丁酉','乙卯','丁亥','波特蘭','西經 122.68'],
  [-74.006,'1990-05-10','23:30','-74.006','丙子','庚子',null,null,'紐約','西經 74.006'],
  [121.5654,'1990-05-10','23:30','121.5654','乙亥','戊子',null,null,'臺北','東經 121.5654'],
  [87.62,'1990-02-04','09:00','87.62','庚午','戊寅',null,null,'烏魯木齊','東經 87.62'],
  [-74.006,'1990-07-07','04:30','-74.006','癸未',null,null,null,'紐約','西經 74.006']
 ];
 await open(base,1280,800,false);
 for(const [lon,date,time,cv,...need] of cases){
  const place=need[4], label=need[5];
  const r=await chart(lon,date,time,cv);
  const text=r.pn+' '+r.out;
  for(const pillar of need.slice(0,4))if(pillar&&!text.includes(pillar))fail(date+' '+time+' 缺少 '+pillar+' / '+r.pn);
  if(!r.out.includes('地方平時')||!r.out.includes(place)||!r.out.includes(label))fail('結果未標地方平時或出生地 '+place+' '+r.out.slice(0,240));
  if(!r.out.includes('0:00 換日')||!r.out.includes('東經 70° 以西日柱干支進一位（日期不動）'))fail('結果說明缺少規則句');
  if(!r.url.includes('lon='))fail('分享網址沒有經度');
  if(!r.xml)fail('Word 匯出沒有地方平時');
  if(place==='波特蘭'&&(!r.out.includes('寒露')||!r.out.includes('22:18')))fail('大運未顯示寒露地方平時');
  if(place==='烏魯木齊'&&(!r.out.includes('立春')||!r.out.includes('08:01')))fail('大運未顯示立春地方平時');
  if(date==='1990-07-07'&&(!r.out.includes('小暑')||!r.out.includes('04:06')))fail('大運未顯示小暑地方平時');
  if(forbidden.test(r.out))fail('結果含禁用字樣');
  ok('排盤 '+place+' '+date+' '+time+' '+r.pn.split('（')[0]);
 }
 const noise=logs.filter(x=>!/favicon/i.test(x));
 if(noise.length)fail('排盤後主控台錯誤：'+noise.join(' | '));

 await open(base+'?d=1990-05-10&t=23:30&tz=8&lz=0&g=%E7%94%B7',1280,800,false);
 const oldUrl=await ev(`(()=>({pn:document.getElementById('pn').innerText,lon:document.getElementById('lon').value,city:document.getElementById('city').value}))()`);
 if(oldUrl.lon!=='120')fail('舊網址 tz=8 應換成經度 120，實際 '+oldUrl.lon);
 if(!oldUrl.pn.includes('乙亥')||!oldUrl.pn.includes('戊子'))fail('舊網址排盤不對 '+oldUrl.pn);
 if(oldUrl.city!=='')fail('經度 120 應為自訂');
 ok('舊分享網址 tz 仍可載入');

 await ev(`localStorage.setItem('shishenCases',JSON.stringify([{name:'虛構舊例',mode:'d',sex:'男',date:'1990-05-10',time:'23:30',tz:-5,lz:true,pillars:['庚午','辛巳','乙亥','戊子'],notes:''}]))`);
 await open(base,1280,800,false);
 const loaded=await ev(`(()=>{
  const b=[...document.querySelectorAll('#svL button')].find(x=>x.getAttribute('data-a')==='ld');
  if(!b)return {err:'no button'};
  b.click();
  return {pn:document.getElementById('pn').innerText,lon:document.getElementById('lon').value,msg:document.getElementById('svM').textContent};
 })()`);
 if(loaded.err)fail(loaded.err);
 if(loaded.lon!=='-75')fail('舊命例 tz=-5 應為經度 -75，實際 '+loaded.lon);
 if(!loaded.pn.includes('丙子')||!loaded.pn.includes('庚子'))fail('舊命例重排不對 '+loaded.pn);
 ok('舊命例 tz 載入後重排');

 await ev(`(()=>{
  document.getElementById('mP').click();
  const p=['丙午','丁酉','乙卯','丁亥'];
  p.forEach((v,i)=>document.getElementById('p'+i).value=v);
  p.forEach((v,i)=>document.getElementById('p'+i).dispatchEvent(new Event('input')));
  document.getElementById('by').value='2026';
  document.getElementById('city').value='-122.68';
  document.getElementById('city').dispatchEvent(new Event('change'));
 })()`);
 const direct=await ev(`document.getElementById('pv').innerText`);
 if(!direct.includes('干支有效'))fail('直接輸入八字驗證失敗 '+direct);
 await ev(`document.getElementById('go').click()`);
 const directOut=await ev(`document.getElementById('out').innerText`);
 if(!directOut.includes('丙午')||!directOut.includes('直接輸入八字'))fail('直接輸入排盤失敗');
 ok('直接輸入八字');
 await ev(`document.getElementById('srch').click()`);
 const found=await ev(`document.getElementById('sr').innerText`);
 if(!found.includes('2026/10/7'))fail('搜尋未找到波特蘭相符日 '+found.slice(0,300));
 ok('搜尋相符日期');

 const after=await shot('shishen-result');
 console.log('screenshot',after);
 const mobileResult=await (async()=>{await open(base+'?d=2026-10-07&t=22:10&lon=-122.68&city='+encodeURIComponent('波特蘭')+'&g=%E7%94%B7',390,844,true);return shot('shishen-mobile-result');})();
 console.log('screenshot',mobileResult);
 const mobileInfo=await ev(`(()=>({overflow:document.documentElement.scrollWidth-window.innerWidth,pn:document.getElementById('pn').innerText}))()`);
 if(mobileInfo.overflow>1)fail('手機結果橫向溢出 '+mobileInfo.overflow);
 if(!mobileInfo.pn.includes('丙午')||!mobileInfo.pn.includes('丁亥'))fail('手機分享連結排盤不對 '+mobileInfo.pn);
 const noise2=logs.filter(x=>!/favicon/i.test(x));
 if(noise2.length)fail('手機結果主控台錯誤：'+noise2.join(' | '));
 else ok('手機結果頁無溢出、無主控台錯誤');
}finally{
 try{ws&&ws.close();}catch(e){}
 chrome.kill('SIGKILL');
 server.close();
 fs.rmSync(userDir,{recursive:true,force:true});
}
if(problems.length){console.error('\\n'+problems.length+' problems');process.exit(1);}
console.log('\\nUI checks passed');
