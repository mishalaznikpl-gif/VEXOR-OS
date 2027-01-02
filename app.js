'use strict';

const $ = id => document.getElementById(id);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg'), use = document.createElementNS(ns,'use');
  svg.setAttribute('aria-hidden','true');
  use.setAttribute('href','assets/icons.svg#' + name);
  svg.append(use);
  return svg;
}
document.querySelectorAll('[data-i]').forEach(node => node.prepend(icon(node.dataset.i)));
function pref(key, fallback) {
  try {return localStorage.getItem('vexor.'+key) ?? fallback;} catch {return fallback;}
}
function savePref(key, val) {
  try {localStorage.setItem('vexor.'+key, String(val));} catch { /* private browsing */ }
}
for (const [btn,modal] of [['journalBtn','journal'],['help','guide'],['settingsBtn','settings']]) {
  $(btn).onclick = () => $(modal).showModal();
  $(modal).querySelector('.close').onclick = () => $(modal).close();
  $(modal).onclick = e => {
    const rect=$(modal).getBoundingClientRect();
    if(e.target===$(modal) && (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom)) $(modal).close();
  };
}
function log(message) {
  const item = el('li');
  item.append(el('time',new Date().toLocaleTimeString('uk-UA',{hour:'2-digit',minute:'2-digit'})),el('span',message));
  $('log').prepend(item);
  if ($('log').children.length > 40) $('log').lastElementChild.remove();
}
$('clearLog').onclick = () => $('log').replaceChildren();
function status(msg='', isError=false) {
  $('status').hidden = !msg;
  $('status').classList.toggle('error', isError);
  $('status').textContent = msg;
  if (msg) log(msg);
}
function network() {
  $('network').textContent = navigator.onLine ? 'У мережі' : 'Без мережі';
  document.body.classList.toggle('offline', !navigator.onLine);
}
window.addEventListener('online',network);
window.addEventListener('offline',network);
network();

const fields = {start: $('start'), end: $('end')};
const selected = {start:null, end:null};
const pins = {start:null, end:null};
const profiles = {car:'driving',foot:'walking',bike:'bicycling'};
const state = {mode:'car', pick:'start', job:null, result:null};
const initial = [0, 0]; // Map view only, never a starting position.
let map, tiles, line, stepDot, selectionTimer;
const cache = new Map();

function valid(lat,lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat)<=90 && Math.abs(lon)<=180;
}
function parsePoint(q) {
  const m = q.match(/^([+-]?\d{1,3}(?:\.\d+)?)\s*[,;]\s*([+-]?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  if (!valid(+m[1],+m[2])) throw Error('Координати поза межами. Введіть широту, довготу. Наприклад: 50.26, 19.02.');
  return [+m[1],+m[2]];
}
const fmtPoint = point => point.map(n=>n.toFixed(5)).join(', ');
function showWarning(text='') {
  $('tileWarning').textContent = text;
  $('tileWarning').hidden = !text;
}
function setDark(enabled) {
  $('map').classList.toggle('dark',enabled);
  $('dark').checked = enabled;
  $('style').title = enabled ? 'Світла карта' : 'Темна карта';
  $('style').setAttribute('aria-label',$('style').title);
  savePref('dark',enabled);
}
function initMap() {
  if(location.protocol==='file:'){
    document.querySelectorAll('.map-tools, #picker, #coords').forEach(e=>e.hidden=true);
    showWarning('Розпакуйте архів і запустіть start_vexor.bat на Windows або start_vexor.sh на Linux чи macOS, а не index.html.');
    return;
  }
  if (!window.L) {
    showWarning('Модуль карти не завантажився. Розпакуйте весь ZIP. Адреси можна ввести вручну.');
    document.querySelectorAll('.map-tools, #picker, #coords').forEach(e => e.hidden = true);
    return;
  }
  map = L.map('map',{zoomControl:false, zoomAnimation:false, attributionControl:false, minZoom:2, maxZoom:19, worldCopyJump:true}).setView(initial,2);
  L.control.attribution({prefix:false}).addTo(map);
  tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19, updateWhenIdle:true, keepBuffer:1,
    attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">OSRM</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Виправити карту</a>'
  });
  tiles.on('tileerror',()=> {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(()=>showWarning('Не всі фрагменти карти доступні. Перевірте з’єднання.'),350);
  });
  tiles.on('loading',()=> {clearTimeout(selectionTimer);showWarning();});
  tiles.addTo(map);
  window.addEventListener('online',()=>tiles.redraw());
  const coords = () => {
    const {lat,lng} = map.getCenter().wrap();
    if(!$('coords').dataset.pin)$('centerCoords').textContent=fmtPoint([lat,lng]);
  };
  map.on('moveend',coords);
  coords();
  map.on('click',e=>{
    if(!state.pick){
      status('Виберіть «Старт» або «Фініш» над картою, щоб змінити точку.');
      return;
    }
    const {lat,lng} = e.latlng.wrap();
    if (!valid(lat,lng)) return;
    const point=[+lat.toFixed(6),+lng.toFixed(6)];
    const field = state.pick;
    invalidate();
    assign(field,{name:fmtPoint(point),point});
    log(field==='start'?'Старт вибрано на карті':'Фініш вибрано на карті');
    autoPick();
  });
  new ResizeObserver(()=>map.invalidateSize({pan:false})).observe($('map'));
}
initMap();
setDark(pref('dark','true')==='true');
$('style').onclick = () => setDark(!$('dark').checked);
$('dark').onchange = e=>setDark(e.target.checked);
$('plus').onclick=()=>map.zoomIn();
$('minus').onclick=()=>map.zoomOut();
function fitPoints() {
  if(!map) return;
  const points = [selected.start?.point,selected.end?.point].filter(Boolean);
  if (!points.length) map.setView(initial,13,{animate:false});
  else if (points.length===1) map.setView(points[0],15);
  else {
    const bounds=L.latLngBounds(points);
    if(line)bounds.extend(line.getBounds());
    const mobile=map.getSize().x<600 || map.getSize().y<450;
    map.fitBounds(bounds,{animate:false,paddingTopLeft:[32,mobile?82:107],paddingBottomRight:mobile?[59,30]:[88,65],maxZoom:17});
  }
}
$('overview').onclick=$('fit').onclick=fitPoints;
function pick(field) {
  state.pick=field;
  $('pickStart').setAttribute('aria-pressed',String(field==='start'));
  $('pickEnd').setAttribute('aria-pressed',String(field==='end'));
  $('picker').classList.toggle('locked', !field);
  $('map').style.cursor=field?'crosshair':'grab';
}
function autoPick(){
  pick(!fields.start.value.trim() ? 'start' : !fields.end.value.trim() ? 'end' : null);
}
$('pickStart').onclick=()=>pick('start');
$('pickEnd').onclick=()=>pick('end');

function googleLink() {
  const mode=profiles[state.mode];
  const get = k=>selected[k]?.point.join(',') || fields[k].value.trim();
  const a=get('start'), b=get('end');
  const url = new URL('https://www.google.com/maps/' + (b?'dir/':a?'search/':''));
  if (b) {
    const params = {api:1,destination:b,travelmode:mode};
    if (a) params.origin = a;
    url.search=new URLSearchParams(params);
  } else if(a) url.search=new URLSearchParams({api:1,query:a});
  $('gmaps').href=url.href;
}
function assign(key, place, typed='') {
  selected[key]=place;
  fields[key].value=place?.name ?? typed;
  fields[key].title=place ? place.name+' · '+fmtPoint(place.point) : '';
  if (pins[key]) {pins[key].remove();pins[key]=null;}
  if (place && map) {
    const marker=el('b');
    marker.append(el('span',key==='start'?'A':'B'));
    const divIcon=L.divIcon({html:marker,className:'point '+key,iconSize:[34,34],iconAnchor:[17,39],popupAnchor:[0,-38]});
    pins[key]=L.marker(place.point,{icon:divIcon,title:place.name,alt:key==='start'?'Старт':'Фініш'})
      .addTo(map).bindPopup(place.poi?window.VexorGeo.detail(place.poi,el('div')):el('span',place.name));
  }
  if(key==='end'&&!place?.poi)try{
    if(window.frameElement?.id==='integratedNavigator')window.parent.vexorBranchTest=null;
  }catch{}
  const panel=$('stopInfo');
  panel.replaceChildren();
  for(const k of ['start','end']){
    const b=selected[k]?.poi;
    if(!b)continue;
    const row=el('div');
    const label=el('button',(k==='end'?'B · ':'A · ')+b.name,'geo-focus');
    label.type='button';label.title='Наблизити точку на карті';
    label.onclick=()=>{if(map){map.setView(selected[k].point,18,{animate:false});if(!isMobile())pins[k].openPopup();if(isMobile())$('map').scrollIntoView({block:'center'})}};
    row.append(label);
    window.VexorGeo.detail(b,row,false);panel.append(row);
  }
  panel.hidden=!panel.childElementCount;
  // The viewport may move to fit the line; never present its center as the selected shop.
  const pinned=selected.end?.poi?'end':selected.start?.poi?'start':null;
  const coords=$('coords');
  if(pinned){
    const place=selected[pinned];
    coords.dataset.pin=pinned;
    $('coordCaption').textContent=pinned==='end'?'B':'A';
    $('centerCoords').textContent=fmtPoint(place.point);
    coords.title=(pinned==='end'?'Фініш':'Старт')+' · '+place.name;
  }else{
    delete coords.dataset.pin;
    $('coordCaption').textContent='Центр';
    if(map){const p=map.getCenter().wrap();$('centerCoords').textContent=fmtPoint([p.lat,p.lng])}
    coords.title='Координати центра карти';
  }
  googleLink();
}
function busy(value, label) {
  $('build').disabled=value;
  $('build').setAttribute('aria-busy',String(value));
  $('build').querySelector('span').textContent=label || 'Побудувати маршрут';
}
function abort() {
  if (state.job) state.job.abort();
  state.job=null;
  busy(false);
}
function invalidate() {
  abort();
  if (line) {line.remove();line=null;}
  if (stepDot) {stepDot.remove();stepDot=null;}
  state.result=null;
  $('result').hidden=true;
  $('directions').open=false;
  $('steps').replaceChildren();
  $('choices').hidden=true;
  $('choices').replaceChildren();
  status();
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}
function setText(k,text) {
  invalidate();
  assign(k,null,text.slice(0,240));
  autoPick();
}
for (const k of Object.keys(fields)) {
  fields[k].onfocus=()=>pick(k);
  fields[k].oninput=()=>{setText(k,fields[k].value);if(!fields[k].value)pick(k);};
}
function swap() {
  invalidate();
  const [a,b]=[selected.start,selected.end], [from,to]=[fields.start.value,fields.end.value];
  assign('start',b,to);
  assign('end',a,from);
  autoPick();
}
$('swap').onclick=swap;
function reset() {
  invalidate();
  assign('start',null);
  assign('end',null);
  cache.clear();
  autoPick();
  log('Маршрут очищено');
  if (map) map.setView(initial,13,{animate:false});
}
$('reset').onclick=reset;
document.querySelectorAll('[data-mode]').forEach(btn=>btn.onclick=()=>{
  if (btn.dataset.mode===state.mode)return;
  const recalculate=!!state.result;
  invalidate();
  state.mode=btn.dataset.mode;
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(btn===b)));
  googleLink();
  if (recalculate) build();
});

async function gps(signal) {
  if(!navigator.geolocation || !window.isSecureContext) throw Error('GPS потребує HTTPS і дозволу на місцеположення. Виберіть старт вручну.');
  const attempt=high=>new Promise((resolve,reject)=>{
    if(signal.aborted)return reject(new DOMException('Скасовано','AbortError'));
    const cancel=()=>reject(new DOMException('Скасовано','AbortError'));
    signal.addEventListener('abort',cancel,{once:true});
    const done=(fn,v)=>{signal.removeEventListener('abort',cancel);fn(v)};
    navigator.geolocation.getCurrentPosition(p=>{
      const point=[p.coords.latitude,p.coords.longitude];
      if(!valid(...point))return done(reject,Error('Некоректні координати'));
      done(resolve,{name:'Моя позиція · ±'+Math.ceil(p.coords.accuracy)+' м',point});
    },e=>done(reject,e),{enableHighAccuracy:high,maximumAge:high?15000:120000,timeout:high?15000:12000});
  });
  try{return await attempt(true)}catch(e){if(signal.aborted)throw e;if(e.code===1)throw Error('Дозвольте геолокацію в налаштуваннях браузера та телефону.');}
  try{return await attempt(false)}catch(e){if(signal.aborted)throw e;throw Error('GPS недоступний. Увімкніть геолокацію або виберіть точку на карті.');}
}
async function globalSearch(payload,signal){
  const q=payload.q.trim();
  const request=async url=>{const c=new AbortController();const abort=()=>c.abort();signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();const t=setTimeout(abort,9000);try{const r=await fetch(url,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(t);signal.removeEventListener('abort',abort)}};
  const params=new URLSearchParams({q,limit:'8'});
  const lang=(navigator.language||'uk').split('-')[0];
  if(['en','de','fr','it'].includes(lang))params.set('lang',lang);
  let first=[];let success=false;
  try{const d=await request('https://photon.komoot.io/api/?'+params);success=true;first=(d.features||[]).map(f=>{const p=f.properties||{};return {name:[...new Set([p.name,[p.street,p.housenumber].filter(Boolean).join(' '),p.city,p.state,p.country].filter(Boolean))].join(', '),point:f.geometry.coordinates.slice().reverse()}}).filter(x=>x.name&&valid(...x.point));}catch(e){if(signal.aborted)throw e;}
  if(first.length)return {items:first.slice(0,8)};
  // Nominatim public service: only explicit searches, never autocomplete.
  if(payload.autocomplete)return {items:[]};
  try{const p=new URLSearchParams({q,format:'jsonv2',limit:'8','accept-language':lang});const d=await request('https://nominatim.openstreetmap.org/search?'+p);return {items:d.map(x=>({name:x.display_name,point:[Number(x.lat),Number(x.lon)]})).filter(x=>x.name&&valid(...x.point))};}catch(e){if(signal.aborted)throw e;if(success)return {items:[]};throw Error('Сервіси адрес недоступні. Виберіть точку на карті.');}
}
async function api(path, payload, signal) {
  if(path==='search')return globalSearch(payload,signal);
  const ctrl = new AbortController();
  const cancel = () => ctrl.abort();
  signal.addEventListener('abort', cancel, {once:true});
  if(signal.aborted) cancel();
  const timeout = setTimeout(cancel,18000);
  try {
    let url;
    if(path === 'search') {
      const params = new URLSearchParams({q:payload.q,limit:'5'});
      if(payload.near) {params.set('lat',payload.near[0]);params.set('lon',payload.near[1]);}
      url = 'https://photon.komoot.io/api/?'+params;
    } else if(path === 'route') {
      if(!['car','foot','bike'].includes(payload.mode)) throw Error('Невідомий режим.');
      const points = [payload.start,payload.end].map(p=>p[1]+','+p[0]).join(';');
      url = 'https://routing.openstreetmap.de/routed-'+payload.mode+'/route/v1/driving/'+points+'?overview=full&geometries=geojson&steps=true';
    } else throw Error('Невідомий запит.');
    const res = await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!res.ok) throw Error('Зовнішній сервіс тимчасово недоступний.');
    const data = await res.json();
    if(path === 'search') return {items:(data.features||[]).slice(0,5).map(f=>{
      const p=f.properties||{}, point=f.geometry.coordinates.slice().reverse();
      const name=[p.name,[p.street,p.housenumber].filter(Boolean).join(' '),p.district,p.city,p.county,p.state,p.country].filter(Boolean);
      return {name:[...new Set(name)].join(', ').slice(0,240),point};
    }).filter(i=>i.name&&valid(...i.point))};
    const r=data.routes?.[0];
    if(data.code!=='Ok'||!r||!r.distance) throw Error('Маршрут не знайдено.');
    const line=r.geometry.coordinates.map(p=>p.slice().reverse());
    if(line.length<2||!line.every(p=>valid(...p))) throw Error('Некоректний маршрут.');
    const gap=(arr,p)=>window.VexorGeo.meters({lat:arr[0],lon:arr[1]},{lat:p[0],lon:p[1]});
    const offsets=[gap(line[0],payload.start),gap(line.at(-1),payload.end)];
    if(Array.isArray(data.waypoints)&&data.waypoints.length===2){
      [payload.start,payload.end].forEach((a,i)=>{offsets[i]=Math.max(offsets[i],window.VexorGeo.gap({lat:a[0],lon:a[1]},data.waypoints[i]))});
    }
    if(offsets.some(m=>!Number.isFinite(m)))throw Error('Не вдалося перевірити кінцеві точки маршруту.');
    // Keep original pins; never represent the unverified gap as a road.
    const partial=offsets.some(m=>m>100);
    return {line,offsets,partial,duration:r.duration,distance:r.distance,steps:r.legs.flatMap(l=>(l.steps||[]).map(s=>({type:s.maneuver.type,modifier:s.maneuver.modifier||'',exit:s.maneuver.exit,name:s.name||'',distance:s.distance,point:s.maneuver.location.slice().reverse()})))};
  } catch(e) {
    if(signal.aborted) throw e;
    if(ctrl.signal.aborted) throw Error('Час очікування вичерпано.');
    if(e instanceof TypeError) throw Error('Зовнішній сервіс недоступний або заблокований браузером. Скористайтеся Google Maps.');
    throw e;
  } finally {clearTimeout(timeout);signal.removeEventListener('abort',cancel);}
}
function choose(field, items) {
  status(field==='start'?'Уточніть точку старту':'Виберіть місце призначення');
  const choices=$('choices');
  choices.hidden=false;
  choices.replaceChildren();
  for (const item of items) {
    const btn=el('button');
    btn.type='button';
    btn.append(icon('MapPin'),el('span',item.name));
    btn.onclick=()=>{
      invalidate();
      assign(field,item);
      autoPick();
      build();
    };
    choices.append(btn);
  }
  reveal(choices);
  choices.firstElementChild.focus({preventScroll:true});
}
function reveal(node) {
  node.scrollIntoView({block:'nearest',behavior:'auto'});
}
async function resolve(k,signal) {
  if(selected[k])return true;
  const q=fields[k].value.trim();
  let place;
  if (!q) throw Error('Спочатку вкажіть обидві точки.');
  const point=parsePoint(q);
  if (point) place={name:fmtPoint(point),point};
  else {
    busy(true, k==='start'?'Шукаю старт…':'Шукаю фініш…');
    const near=k==='end' ? selected.start?.point : null;
    const key=JSON.stringify([q,near]);
    let items=cache.get(key);
    if(!items) {
      const data=await api('search',{q,near},signal);
      if(signal.aborted)return false;
      items=data.items;
      if(!items?.length) throw Error('Місце не знайдено. Уточніть назву або виберіть точку на карті.');
      if(cache.size>=20)cache.delete(cache.keys().next().value);
      cache.set(key,items);
    }
    if(items.length>1){choose(k,items);return false;}
    place=items[0];
  }
  if(signal.aborted)return false;
  assign(k,place);
  autoPick();
  return true;
}
async function run(task) {
  invalidate();
  const op = new AbortController();
  state.job=op;
  try {await task(op.signal);}
  catch(e) {
    if(!op.signal.aborted){
      status(e.message||'Запит не виконано.',true);
      reveal($('status'));
    }
  }
  finally {if (state.job===op){state.job=null;busy(false);}}
}
function locate() {
  run(async signal=>{
    busy(true,'Визначаю позицію…');
    const place=await gps(signal);
    if(signal.aborted)return;
    assign('start',place);
    autoPick();
    if(selected.end)fitPoints();else if(map)map.setView(place.point,15,{animate:false});
    status('Старт оновлено: '+place.name);
  });
}
$('locBtn').onclick=$('center').onclick=locate;
async function build() {
  if(location.protocol==='file:'){status('Запустіть локальний сервер через start_vexor.bat або start_vexor.sh.',true);return;}
  if(!fields.end.value.trim()){
    status('Вкажіть, куди прямуєте.',true);
    fields.end.focus();
    return;
  }
  if(!fields.start.value.trim()){
    status('Виберіть старт на карті, введіть адресу або натисніть приціл для GPS.');
    fields.start.focus();
    return;
  }
  await run(async signal=>{
    for(const k of ['start','end']){
      if(!await resolve(k,signal) || signal.aborted)return;
    }
    if(selected.start.point.every((v,i)=>v===selected.end.point[i])) throw Error('Старт і фініш збігаються. Виберіть різні точки.');
    fitPoints();
    busy(true,'Будую маршрут…');
    const data=await api('route',{start:selected.start.point,end:selected.end.point,mode:state.mode},signal);
    if(signal.aborted)return;
    state.result=data;
    draw(data);
    const [a,b]=data.offsets;
    if(a>=10||b>=10)status(routeGapMessage(data),true);
  });
}
$('planner').onsubmit=e=>{e.preventDefault();if(!state.job)build();};

function km(m) {
  return m<1000 ? Math.round(m)+' м' : (m/1000).toLocaleString('uk-UA',{maximumFractionDigits:1})+' км';
}
function duration(sec) {
  const minutes=Math.max(1,Math.round(sec/60)), h=Math.floor(minutes/60), m=minutes%60;
  return (h?h+' год ':'')+(m?m+' хв':'');
}
function instruction(step) {
  const turn=({'left':'ліворуч','right':'праворуч','sharp left':'різко ліворуч','sharp right':'різко праворуч',
    'slight left':'трохи ліворуч','slight right':'трохи праворуч','straight':'прямо','uturn':'у зворотному напрямку'})[step.modifier]||'';
  const type=step.type;
  let phrase;
  if (type==='arrive')return state.result?.offsets?.[1]>=10?'Кінець перевіреного маршруту. До об’єкта по прямій '+km(state.result.offsets[1])+'. Перевірте доступний прохід.':'Ви прибули до місця призначення';
  if (type==='depart') phrase='Почніть рух';
  else if(type==='roundabout'||type==='rotary')phrase=step.exit?'На кільці: з’їзд №'+step.exit:'В’їдьте на кільце';
  else if(type==='exit roundabout'||type==='exit rotary')phrase='З’їдьте з кільця';
  else if(step.modifier==='uturn')phrase='Розверніться';
  else if(type==='fork')phrase='На розвилці рухайтеся '+turn;
  else if(type==='off ramp'||type==='on ramp')phrase='Скористайтеся з’їздом '+turn;
  else if((type==='turn'||type==='end of road') && turn && turn!=='прямо')phrase='Поверніть '+turn;
  else phrase='Рухайтеся '+turn;
  return phrase.trim()+(step.name?' · '+step.name:'');
}
function routeGapMessage(data) {
  const [a,b]=data.offsets;
  return (data.partial?'Частковий маршрут: ':'')+'Відстань по прямій до доступної дороги: A — '+km(a)+', B — '+km(b)+'. Пунктир не є перевіреним шляхом. Відстань і час враховують лише маршрут по дорозі.';
}
function draw(data) {
  if(map){
    line=L.featureGroup([
      L.polyline(data.line,{color:'#15231a',weight:10,opacity:.88}),
      L.polyline(data.line,{color:'#b5fa55',weight:6,opacity:1})
    ]).addTo(map);
    if(data.offsets?.length===2){
      const ends=[data.line[0],data.line.at(-1)];
      [selected.start?.point,selected.end?.point].forEach((point,i)=>{
        if(point && data.offsets[i]>=10) L.polyline([point,ends[i]],{color:'#ffb74d',weight:3,dashArray:'6 8',opacity:1}).bindTooltip('Неперевірений відрізок · '+km(data.offsets[i])).addTo(line);
      });
    }
    fitPoints();
  }
  if(data.offsets?.some(m=>m>=10))status(routeGapMessage(data),true);
  const time=duration(data.duration);
  $('duration').textContent=time;
  $('distance').textContent=km(data.distance);
  $('steps').replaceChildren();
  $('directions').hidden=!data.steps?.length;
  for (const step of data.steps||[]) {
    const li=el('li'), btn=el('button');
    btn.type='button';
    btn.append(el('span',instruction(step)),el('small',step.distance?km(step.distance):''));
    btn.disabled=!map;
    btn.onclick=()=>{
      if(stepDot)stepDot.remove();
      stepDot=L.circleMarker(step.point,{radius:8,color:'white',fillColor:'#147bc9',fillOpacity:1}).addTo(map);
      map.setView(step.point,17,{animate:false});
      if(isMobile())$('map').scrollIntoView({block:'center'});
    };
    li.append(btn);
    $('steps').append(li);
  }
  $('result').hidden=false;
  reveal($('result'));
  log('Маршрут: '+time+' · '+km(data.distance));
  const forms=(n,one,two,many) => n%100>=11 && n%100<=14 ? many : n%10===1 ? one : n%10>=2 && n%10<=4 ? two : many;
  const spoken=time.replace(/(\d+) год/,(all,n)=>n+' '+forms(+n,'година','години','годин'))
                   .replace(/(\d+) хв/,(all,n)=>n+' '+forms(+n,'хвилина','хвилини','хвилин'));
  window.say?.((data.partial?'Побудовано частковий маршрут. Перевірте доступ до об’єкта. ':'Маршрут побудовано. ')+'Час у дорозі: '+spoken+'.');
}
const isMobile=()=>window.matchMedia('(max-width:760px)').matches;
function destination(text,submit=false) {
  if(!text)return;
  setText('end',text);
  if (submit && fields.start.value.trim())build();
  else {
    status(fields.start.value.trim()?'Перевірте адресу й побудуйте маршрут.':'Оберіть старт на карті, введіть адресу або натисніть приціл для GPS.');
    if(!fields.start.value.trim())pick('start');
  }
}
const geo=window.VexorGeo;
const fragment=new URLSearchParams(location.hash.slice(1)), searchParams=new URLSearchParams(location.search);
const params=fragment.has('lat')||fragment.has('lon')?fragment:searchParams;
const named=params.has('lat')||params.has('lon');
const initialQuery=fragment.get('q')||searchParams.get('q')||'';
let incoming=null;
if(named)incoming=geo.read(params);
else if(initialQuery){
  try{
    const point=parsePoint(initialQuery.trim());
    if(point)incoming={lat:point[0],lon:point[1],name:fmtPoint(point),kind:'pin'};
    else destination(initialQuery.trim());
  }catch(e){status(e.message,true)}
}
if(named||initialQuery){
  for(const key of ['q','lat','lon','name','addr','id','kind','entrance','branch','destination'])searchParams.delete(key);
  history.replaceState(null,'',location.pathname+(searchParams.size?'?'+searchParams:''));
}
if(named&&!incoming)status('Некоректні координати. Виберіть об’єкт повторно.',true);
if(incoming){
  assign('end',{name:incoming.name,point:geo.ll(incoming),poi:incoming});
  if(map){map.setView(geo.ll(incoming),18,{animate:false});if(!isMobile())pins.end.openPopup()}
  try{
    const test=window.parent.vexorBranchTest;
    if(test&&window.frameElement?.id==='integratedNavigator'){
      const point=pins.end?.getLatLng();
      if(point&&test.sent.id===incoming.id&&test.sent.lat===incoming.lat&&test.sent.lon===incoming.lon)test.received={...incoming,lat:point.lat,lon:point.lng};
    }
  }catch{}
}

$('example').onclick=()=>{
  $('guide').close();
  reset();
  setText('start','50.26, 19.02');
  setText('end','50.27, 19.04');
  status('Приклад у Катовіце. Натисніть «Побудувати маршрут».');
  reveal($('build'));
};

if (new URLSearchParams(location.search).get("embedded") === "1") { document.body.classList.add("embedded"); document.getElementById("navigatorHome").hidden = true; }

let shared=null;
try{shared=window.parent.vexorOrigin}catch{}
if(geo.valid(shared)){
  assign('start',{name:'Вибраний старт',point:geo.ll(shared)});
  if(!initialQuery&&!named&&map)map.setView(geo.ll(shared),15);
}else if(!initialQuery&&!named&&!fields.start.value.trim())locate();
autoPick();
if(incoming)status(selected.start?'Перевірте фініш B і побудуйте маршрут.':'Оберіть старт або натисніть GPS. Фініш B вже позначено.');
