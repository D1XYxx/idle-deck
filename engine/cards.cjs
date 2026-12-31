const {parse} = require('parse5');
const {setTimeout: wait} = require('node:timers/promises');
const attr = (n,k) => n?.attrs?.find(a=>a.name===k)?.value || '';
const has = (n,c) => attr(n,'class').split(/\s+/).includes(c);
function* walk(n) {
  yield n;
  for (const child of n.childNodes || []) yield* walk(child);
}
const content = n => [...walk(n)].map(t=>t.value||'').join('').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/g,' ').trim();
function count(text) {
  if (/\bno (?:more )?(?:trading )?card drops?\b|больше не выпад|выпадений (?:больше )?не|выпадени[яй] (?:карточек )?законч|карточки больше не|нет (?:доступных )?выпадений/i.test(text)) return 0;
  const match=text.match(/(?:^|\D)(\d{1,3})\s*(?:(?:trading )?cards?\s*drops?|выпадени[еяй]|карточ(?:ки|ка|ек))/i)
    || text.match(/(?:remaining|left|available|осталось|доступно|может выпасть|выпадений|выпадет|можно получить)[^\d]{0,24}(\d{1,3})(?!\d)/i);
  if(match && !/\d+\s*(?:of|из|\/)\s*\d+/i.test(text)) return +match[1];
  throw Error('unknown count');
}
function verifyPage(html) {
  if (/\bg_steamID\s*=\s*(?:false|null|""|'')\s*;|id=["']loginForm["']/i.test(html)) throw Error('login required');
  if (/<title>[^<]*(?:Access Denied|Error|Sign In|Ошибка)[^<]*<\/title>/i.test(html)) throw Error('steam error');
}
function badges(html) {
  verifyPage(html);
  const nodes=[...walk(parse(html))];
  let rows=nodes.filter(n=>has(n,'badge_row'));
  if(!rows.length) rows=nodes.filter(n=>has(n,'badge_row_inner'));
  if(!rows.length && !nodes.some(n=>has(n,'badges_sheet')||has(n,'badges_empty'))) throw Error('bad page');
  const drops=new Map(), unknown=new Set();
  let pages=1, counts=0, skipped=0;
  for (const n of nodes) {
    if (has(n,'pagelink')||has(n,'pagebtn')) pages=Math.max(pages,Number(content(n))||0,Number(attr(n,'href').match(/[?&]p=(\d+)/)?.[1])||0);
  }
  for(const row of rows) {
    const items=[...walk(row)];
    const dialog=items.find(n=>has(n,'card_drop_info_dialog'));
    const href=items.map(n=>attr(n,'href')).find(h=>/\/gamecards\/\d+/.test(h))||'';
    if (/[?&]border=1\b/.test(href)) continue;
    const id=+(attr(dialog,'id').match(/card_drop_info_dialog_(\d+)/)?.[1] ||
      href.match(/\/gamecards\/(\d+)/)?.[1] || items.map(n=>attr(n,'data-appid')).find(v=>/^\d+$/.test(v))||0);
    const info=items.find(n=>has(n,'progress_info_bold'))||items.find(n=>has(n,'badge_title_stats_drops'));
    if(!info && !dialog) continue;
    if (!id) { if(dialog || (info && /\d+\s+card drops?/i.test(content(info)))) skipped++;continue; }
    if (!info || !content(info)) { if(dialog) unknown.add(id); continue; }
    let left;
    try {left=count(content(info))} catch {unknown.add(id);continue}
    counts++;
    if(left) drops.set(id,left);
  }
  return {drops,pages,counts,skipped,unknown};
}
function oneGame(html) {
  verifyPage(html);
  const nodes=[...walk(parse(html))];
  const info=nodes.find(n=>has(n,'progress_info_bold'))||nodes.find(n=>has(n,'badge_title_stats_drops'));
  if(!info) throw Error('missing info');
  return count(content(info));
}
async function page(url,cookie,signal) {
  const initialPage=url.searchParams.get('p');
  for (let i=0;i<5;i++) {
    if (url.origin!=='https://steamcommunity.com' || !/^\/(profiles|id)\/[^/]+\/(badges|gamecards)(\/|$)/.test(url.pathname)) throw Error('login required');
    url.searchParams.set('l','english');
    if(initialPage) url.searchParams.set('p',initialPage);
    const res=await fetch(url,{headers:{Cookie:cookie,'Accept-Language':'en-US','User-Agent':'IdleDeck/0.3 (macOS)','Cache-Control':'no-cache'},redirect:'manual',
       signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])});
    if (res.status>=300 && res.status<400 && res.headers.has('location')) {
      await res.body?.cancel();
      url=new URL(res.headers.get('location'),url);
      continue;
    }
    if (!res.ok) throw Error('HTTP '+res.status);
    return res.text();
  }
  throw Error('redirect');
}
function reason(e) {
  const labels={'login required':'Steam Community просит войти заново','bad page':'неизвестный формат страницы','steam error':'страница ошибки Steam',
    'unknown count':'неизвестная подпись счётчика','missing info':'на странице нет счётчика','redirect':'повторные перенаправления Steam',
    'page limit':'ошибка нумерации страниц','no data':'Steam не показал счётчики выпадений','no cookies':'не получен веб-сеанс Steam',
    'HTTP 429':'Steam ограничил частоту запросов, повтори позже'};
  if(Object.hasOwn(labels,e.message)) return labels[e.message];
  if(/^HTTP \d{3}$/.test(e.message)) return e.message;
  if(e.name==='TimeoutError') return 'время ожидания истекло';
  if(/^[A-Z_0-9]{3,40}$/.test(e.cause?.code||'')) return 'сетевая ошибка '+e.cause.code;
  return 'сбой запроса';
}
async function scan(profile,cookie,signal,onPage,report=()=>{}) {
  const drops=new Map(), unknown=new Set();
  let pages=1,counts=0,skipped=0;
  for (let p=1;p<=pages;p++) {
    if(p>1) await wait(1500,null,{signal});
    onPage(p,pages);
    const data=badges(await page(new URL(profile+'/badges/?p='+p),cookie,signal));
    pages=Math.max(pages,data.pages);
    if (pages>1000) throw Error('page limit');
    counts+=data.counts; skipped+=data.skipped;
    for(const id of data.unknown) unknown.add(id);
    for(const [id,n] of data.drops) drops.set(id,n);
  }
  // Read individual game pages only for ambiguous badges. Keep known results.
  const retry=[...unknown].filter(id=>!drops.has(id));
  for (const id of retry.slice(0,5)) {
    await wait(1600,null,{signal});
    try {
      const n=oneGame(await page(new URL(profile+'/gamecards/'+id+'/'),cookie,signal));
      counts++; if(n) drops.set(id,n); unknown.delete(id);
    } catch(e) { if(e.message==='HTTP 429'||signal.aborted) break; }
  }
  if(!counts) throw Error('no data');
  report({counts,skipped:skipped+unknown.size,pages});
  return drops;
}
module.exports={badges,oneGame,scan,page,reason};
