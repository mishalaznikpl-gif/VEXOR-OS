(() => {
  'use strict';
  const $=id=>document.getElementById(id),P=window.vexorPrices;
  const money=n=>(n/100).toFixed(2).replace('.',',')+(' '+P.currency());
  const cents=n=>Math.round((n+Number.EPSILON)*100);
  const el=(tag,s,cls)=>{const a=document.createElement(tag);if(s!=null)a.textContent=s;if(cls)a.className=cls;return a};
  const action=(s,fn,cls='btn btn-sm btn-outline')=>{const b=el('button',s,cls);b.type='button';b.onclick=fn;return b};
  const root=$('priceResults');
  let run=0;
  function reset(){run++;root.replaceChildren();$('calculateBasket').disabled=false}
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
    if(!Number.isFinite(km)||km<0||d.waypoints?.some(w=>w.distance>1000))throw Error();
    return km/1000;
  };
  function navigate(point){
    const frame=$('integratedNavigator');
    frame.src='navigator.html?embedded=1&v=4130&q='+encodeURIComponent(point.slice().reverse().join(','));
    document.querySelector('[data-tab=tab-map]').click();
    frame.scrollIntoView({block:'start'});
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
    if(P.mode()==='open')for(const o of window.vexorLocalShops||[])if(![...groups.values()].some(z=>z.point&&Math.abs(z.point[0]-o.point[0])<0.0003&&Math.abs(z.point[1]-o.point[1])<0.0003))groups.set(o.key,o);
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
    if(o.packCount)a.append(el('small',o.name+' · '+o.packCount+' × '+o.pack+' · '+money(cents(o.packPrice))+' / упаковка'));
    a.append(el('span',money(cents(o.price))+' / '+x.unit+(sum===null?' · уточніть кількість':' × '+x.qty+' = '+money(sum))));
    const d=o.kind==='open'?P.day(o.date):o.observedAt?new Date(o.observedAt).toLocaleString('uk-UA'):'';
    if(o.kind==='demo')a.append(el('small','DEMO · умовні ціни'));
    else if(o.kind==='manual')a.append(el('small','Вручну · час невідомий'));
    else {
      const l=el('a',(o.kind==='open'?'Open Prices':'Імпорт')+' · '+d);
      l.href=o.source;l.target='_blank';l.rel='noreferrer noopener';a.append(l);
    }
    return a;
  }
  function draw(model,mode,source){
    const {results,unmatched}=model;root.replaceChildren();
    const header=el('div',undefined,'op-summary');
    header.append(el('h3',source.startsWith('demo')?'DEMO · умовний розрахунок':'Оцінка витрат'),
      el('p',P.labels[source]+' · '+(source==='open'?[$('opCity').value||'Уся країна',$('opDays').selectedOptions[0].text].join(' · '):'власне джерело')));
    if(source==='open')header.append(el('p','Автоматична оцінка дороги: до 5 магазинів, навіть без цін. Решта — вручну. Тарифи дороги вводяться у валюті кошика.'));
    if(source==='open')header.append(el('p','За попередніми спостереженнями. Наявність та ціна на касі можуть відрізнятися.'));
    if(unmatched.length)header.append(el('p','Без ціни: '+unmatched.join(', '),'op-warn'));
    if(!results.length){
      header.append(el('p',source==='open'?'Місцевих пропозицій немає. Перевірте радіус і доступність джерела.':'Немає збігів за назвою та одиницею.'));
      
      root.append(header);return
    }
    const complete=results.filter(s=>!s.missing);
    if(!complete.length)header.append(el('p','Немає філії з даними для всього списку. Часткові суми не порівнюються з повними.','op-warn'));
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
      if(o.kind==='open')a.append(el('p',o.address||o.city+' · № '+o.branch,'op-address'));
      else if(o.kind==='map')a.append(el('p','Місцевий магазин · ціни недоступні'));
      else a.append(el('p',o.kind==='demo'?'DEMO · філія умовна':'Адресу філії не підтверджено'));
      a.append(el('p','Основні '+money(r.main)+' · додаткові '+money(r.extra)),
        el('strong',(r.missing?'Відома частина: ':'Товари: ')+money(r.known),'op-amount'));
      if(r.missing)a.append(el('p','Без ціни або кількості: '+r.missing+' з '+r.lines.length+'. Загальна сума невідома.','op-warn'));
      const details=el('details');details.append(el('summary','За одиницю та за кількість'));
      for(const line of r.lines)details.append(detail(line));
      a.append(details);
      if(o.point){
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
              const km=await route(o.point,mode,origin);
              const use=input('fuelUse'),fuel=input('fuelPrice');
              amount=mode==='foot'?0:use>0&&fuel>0?cents(km*use*fuel/100):null;
              r.message=km.toFixed(1)+' км туди й назад'+(amount===null?' · вкажіть витрату та ціну пального в налаштуваннях':'');
            }
            if(amount!==null)r.message+=' · '+money(amount);
            r.travel=amount;r.total=r.missing||amount===null?null:amount+r.known;
          }catch{r.message='GPS або маршрут недоступний. Вартість дороги невідома.';r.travel=r.total=null}
          finally{
            if(id===run){draw(model,mode,source);const same=Array.from(root.querySelectorAll('article')).find(a=>a.dataset.shop===r.key);same?.querySelector('button')?.focus({preventScroll:true})}
            root.removeAttribute('aria-busy');
          }
        });
        actions.append(calc,action('На карту',()=>navigate(o.point)));
        a.append(info,actions);a.dataset.shop=r.key;
      }
      root.append(a);
    }
  }
  $('calculateBasket').onclick=async()=>{
    root.replaceChildren(el('p','Перевіряю ціни…'));root.scrollIntoView({block:'nearest'});
    $('calculateBasket').disabled=true;
    const initial=JSON.stringify(window.vexorBasket()),mode=$('economyMode').value,source=P.mode();
    try{
      await P.ready();
      if(source==='open'&&window.vexorBasket().some(x=>!x.done))await P.check();
      if(mode!==$('economyMode').value||source!==P.mode()||initial!==JSON.stringify(window.vexorBasket()))return;
      ++run;
      const basket=window.vexorBasket().filter(x=>!x.done);
      if(!basket.length){root.replaceChildren(el('p','Немає товарів для розрахунку.'));return}
      const model=compute(basket,window.vexorOffers());
      draw(model,mode,source);
      const id=run;
      const candidates=model.results.filter(r=>r.store.point).sort((a,b)=>a.known-b.known).slice(0,5);
      if(candidates.length){
        let origin=null; if(mode!=='bus')try{origin=await gps()}catch{}
        for(const r of candidates){if(id!==run)return;try{let amount=null;if(mode==='bus'){const t=input('ticketPrice');if(t!==null)amount=2*cents(t);r.message='Два квитки · розклад не перевірено';}else if(origin){const km=await route(r.store.point,mode,origin);const use=input('fuelUse'),fuel=input('fuelPrice');amount=mode==='foot'?0:use>0&&fuel>0?cents(km*use*fuel/100):null;r.message=km.toFixed(1)+' км туди й назад';}if(amount!==null){r.travel=amount;r.total=r.missing?null:r.known+amount;r.message+=' · '+money(amount);}else r.message=(r.message||'GPS недоступний')+' · витрати невідомі';}catch{r.message='Маршрут недоступний';}if(id===run)draw(model,mode,source);}
      }
    }catch{root.replaceChildren(el('p','Не вдалося виконати розрахунок. Перевірте кількість і джерело.'))}
    finally{$('calculateBasket').disabled=false}
  };
})();
