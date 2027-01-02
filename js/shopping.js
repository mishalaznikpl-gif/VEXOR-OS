(()=>{'use strict';const $=id=>document.getElementById(id);let items=[];try{items=JSON.parse(localStorage.getItem('vexor_shopping')||'[]');if(!Array.isArray(items))items=[]}catch{};items=items.filter(x=>x&&typeof x.product==='string').map(x=>({...x,priority:x.priority==='extra'?'extra':'main',unit:x.unit||'шт.'}));
const codeOK=s=>/^\d{8,14}$/.test(s||'');
const make=(tag,s,cls)=>{const e=document.createElement(tag);if(s!==undefined)e.textContent=s;if(cls)e.className=cls;return e};
const button=(s,aria,fn)=>{const b=make('button',s);b.type='button';b.onclick=fn;b.title=aria;b.setAttribute('aria-label',aria);return b};
function save(){
  try{localStorage.setItem('vexor_shopping',JSON.stringify(items))}catch{alert('Не вдалося зберегти кошик')}
  $('priceResults').replaceChildren();render();document.dispatchEvent(new Event('vexor:changed'));
}
window.vexorBasket=()=>items.map(x=>({...x}));
window.vexorAdd=(product,qty,unit,priority)=>{
  items.push({product,qty,unit,priority,price:null,shop:'',done:false});
  save();$('catalogStatus').textContent='Додано: '+product;
};
function render(){
  const root=$('shoppingList'),q=$('shoppingFilter').value.trim().toLowerCase();
  root.replaceChildren();
  for(const priority of ['main','extra']){
    const title=make('h3',priority==='main'?'Основні товари':'Додаткові товари');
    root.append(title);
    let shown=0;
    items.forEach((x,i)=>{
      if(x.priority!==priority||($('hideBought').checked&&x.done))return;
      if(q&&!(x.product+' '+(x.shop||'')+' '+(x.code||'')+' '+(window.vexorStoreNames?.(x)||'')).toLowerCase().includes(q))return;
      const row=make('div',undefined,'smart-row');
      const check=make('input');check.type='checkbox';check.checked=!!x.done;
      check.setAttribute('aria-label','Куплено '+x.product);check.onchange=()=>{x.done=check.checked;save()};
      const name=make('span',x.product,'basket-name');
      name.append(make('small',[x.pack,x.code,x.qty==null?'Без кількості':x.qty+' '+x.unit].filter(Boolean).join(' · ')));
      if(x.done)name.style.textDecoration='line-through';
      const brands=make('span',undefined,'brand-rank');brands.dataset.index=i;
      row.append(check,name,brands,button('Ред.','Редагувати: '+x.product,()=>pick(x.product,x.unit,i)),
        button('↔','Змінити пріоритет: '+x.product,()=>{x.priority=x.priority==='main'?'extra':'main';save()}),
        button('×','Видалити: '+x.product,()=>{items.splice(i,1);save()}));
      root.append(row);shown++;
    });
    if(!shown)title.hidden=true;
  }
  $('shoppingTotal').textContent=items.length?'Куплено: '+items.filter(x=>x.done).length+' / '+items.length:'Додайте товар із ціною або створіть свій список.';
  window.vexorRank?.();
}
window.vexorRender=render;
let editing=-1,name='',code='',pack='',original;
let selectedPath='';
function pick(product,unit,index=-1,barcode='',quantity='',retailPath=''){
  editing=index;original=items[index];name=product;
  code=codeOK(barcode)?String(barcode):original?.code||'';pack=quantity||original?.pack||'';
  selectedPath=retailPath||(!barcode&&original?.retailPath)||'';
  const binding=!!(barcode||retailPath)&&!!original;
  $('pickName').textContent=product;
  $('pickCode').textContent=selectedPath?'АТБ онлайн · '+(unit==='уп.'?'кількість цілих упаковок':'вага у кг')+(binding?' · Замість: '+original.product+' '+(original.qty??'—')+' '+original.unit:''):code?[pack,'Код '+code,'1 шт. = 1 упаковка',binding?'Замість: '+original.product+' · '+(original.qty??'—')+' '+original.unit:''].filter(Boolean).join(' · '):'';
  $('pickQty').value=original&&(!binding||original.unit===unit||selectedPath&&original.unit==='шт.'&&unit==='уп.')?original.qty??'':code||selectedPath?1:'';
  const integer=code||selectedPath&&unit==='уп.';$('pickQty').step=integer?'1':'any';$('pickQty').min=integer?'1':'0.001';
  $('pickUnit').value=code?'шт.':unit;$('pickUnit').disabled=!!(code||selectedPath);
  $('pickPriority').value=original?.priority||'main';
  $('pickApply').textContent=binding?'Вибрати цю упаковку':original?'Зберегти':'Додати до кошика';
  $('pickDialog').showModal();$('pickQty').focus();
}
window.vexorPick=pick;
$('pickCancel').onclick=()=>$('pickDialog').close();
$('pickForm').onsubmit=e=>{
  e.preventDefault();
  const qty=$('pickQty').value===''?null:Number($('pickQty').value),unit=$('pickUnit').value,priority=$('pickPriority').value;
  if(editing>=0 && (!original||items[editing]!==original)){$('pickDialog').close();return}
  const x=original||{price:null,shop:'',done:false};
  if(x.unit!==unit||x.code!==code){x.price=null;x.shop=''}
  Object.assign(x,{product:name,qty,unit,priority,code,pack,retailPath:selectedPath});
  if(!original)items.push(x);
  save();$('pickDialog').close();$('catalogStatus').textContent='Додано / оновлено: '+name;
  document.dispatchEvent(new CustomEvent('vexor:picked',{detail:{code,name}}));
};
$('shoppingForm').onsubmit=e=>{
  e.preventDefault();const product=$('product').value.trim();if(!product)return;
  items.push({product,code:codeOK(product)?product:'',shop:$('shop').value.trim(),
    price:$('price').value===''?null:Number($('price').value),qty:Number($('qty').value),unit:'шт.',priority:'main',done:false});
  save();e.target.reset();if(codeOK(product))document.dispatchEvent(new Event('vexor:typedcode'));
};
$('shoppingFilter').oninput=render;$('hideBought').onchange=render;render();
})();
