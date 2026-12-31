// Test doubles only, never loaded by the app.
const {EventEmitter}=require('node:events');
const {createRequire}=require('node:module');
const local=createRequire(require.resolve('../engine/main.cjs'));
const drop=process.env.DECK_TEST_DROP==='1';
const rotate=process.env.DECK_TEST_ROTATION==='1';
if (rotate) {
  // Advance only when the helper polls. Wall time and all other tests stay unchanged.
  let now=Date.now();
  Date.now=()=>now;
  const setTimer=global.setInterval;
  global.setInterval=(fn,ms,...args)=>setTimer(()=>{now+=ms===1000?180000:ms;fn(...args)},ms===1000?40:ms);
}
if(drop) {
  const original=Date.now.bind(Date);
  const start=original();
  Date.now=()=>start+(original()-start)*250;
}
class Login extends EventEmitter {
  async getWebCookies(){return ['steamLoginSecure=mock2'];}
  async startWithQR() {
    setTimeout(()=>this.emit('authenticated'),300);
    return {qrChallengeUrl:'test-fixture'};
  }
  cancelLoginAttempt(){}
}
class Steam extends EventEmitter {
  static EConnectionProtocol={WebSocket:2};
  steamID={getSteamID64:()=>'123'};
  logOn() {
    this.emit('loggedOn');this.emit('webSession','test',['steamLoginSecure=mock']);
  }
  getUserOwnedApps(id,options){
    if(options?.filterAppids) return {apps:options.filterAppids.map(appid=>({appid,playtime_forever:appid===12 ? 91 : 29}))};
    return {apps:[{name:'Game 1',appid:12,playtime_forever:80},{name:'Game 2',appid:13,playtime_forever:22}]};}
  gamesPlayed(ids,force) {process.send({ids,force});}
  logOff(){}
}
require.cache[local.resolve('steam-session')]={exports:{LoginSession:Login,EAuthTokenPlatformType:{SteamClient:1}}};
require.cache[local.resolve('steam-user')]={exports:Steam};
global.fetch=async (url,options)=>{
 if(rotate) {
   const row=id=>'<div class="badge_row_inner"><a href="/profiles/123/gamecards/'+id+'/"></a><span class="progress_info_bold">2 card drops remaining</span></div>';
   return new Response(url.pathname.includes('/badges/')?row(12)+row(13):row(12));
 }
 if(drop && options.headers.Cookie.startsWith('steamLoginSecure=mock;')) return new Response('<script>var g_steamID = false;</script>');
 if(drop && url.pathname.includes('/gamecards/')) {
   const label=global.firstDrop?'No card drops remaining':'1 card drop remaining';
   global.firstDrop=true;
   return new Response('<span class="progress_info_bold">'+label+'</span>');
 }
 if(url.hostname!=='steamcommunity.com'||!options.headers.Cookie.startsWith('steamLoginSecure=mock')) throw Error();
 return new Response('<div class="badge_row_inner"><a href="/profiles/123/gamecards/12/"></a><span class="progress_info_bold">2 card drops remaining</span></div>');
};
