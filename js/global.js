(()=>{'use strict';const $=id=>document.getElementById(id);let locationEpoch=0;let pos=null,map=null,marker=null,layer=null,job=null;const categories=[['🛒','Supermarkets','shop','supermarket|discount|convenience|grocery'],['🏪','Shops','shop','.+'],['⛽','Fuel','amenity','fuel'],['🏨','Hotels','tourism','hotel|motel|hostel'],['🔧','Repair','shop','car_repair|tyres'],['🅿','Parking','amenity','parking'],['💊','Pharmacy','amenity','pharmacy'],['🏥','Hospital','amenity','hospital|clinic'],['🚓','Police','amenity','police'],['🍴','Food','amenity','restaurant|fast_food|cafe'],['🚻','Toilets','amenity','toilets'],['🚿','Showers','amenity','shower'],['🏛','Tourism','tourism','attraction|museum|viewpoint'],['🚌','Transport','highway','bus_stop'],['⚡','Charging','amenity','charging_station'],['🏧','ATM','amenity','atm'],['🚒','Fire station','amenity','fire_station']];const dict={uk:['Поруч зі мною','Пошук','Дозвольте GPS або виберіть точку на карті','Пошук об’єктів…','Немає результатів','Сервіс недоступний','Маршрут'],pl:['W pobliżu','Szukaj','Zezwól na GPS lub wybierz punkt','Wyszukiwanie…','Brak wyników','Usługa niedostępna','Trasa'],en:['Nearby','Search','Allow GPS or choose a map point','Searching…','No results','Service unavailable','Route'],de:['In der Nähe','Suchen','GPS erlauben oder Punkt wählen','Suche…','Keine Ergebnisse','Dienst nicht verfügbar','Route'],fr:['À proximité','Rechercher','Autorisez le GPS ou choisissez un point','Recherche…','Aucun résultat','Service indisponible','Itinéraire'],es:['Cerca de mí','Buscar','Permite GPS o elige un punto','Buscando…','Sin resultados','Servicio no disponible','Ruta'],zh:['附近','搜索','允许定位或选择地图位置','搜索中…','无结果','服务不可用','路线'],ar:['بالقرب مني','بحث','اسمح بالموقع أو اختر نقطة','جار البحث','لا نتائج','الخدمة غير متاحة','مسار']};const names={uk:['Супермаркети','Магазини','АЗС','Готелі','СТО','Паркінги','Аптеки','Лікарні','Поліція','Їжа','Туалети','Душові','Пам’ятки','Транспорт','Зарядки','Банкомати','Пожежні'],pl:['Supermarkety','Sklepy','Stacje paliw','Hotele','Warsztaty','Parkingi','Apteki','Szpitale','Policja','Jedzenie','Toalety','Prysznice','Atrakcje','Transport','Ładowarki','Bankomaty','Straż pożarna']};const lang=()=>dict[$('langSelect').value]||dict.en;function localize(){const l=lang();$('globalTitle').textContent=l[0];$('globalSearch').textContent=l[1];const old=$('globalCategory').value;$('globalCategory').replaceChildren(...categories.map((c,i)=>new Option(c[0]+' '+(names[$('langSelect').value]?.[i]||c[1]),i)));$('globalCategory').value=old||'0';if(!pos)$('globalStatus').textContent=l[2]};$('langSelect').addEventListener('change',localize);localize();if(window.L){map=L.map('globalMap').setView([0,0],2);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19}).addTo(map);layer=L.layerGroup().addTo(map);map.on('click',e=>setPoint(e.latlng.lat,e.latlng.wrap().lng,'Manual'));}function setPoint(lat,lon,source,countryCode){if(!geo.valid({lat,lon})){$('globalStatus').textContent='Некоректні координати';return}const frame=$('integratedNavigator');window.vexorBranchTest=null;
if(frame.hasAttribute('src')){if($('tab-map').classList.contains('active'))frame.src=frame.dataset.src;else frame.removeAttribute('src');}locationEpoch++;pos=[lat,lon];window.vexorOrigin={lat,lon};window.vexorLocalShops=[];$('localShopList').replaceChildren();$('globalCategory').value='0';document.dispatchEvent(new CustomEvent("vexor:position",{detail:{lat,lon,countryCode}}));$('globalStatus').textContent=source+' · '+lat.toFixed(5)+', '+lon.toFixed(5);if(map){if(marker)marker.remove();marker=L.circleMarker(pos,{radius:8,color:'#169c99'}).addTo(map);map.setView(pos,13,{animate:false})}search();}function locate(){const epoch=++locationEpoch;if(!navigator.geolocation){$('globalStatus').textContent=lang()[2];return}navigator.geolocation.getCurrentPosition(p=>{if(epoch===locationEpoch)setPoint(p.coords.latitude,p.coords.longitude,'GPS ±'+Math.round(p.coords.accuracy)+' m')},e=>{if(epoch!==locationEpoch)return;if(e.code===1){$('globalStatus').textContent=lang()[2];return}navigator.geolocation.getCurrentPosition(p=>{if(epoch===locationEpoch)setPoint(p.coords.latitude,p.coords.longitude,'GPS ±'+Math.round(p.coords.accuracy)+' m')},()=>{if(epoch===locationEpoch)$('globalStatus').textContent=lang()[2]},{timeout:12000,maximumAge:60000})},{enableHighAccuracy:true,timeout:15000,maximumAge:15000})}
const geo=window.VexorGeo;
function node(tag,text,cls){
  const n=document.createElement(tag);if(cls)n.className=cls;
  if(text!=null)n.textContent=text;return n;
}
function card(p,popup=false,local=false){
  const div=node('article',null,'geo-card');
  div.dataset.osm=p.id;
  const h=node('div',null,'geo-head');
  h.append(node('strong',p.name),node('span','По прямій · '+geo.distance(p.m)));
  div.append(h);
  geo.detail(p,div,false);
  const controls=node('div',null,'geo-actions');
  if(!popup&&map){
    const show=node('button','Показати на карті','btn btn-sm btn-outline');
    show.type='button';
    show.onclick=()=>{
      if(local)document.querySelector('[data-tab="tab-hub"]').click();
      if(local && !$('globalMap').getClientRects().length)return;
      map.invalidateSize({pan:false});
      map.setView(geo.ll(p),18,{animate:false});
      L.popup({maxWidth:245,autoPanPaddingTopLeft:[55,12],autoPanPaddingBottomRight:[12,12]}).setLatLng(geo.ll(p)).setContent(card(p,true)).openOn(map);
      $('globalMap').scrollIntoView({block:'center'});
    };
    controls.append(show);
  }
  const go=node('button',lang()[6],'btn btn-sm');
  go.type='button';go.onclick=()=>geo.open(p);controls.append(go);
  div.append(controls);return div;
}
function shops(list,message){
  window.vexorLocalShops=list.map(geo.shop);
  const holder=$('localShopList');
  holder.replaceChildren();
  if(message)holder.textContent=message;
  for(const p of list)holder.append(card(p,false,true));
  document.dispatchEvent(new Event('vexor:shops'));
}
function query(c,r,origin){
  const start='[out:json][timeout:18];nwr["'+c[2]+'"~"^('+c[3]+')$"](around:'+r+','+origin.lat+','+origin.lon+')';
  return c[2]==='shop'
    ?start+'->.near;.near out body center 150;node(w.near)["entrance"="main"];out body 300;'
    :start+';out center 150;';
}
async function search(){
  if(!pos){$('globalStatus').textContent=lang()[2];return}
  job?.abort();
  const ctrl=new AbortController();job=ctrl;
  const timer=setTimeout(()=>ctrl.abort(),22000);
  const origin={lat:pos[0],lon:pos[1]},index=Number($('globalCategory').value);
  const c=categories[index]||categories[0],r=Number($('globalRadius').value);
  const root=$('globalResults');
  root.textContent=lang()[3];
  if(map)map.closePopup();
  layer?.clearLayers();
  if(index===0)shops([],lang()[3]);
  try{
    const res=await fetch('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(query(c,r,origin)),{signal:ctrl.signal});
    if(!res.ok)throw Error('HTTP '+res.status);
    const data=await res.json();
    if(job!==ctrl)return;
    if(!Array.isArray(data.elements)||data.remark)throw Error('Overpass · неповна відповідь');
    const rows=geo.collect(data.elements,origin,r,c[1]).slice(0,40);
    if(index===0)shops(rows,rows.length?'':lang()[4]);
    root.replaceChildren();
    if(!rows.length)root.textContent=lang()[4];
    for(const p of rows){
      root.append(card(p));
      if(layer)L.marker(geo.ll(p),{title:p.name,alt:p.name}).bindPopup(()=>card(p,true),{maxWidth:245,autoPanPaddingTopLeft:[55,12],autoPanPaddingBottomRight:[12,12]}).addTo(layer);
    }
  }catch(e){
    if(job===ctrl){
      root.textContent=lang()[5]+' · '+(ctrl.signal.aborted?'Timeout':e.message);
      if(index===0)shops([],root.textContent);
    }
  }finally{clearTimeout(timer)}
}
$('globalLocate').onclick=locate;
$('globalSearch').onclick=search;
$('globalCategory').onchange=search;
$('globalRadius').onchange=()=>{
  $('opRadius').value=String(Number($('globalRadius').value)/1000);
  $('opRadius').dispatchEvent(new Event('change'));
};
$('opRadius').addEventListener('change',()=>{
  $('globalRadius').value=String(Number($('opRadius').value)*1000);
  $('globalCategory').value='0';search();
});

const countryCodes=["AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT", "AU", "AW", "AX", "AZ", "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ", "CA", "CC", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CU", "CV", "CW", "CX", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE", "EG", "EH", "ER", "ES", "ET", "FI", "FJ", "FK", "FM", "FO", "FR", "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY", "HK", "HM", "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IR", "IS", "IT", "JE", "JM", "JO", "JP", "KE", "KG", "KH", "KI", "KM", "KN", "KP", "KR", "KW", "KY", "KZ", "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MH", "MK", "ML", "MM", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ", "NA", "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ", "OM", "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PW", "PY", "QA", "RE", "RO", "RS", "RU", "RW", "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SY", "SZ", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "UM", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VI", "VN", "VU", "WF", "WS", "YE", "YT", "ZA", "ZM", "ZW"];const gc=$('geoCountry'),gm=$('geoMatches'),ga=$('geoApply');let matches=[],geoJob=0;function countries(){const old=gc.value;let dn;try{dn=new Intl.DisplayNames([$('langSelect').value||'en'],{type:'region'})}catch{dn=new Intl.DisplayNames(['en'],{type:'region'})}gc.replaceChildren(new Option('— Country —',''),...countryCodes.map(c=>[c,dn.of(c)]).sort((a,b)=>a[1].localeCompare(b[1])).map(([c,n])=>new Option(n,c)));gc.value=old||$('opCountry').value;}countries();$('langSelect').addEventListener('change',countries);function invalidate(){geoJob++;matches=[];gm.hidden=ga.hidden=true;}gc.onchange=invalidate;$('geoCity').oninput=invalidate;$('geoAddress').oninput=invalidate;$('geoFind').onclick=async()=>{invalidate();const token=geoJob,cc=gc.value,city=$('geoCity').value.trim(),address=$('geoAddress').value.trim();if(!cc||!city){$('geoMessage').textContent='Виберіть країну та місто / Select country and city';return}try{$('geoMessage').textContent='Searching…';const u=new URL('https://nominatim.openstreetmap.org/search');u.search=new URLSearchParams({q:[address,city].filter(Boolean).join(', '),countrycodes:cc.toLowerCase(),format:'jsonv2',addressdetails:'1',limit:'8'});const r=await fetch(u,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(token!==geoJob)return;matches=d.filter(x=>x.address?.country_code?.toUpperCase()===cc&&String(x.lat??'').trim()&&String(x.lon??'').trim()&&geo.valid({lat:Number(x.lat),lon:Number(x.lon)}));gm.replaceChildren(...matches.map((x,i)=>new Option(x.display_name,i)));gm.hidden=ga.hidden=!matches.length;$('geoMessage').textContent=matches.length?'Select location / Виберіть місце':'No results / Немає результатів';}catch(e){if(token===geoJob)$('geoMessage').textContent=e.message}};ga.onclick=()=>{const x=matches[Number(gm.value)];if(x)setPoint(Number(x.lat),Number(x.lon),x.display_name,x.address.country_code.toUpperCase())};locate();})();
