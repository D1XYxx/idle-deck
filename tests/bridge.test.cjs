const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fork}=require('node:child_process');
const {createInterface}=require('node:readline');
const {once}=require('node:events');
test('mock login, library, Steam gamesPlayed calls, shutdown',{timeout:9000},async t=>{
 const child=fork(require.resolve('../engine/main.cjs'),[],{silent:true,execArgv:['--require',require.resolve('./mock.cjs')]});
 t.after(()=>{if(child.exitCode==null) child.kill()});
 const events=[];child.on('message',e=>events.push(e));
 const states=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const send=(cmd,data)=>child.stdin.write(JSON.stringify({cmd,...data})+'\n');
 async function read(){
   const {value}=await states.next();
   assert.ok(value && !value.includes('steamLoginSecure'));
   const s=JSON.parse(value);assert.equal(s.error,undefined);return s;
 }
 send('login');assert.equal((await read()).stage,'loading');assert.equal((await read()).stage,'qr');assert.equal((await read()).stage,'connecting');
 let s;
 do{s=await read();}while(s.busy);
 assert.deepEqual(s.games.map(g=>g.cards),[2,0]);
 send('start',{mode:'cards',minutes:0,ids:[12,13]});assert.deepEqual((await read()).active.queue,[12]);
 send('stop');assert.equal((await read()).active,null);
 send('start',{mode:'hours',minutes:30,ids:[12,13]});assert.equal((await read()).active.mode,'hours');
 child.stdin.end();const [code]=await once(child,'exit');assert.equal(code,0);
 assert.deepEqual(events.map(e=>e.ids),[[12],[],[12,13],[]]);assert.ok(events.every(e=>e.force===false));
});
test('refresh a missing web session, verify a card decrease and stop at zero',{timeout:12000},async t=>{
 const child=fork(require.resolve('../engine/main.cjs'),[],{silent:true,env:{...process.env,DECK_TEST_DROP:'1'},execArgv:['--require',require.resolve('./mock.cjs')]});
 t.after(()=>{if(child.exitCode==null) child.kill()});
 const events=[];child.on('message',e=>events.push(e));
 const states=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const send=(cmd,data)=>child.stdin.write(JSON.stringify({cmd,...data})+'\n');
 async function read(){
   const {value}=await states.next();
   assert.ok(value && !value.includes('steamLoginSecure'));
   const s=JSON.parse(value);assert.equal(s.error,undefined);return s;
 }
 send('login');
 let s;
 do{s=await read();}while(s.stage!=='ready'||s.busy);
 assert.equal(s.scanned,1);
 assert.equal(s.games[0].cards,2);
 send('start',{mode:'cards',minutes:30,ids:[12]});
 const start=await read();
 assert.equal(start.active.until-start.active.started,1800000);
 const updated=await read();
 assert.equal(updated.games[0].cards,1);
 assert.equal(updated.games[0].minutes,91);
 assert.equal(updated.games[1].minutes,22);
 assert.ok(updated.minutesAt);
 assert.equal(updated.active.collected,1);assert.ok(updated.checkedAt);
 const end=await read();assert.equal(end.active,null);
 assert.equal(end.games[0].cards,0);
 child.stdin.end();await once(child,'exit');
 assert.deepEqual(events.map(e=>e.ids),[[12],[]]);
});
test('manual refresh during hours keeps the session, time limit and selected titles intact',{timeout:8000},async t=>{
 const child=fork(require.resolve('../engine/main.cjs'),[],{silent:true,execArgv:['--require',require.resolve('./mock.cjs')]});
 t.after(()=>{if(child.exitCode==null) child.kill()});
 const events=[];child.on('message',e=>events.push(e));
 const states=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 const send=(cmd,data)=>child.stdin.write(JSON.stringify({cmd,...data})+'\n');
 async function read(){return JSON.parse((await states.next()).value)}
 send('login');
 let s;
 do{s=await read();}while(s.stage!=='ready'||s.busy);
 send('start',{mode:'hours',minutes:60,ids:[12,13]});const before=await read();
 send('refresh');const after=await read();
 assert.deepEqual(after.active,before.active);
 assert.deepEqual(after.games.map(g=>g.minutes),[91,29]);
 assert.ok(after.minutesAt);assert.equal(after.partialTime,false);
 send('stop');assert.equal((await read()).active,null);
 const last=await read();assert.ok(last.busy);assert.equal(last.note,'Сеанс остановлен');
 child.stdin.end();await once(child,'exit');
 assert.deepEqual(events.map(e=>e.ids),[[12,13],[]]);
});
test('automatic 15 minute handoff in the helper keeps both titles and the 30 minute cutoff',{timeout:25000},async t=>{
 const child=fork(require.resolve('../engine/main.cjs'),[],{silent:true,env:{...process.env,DECK_TEST_ROTATION:'1'},execArgv:['--require',require.resolve('./mock.cjs')]});
 t.after(()=>{if(child.exitCode==null) child.kill()});
 const events=[];child.on('message',e=>events.push(e));
 const states=createInterface({input:child.stdout})[Symbol.asyncIterator]();
 async function read(){return JSON.parse((await states.next()).value)}
 child.stdin.write('{"cmd":"login"}\n');
 let state;
 do{state=await read();}while(state.stage!=='ready'||state.busy);
 child.stdin.write('{"cmd":"start","mode":"cards","minutes":30,"rotation":15,"ids":[12,13]}\n');
 const initial=await read();
 assert.deepEqual(initial.active.queue,[12,13]);
 const start=initial.active.started;
 let rotated=false;
 while (true) {
   state=await read();
   if(!state.active) break;
   const a=state.active;
   assert.equal(a.until,start+1800000);
   assert.equal(a.collected,0);
   if(a.queue[0]===13){
     assert.deepEqual(a.queue,[13,12]);assert.equal(a.since,start+900000);
     assert.match(state.note,/конце очереди/);
     rotated=true;
   } else {
     assert.equal(rotated,false);
     assert.ok(state.checkedAt<start+900000);
   }
 }
 assert.equal(rotated,true);
 assert.equal(state.note,'Время сеанса истекло');
 child.stdin.end();await once(child,'exit');
 assert.deepEqual(events.map(e=>e.ids),[[12],[13],[]]);
});
