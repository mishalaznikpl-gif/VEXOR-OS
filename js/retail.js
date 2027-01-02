/* ATB online catalog. Never geocode an online offer as a shop. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const el=(t,v,c)=>{const a=document.createElement(t);if(v!=null)a.textContent=v;if(c)a.className=c;return a};
  const link=(href,label)=>{const a=el('a',label);a.href=href;a.rel='noopener noreferrer';a.target='_blank';return a};
  const host='https://www.atbmarket.com', base=host+'/novovolynsk/catalog/';
  const key='atb:online:novovolynsk', day=86400000;
  const store='АТБ онлайн', cacheKey='vexor.atb.online.v1';
  const fmt=t=>new Date(t).toLocaleString('uk-UA',{dateStyle:'short',timeStyle:'short'});
  const cash=c=>(c/100).toFixed(2).replace('.',',')+' ₴';
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[aceiopxy]/g,w=>({a:'а',c:'с',e:'е',i:'і',o:'о',p:'р',x:'х',y:'у'})[w]).replace(/[’'ʼ]/g,'').replace(/\s+/g,' ').trim();
  const scale={'кг':['mass',1000],'г':['mass',1],'л':['volume',1000],'мл':['volume',1],'шт.':['count',1],'шт':['count',1]};
  const PACK=/(\d+(?:[.,]\d+)?)\s*(кг|гр|г|мл|л|шт)(?![а-яіїєґa-z])/giu;
  const aliases={
    'помідор':'томати','помідори':'томати','томат':'томати','огірок':'огірки','яблука':'яблуко',
    'банани':'банан','цибуля':'цибуля ріпчаста','яйця':'яйце куряче','яйця курячі':'яйце куряче',
    'курячі яйця':'яйце куряче','сир кисломолочний':'сир кисломолочний','солодкий перець':'перець солодкий',
    'пекінська капуста':'капуста пекінська','борошно пшеничне':'борошно','питна вода':'вода',
    'яйця перепелині':'яйця перепелині','картоплі':'картопля','гречана крупа':'гречка','цукор-пісок':'цукор'
  };
  function parse(item){
    const {path,cents,product,page,observedAt,unit}=item;
    if(!/^\/product\/[a-z0-9_-]+$/.test(path)||!Number.isSafeInteger(cents)||cents<=0||cents>100000000||
       typeof product!=='string'||!product.trim()||product.length>180||!['кг','шт'].includes(unit)||
       !/^[a-z0-9-]+$/.test(page)||typeof observedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(observedAt)||!Number.isFinite(Date.parse(observedAt)))throw Error('item');
    const name=normalize(product),matches=Array.from(name.matchAll(PACK));
    const choice=matches.length===1?matches[0]:null;
    const measure=choice?.[2]==='гр'?'г':choice?.[2];
    const size=choice?Number(choice[1].replace(',','.')):0;
    const byWeight=unit==='кг';
    return {key,store,kind:'retail',product,source:host+path,path,page,observedAt,cents,
      price:cents/100,unit:byWeight?'кг':'уп.',pack:byWeight?'кг':choice?choice[0]:'уп.',
      measure:byWeight?'кг':measure,size:byWeight?1:size,name:product,search:name};
  }
  function check(data){
    if(data?.schema!==1||data.merchant!=='atb'||data.region!=='novovolynsk'||data.scope!=='catalog'||
      data.currency!=='UAH'||!Array.isArray(data.items)||data.items.length<120||data.items.length>5000)throw Error('catalog');
    const list=data.items.map(parse);
    if(new Set(list.map(x=>x.path)).size!==list.length||!list.every(o=>o.observedAt<=data.observedAt)||
       !list.some(o=>o.observedAt===data.observedAt)||Date.parse(data.observedAt)>Date.now()+300000)throw Error('date');
    return list;
  }
  let activeCount=0;
  const fresh=o=>Date.now()-Date.parse(o.observedAt)<day && Date.parse(o.observedAt)<=Date.now()+300000;
  function accepts(x,o){
    if(x.code||x.retailPath&&x.retailPath!==o.path)return false;
    const raw=normalize(x.product),q=Object.hasOwn(aliases,raw)?aliases[raw]:raw,s=o.search;
    if(x.retailPath||raw===s)return true;
    if(!q||/\d/.test(q))return false;
    if(q==='гречка')return /^крупа /.test(s)&&s.includes('гречан');
    if(q==='рис')return /^(рис |крупа .* рис )/.test(s);
    if(q==='макарони')return /^(мак\.вир|макарон)/.test(s)&&!s.includes('лазань');
    if(q==='вода')return /^(вода |питна вода |вода питна )/.test(s)&&!s.includes('зі смак');
    if(q==='олія'||q==='олія соняшникова')return /^олія /.test(s)&&s.includes('соняшник');
    if(q==='вершкове масло'||q==='масло')return /^масло /.test(s)&&!s.includes('шоколад');
    if(q==='борошно')return s.startsWith('борошно ')&&s.includes('пшенич');
    if(q==='капуста'&&/пекінс|цвітн|квашен/.test(s))return false;
    if(q==='молоко'&&/згущ|рослин|кокос|сухе|шоколад|дитяч|для дітей|безлактоз/.test(s))return false;
    if(q==='цукор'&&/пресован|порційн|пудра|ваніль/.test(s))return false;
    if(q==='сир твердий')return s.startsWith('сир ')&&s.includes('тверд');
    if(q==='сир кисломолочний')return s.startsWith('сир ')&&s.includes('кисломолоч');
    if(q==='томат'||q==='томати')return /^томат(и)? /.test(s);
    return s===q||s.startsWith(q+' ');
  }
  function offer(x,o){
    if(!accepts(x,o))return null;
    const qty=Number(x.qty), u=x.unit;
    if(!Number.isFinite(qty)||qty<=0||qty>100000)return null;
    let n=qty;
    if(o.unit==='кг'){
      if(!['г','кг'].includes(u))return null;
      n=qty*scale[u][1]/1000;
      return {...o,packCount:0,measureText:String(n)+' кг',purchaseTotal:Math.round(o.cents*n)};
    }
    if(u==='уп.'||u==='шт.'&&o.measure!=='шт'){
      if(!Number.isInteger(qty))return null;
    }else{
      const a=scale[u],b=scale[o.measure];
      if(!Array.isArray(a)||!Array.isArray(b)||a[0]!==b[0]||!(o.size>0)||a[0]==='count'&&!Number.isInteger(qty))return null;
      n=Math.ceil(qty*a[1]/(o.size*b[1])-1e-10);
    }
    if(n<=0||!Number.isSafeInteger(n*o.cents))return null;
    return {...o,packCount:n,packPrice:o.price,measureText:n+' уп.',purchaseTotal:n*o.cents};
  }
  const compare=(a,b)=>a.purchaseTotal-b.purchaseTotal||a.product.localeCompare(b.product,'uk');
  const rows=(x,items)=>items.filter(fresh).map(o=>offer(x,o)).filter(Boolean).sort(compare);
  let entries=[],stamp='',pending=null,last=0,enabled=false,failed=false,partial='',limit=8,from='комплект збірки';
  let onChange=()=>{},binding=-1,previous=null;
  function install(d,where,save){
    const list=check(d);
    if(stamp&&Date.parse(d.observedAt)<=Date.parse(stamp))return false;
    entries=list;stamp=d.observedAt;from=where;
    partial=d.pages<d.expected?' · доступно розділів: '+d.pages+'/'+d.expected:'';
    if(save)try{localStorage.setItem(cacheKey,JSON.stringify(d))}catch{}
    return true;
  }
  async function get(url){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
    try{
      const r=await fetch(url,{cache:'no-store',signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error(String(r.status));
      const body=await r.text();
      if(body.length>2500000)throw Error('size');
      return JSON.parse(body);
    }finally{clearTimeout(timer)}
  }
  // GitHub Pages builds from a branch are not required for price-only updates.
  // Read only the operator's own public price branch. Never send GPS or the cart.
  function published(){
    const match=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
    if(!match)return null;
    const repo=location.pathname.split('/')[1];
    if(!/^[a-z0-9_.-]+$/i.test(repo)||repo==='index.html'||repo==='.'||repo==='..')return null;
    return 'https://raw.githubusercontent.com/'+match[1]+'/'+repo+'/vexor-prices/atb.json';
  }
  function refresh(force=false,notify=true){
    if(pending)return pending;
    if(!force&&last&&Date.now()-last<300000)return Promise.resolve();
    pending=(async()=>{
      const remote=published();
      let changed=false,ok=false;
      if(!entries.length){
        try{changed=install(JSON.parse(localStorage.getItem(cacheKey)),'збережено',false)}catch{}
      }
      paint();if(changed&&enabled)onChange();
      try{
        const data=await get('./data/atb.json');
        changed=install(data,'файл сайту',true)||changed;ok=true;
        if(changed&&enabled){paint();onChange()}
      }catch{}
      if(remote){
        try{
          const d=await get(remote);
          changed=install(d,'GitHub Actions',true)||changed;ok=true;
          if(stamp===d.observedAt)from='GitHub Actions';
        }catch{ok=false}
      }
      failed=!ok;last=Date.now();pending=null;paint();
      if(enabled){if(notify&&changed)onChange();else window.vexorRender?.()}
    })();
    paint();return pending;
  }
  const offers=()=>entries.filter(fresh);
  function time(t){return fmt(t)+' за місцевим часом'}
  function rank(e,x,found,index){
    const preview=!(x.qty>0);
    const o=found[0]||(preview&&rows({...x,qty:1},offers())[0]);
    if(o){
      const a=link(o.source,'АТБ · '+(preview?cash(o.cents)+' / '+o.unit:cash(o.purchaseTotal)));
      a.className='store-brand';a.title=o.product+' · '+time(o.observedAt);
      e.append(a,el('small',o.product+' · '+(preview?'Уточніть кількість':quantity(o))));
    }else{
      const named=entries.filter(o=>accepts(x,o));
      const why=!entries.length?(pending?'Завантажую…':'Каталог недоступний'):
        !offers().length?'Ціни застаріли':x.code?'Штрихкод не підтверджено':
        !(x.qty>0)?'Вкажіть кількість':named.length?'Перевірте одиницю або упаковку':'Немає збігу';
      e.append(el('small',why));
    }
    if(!x.code&&entries.length){
      const b=el('button',o?'Інший товар':'Вибрати товар','op-link');
      b.type='button';b.onclick=()=>open(x.retailPath||!found.length? '':x.product,index);e.append(b);
    }
  }
  function quantity(o){return o.measureText+' × '+cash(o.cents)+(o.unit==='кг'?' / кг':' / уп.')}
  function choices(){
    const box=$('retailChoices');box.replaceChildren();
    const q=normalize($('retailQuery').value),tokens=q.split(/\s+/).filter(Boolean);
    const x=window.vexorBasket?.()[binding];
    const all=offers().filter(o=>tokens.every(t=>o.search.includes(t))||q&&accepts({product:q},o));
    all.sort((a,b)=>Number(b.search===q)-Number(a.search===q)||a.product.localeCompare(b.product,'uk'));
    $('retailNumber').textContent=all.length?'Знайдено: '+all.length:entries.length&&!offers().length?'Ціни старші за 24 години не використовуються.':'Товарів немає. Спробуйте коротшу назву.';
    for(const o of all.slice(0,limit)){
      const line=el('div',null,'retail-row');
      const name=link(o.source,o.product);
      name.title='Перевірити на сайті АТБ · '+time(o.observedAt);
      const b=el('button',x?'Вибрати':'+ Додати','btn btn-sm');b.type='button';
      b.onclick=()=>{
        if(!fresh(o)){paint();return}
        if(binding>=0&&JSON.stringify(window.vexorBasket()[binding])!==previous){open(q);return}
        window.vexorPick(o.product,o.unit,binding,'','',o.path);
        $('retailProducts').open=false;
      };
      line.append(name,el('strong',cash(o.cents)+' / '+o.unit),b);
      box.append(line);
    }
    $('retailMore').hidden=all.length<=limit;
  }
  function paint(){
    if(!enabled)return;
    $('retailCheck').disabled=!!pending;
    const count=offers().length;activeCount=count;
    $('retailStatus').textContent=(pending?'Перевіряю оновлення… ':failed?'Оновлення недоступне. ':'')+
      (stamp?(count?count+' товарів':'Дані застаріли · минуло понад 24 год')+
       ' · '+from+partial+' · '+time(stamp):pending?'':'Цін немає. Перевірте файл data/atb.json.');
    $('retailHelp').hidden=!!count&&!failed;
    $('retailHelp').textContent=failed&&published()?'Не вдалося перевірити гілку vexor-prices. Запустіть ATB prices у GitHub Actions. Показано лише наявні свіжі записи.':
      !pending&&!count?'Потрібен новий каталог. На GitHub виберіть Actions → ATB prices → Run workflow, потім натисніть «Оновити ціни».':'';
    $('retailStatus').classList.toggle('op-warn',!count||failed);
    if($('retailProducts').open)choices();
    const inZone=near(window.vexorOrigin);
    $('retailArea').textContent=inZone?'Нововолинськ · ціни онлайн, не на касі філії.':
      'Ви переглядаєте каталог Нововолинська, а не місцеві ціни за GPS.';
  }
  function open(q='',i=-1){
    binding=i;previous=JSON.stringify(window.vexorBasket()[i]);limit=8;
    $('retailQuery').value=q;$('retailProducts').open=true;choices();
    $('retailProducts').scrollIntoView({block:'start'});$('retailQuery').focus({preventScroll:true});
  }
  // This is a conservative suggestion for the catalogue, NOT coordinates for a destination.
  function near(p){
    return !!p&&Math.hypot((p.lat-50.724)*111,(p.lon-24.163)*70)<5;
  }
  $('retailCheck').onclick=()=>refresh(true);
  $('retailProducts').ontoggle=()=>{if(!$('retailProducts').open)binding=-1;else choices()};
  $('retailQuery').oninput=()=>{limit=8;choices()};
  $('retailMore').onclick=()=>{limit+=8;choices()};
  document.addEventListener('vexor:changed',()=>{binding=-1;if(enabled){paint();if(offers().length!==activeCount)onChange()}});
  document.addEventListener('visibilitychange',()=>{if(enabled&&!document.hidden){if(offers().length!==activeCount){paint();onChange()}refresh()}});
  setInterval(()=>{if(!enabled||document.hidden)return;
    if(offers().length!==activeCount){paint();onChange()}
    if(Date.now()-last>3600000)refresh();
  },60000);
  window.AtbRetail={near,refresh,offers,rows,open,paint,rank,quantity,
    activate(active,changed){
      enabled=active;onChange=changed;$('retailPanel').hidden=!enabled;
      if(enabled){paint();refresh()}else $('retailProducts').open=false;
    },ready:()=>pending||Promise.resolve(),report:()=>[from,stamp,offers().length,failed?'refresh unavailable':''].join(' ')};
})();
