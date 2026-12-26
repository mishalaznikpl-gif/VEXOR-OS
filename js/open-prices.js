/*
 * Open Prices (Open Food Facts), ODbL 1.0; locations © OpenStreetMap contributors.
 * Only public offer fields are kept. Never store proof files, comments, owner or GPS.
 */
(() => {
  'use strict';
  const datePL = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Warsaw', year:'numeric', month:'2-digit', day:'2-digit' });
  const today = () => datePL.format(new Date());
  const ago = (date, end=today()) => (Date.parse(end)-Date.parse(date))/86400000;
  const isCode = s => /^\d{8,14}$/.test(s||'');
  const str = s => typeof s==='string' ? s.trim().slice(0,180) : '';
  const position = p => Array.isArray(p) && p.length===2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) &&
    Math.abs(p[0])<=180 && Math.abs(p[1])<=90 ? p : null;

  // A package and a kg are not interchangeable. Discount conditions and near-expiry
  // offers cannot be inferred reliably from a receipt, so omit them from estimates.
  function normalize(o) {
    const l=o?.location, p=o?.product || {}, code=o?.product_code;
    if (!l || !/^([A-Z]{2})$/.test(String(l.osm_address_country_code||'').toUpperCase()) || !/^[A-Z]{3}$/.test(o.currency||'') || o.type!=='PRODUCT' ||
        !isCode(code) || (p.code && code!==p.code) || o.duplicate_of!=null || o.price_is_discounted!==false ||
        o.discount_type || o.price_per && o.price_per!=='UNIT' || l.osm_tag_key!=='shop' || l.osm_tag_value==='mall') return null;
    const name=str(p.product_name)||str(o.product_name)||str(p.brands)||('Код '+code);
    return clean({country:String(l.osm_address_country_code).toUpperCase(),currency:o.currency,id:o.id,code,name,brand:str(p.brands),pack:str(p.quantity),
      tags:(Array.isArray(p.categories_tags)?p.categories_tags:[]).filter(s=>typeof s==='string'&&s.startsWith('en:')).slice(-16),
      store:str(l.osm_name)||str(l.osm_brand), branch:o.location_id, osmKey:window.VexorGeo.key(l.osm_type,l.osm_id), address:str(l.osm_display_name), city:str(l.osm_address_city)||str(l.osm_address_town)||str(l.osm_address_village)||str(l.osm_name),
      point:position([l.osm_lon,l.osm_lat]), date:o.date, price:o.price});
  }
  function clean(x) {
    if(!x || !Number.isSafeInteger(x.id) || x.id<1 || !Number.isSafeInteger(x.branch) || x.branch<1 ||
       !isCode(x.code) || !str(x.store) || !str(x.city) || !str(x.name) || !Number.isFinite(x.price) || x.price<=0 ||
       x.price>1000000 || !/^\d{4}-\d\d-\d\d$/.test(x.date) || !Number.isFinite(Date.parse(x.date)) ||
       new Date(x.date).toISOString().slice(0,10)!==x.date || x.date>today()) return null;
    return {country:x.country||'PL',currency:x.currency||'PLN',id:x.id,code:String(x.code),name:str(x.name),brand:str(x.brand),pack:str(x.pack),
      tags:Array.isArray(x.tags)?x.tags.slice(0,16).map(str):[],store:str(x.store),branch:x.branch,osmKey:window.VexorGeo.osm(x.osmKey),address:str(x.address),
      city:str(x.city),point:position(x.point),date:x.date,price:x.price};
  }
  const link=id=>'https://prices.openfoodfacts.org/api/v1/prices/'+id;
  const url=(codes=[],country='PL',currency='PLN',page=1)=>{
    const params=new URLSearchParams({currency,location__osm_address_country_code:country,order_by:'-date,-id',size:'100',page:String(page)});
    if(codes.length) params.set('product_code__in',codes.join(','));
    return 'https://prices.openfoodfacts.org/api/v1/prices?'+params;
  };
  const dedup=rows=>{
    const map=new Map();
    for(const o of rows.filter(Boolean)) {
      const key=o.code+':'+o.branch, prev=map.get(key);
      if(!prev || o.date>prev.date || o.date===prev.date && o.id>prev.id) map.set(key,o);
    }
    return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  };
  globalThis.VexorPL={today,ago,isCode,normalize,clean,url,dedup,link};
})();
