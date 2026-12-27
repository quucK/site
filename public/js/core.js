const locale=new Intl.DisplayNames([interfaceLanguage],{type:'region'}),money=new Intl.NumberFormat(interfaceLanguage,{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2});
const cName=c=>locale.of(c)||c;
const ico=name=>'<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><use href="#wf-icon-'+name+'"></use></svg>';
const transportIcon=t=>ico(t==='air'?'plane':'bus');
const countryBadge=c=>'<span class="country-code" title="'+esc(cName(c))+'">'+esc(c)+'</span>';
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const $=id=>document.getElementById(id),fmt=x=>money.format(x/100),options=()=>countries.map(c=>[c,cName(c)]).sort((a,b)=>a[1].localeCompare(b[1],interfaceLanguage)).map(([c,n])=>'<option value="'+c+'">'+esc(n)+' · '+c+'</option>').join('');
const dateFormatter=new Intl.DateTimeFormat(interfaceLanguage,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
function displayDate(s){try{return dateFormatter.format(new Date(s+'T00:00:00Z'))}catch{return s}}
function localDate(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const today=localDate(new Date()),tomorrow=localDate(new Date(Date.now()+86400000*2));
let data={routes:[],blocked:[],baseBlocked:[]},type='air',view='shop',searched=false,adminPage='prices',sort='price',adminFilter='',adminType='all',current=null,loading=true;
for(const id of ['from','to'])$(id).innerHTML=options();$('from').value='PL';$('to').value='FR';$('date').min=today;$('date').value=tomorrow;$('passengers').innerHTML=Array.from({length:9},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'</option>').join('');
const blocked=r=>r.type==='air'&&(data.blocked.includes(r.from)||data.blocked.includes(r.to));
