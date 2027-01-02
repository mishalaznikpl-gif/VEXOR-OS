/* VEXOR OS 3.10 — the source is selected explicitly. No DEMO fallback. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {today,ago,isCode,normalize,clean,url,dedup,link}=window.VexorPL;
  const read=(key,d)=>{try{return JSON.parse(localStorage.getItem('vexor.price.'+key)??'null')??d}catch{return d}};
  const write=(key,x)=>{try{localStorage.setItem('vexor.price.'+key,JSON.stringify(x));return true}catch{return false}};
  const el=(tag,s,cls)=>{const a=document.createElement(tag);if(s!=null)a.textContent=s;if(cls)a.className=cls;return a};
  const button=(s,fn,cls='op-link')=>{const b=el('button',s,cls);b.type='button';b.onclick=fn;return b};
  const norm=s=>String(s??'').trim().toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const date=d=>d.split('-').reverse().join('.');
  function valid(o){
    return o&&['product','unit','store','source','observedAt'].every(k=>typeof o[k]==='string'&&o[k].trim())&&
      Number.isFinite(o.price)&&o.price>=0&&o.currency==='PLN'&&typeof o.available==='boolean'&&
      Number.isFinite(Date.parse(o.observedAt))&&Date.parse(o.observedAt)<=Date.now()&&/^https?:\/\//i.test(o.source)
  }
  let offers=read('offers',[]);offers=Array.isArray(offers)?offers.filter(valid):[];
  let country='PL',currency='PLN',origin=null;
  const currencies={PL:'PLN',UA:'UAH',US:'USD',GB:'GBP',CH:'CHF',CZ:'CZK',HU:'HUF',RO:'RON',SE:'SEK',NO:'NOK',DK:'DKK',CA:'CAD',AU:'AUD',JP:'JPY',CN:'CNY',IN:'INR',TR:'TRY',BR:'BRL',MX:'MXN',KR:'KRW',DE:'EUR',FR:'EUR',IT:'EUR',ES:'EUR',PT:'EUR',NL:'EUR',BE:'EUR',AT:'EUR',SK:'EUR',FI:'EUR',IE:'EUR',GR:'EUR',LT:'EUR',LV:'EUR',EE:'EUR',HR:'EUR',SI:'EUR',LU:'EUR',MT:'EUR',CY:'EUR',BG:'EUR'};
  let mode='open',data=[],available=[],city='',limit=8,bind=-1,cacheDate='',stamp=0;
  let revision=0,queue=Promise.resolve(),started=0,loading=0,lastRetry=0,ready,active=new Map(),refreshed=new Map();
  const status=s=>{$('opStatus').textContent=s};
  const isPL=()=>mode==='open';
  const R=window.AtbRetail;let explicit=false;
  const codes=()=>Array.from(new Set(window.vexorBasket().filter(x=>!x.done&&isCode(x.code)).map(x=>x.code)));
  const days=()=>[1,7,30,90].includes(Number($('opDays').value))?Number($('opDays').value):30;
  const stale=x=>{const age=ago(x.date);return !Number.isFinite(age)||age>=days()||age<0};
  const distance=(a,b)=>{const r=Math.PI/180;return 12742*Math.asin(Math.min(1,Math.sqrt(Math.sin((a[1]-b[1])*r/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin((a[0]-b[0])*r/2)**2)))};
  const merge=news=>{
    data=dedup([...news,...data]).filter(x=>ago(x.date)<90).slice(0,2000);
    const old=city;const list=[...new Set(data.filter(x=>x.country===country&&x.currency===currency).map(x=>x.city))].sort((a,b)=>a.localeCompare(b,'pl'));
    if(old&&!list.includes(old))list.push(old);
    $('opCity').replaceChildren(new Option('Уся країна · '+country,''),...list.map(s=>new Option(s,s)));
    $('opCity').value=city;
    window.vexorPriceFilter={total:data.length,wrongCountry:data.filter(x=>x.country!==country).length,wrongCurrency:data.filter(x=>x.country===country&&x.currency!==currency).length,stale:data.filter(x=>x.country===country&&x.currency===currency&&stale(x)).length,noPoint:data.filter(x=>x.country===country&&x.currency===currency&&!stale(x)&&!x.point).length,outsideRadius:data.filter(x=>x.country===country&&x.currency===currency&&!stale(x)&&origin&&x.point&&distance(origin,x.point)>Number($('opRadius').value)).length};available=data.filter(x=>x.country===country&&x.currency===currency&&!stale(x)&&origin&&x.point&&distance(origin,x.point)<=Number($('opRadius').value));
    $('opCoverage').textContent=country+' · '+currency+' · '+available.length+' / '+data.filter(x=>x.country===country&&x.currency===currency).length+' записів';
  };
  function invalidate(){
    $('priceResults').replaceChildren();
    document.dispatchEvent(new Event('vexor:prices'));
  }
  function update(){
    merge([]);invalidate();window.vexorRender?.();showProducts();
  }
  const fallbackMessage=()=>data.length?'Збережені записи від '+date(cacheDate||data[0].date)+' · '+available.length+' у вибірці.':'Немає цін за цей період.';
  const startup=async()=>{
    let cached=read('pl.3100',{}),snapshot={};
    try{const r=await fetch('./data/pl.json');if(r.ok)snapshot=await r.json()}catch{}
    for(const d of [cached,snapshot])if(Array.isArray(d?.items)&&/^\d{4}-\d{2}-\d{2}$/.test(d.asOf)&&d.asOf<=today()){
      merge(d.items.slice(0,2000).map(clean));
      if(d.asOf>cacheDate)cacheDate=d.asOf;
    }
    if(isPL()){status(fallbackMessage());update()}
  };
  const wait=n=>new Promise(r=>setTimeout(r,n));
  // One queue per browser tab. Use batched lookups and obey HTTP 429.
  const request=async (list,rev)=>{
    await wait(Math.max(0,650-(Date.now()-started)));
    if(!isPL()||rev!==revision)return;
    if(lastRetry>Date.now())throw Error('limit');
    started=Date.now();
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),10500);
    try{
      const r=await fetch(url(list,country,currency),{signal:ctl.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
      if(r.status===429){
        const value=r.headers.get('Retry-After')||'60';
        lastRetry=Date.now()+Math.max(1000,Number(value)*1000||Date.parse(value)-Date.now()||60000);
        throw Error('limit');
      }
      if(!r.ok)throw Error('HTTP '+r.status);
      const d=await r.json();
      if(!Array.isArray(d?.items))throw Error('invalid');
      const rows=d.items.map(normalize).filter(x=>x&&x.country===country&&x.currency===currency&&(!list.length||list.includes(x.code))&&ago(x.date)<90);
      if(d.items.length && !rows.length && d.items.some(x=>x.currency!==currency||String(x.location?.osm_address_country_code).toUpperCase()!==country||(list.length&&!list.includes(x.product_code))))throw Error('filter');
      if(!isPL()||rev!==revision)return;
      // Do not retain withdrawn offers if the API returned the complete result set.
      if(list.length && d.pages<=1 && d.total===d.items.length)data=data.filter(x=>x.country!==country||x.currency!==currency||!list.includes(x.code));
      merge(rows);cacheDate=today();stamp=Date.now();
      write('pl.3100',{asOf:cacheDate,items:data.slice(0,1100)});
      return {count:rows.length,more:d.pages>1};
    }finally{clearTimeout(timer)}
  };
  function refresh(list=[],force=false){
    const key=revision+':'+country+':'+currency+':'+list.slice().sort().join(','),rev=revision;
    if(!isPL())return Promise.resolve();
    if(active.has(key))return active.get(key);
    if(!force && Date.now()-(refreshed.get(key)||0)<300000)return Promise.resolve();
    const job=queue.then(async()=>{
      await ready;
      if(rev!==revision||!isPL())return;
      loading++;$('opRefresh').disabled=true;
      status(list.length?'Перевіряю штрихкоди в Open Prices…':'Завантажую нові записи з Open Prices…');
      try{
        let n=0,more=false;
        for(let i=0;i<Math.max(1,list.length);i+=20){
          if(rev!==revision)return;
          const part=await request(list.slice(i,i+20),rev);
          if(!part||rev!==revision)return;
          n+=part.count;more=more||part.more;
        }
        refreshed.set(key,Date.now());
        if(rev!==revision)return;
        update();
        const time=new Date(stamp).toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'});
        status('Запит о '+time+' · '+(list.length?'за кодами: ':'нові записи: ')+n+(more?' (вибірка)':'')+
          '. За фільтрами: '+available.length+'. Дата ціни — в деталях.');
      }catch(e){
        if(rev===revision){
          status((e.message==='limit'?'Ліміт запитів. Спробуйте пізніше. ':'Не вдалося оновити онлайн ('+String(e.message||e.name)+'). ')+fallbackMessage());
        }
      }finally{loading--;$('opRefresh').disabled=loading>0}
    }).finally(()=>active.delete(key));
    active.set(key,job);queue=job.catch(()=>{});return job;
  }
  const terms=[
    ['молок','mleko milk milks'],['вод','woda waters muszyna'],['хліб','chleb chleby breads'],['булоч','bulka buns'],
    ['бульйон','bulion'],['яблук','jablk apples'],['помідор','pomidor tomatoes'],['картопл','ziemniak potatoes'],
    ['моркв','marchew carrots'],['банан','banan banana'],['яйц','jaja eggs'],['масло','maslo butters'],
    ['олія','olej oils'],['рис','ryz rice'],['сир','ser twarog cheeses'],['йогурт','jogurt yogurts'],
    ['кава','kawa coffee'],['макарон','makaron pasta'],['шоколад','czekolad chocolate'],['кур','kurczak chicken'],
    ['чай','herbata tea'],['риба','ryba fish'],['сік','sok juices'],['сіль','sol salts'],['борошно','maka flours'],
    ['чипс','chips crisps'],['чіпс','chips crisps'],['шинка','szynk hams'],['цукор','cukier sugars'],['печиво','ciastk cookies'],
    ['тунець','tunczyk tunas'],['горіх','orzech nuts'],['пластівц','platki flakes'],['батончик','baton bars']
  ];
  function relevant(x,q){
    const words=norm(q).split(/\s+/).filter(Boolean);
    const hay=norm([x.name,x.brand,x.pack,x.code,...x.tags].join(' '));
    return words.every(w=>hay.includes(w)||terms.some(([u,s])=>w.startsWith(u)&&s.split(' ').some(t=>hay.includes(t)))||
      available.some(a=>a.code===x.code&&norm(a.store+' '+a.city).includes(w)));
  }
  function display(x){
    const brand=x.brand&&!norm(x.name).includes(norm(x.brand))?x.brand:'';
    return [x.name,brand].filter(Boolean).join(' · ');
  }
  const title=o=>{
    const others=available.some(p=>o.code===p.code&&o.branch!==p.branch&&o.store===p.store&&o.city===p.city);
    return o.store+' · '+(o.address||o.city)+(others||!o.address?' · № '+o.branch:'');
  };
  const sort=(a,b)=>a.price-b.price||String(b.date||'').localeCompare(a.date||'')||a.store.localeCompare(b.store);
  const matching=x=>available.filter(o=>x.code===o.code&&!stale(o)).sort(sort);
  function showProducts(){
    if(!isPL())return;
    $('opCount').textContent='· '+new Set(available.map(o=>o.code)).size;
    if(!$('opProducts').open)return;
    const root=$('opChoices'),q=$('opSearch').value.trim(),groups=new Map();
    for(const o of available){
      if(!groups.has(o.code))groups.set(o.code,[]);
      groups.get(o.code).push(o);
    }
    const results=[...groups.values()].filter(g=>(!$('opCompare').checked||g.length>=2)&&relevant(g[0],q));
    root.replaceChildren();
    $('opFound').textContent=(bind>=0?'Заміна товару · ':'')+'Знайдено: '+results.length;
    if(!results.length){
      const p=el('p',data.some(o=>o.code===q&&stale(o))?'Є тільки старі записи. Змініть період або перевірте інший товар.':'Збігів немає. Змініть місто, період чи пошук. Для точного запиту введіть штрихкод і натисніть «Знайти».');
      root.append(p);
    }
    for(const group of results.slice(0,limit)){
      const product=group[0],a=el('article',null,'op-item');
      const label=el('div');label.append(el('strong',display(product)),el('small',[product.pack,product.code].filter(Boolean).join(' · ')));
      const branches=el('div',null,'op-list');
      for(const o of group.sort(sort)){
        const line=el('div');line.title=o.address;line.append(el('span',title(o)+' · '+new Intl.NumberFormat(undefined,{style:'currency',currency:o.currency}).format(o.price)+' / уп.'),el('time',date(o.date)));branches.append(line);
      }
      const add=button(bind>=0?'Вибрати':'+ Додати',()=>window.vexorPick(display(product),'шт.',bind,product.code,product.pack),'btn btn-sm');
      add.setAttribute('aria-label',add.textContent+' '+product.name+' '+product.code);
      a.append(label,branches,add);root.append(a);
    }
    $('opMore').hidden=results.length<=limit;
  }
  function openList(query='',index=-1){
    if(mode==='retail'){if(!$('tab-basket').classList.contains('active'))document.querySelector('[data-tab="tab-basket"]').click();R.open(query,index);return}
    const trigger=document.querySelector('[data-tab="tab-basket"]');
    if(!$('tab-basket').classList.contains('active'))trigger.click();
    if(!isPL())setMode('open');
    bind=index;limit=8;$('opCompare').checked=false;
    $('opProducts').open=true;$('opSearch').value=query;showProducts();
    $('opProducts').scrollIntoView({block:'start'});$('opSearch').focus({preventScroll:true});
  }
  $('openOffers').onclick=()=>openList($('catalogSearch').value.trim());
  $('opProducts').ontoggle=()=>{if(!$('opProducts').open)bind=-1;showProducts()};
  $('opSearch').oninput=()=>{limit=8;showProducts()};
  $('opCompare').onchange=()=>{limit=8;showProducts()};
  $('opReset').onclick=()=>{$('opCompare').checked=false;limit=8;$('opSearch').value='';showProducts()};
  $('opMore').onclick=()=>{limit+=8;showProducts()};
  $('opFind').onclick=()=>{
    const s=$('opSearch').value.trim();showProducts();
    if(isCode(s))refresh([s],true);else if(s)searchWorld(s);else $('opSearch').focus();
  };
  $('opSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('opFind').click()}};
  document.addEventListener('vexor:picked',e=>{
    if(!e.detail.code)return;
    $('opProducts').open=false;bind=-1;$('opNote').textContent='У кошику: '+e.detail.name;
    if(isPL()&&$('tab-basket').classList.contains('active'))refresh(codes());
  });
  document.addEventListener('vexor:changed',()=>{bind=-1;$('opNote').textContent='';invalidate();showProducts();schedule()});
  function setMode(next){
    if(next==='retail'&&!(country==='UA'&&currency==='UAH'&&R.near(window.vexorOrigin)))next='open';
    revision++;mode=next;$('opMode').value=mode;$('demoPrices').checked=mode.startsWith('demo');
    $('opInfo').hidden=$('opRefresh').hidden=$('opDays').parentElement.hidden=!isPL();$('opCity').parentElement.hidden=true;
    $('opNote').textContent=mode==='file'?'Імпорт JSON · лише записи до 24 годин. Файл можна додати в налаштуваннях.':
      mode.startsWith('demo')?'Умовні ціни. Вимкніть DEMO для розрахунку за спостереженнями.':'';
    for(const id of ['opCountry','opCurrency','opRadius'])$(id).parentElement.hidden=mode==='retail';
    $('opCoverage').hidden=$('localPriceOrigin').hidden=mode==='retail';
    R.activate(mode==='retail',update);
    bind=-1;update();
    if(isPL()){status(fallbackMessage());if($('tab-basket').classList.contains('active'))refresh(codes(),true)}
  }
  $('opMode').onchange=()=>{explicit=true;setMode($('opMode').value)};
  $('demoPrices').onchange=()=>setMode($('demoPrices').checked?'demo':'open');
  $('opDays').onchange=()=>{update();status(fallbackMessage())};
  $('opCity').onchange=()=>{city=$('opCity').value;write('city',city);update();status(fallbackMessage())};
  $('opRefresh').onclick=()=>autoSearch(true);
  $('priceFile').onchange=async e=>{
    try{
      const f=e.target.files[0];if(!f||f.size>5000000)throw Error();
      const d=JSON.parse(await f.text());if(!Array.isArray(d)||!d.every(valid))throw Error();
      offers=d.map(({product,unit,store,source,observedAt,price,currency,available})=>({product,unit,store,source,observedAt,price,currency,available}));
      const saved=write('offers',offers);
      $('priceStatus').textContent='Імпортовано: '+offers.length+'. '+(saved?'':'Лише в цій вкладці. ')+'Джерела не перевірені.';setMode('file');
    }catch{$('priceStatus').textContent='Формат неправильний. Попередні дані не змінено.'}
    e.target.value='';
  };
  const labels={retail:'АТБ онлайн · Нововолинськ · UAH',open:'Open Prices · PL · PLN',demo:'DEMO · Польща · PLN',demoUA:'DEMO · Україна · UAH',file:'Імпорт · власні дані'};
  function offerList(){
    if(mode==='retail')return R.offers();
    if(mode==='demoUA')return (window.VEXOR_DEMO_UA||[]).map(o=>({...o,key:'demoUA:'+o.store,kind:'demo'}));
    if(mode==='demo')return (window.VEXOR_DEMO_OFFERS||[]).map(o=>({...o,key:'demo:'+o.store,kind:'demo'}));
    if(mode==='file')return offers.filter(o=>valid(o)&&o.available&&Date.now()-Date.parse(o.observedAt)<86400000)
      .map(o=>({...o,key:'file:'+o.store,kind:'file'}));
    return available.filter(x=>!stale(x)).map(o=>({...o,product:display(o),unit:'шт.',key:o.country+':'+o.currency+':'+o.branch,kind:'open',source:link(o.id),available:true}));
  }
  const match=(x,o)=>o.kind==='open'?x.code===o.code&&x.unit==='шт.':!x.code&&norm(x.product)===norm(o.product)&&x.unit===o.unit;
  function rows(x,offers){
    if(mode==='retail')return R.rows(x,offers);
    const found=offers.flatMap(o=>{
      if(match(x,o))return [o];
      if(o.kind!=='open'||x.code||!catalogMatch(x.product,o))return [];
      const m=String(o.pack||'').trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l|szt\.?|pcs?)$/i);
      if(!m)return [];
      const u=m[2].toLowerCase(), n=Number(m[1].replace(',','.'));
      const scale={kg:['mass',1000],g:['mass',1],l:['volume',1000],cl:['volume',10],ml:['volume',1],szt:['count',1],'szt.':['count',1],pc:['count',1],pcs:['count',1]};
      const a=scale[u],b=scale[{'кг':'kg','г':'g','л':'l','мл':'ml','шт.':'pcs'}[x.unit]];
      if(!a||!b||a[0]!==b[0]||!(n>0)||!(x.qty>0))return [];
      const packCount=Math.ceil(x.qty*b[1]/(n*a[1])-1e-10);
      return [{...o,price:o.price*b[1]/(n*a[1]),purchaseTotal:Math.round(packCount*o.price*100),packCount,packPrice:o.price}];
    });
    if(mode==='file'&&!x.code&&x.shop&&Number.isFinite(x.price)&&x.price>=0)found.push({product:x.product,unit:x.unit,key:'manual:'+x.shop,store:x.shop,price:x.price,kind:'manual'});
    return found.sort((a,b)=>(a.purchaseTotal??a.price*x.qty*100)-(b.purchaseTotal??b.price*x.qty*100)||sort(a,b));
  }
  window.vexorStoreNames=x=>isPL()?rows(x,offerList()).map(title).join(' '):'';
  window.vexorRank=()=>{
    const basket=window.vexorBasket(),offers=offerList();
    $('basketMode').textContent=labels[mode];
    document.querySelectorAll('.brand-rank').forEach(e=>{
      e.replaceChildren();const index=Number(e.dataset.index),x=basket[index];if(!x||x.done)return;
      const found=rows(x,offers),seen=new Set();
      if(mode==='retail'){R.rank(e,x,found,index);return}
      for(const o of found){
        const t=o.kind==='open'?title(o):o.store;
        if(seen.has(t))continue;seen.add(t);
        const b=el('span',t,'store-brand');b.title=o.kind==='open'?o.address+' · '+date(o.date):o.source||'';if(seen.size===1)b.style.borderColor='#35b87f';e.append(b);
      }
      if(!seen.size){
        if(isPL()&&!x.code)e.textContent=searching?'Пошук місцевих цін…':'Ціна недоступна';
        else e.textContent=isPL()&&data.some(o=>o.code===x.code)?'Немає за цим фільтром':'Немає даних';
      }
      if(mode.startsWith('demo')&&seen.size)e.append(el('small','DEMO'));
    });
  };
  document.querySelector('[data-tab="tab-basket"]').addEventListener('click',()=>{
    if(mode==='retail'){R.refresh();R.paint();window.vexorRender?.()}
    if(isPL()){merge([]);window.vexorRender?.();showProducts();schedule()}
  });
  window.vexorOffers=offerList;
  // The explicit archive age is checked even when returning to a long-running tab.
  let currentDay=today();
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden && today()!==currentDay){
      currentDay=today();refreshed.clear();update();status(fallbackMessage());
      if(isPL()&&$('tab-basket').classList.contains('active'))refresh(codes());
    }
  });
  document.addEventListener('vexor:changed',()=>{if(mode==='retail')R.refresh()});
  document.addEventListener('vexor:typedcode',()=>{if(isPL())refresh(codes())});
  window.vexorPrices={currency:()=>mode==='retail'||mode==='demoUA'?'UAH':mode==='open'?currency:'PLN',mode:()=>mode,rows,labels,openList,refresh,day:date,ready:()=>mode==='retail'?R.ready():ready,check:()=>mode==='retail'?R.ready():isPL()?autoSearch():Promise.resolve()};

  async function searchWorld(q){
    const rev=revision;const root=$('opWorldResults');root.textContent='Пошук точних упаковок…';
    try{const u=new URL('https://world.openfoodfacts.org/cgi/search.pl');u.search=new URLSearchParams({search_terms:q,search_simple:'1',action:'process',json:'1',page_size:'12',fields:'code,product_name,brands,quantity'});const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(rev!==revision)return;root.replaceChildren();for(const x of (d.products||[]).filter(x=>isCode(x.code)&&x.product_name)){const a=el('div',null,'op-line');a.append(el('strong',[x.product_name,x.brands,x.quantity,x.code].filter(Boolean).join(' · ')),button('Перевірити ціну',async()=>{await refresh([x.code],true);$('opSearch').value=x.code;showProducts();}),button('Вибрати упаковку',()=>window.vexorPick([x.product_name,x.brands].filter(Boolean).join(' · '),'шт.',bind,x.code,x.quantity||'')));root.append(a)}if(!root.children.length)root.textContent='Упаковок не знайдено.';}catch(e){root.textContent='Світовий каталог недоступний: '+e.message;}
  }
  function changeCountry(c,m){if(!/^[A-Z]{2}$/.test(c)||!/^[A-Z]{3}$/.test(m))return;revision++;country=c;currency=m;city='';$('opCountry').value=c;$('opCurrency').value=m;labels.open='Open Prices · '+c+' · '+m;
    const local=c==='UA'&&m==='UAH'&&R.near(window.vexorOrigin);
    if(!explicit&&isPL()&&local){setMode('retail');return}
    if(mode==='retail'&&!local){explicit=false;setMode('open');return}
    update();if(isPL())schedule();}
  $('opCountry').onchange=()=>{const c=$('opCountry').value.trim().toUpperCase();changeCountry(c,currencies[c]||'XXX')};
  $('opCurrency').onchange=()=>changeCountry(country,$('opCurrency').value.trim().toUpperCase());
  $('opRadius').onchange=()=>{update();status(fallbackMessage());schedule()};
  document.addEventListener('vexor:position',async e=>{origin=[e.detail.lon,e.detail.lat];if(mode==='retail'&&!R.near(e.detail)){explicit=false;setMode('open')}if(!e.detail.countryCode){country='ZZ';currency='XXX';$('opCountry').value=country;$('opCurrency').value=currency;}const token=++revision;city='';$('localPriceOrigin').textContent='Локальна точка: '+e.detail.lat.toFixed(5)+', '+e.detail.lon.toFixed(5);update();if(e.detail.countryCode){changeCountry(e.detail.countryCode,currencies[e.detail.countryCode]||'XXX');return}try{const u=new URL('https://nominatim.openstreetmap.org/reverse');u.search=new URLSearchParams({lat:String(e.detail.lat),lon:String(e.detail.lon),format:'jsonv2',zoom:'3'});const r=await fetch(u,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();const d=await r.json(),c=String(d.address?.country_code||'').toUpperCase();if(token!==revision)return;if(currencies[c])changeCountry(c,currencies[c]);else if(/^[A-Z]{2}$/.test(c)){changeCountry(c,'XXX');$('opCoverage').textContent='Країна '+c+' · перевірте та введіть валюту ISO вручну';}}catch{$('opCoverage').textContent+=' · країну GPS не визначено, виберіть вручну';}});
  function catalogMatch(q,o){
    const hay=norm(o.name), tags=norm((o.tags||[]).join(' '));
    const words=norm(q).split(/\s+/).filter(Boolean);
    if(!words.length)return false;
    return words.every(w=>hay.includes(w)||terms.some(([u,s])=>w.startsWith(u)&&s.split(' ').some(t=>hay.includes(t)||tags.split(/[^a-z]+/).includes(t))));
  }
  let searching=false,autoJob=null,autoTimer,autoKey='',autoTime=0;
  const lookupCache=new Map();
  function schedule(){clearTimeout(autoTimer);autoTimer=setTimeout(()=>autoSearch(),450)}
  async function autoSearch(force=false){
    if(!isPL()||!origin)return;
    const basket=window.vexorBasket().filter(x=>!x.done), key=revision+':'+JSON.stringify(basket.map(x=>[x.product,x.code]));
    if(autoJob){await autoJob;if(key!==autoKey)return autoSearch(force);return;}
    if(!force&&key===autoKey&&Date.now()-autoTime<300000)return;
    autoKey=key;const rev=revision;searching=true;window.vexorRank?.();
    autoJob=(async()=>{const found=new Set(codes());let errors=0;
      for(const x of basket.filter(x=>!x.code).slice(0,20)){
        if(rev!==revision)return;
        const q=norm(x.product), aliases=terms.find(([u])=>q.startsWith(u));
        const term=country==='PL'&&aliases?aliases[1].split(' ')[0]:x.product;
        for(const o of data)if(catalogMatch(x.product,o))found.add(o.code);
        try{const k=country+':'+term;let products=lookupCache.get(k);if(!products){
          const u=new URL('https://world.openfoodfacts.org/cgi/search.pl');u.search=new URLSearchParams({search_terms:term,search_simple:'1',action:'process',json:'1',page_size:'30',fields:'code,product_name,brands,quantity,categories_tags'});
          const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);products=(await r.json()).products||[];lookupCache.set(k,products);await wait(1000);}
          for(const o of products)if(isCode(o.code)&&catalogMatch(x.product,{name:o.product_name,tags:o.categories_tags}))found.add(o.code);
        }catch(e){errors++;console.warn('VEXOR catalog lookup',term,e.message)}
      }
      if(rev!==revision)return;
      await refresh([...found].slice(0,200),force);if(rev===revision){autoTime=Date.now();$('opStatus').textContent+=' · Каталог: '+found.size+' кодів; помилок пошуку: '+errors;}
    })();try{await autoJob}finally{autoJob=null;searching=false;window.vexorRank?.()}
  }
  ready=startup();
  setMode('open');
  // Wait for location before automatic price refresh.
})();
