(() => {
  'use strict';
  const $=id=>document.getElementById(id),P=window.vexorPrices;
  const money=n=>(n/100).toFixed(2).replace('.',',')+(' '+P.currency());
  const cents=n=>Math.round((n+Number.EPSILON)*100);
  const el=(tag,s,cls)=>{const a=document.createElement(tag);if(s!=null)a.textContent=s;if(cls)a.className=cls;return a};
  const action=(s,fn,cls='btn btn-sm btn-outline')=>{const b=el('button',s,cls);b.type='button';b.onclick=fn;return b};
  const root=$('priceResults');
  let run=0;
  function reset(){run++;root.removeAttribute('aria-busy');root.replaceChildren();$('calculateBasket').disabled=false}
  document.addEventListener('vexor:prices',reset);
  for(const id of ['fuelPrice','ticketPrice','fuelUse','economyMode']){
    const e=$(id);try{e.value=localStorage.getItem('vexor.economy.'+id)??e.value}catch{}
    e.onchange=()=>{try{localStorage.setItem('vexor.economy.'+id,e.value)}catch{}reset()};
  }
  const input=id=>{const v=$(id).valueAsNumber;return Number.isFinite(v)&&v>=0?v:null};
  const gps=()=>window.vexorOrigin?Promise.resolve([window.vexorOrigin.lon,window.vexorOrigin.lat]):new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve([p.coords.longitude,p.coords.latitude]),reject,{timeout:8500,maximumAge:60000}));
  const route=async (point,mode,origin)=>{
    const dest=[origin,point,origin].map(a=>a.map(v=>v.toFixed(6)).join(',')).join(';');
    const r=await fetch('https://routing.openstreetmap.de/routed-'+mode+'/route/v1/driving/'+dest+'?overview=false',{signal:AbortSignal.timeout(13000),referrerPolicy:'no-referrer'});
    if(!r.ok)throw Error();
    const d=await r.json(),km=d?.routes?.[0]?.distance;
    if(!Number.isFinite(km)||km<0||d.waypoints?.length!==3)throw Error();
    if(d.waypoints.some((w,i)=>G.gap(G.fromXY(i===1?point:origin),w)>100))throw Error('ROUTE_GAP');
    return km/1000;
  };
  const G=window.VexorGeo;
  let revision=0;
  document.addEventListener('vexor:shops',()=>{
    if(P.mode()==='open'){revision++;reset()}
  });
  document.addEventListener('vexor:position',()=>{revision++;reset()});
  document.addEventListener('vexor:changed',()=>{revision++;reset()});
  function branches(groups){
    const offers=[...groups.values()];
    for(const shop of window.vexorLocalShops||[]){
      const same=offers.filter(o=>G.matches(o,shop));
      if(same.length===1){
        const o=same[0];
        groups.set(o.key,{...o,point:shop.point,poi:{...shop.poi,branch:String(o.branch),address:shop.address||o.address}});
      }else groups.set(shop.key,shop);
    }
  }
  function compute(basket,offers){
    const groups=new Map();
    const lines=basket.map(item=>{
      const list=P.rows(item,offers),byStore=new Map();
      for(const offer of list){
        if(!groups.has(offer.key))groups.set(offer.key,offer);
        if(!byStore.has(offer.key))byStore.set(offer.key,offer);
      }
      return {item,byStore};
    });
    if(P.mode()==='open')branches(groups);
    const results=[];
    for(const [key,store] of groups){
      const r={key,store,main:0,extra:0,missing:0,missMain:0,travel:null,km:null,lines:[],total:null};
      for(const {item:x,byStore} of lines){
        const o=byStore.get(key);
        const count=Number.isFinite(x.qty)&&x.qty>0&&(!x.code||Number.isInteger(x.qty));
        const sum=o&&count?(o.purchaseTotal??Math.round(o.price*100*x.qty)):null;
        if(sum===null){
          r.missing++;if(x.priority==='main')r.missMain++;
        }else if(x.priority==='extra')r.extra+=sum;else r.main+=sum;
        r.lines.push({x,o,sum});
      }
      r.known=r.main+r.extra;
      results.push(r);
    }
    return {results,unmatched:lines.filter(a=>!a.byStore.size).map(a=>a.item.product)};
  }
  function detail({x,o,sum}){
    const a=el('div',null,'op-line');a.append(el('strong',x.product));
    if(!o){a.append(el('span','Немає даних'));return a}
    if(o.kind==='retail'){
      a.append(el('small',o.product),el('span',AtbRetail.quantity(o)+' = '+money(sum)));
    }else if(o.packCount)a.append(el('small',o.name+' · '+o.packCount+' × '+o.pack+' · '+money(cents(o.packPrice))+' / упаковка'));
    if(o.kind!=='retail')a.append(el('span',money(cents(o.price))+' / '+x.unit+(sum===null?' · уточніть кількість':' × '+x.qty+' = '+money(sum))));
    const d=o.kind==='open'?P.day(o.date):o.observedAt?new Date(o.observedAt).toLocaleString('uk-UA'):'';
    if(o.kind==='demo')a.append(el('small','DEMO · умовні ціни'));
    else if(o.kind==='manual')a.append(el('small','Вручну · час невідомий'));
    else {
      const l=el('a',(o.kind==='retail'?'Товар на сайті АТБ':o.kind==='open'?'Open Prices':'Імпорт')+' · '+d);
      l.href=o.source;l.target='_blank';l.rel='noreferrer noopener';a.append(l);
    }
    return a;
  }
  function draw(model,mode,source){
    const {results,unmatched}=model;root.replaceChildren();
    const header=el('div',undefined,'op-summary');
    header.append(el('h3',source.startsWith('demo')?'DEMO · умовний розрахунок':'Оцінка витрат'),
      el('p',P.labels[source]+' · '+(source==='open'?[$('opCity').value||'Уся країна',$('opDays').selectedOptions[0].text].join(' · '):source==='retail'?'каталог, без дороги':'власне джерело')));
    if(source==='retail')header.append(el('p','Ціна на касі може відрізнятися. Доставку й дорогу не враховано.'));
    if(source==='open')header.append(el('p','Автоматична оцінка дороги: до 5 магазинів, навіть без цін. Решта — вручну. Тарифи дороги вводяться у валюті кошика.'));
    if(source==='open')header.append(el('p','За попередніми спостереженнями. Наявність та ціна на касі можуть відрізнятися.'));
    if(unmatched.length)header.append(el('p','Без ціни: '+unmatched.join(', '),'op-warn'));
    if(!results.length){
      header.append(el('p',source==='open'?'Місцевих пропозицій немає. Перевірте радіус і доступність джерела.':'Немає збігів за назвою та одиницею.'));
      
      root.append(header);return
    }
    const complete=results.filter(s=>!s.missing);
    if(source==='retail'&&!complete.length)header.append(el('p','Неповний кошик: враховано лише відомі ціни й кількості.','op-warn'));
    else if(!complete.length)header.append(el('p','Немає філії з даними для всього списку. Часткові суми не порівнюються з повними.','op-warn'));
    else if(complete.length>1&&complete.every(r=>r.total!=null))header.append(el('p','Найменше з дорогою: '+complete.slice().sort((a,b)=>a.total-b.total)[0].store.store));
    else if(complete.length>1)header.append(el('p','Повних кошиків: '+complete.length+'. Порівняння без дороги, доки не відомі всі витрати.'));
    root.append(header);
    const allTravel=complete.length&&complete.every(r=>r.total!=null);
    results.sort((a,b)=>a.missMain-b.missMain||a.missing-b.missing||(!a.missing&&allTravel?a.total-b.total:a.known-b.known));
    for(const r of results){
      const o=r.store,a=el('article',undefined,'economy-result');
      const h=el('div',null,'op-head');
      h.append(el('h3',o.store),el('span',r.missing?'Неповний':'Усі позиції',r.missing?'op-warn':'op-ok'));
      a.append(h);
      if(o.kind==='open'){
        const dates=[...new Set(r.lines.filter(z=>z.o).map(z=>z.o.date))].sort();
        a.append(el('p',(dates.length===1?'Ціна зафіксована: '+P.day(dates[0]):'Ціни зафіксовані: '+P.day(dates[0])+' — '+P.day(dates[dates.length-1])),'op-date'));
      }
      const branch=o.kind==='retail'?null:G.branch(o);
      if(branch)a.append(G.detail(branch,el('div'),false));
      if(o.kind==='open'){if(branch&&!o.poi)a.append(el('p','Точка з ціною · збіг з філією на карті не підтверджено.','op-address'));if(!branch)a.append(el('p',o.address||o.city+' · № '+o.branch,'op-address'))}
      else if(o.kind==='retail')a.append(el('p','Нововолинськ · онлайн-каталог, не окрема філія.','op-date'));
      else if(o.kind==='map')a.append(el('p','Ціни саме для цієї філії не підтверджено.'));
      else a.append(el('p',o.kind==='demo'?'DEMO · філія умовна':'Адресу філії не підтверджено'));
      if(r.lines.some(x=>x.sum!==null))a.append(el('p','Основні '+money(r.main)+' · додаткові '+money(r.extra)),
        el('strong',(r.missing?'Відома частина: ':'Товари: ')+money(r.known),'op-amount'));
      if(r.missing)a.append(el('p','Без ціни або кількості: '+r.missing+' з '+r.lines.length+'. Загальна сума невідома.','op-warn'));
      const details=el('details');if(source==='retail')details.open=true;details.append(el('summary','За одиницю та за кількість'));
      for(const line of r.lines)details.append(detail(line));
      a.append(details);
      if(branch){
        const info=el('p',r.message||'Витрати на дорогу не враховано.','op-travel');
        if(r.total!==null)info.append(el('strong','Разом із дорогою: '+money(r.total)));
        const actions=el('div',null,'op-actions');
        const calc=action(mode==='bus'?'Додати квитки':'Оцінити дорогу',async()=>{
          const id=run;
          if($('priceResults').getAttribute('aria-busy')==='true')return;
          root.setAttribute('aria-busy','true');calc.disabled=true;
          try{
            let amount=null;
            if(mode==='bus'){
              const ticket=input('ticketPrice');
              r.message=ticket===null?'Введіть тариф квитка в налаштуваннях.':'Два квитки · розклад не перевірено';
              if(ticket!==null)amount=2*cents(ticket);
            }else{
              info.textContent='Визначаю відстань…';
              const origin=await gps();if(id!==run)return;
              const km=await route(o.point,mode,origin);if(id!==run)return;
              const use=input('fuelUse'),fuel=input('fuelPrice');
              amount=mode==='foot'?0:use>0&&fuel>0?cents(km*use*fuel/100):null;
              r.message=km.toFixed(1)+' км туди й назад'+(amount===null?' · вкажіть витрату та ціну пального в налаштуваннях':'');
            }
            if(amount!==null)r.message+=' · '+money(amount);
            r.travel=amount;r.total=r.missing||amount===null?null:amount+r.known;
          }catch(e){r.message=e.message==='ROUTE_GAP'?'Дорога далі ніж за 100 м від точки. Оцінку не враховано.':'GPS або маршрут недоступний. Вартість дороги невідома.';r.travel=r.total=null}
          finally{
            if(id===run){draw(model,mode,source);const same=Array.from(root.querySelectorAll('article')).find(a=>a.dataset.shop===r.key);same?.querySelector('button')?.focus({preventScroll:true})}
            root.removeAttribute('aria-busy');
          }
        });
        actions.append(calc,action('На карту',()=>G.open(branch)));
        a.append(info,actions);a.dataset.shop=r.key;
      }
      root.append(a);
    }
  }
  $('calculateBasket').onclick=async()=>{
    root.replaceChildren(el('p','Перевіряю ціни…'));root.scrollIntoView({block:'nearest'});
    $('calculateBasket').disabled=true;
    const startRevision=revision;
    const initial=JSON.stringify(window.vexorBasket()),mode=$('economyMode').value,source=P.mode();
    try{
      await P.ready();
      if(startRevision!==revision||source!==P.mode()||initial!==JSON.stringify(window.vexorBasket()))return;
      if(source==='open'&&window.vexorBasket().some(x=>!x.done)){
        const local=window.vexorLocalShops||[];
        root.replaceChildren(el('p','Перевіряю ціни для вашого списку…'));
        if(local.length){
          root.append(el('p','Магазини на карті: '+local.length+'. Можна відкрити маршрут, не чекаючи цін.'));
          for(const shop of local.slice(0,5)){
            const row=el('div',null,'geo-pending');
            row.append(el('span',shop.store+' · '+(shop.address||G.distance(shop.poi.m))),action('На карту',()=>G.open(shop.poi)));
            root.append(row);
          }
        }
        await P.check();
      }
      if(startRevision!==revision||mode!==$('economyMode').value||source!==P.mode()||initial!==JSON.stringify(window.vexorBasket()))return;
      ++run;
      const basket=window.vexorBasket().filter(x=>!x.done);
      if(!basket.length){root.replaceChildren(el('p','Немає товарів для розрахунку.'));return}
      const model=compute(basket,window.vexorOffers());
      draw(model,mode,source);
      const id=run;
      const candidates=model.results.filter(r=>r.store.point).sort((a,b)=>a.missing-b.missing||a.known-b.known||(a.store.poi?.m??Infinity)-(b.store.poi?.m??Infinity)).slice(0,5);
      if(candidates.length){
        let origin=null; if(mode!=='bus')try{origin=await gps()}catch{}
        for(const r of candidates){if(id!==run)return;try{let amount=null;if(mode==='bus'){const t=input('ticketPrice');if(t!==null)amount=2*cents(t);r.message='Два квитки · розклад не перевірено';}else if(origin){const km=await route(r.store.point,mode,origin);if(id!==run)return;const use=input('fuelUse'),fuel=input('fuelPrice');amount=mode==='foot'?0:use>0&&fuel>0?cents(km*use*fuel/100):null;r.message=km.toFixed(1)+' км туди й назад';}if(amount!==null){r.travel=amount;r.total=r.missing?null:r.known+amount;r.message+=' · '+money(amount);}else r.message=(r.message||'GPS недоступний')+' · витрати невідомі';}catch(e){r.message=e.message==='ROUTE_GAP'?'Дорога далі ніж за 100 м від точки. Оцінку не враховано.':'Маршрут недоступний';}if(id===run)draw(model,mode,source);}
      }
    }catch{root.replaceChildren(el('p','Не вдалося виконати розрахунок. Перевірте кількість і джерело.'))}
    finally{$('calculateBasket').disabled=false}
  };
})();
