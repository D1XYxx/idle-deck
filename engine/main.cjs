'use strict';
const readline=require('node:readline');
const cards=require('./cards.cjs');
const Runner=require('./runner.cjs');
const state={stage:'welcome',demo:false,busy:'',warning:'',games:[],cardsReady:false,profile:''};
let login,client,cookie='',closing=false,checking=false,nextCheck=0;
const lifetime=new AbortController();
let generation=0,lastRefresh=0;

const pollInterval=()=>state.demo?12000:180000;
const runner=new Runner(ids=>{
  const token=++generation;
  state.checkedAt=null; state.minutesAt=null; state.partialTime=false;
  if(!state.demo) {
    state.steamApp=0;
    client.gamesPlayed(ids,false);
    if(!ids.length && !closing) {
      setTimeout(()=>{
        if(!closing && generation===token && !runner.active && !runner.blocked && !state.busy &&
           !state.warning && state.cardsReady) refresh(true);
      },3500);
    }
  }
  nextCheck=Date.now()+pollInterval();
});
function emit() {
  if(!closing) process.stdout.write(JSON.stringify({...state,active:runner.active,blocked:runner.blocked,note:runner.message})+'\n');
}
function quit() {
  if(closing) return;
  closing=true;
  lifetime.abort();
  try { login?.cancelLoginAttempt(); } catch {}
  try { runner.stop(); client?.logOff(); } catch {}
  cookie='';
  setTimeout(()=>process.exit(),350);
}
function fail(message) {
  if(closing) return;
  process.stdout.write(JSON.stringify({error:message})+'\n');
  quit();
}
process.on('uncaughtException',()=>fail('Внутренняя ошибка. Подключись заново.'));
process.on('unhandledRejection',()=>fail('Не удалось завершить запрос к Steam. Подключись заново.'));
process.on('SIGTERM',quit);
process.on('SIGINT',quit);
process.stdout.on('error',quit);
function demo() {
  state.demo=true; state.stage='ready'; state.cardsReady=true;
  state.games=[
    [620,'Portal 2',195,3],[367520,'Hollow Knight',765,2],[413150,'Stardew Valley',114,4],
    [105600,'Terraria',74,1],[1145360,'Hades',354,2],[400,'Portal',475,0],
    [588650,'Dead Cells',92,0],[440,'Team Fortress 2',1243,0],[427520,'Factorio',122,0]
  ].map(([id,name,minutes,cards])=>({id,name,minutes,cards}));
  emit();
}
function setCommunitySession(cookies) {
  if(closing || !Array.isArray(cookies)) return;
  const fields=cookies.map(c=>c.split(';')[0]).filter(c=>/^(steamLoginSecure|sessionid|clientsessionid)=/.test(c));
  if(!fields.some(c=>c.startsWith('steamLoginSecure='))) return;
  cookie=fields.join('; ')+'; Steam_Language=english';
}
async function renewCommunity() {
  if(closing) return;
  cookie='';
  try {
    const cookies=await Promise.race([login.getWebCookies(),new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),9000))]);
    setCommunitySession(cookies);
  } catch {}
  if(!cookie && !closing) {
    client.webLogOn();
    const began=Date.now();
    while(!cookie && !closing && Date.now()-began<9000) await new Promise(r=>setTimeout(r,250));
  }
  if(!cookie) throw Error('no cookies');
}
async function refresh(keepNote=false) {
  if(state.demo||state.busy||runner.active||state.stage!=='ready') return;
  ++generation;state.scanned=0; state.busy='Загружаю игры'; state.warning=''; state.cardsReady=false; if(!keepNote) runner.message=''; emit();
  let library=[];
  try {
    const result=await client.getUserOwnedApps(client.steamID,{includePlayedFreeGames:true,skipUnvettedApps:false});
    library=result.apps.map(g=>({id:g.appid,name:g.name||'App '+g.appid,minutes:g.playtime_forever||0,cards:0}));
  } catch {state.warning='Не удалось загрузить библиотеку. Проверь настройки приватности игр в Steam. ';}
  const start=Date.now();
  while(!cookie && !closing && Date.now()-start<18000) await new Promise(resolve=>setTimeout(resolve,250));
  if(closing) return;
  try {
    if(!cookie) await renewCommunity();
    const read=()=>cards.scan(state.profile,cookie,lifetime.signal,(i,n)=>{
      state.busy='Значки Steam · '+i+' из '+n; emit();
    }, ({skipped,counts,pages})=>{
      if(skipped) state.warning+='Не распознано значков — '+skipped+'. ';
      state.scanned=counts;
    });
    let drops;
    try { drops=await read(); }
    catch(e) {
      if(!['login required','no data','no cookies'].includes(e.message) || closing) throw e;
      await renewCommunity();
      drops=await read();
    }
    for (const g of library) g.cards=drops.get(g.id)||0;
    state.cardsReady=true;
    const ids=new Set(library.map(g=>g.id));
    const missing=[...drops.keys()].filter(id=>!ids.has(id)).length;
    if(missing) state.warning+='Игр с карточками вне доступной библиотеки — '+missing+'.';
  } catch(e) {
    state.warning+='Значки Steam — '+cards.reason(e)+'.';
    if(!closing && e.message==='no cookies') client.webLogOn();
  }
  if(!library.length && !state.warning) state.warning='Steam не вернул игры. Проверь библиотеку и настройки приватности.';
  state.games=library.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  state.busy=''; emit();
}
async function connect() {
  const {LoginSession,EAuthTokenPlatformType}=require('steam-session');
  const QR=require('qrcode');
  state.stage='loading'; emit();
  login=new LoginSession(EAuthTokenPlatformType.SteamClient,{machineFriendlyName:'Idle Deck (macOS)'});
  login.loginTimeout=120000;
  login.on('timeout',()=>fail('QR-код истёк. Запроси новый.'));
  login.on('error',()=>fail('Steam не подтвердил вход. Попробуй ещё раз.'));
  login.on('authenticated',()=>{
    if(closing) return;
    state.stage='connecting'; delete state.qr; emit();
    const SteamUser=require('steam-user');
    client=new SteamUser({autoRelogin:false,dataDirectory:null,protocol:SteamUser.EConnectionProtocol.WebSocket});
    client.on('error',e=>fail('Ошибка Steam'+(Number.isInteger(e.eresult)?' ('+e.eresult+')':'')+'. Подключись заново.'));
    client.on('disconnected',()=>fail('Соединение со Steam потеряно. Подключись заново.'));
    client.on('playingState',(blocked,appId)=>{state.steamApp=blocked?0:(Number(appId)||0);runner.block(blocked);emit();});
    client.on('webSession',(_,cookies)=>setCommunitySession(cookies));
    client.on('newItems',n=>{
      if(Number.isInteger(n) && n>=0) {
        if(n>(state.newItems??0) && runner.active?.mode==='cards') nextCheck=Math.min(nextCheck,Date.now()+12000);
        state.newItems=n; emit();
      }
    });
    client.on('loggedOn',()=>{
      if(closing) return;
      state.profile='https://steamcommunity.com/profiles/'+client.steamID.getSteamID64();
      state.stage='ready'; refresh();
    });
    client.logOn({refreshToken:login.refreshToken,logonID:0x49444543,machineName:'Idle Deck'});
    setTimeout(()=>{if(state.stage==='connecting') fail('Steam не ответил на запрос подключения.');},60000);
  });
  try {
    const {qrChallengeUrl}=await login.startWithQR();
    const png=await QR.toBuffer(qrChallengeUrl,{margin:4,scale:10});
    if(!closing && state.stage==='loading') { state.qr=png.toString('base64');state.stage='qr';emit(); }
  } catch {fail('Не удалось получить QR-код Steam. Проверь подключение к сети.');}
}
async function readMinutes(ids) {
  const response=await client.getUserOwnedApps(client.steamID,{
    includePlayedFreeGames:true,skipUnvettedApps:false,filterAppids:ids,includeAppInfo:false
  });
  return new Map(response.apps.filter(g=>Number.isInteger(g.playtime_forever)).map(g=>[g.appid,g.playtime_forever]));
}
async function readRemaining(id) {
  const load=async()=>cards.oneGame(await cards.page(
    new URL(state.profile+'/gamecards/'+id+'/'),cookie,lifetime.signal));
  try {return await load();}
  catch(e) {
    if(e.message!=='login required' || closing) throw e;
    await renewCommunity();
    return load();
  }
}
async function tick(manual=false) {
  if(closing || !runner.active) return;
  runner.tick();
  const a=runner.active;
  if(!a) return emit();
  if(checking || (!manual && Date.now()<nextCheck) || (manual && Date.now()-lastRefresh<15000)) return;
  const token=generation,ids=[...runner.current()];
  const game=state.games.find(g=>g.id===ids[0]);
  checking=true; lastRefresh=Date.now();
  try {
    const [minutes,result]=await Promise.allSettled([
      state.demo ? new Map() : readMinutes(ids),
      a.mode==='cards'?(state.demo ? Math.max(0,game.cards-1) : readRemaining(game.id)):null
    ]);
    if(closing || token!==generation || runner.active!==a) return;
    runner.tick();
    if(runner.active!==a) return emit();
    if(!state.demo) {
      const values=minutes.status==='fulfilled'?minutes.value:new Map();
      for (const g of state.games) if(values.has(g.id)&&ids.includes(g.id)) g.minutes=values.get(g.id);
      state.partialTime=ids.some(id=>!values.has(id));
      if(!state.partialTime) state.minutesAt=Date.now();
    }
    nextCheck=Date.now()+pollInterval();
    if(a.mode==='cards') {
      if(result.status==='rejected') {
        runner.stop('Проверка остатка — '+cards.reason(result.reason)+'. Обнови библиотеку.');
        state.cardsReady=false;
      } else {
        state.checkedAt=Date.now();
        runner.update(game,result.value);
      }
    }
    emit();
  } finally {checking=false;}
}
setInterval(()=>tick(),1000);
const input=readline.createInterface({input:process.stdin});
input.on('close',quit);
input.on('line',line=>{
  if(closing) return;
  let req;
  try {req=JSON.parse(line);}catch{return;}
  if(req.cmd==='quit') return quit();
  if(state.stage==='welcome') {
    if(req.cmd==='demo') demo();
    if(req.cmd==='login') connect();
    return;
  }
  if(state.stage!=='ready') return;
  switch(req.cmd) {
    case 'refresh':return runner.active ? tick(true) : refresh();
    case 'start':
      if(!state.busy && (req.mode==='hours'||state.cardsReady)) {runner.start(req.mode,req.ids,req.minutes,state.games,req.rotation);}
      break;
    case 'stop': runner.stop(); break;
    case 'next': runner.next(); break;
    default:return;
  }
  emit();
});
