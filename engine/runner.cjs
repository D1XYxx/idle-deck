const MAX_PER_GAME=6*3600000;
class Runner {
  constructor(play, time=Date.now) {
    this.play=play;
    this.time=time;
    this.active=null;
    this.blocked=false;
    this.message='';
  }
  start(mode,ids,minutes,games,rotation=30) {
    if (this.active || this.blocked || !['cards','hours'].includes(mode) ||
        ![0,10,30,60,120,240,480].includes(minutes) || !Array.isArray(ids) ||
        ![0,15,30,60,90].includes(rotation)) return;
    const allowed=new Set(games.filter(g=>mode==='hours'||g.cards>0).map(g=>g.id));
    const queue=[...new Set(ids)].filter(id=>allowed.has(id));
    if (!queue.length || (mode==='hours' && queue.length>32)) return;
    const now=this.time();
    this.message='';
    this.spent=new Map();
    this.active={mode,queue,started:now,until:minutes?now+minutes*60000:0,since:now,collected:0,
      rotation:mode==='cards'?rotation:0,lastDrop:now};
    this.play(this.current());
  }
  current() {
    const a=this.active;
    return !a?[]:a.mode==='hours'?a.queue:a.queue.slice(0,1);
  }
  stop(message='Сеанс остановлен') {
    if (this.active) this.play([]);
    this.active=null;
    this.message=message;
  }
  block(value) {
    this.blocked=!!value;
    if (value && this.active) this.stop('Игра открыта на другом устройстве. Сеанс остановлен.');
  }
  tick() {
    const a=this.active;
    if(!a) return;
    const now=this.time();
    if(a.until && now>=a.until) this.stop('Время сеанса истекло');
    else if(a.mode==='cards' && (this.spent.get(a.queue[0])||0)+now-a.since>=MAX_PER_GAME)
      this.stop('Лимит 6 часов на одну игру. Проверь остаток карточек.');
  }
  update(g,left) {
    this.tick();
    const a=this.active;
    if(a?.mode!=='cards'||a.queue[0]!==g.id) return;
    const delta=Math.max(0,g.cards-left);
    if (delta) {a.collected+=delta;a.lastDrop=this.time();this.message='';}
    g.cards=left;
    if (!left) this.next();
    else if(a.rotation && a.queue.length>1 && this.time()-a.lastDrop>=a.rotation*60000) {
      this.next(true);
      if(this.active) this.message=(g.name||('App '+g.id))+' — '+a.rotation+' мин без выпадений. Игра в конце очереди.';
    }
  }
  next(defer=false) {
    this.tick();
    const a=this.active;
    if(a?.mode!=='cards') return;
    const now=this.time(), id=a.queue.shift();
    this.spent.set(id,(this.spent.get(id)||0)+now-a.since);
    if(defer) a.queue.push(id);
    if(!a.queue.length) return this.stop('Очередь завершена. Уменьшение остатка карточек за сеанс — '+a.collected);
    this.message='';
    a.since=now; a.lastDrop=now;
    this.play(this.current());
  }
}
module.exports=Runner;
