const test=require('node:test');
const assert=require('node:assert/strict');
const {badges,oneGame,page,scan}=require('../engine/cards.cjs');
const Runner=require('../engine/runner.cjs');
function game(id,n) {
  const message=n?n+' card drop'+(n===1?'':'s')+' remaining':'No card drops remaining';
  return '<div class="badge_row_inner"><div class="badge_title_stats_content"><span class="progress_info_bold">'+message+'</span><div class="card_drop_info_dialog" id="card_drop_info_dialog_'+id+'_0"></div></div></div>';
}
test('badge count, zero, singular, extra whitespace, pagination',()=>{
 const p=badges(game(400,1)+game(720,0)+game(530,3).replace('3 card','3\n card')+'<a class="pagelink">5</a>');
 assert.equal(p.pages,5);
 assert.deepEqual([...p.drops],[[400,1],[530,3]]);
 assert.equal(oneGame(game(400,0)),0);
 assert.equal(oneGame(game(530,4)),4);
});
test('reject login page and unrecognized count',()=>{
 assert.throws(()=>badges('<form>sign in</form>'));
 assert.throws(()=>oneGame('<span class="progress_info_bold">error</span>'));
 assert.throws(()=>oneGame(''));
});
test('do not forward cookies to another site',async t=>{
 const fetch=t.mock.method(global,'fetch',async()=>new Response(null,{status:302,headers:{location:'https://example.com/profiles/1/badges/'}}));
 await assert.rejects(page(new URL('https://steamcommunity.com/profiles/123/badges/'),'test',new AbortController().signal));
 assert.equal(fetch.mock.callCount(),1);
});
test('follow vanity redirect and combine pages',async t=>{
 t.mock.method(global,'fetch',async url=>{
   if(url.pathname.includes('profiles')) return new Response(null,{status:302,headers:{location:'/id/test/badges/'+url.search}});
   return new Response(url.searchParams.get('p')==='1'?game(44,3)+'<a class="pagelink">2</a>':game(55,4));
 });
 assert.deepEqual([...(await scan('https://steamcommunity.com/profiles/123','test',new AbortController().signal,()=>{}))],[[44,3],[55,4]]);
});
function setup() {
 const log=[],games=[{id:1,cards:1},{id:2,cards:2},{id:3,cards:0}];
 let now=10000;
 const r=new Runner(ids=>log.push([...ids]),()=>now);
 return {r,games,log,advance(n){now+=n;r.tick()}};
}
test('finish queue, skip games with no drops and unknown ids',()=>{
 const {r,games,log}=setup();
 r.start('cards',[3,9,1,2,2],0,games);
 r.update(games[0],0);r.update(games[1],1);r.update(games[1],0);
 assert.deepEqual(log,[[1],[2],[]]);assert.equal(r.active,null);
});
test('skip and ignore stale result',()=>{
 const {r,games,log}=setup();
 r.start('cards',[1,2],0,games);r.next();r.update(games[0],0);
 assert.deepEqual(log,[[1],[2]]);assert.equal(games[0].cards,1);
});
test('parallel hours, timeout and stop',()=>{
 const {r,games,log,advance}=setup();
 r.start('hours',[1,2,3],30,games);advance(1799999);assert.ok(r.active);advance(1);
 assert.deepEqual(log,[[1,2,3],[]]);
});
test('no takeover of a playing account and no automatic restart',()=>{
 const {r,games,log}=setup();
 r.start('hours',[2],0,games);r.block(true);r.start('hours',[1],0,games);r.block(false);
 assert.deepEqual(log,[[2],[]]);assert.equal(r.active,null);
});
test('reject invalid inputs and more than 32 games',()=>{
 const {r,log}=setup();
 const many=Array.from({length:33},(_,i)=>({id:i+1,cards:0}));
 for(const [mode,time] of [['hours',0],['cards',0],['other',0],['hours',-1]]) r.start(mode,many.map(g=>g.id),time,many);
 assert.deepEqual(log,[]);
 r.start('hours',many.slice(0,32).map(g=>g.id),0,many);assert.equal(log[0].length,32);
});
test('six hours per card game safety stop',()=>{
 const {r,games,advance}=setup();r.start('cards',[2],0,games);
 advance(6*3600000);assert.equal(r.active,null);
});
test('do not lose all games on one unknown badge, match outer link and Russian counter',()=>{
 const html='<div class="badge_row"><a href="/id/example/gamecards/220/"></a><div class="badge_row_inner"><span class="progress_info_bold">Осталось получить карточек: 3</span></div></div>'+
 '<div class="badge_row"><a href="/profiles/123/gamecards/320/"></a><span class="progress_info_bold">other</span></div>';
 const p=badges(html);
 assert.deepEqual([...p.drops],[[220,3]]);assert.deepEqual([...p.unknown],[320]);
});
test('keep counts when one badge has no counter',()=>{
 const result=badges(game(440,3)+game(500,0).replace('No card drops remaining','Unknown'));
 assert.deepEqual([...result.drops],[[440,3]]);
 assert.equal(result.unknown.size,1);
});
test('recognize a public response and a separate game page with a nested counter',()=>{
 assert.throws(()=>badges('<script>var g_steamID = false;</script>'+game(73,3)));
 assert.equal(oneGame('<div class="badge_title_stats_drops"><b>1</b> card drop remaining</div>'),1);
});
test('rotate only after a confirmed unchanged count, keep queue and deadline',()=>{
 const {r,games,log,advance}=setup();
 r.start('cards',[2,1],120,games);
 const deadline=r.active.until;
 advance(30*60000);assert.deepEqual(r.current(),[2]);
 r.update(games[1],2);
 assert.deepEqual(r.active.queue,[1,2]);
 assert.equal(r.active.until,deadline);assert.equal(r.active.collected,0);
 advance(30*60000);r.update(games[0],1);
 assert.deepEqual(log,[[2],[1],[2]]);
 advance(60*60000);assert.equal(r.active,null);
});
test('new drop resets rotation and remains in session totals',()=>{
 const {r,games,advance}=setup();
 r.start('cards',[2,1],0,games,15);
 advance(16*60000);r.update(games[1],1);
 assert.equal(r.active.collected,1);
 advance(14*60000);r.update(games[1],1);assert.deepEqual(r.current(),[2]);
 advance(60000);r.update(games[1],1);assert.deepEqual(r.current(),[1]);
 assert.equal(r.active.collected,1);
});
test('no pointless rotation of a single game and allow explicit opt-out',()=>{
 for (const [ids,rotation] of [[[1],15],[[1,2],0]]) {
   const {r,games,log,advance}=setup();r.start('cards',ids,0,games,rotation);
   advance(91*60000);r.update(games[0],1);assert.deepEqual(log,[[1]]);
 }
});
test('rotation preserves the six hour limit per game',()=>{
 const {r,games,advance}=setup();
 r.start('cards',[1,2],0,games,90);
 for(let i=0;i<6;i++){advance(90*60000);r.update(games[i%2],games[i%2].cards);}
 advance(90*60000);
 assert.equal(r.active,null);assert.match(r.message,/6 часов/);
});
