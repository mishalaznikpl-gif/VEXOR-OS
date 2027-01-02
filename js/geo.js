/* VEXOR OS — shared POI contract. Named lat/lon inside; adapt only at I/O. */
(() => {
  'use strict';
  function valid(p) {
    return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon) &&
      Math.abs(p.lat)<=90 && Math.abs(p.lon)<=180;
  }
  function fromXY(p) {
    if(!Array.isArray(p)||p.length!==2)return null;
    const dest={lat:p[1],lon:p[0]};
    return valid(dest)?dest:null;
  }
  const xy=p=>[p.lon,p.lat], ll=p=>[p.lat,p.lon];
  function meters(a,b) {
    if(!valid(a)||!valid(b))return Infinity;
    const rad=Math.PI/180;
    return 12742000*Math.asin(Math.min(1,Math.hypot(Math.sin((a.lat-b.lat)*rad/2),
      Math.sqrt(Math.cos(a.lat*rad)*Math.cos(b.lat*rad))*Math.sin((a.lon-b.lon)*rad/2))));
  }
  function key(type,id) {
    const t=String(type||'').trim().toLowerCase();
    const kind=({n:'node',w:'way',r:'relation'})[t]||t;
    return /^(node|way|relation)$/.test(kind)&&/^[1-9]\d{0,16}$/.test(String(id))?kind+'/'+id:'';
  }
  function osm(raw){
    const [type,id,more]=String(raw||'').split('/');
    return more===undefined?key(type,id):'';
  }
  const clean=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240):'';
  const address=t=>clean(t['addr:full'])||[clean(t['addr:street']||t['addr:place']),clean(t['addr:housenumber']),
    clean(t['addr:city']||t['addr:town']||t['addr:village'])].filter(Boolean).join(', ');
  const kinds={main:'Головний вхід за даними карти',node:'Точка об’єкта',center:'Центр об’єкта · вхід невідомий',price:'Точка Open Prices · вхід невідомий',pin:'Вибрана точка'};
  function describe(p){
    return (Object.hasOwn(kinds,p.kind)?kinds[p.kind]:kinds.pin)+' · '+p.lat.toFixed(5)+', '+p.lon.toFixed(5);
  }
  function collect(elements,origin,radius,fallback){
    const nodes=new Map(), seen=new Set(), out=[];
    const tags=elements.filter(x=>x && x.tags && key(x.type,x.id));
    for(const n of tags)if(n.type==='node'&&n.tags.entrance==='main'&&valid(n))nodes.set(n.id,n);
    for(const x of tags) {
      const t=x.tags, id=key(x.type,x.id), p=x.type==='node'?x:x.center;
      if(!valid(p)||seen.has(id)||t.disused==='yes'||
        t.abandoned==='yes'||t.access==='no'||t.access==='private')continue;
      // The second Overpass set contains entrance nodes only; never promote them to shops.
      if(t.entrance && !t.shop && !t.amenity && !t.tourism && !t.highway && !t.public_transport)continue;
      let target=p, kind=x.type==='node'?'node':'center', entrance='';
      if(x.type==='way'&&Array.isArray(x.nodes)){
        const candidates=[...new Set(x.nodes)].map(i=>nodes.get(i)).filter(n=>n&&meters(p,n)<=150&&
          !/^(private|no|delivery|employees|permit)$/.test(n.tags.access||'')&&n.tags.foot!=='no');
        if(candidates.length===1){target=candidates[0];kind='main';entrance=key('node',target.id)}
      }
      const m=meters(origin,target);
      if(!Number.isFinite(m)||m>radius)continue;
      seen.add(id);
      const name=clean(t.name)||clean(t['name:uk'])||clean(t.brand)||clean(t.operator)||fallback;
      out.push(Object.freeze({lat:target.lat,lon:target.lon,id,kind,entrance,name,
        address:address(t)||address(target.tags||{}),m,brand:clean(t.brand)}));
    }
    return out.sort((a,b)=>a.m-b.m||a.id.localeCompare(b.id));
  }
  function shop(p){
    return {key:'osm:'+p.id,osmKey:p.id,store:p.name,address:p.address,point:xy(p),kind:'map',poi:p};
  }
  function branch(o){
    if(o.poi&&valid(o.poi))return o.poi;
    const p=fromXY(o.point);
    if(!p)return null;
    const branch=o.kind==='open'&&Number.isSafeInteger(o.branch)?String(o.branch):'';
    return {...p,id:osm(o.osmKey),branch,kind:branch?'price':'pin',name:clean(o.store),address:clean(o.address)||clean(o.city)};
  }
  function matches(offer,local){
    const p=fromXY(offer.point), q=local.poi;
    const norm=s=>clean(s).normalize('NFKC').toLowerCase().replace(/[\s\-_–—]/g,'');
    return !!(offer.kind==='open'&&q&&q.id&&q.id===osm(offer.osmKey)&&meters(p,q)<=50&&norm(offer.store)&&
      [q.name,q.brand].some(n=>norm(n)===norm(offer.store)));
  }
  const distance=m=>m<1000?Math.round(m)+' м':(m/1000).toFixed(2)+' км';
  function gap(point,waypoint){
    const reported=waypoint?.distance;
    return Math.max(meters(point,fromXY(waypoint?.location)),Number.isFinite(reported)?reported:0);
  }
  function detail(p,container,showName=true){
    const node=(tag,value)=>{const a=document.createElement(tag);a.textContent=value;return a};
    container.classList.add('geo-detail');
    if(showName)container.append(node('strong',p.name));
    container.append(node('span',p.address||'Адресу не вказано'),node('small',describe(p)));
    const refs=node('small','');
    if(osm(p.id)){
      const a=node('a','OSM · '+p.id);
      a.href='https://www.openstreetmap.org/'+osm(p.id);a.target='_blank';a.rel='noopener noreferrer';refs.append(a);
    }
    if(osm(p.entrance)){
      const a=node('a','Вхід · '+p.entrance);
      a.href='https://www.openstreetmap.org/'+osm(p.entrance);a.target='_blank';a.rel='noopener noreferrer';refs.append(' · ',a);
    }
    if(p.branch)refs.append((refs.textContent?' · ':'')+'Open Prices № '+p.branch);
    if(refs.textContent)container.append(refs);
    return container;
  }
  let sequence=0;
  function open(p){
    if(!valid(p))return false;
    const frame=document.getElementById('integratedNavigator');
    const u=new URL('navigator.html',location.href);
    u.search=new URLSearchParams({embedded:'1',v:'4200',visit:String(++sequence)});
    // The fragment is not sent to Pages. Do not copy GPS or other user data into it.
    const number=n=>/[eE]/.test(String(n))?n.toFixed(12):String(n);
    const params=new URLSearchParams({lat:number(p.lat),lon:number(p.lon),name:clean(p.name),addr:clean(p.address),
      id:osm(p.id),kind:p.kind||'pin',entrance:osm(p.entrance),branch:p.branch||''});
    u.hash=params.toString();
    window.vexorBranchTest={sent:p};
    frame.src=u.href;
    document.querySelector('[data-tab="tab-map"]').click();
    frame.scrollIntoView({block:'start'});
    return true;
  }
  function read(params){
    const num=k=>/^[+-]?\d{1,3}(?:\.\d+)?$/.test(params.get(k)||'')&&params.getAll(k).length===1?Number(params.get(k)):NaN;
    const p={lat:num('lat'),lon:num('lon')};
    if(!valid(p))return null;
    const kind=params.get('kind'),id=osm(params.get('id')),entrance=osm(params.get('entrance'));
    const b=params.get('branch');
    return {...p,id,entrance,kind:Object.hasOwn(kinds,kind)&&(kind!=='main'||(id.startsWith('way/')&&entrance.startsWith('node/')))?kind:'pin',
      name:clean(params.get('name'))||p.lat+', '+p.lon,address:clean(params.get('addr')),branch:/^[1-9]\d{0,15}$/.test(b||'')?b:''};
  }
  window.VexorGeo=Object.freeze({valid,fromXY,xy,ll,meters,key,osm,collect,shop,branch,matches,distance,gap,detail,open,read,describe});
})();
