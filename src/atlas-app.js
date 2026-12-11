// ATLAS TRAVEL — portable offline domain logic. No network or UI dependencies.
const CATEGORIES = Object.freeze(['sightseeing','beaches','nature','food','culture','photo-spots','nightlife']);
const MONTHS = Object.freeze(['January','February','March','April','May','June','July','August','September','October','November','December']);
const METRICS = Object.freeze({
  expensiveness: {label:'Expensiveness',low:'Very inexpensive',high:'Very expensive'},
  popularity: {label:'Tourist popularity',low:'Little known',high:'Very popular'},
  ecoFriendliness: {label:'Eco-friendliness',low:'Low',high:'High'},
  crowdedness: {label:'Crowdedness',low:'Quiet',high:'Very crowded'},
  accessibility: {label:'Accessibility',low:'Difficult to access',high:'Easy to access'},
  physicalDifficulty: {label:'Physical difficulty',low:'Very easy',high:'Very demanding'},
  infrastructure: {label:'Infrastructure',low:'Limited',high:'Extensive'}
});
const {calculateBudget, integer, money} = AtlasBudget;
function formatRUB(value){return new Intl.NumberFormat('en-GB',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(value);}
// A missing metric is null, never 0 or a fabricated score. Editorial ratings require an explanation.
function validateMetric(metric){
  if(metric==null)return null;
  integer(metric.value,'metric.value',1,10);
  if(!['statistical','editorial','mixed'].includes(metric.method))throw new TypeError('Unknown metric method');
  if(typeof metric.explanation!=='string'||!metric.explanation.trim())throw new TypeError('Metric explanation required');
  if(metric.method!=='editorial'&&(!Array.isArray(metric.sources)||!metric.sources.length))throw new TypeError('Statistical or mixed metrics require sources');
  return metric;
}
function metricSegments(metric){const m=validateMetric(metric);return m?Array.from({length:10},(_,i)=>i<m.value):null;}
function filterPlaces(places,{countryId,cityId,categories=[],query=''}={}){
  const q=query.trim().toLowerCase();return places.filter(p=>(!countryId||p.countryId===countryId)&&(!cityId||p.cityId===cityId)&&(!categories.length||categories.some(c=>p.categories?.includes(c)))&&(!q||[p.name,p.description,...(p.tags??[])].some(s=>typeof s==='string'&&s.toLowerCase().includes(q))));
}
// Seasonal suitability is an editorial or sourced local score, not a weather forecast.
// Budget is a hard constraint. Unknown data is reported separately, never presented as a verified match.
function recommendDestinations(destinations,{month,interests=[],budget,days,people,tier='comfort',peoplePerRoom=2,reservePercent=10}){
  integer(month,'month',1,12);money(budget,'budget');integer(days,'days',1,365);integer(people,'people',1,100);
  const unique=[...new Set(interests)];if(unique.some(c=>!CATEGORIES.includes(c)))throw new TypeError('Unknown interest');
  const matches=[],excluded=[],unknown=[];
  for(const d of destinations){
    const rates=d.budgetTiers?.[tier];const season=d.seasons?.[month-1];
    if(!rates||season?.suitability==null||!Array.isArray(d.categories)||!['lodging','food','localTransport','activities','other'].every(k=>typeof rates[k]==='number'&&Number.isFinite(rates[k])&&rates[k]>=0)){unknown.push({id:d.id,reason:'Missing local budget, seasonal or category data'});continue;}
    integer(season.suitability,'season suitability',1,10);
    const cost=calculateBudget({days,people,peoplePerRoom,rates,reservePercent});
    if(cost.total>budget){excluded.push({id:d.id,reason:'Over budget',cost});continue;}
    const interestMatch=unique.length?unique.filter(c=>d.categories.includes(c)).length/unique.length:1;
    const score=Math.round((season.suitability/10*0.55+interestMatch*0.45)*100);
    matches.push({id:d.id,score,cost,seasonalSuitability:season.suitability,interestMatch});
  }
  matches.sort((a,b)=>b.score-a.score||a.cost.total-b.cost.total||a.id.localeCompare(b.id));return {matches,excluded,unknown};
}
function filterItineraries(itineraries,{countryId,days,people,budget,tier='comfort',peoplePerRoom=2,reservePercent=10}){
  integer(days,'days',1,365);integer(people,'people',1,100);money(budget,'budget');
  return itineraries.filter(i=>i.countryId===countryId&&i.days===days&&i.budgetTiers?.[tier]&&['lodging','food','localTransport','activities','other'].every(k=>typeof i.budgetTiers[tier][k]==='number'&&Number.isFinite(i.budgetTiers[tier][k])&&i.budgetTiers[tier][k]>=0)).map(i=>({...i,cost:calculateBudget({days,people,peoplePerRoom,rates:i.budgetTiers[tier],reservePercent})})).filter(i=>i.cost.total<=budget).sort((a,b)=>a.cost.total-b.cost.total);
}
// Only locally curated advice. Medical or entry advice must have a source and date; no automatic medical inference.
function packingChecklist(items,{month,categories=[]}){
  integer(month,'month',1,12);return items.filter(i=>(!i.months?.length||i.months.includes(month))&&(!i.categories?.length||i.categories.some(c=>categories.includes(c)))&&(!['medical','entry'].includes(i.type)||(i.source&&i.asOf))).map(i=>({...i}));
}

const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])), rub=n=>Math.round(n).toLocaleString('en-GB')+' ₽', catName=s=>s.split('-').map(x=>x[0].toUpperCase()+x.slice(1)).join(' '), allCats=CATEGORIES, colors=['#b36d46','#637f8f','#a36557','#668f77'], navs=['Home','Explore','World Map','Discover','Seasons','Trip Planner','Budget','Compare','Essentials','My Collection'];let page='Home',selected='0',cat='all',city='all',search='',profileTab='Overview',viewMode='list',mapMode='globe',mapCleanup=null,month=new Date().getMonth()+1;let saved=[];try{const stored=JSON.parse(localStorage.getItem('atlas.saved')||'[]');if(Array.isArray(stored))saved=stored.filter(id=>typeof id==='string')}catch{};const cBy=id=>DATA.find(c=>c.id===String(id)), places=DATA.flatMap(c=>c.places.map(p=>({...p,country:c.name,countryId:c.id})));const placeBy=id=>places.find(p=>p.id===id);const selectCountry=()=>DATA.map(c=>`<option value="${c.id}" ${c.id===selected?'selected':''}>${esc(c.name)}</option>`).join('');const btn=(label,action,cl='')=>`<button class="${cl}" onclick="${action}">${label}</button>`;const heading=(label,title,desc='')=>`<div class="eyebrow">${label}</div><h1 style="margin-top:14px">${title}</h1>${desc?`<p class="muted">${desc}</p>`:''}`;const tierRates=(c,t)=>Object.fromEntries(Object.entries(c.rates).map(([k,v])=>[k,Math.round(v*({economy:.65,comfort:1,premium:1.9}[t]||1)/50)*50]));const estimate=(c,d,p,t='comfort')=>calculateBudget({days:d,people:p,rates:tierRates(c,t)});const sourceNote='Budget rates and popularity/crowding are editorial planning estimates, not measured current prices or visitor counts. Seasonal guidance is broad and varies by region. Missing statistics are not invented.';

function bookmarkText(on,icon){return on?(icon?'♥':'♥ Saved'):(icon?'♡':'♡ Save');}
function bookmarkButton(id,name,icon=false){
 const on=saved.includes(id);
 return `<button type="button" class="${icon?'heart':'atlas-bookmark'}" data-save="${esc(id)}" aria-label="Bookmark ${esc(name)}" aria-pressed="${on}" onclick="event.stopPropagation();save(this.dataset.save)">${bookmarkText(on,icon)}</button>`;
}
function saveNotice(text=''){
 const e=$('#atlasSaveNotice');
 if(e&&e.textContent!==text)e.textContent=text;
}
function save(id){
 if(!placeBy(id)&&!cBy(id))return;
 const before=saved.includes(id),next=before?saved.filter(x=>x!==id):[...saved,id];
 try{localStorage.setItem('atlas.saved',JSON.stringify(next));}
 catch{saveNotice(before?'Bookmark not removed. This browser blocked storage.':'Bookmark not saved. This browser blocked storage.');return;}
 saved=next;saveNotice();
 for(const button of document.querySelectorAll('[data-save]')){
  const on=saved.includes(button.dataset.save);
  button.setAttribute('aria-pressed',String(on));
  button.textContent=bookmarkText(on,button.classList.contains('heart'));
 }
 if(page==='My Collection')refreshCollectionAfterSave(id);
}

function atlasIcon(type){
 const paths={sightseeing:'<path d="M3 21h18M4 10h16L12 3 4 10zM6 10v8m4-8v8m4-8v8m4-8v8"/>',beaches:'<path d="M2 19c4-3 6 3 10 0s6 3 10 0M12 14l3-10M5 10c2-6 10-8 15-2l-15 2z"/>',nature:'<path d="M2 20 9 7l4 7 3-5 6 11H2zM7 11l2-4 3 5"/>',food:'<path d="M4 3v7c0 3 6 3 6 0V3M7 3v18M17 3c-3 4-3 8 0 9h2V3h-2zm2 9v9"/>',culture:'<path d="M3 6l9-3 9 3v14l-9-3-9 3V6zm9-3v14"/>','photo-spots':'<rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="4"/><path d="M8 6l2-3h4l2 3"/>',nightlife:'<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11zM18 3v6m-3-3h6"/>',map:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7h14M5 17h14"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h3m3 0h3m-9 4h3"/>',route:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h9a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h9"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M21 10h-6a3 3 0 0 0 0 6h6M16 13h.1M6 5l11-3"/>'};
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[type]||paths.map)+'</svg>';
}

function atlasActionIcon(type){
 const icons={'diagonal': 'M6 18 18 6m-8 0h8v8', 'left': 'M19 12H5m7-7-7 7 7 7', 'right': 'M5 12h14m-7-7 7 7-7 7', 'expand': 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5', 'close': 'm6 6 12 12M18 6 6 18'};
 return '<svg class="atlas-action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+icons[type]+'"/></svg>';
}
const actionLabel=(text,direction='diagonal')=>'<span>'+text+'</span>'+atlasActionIcon(direction);

let galleryIndex=0,galleryRegion='',galleryTheme='',galleryLayout='strip',atlasPhotosEnabled=true;
try{atlasPhotosEnabled=localStorage.getItem('atlas.photos')!=='off'}catch{}
function atlasPhoto(c,p){return ATLAS_PHOTOS.find(x=>!x.asset&&(p?x.place===p.id:x.country===c.id))}
function photoImage(p,extra='',thumbnail=false,defer=false,eager=false){
 if(!p||!atlasPhotosEnabled)return '';
 const local=typeof atlasOfflinePhotoURL==='function';
 const pending=defer&&(Boolean(p.thumbUrl)||local)&&typeof IntersectionObserver==='function';
 const src=pending&&local?'':thumbnail&&p.thumbUrl?p.thumbUrl:p.url;
 const media=pending&&local?'data-offline-photo=""':(pending?'data-deferred-src':'src')+'="'+esc(src)+'"';
 return '<img class="atlas-photo '+extra+'" data-photo-id="'+esc(p.place)+'" '+(p.asset?'data-photo-asset="'+esc(p.asset)+'" ':'')+media+' alt="'+esc(p.title)+'" loading="'+(pending||eager?'eager':'lazy')+'"'+(eager?' fetchpriority="high"':'')+' decoding="async" referrerpolicy="no-referrer" onerror="atlasPhotoError(this)" data-fallback="'+esc(thumbnail&&p.thumbUrl?p.url:'')+'">';
}
// Hero and its small credit rail make the same selection, so one transfer serves both.
function guideCoverImage(p,eager=false){
 const image=photoImage(p,'',false,false,eager);
 if(!image||!p.coverUrl)return image;
 const compact='(max-width:420px) and (max-resolution:2dppx), (min-width:851px) and (max-width:1500px) and (max-resolution:1dppx)';
 return '<picture><source media="'+compact+'" srcset="'+esc(p.coverUrl)+'">'+image+'</picture>';
}
function atlasPhotoError(img){const source=img.parentElement?.querySelector(':scope > source');if(source){source.remove();return;}const fallback=img.dataset.fallback;if(fallback&&!img.dataset.retried){img.dataset.retried='1';img.src=fallback;}else{const parent=img.parentElement;img.remove();if(parent&&parent.classList.contains('viewer-image'))parent.classList.add('photo-unavailable')}}
function photoCredit(p){return p?'<span class="photo-credit"><a href="'+esc(p.source)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">'+esc(p.title)+' · '+esc(p.author)+'</a> · <a href="'+esc(p.licenseUrl)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">'+esc(p.license)+'</a> · resized for web · display may crop'+(p.subjectCredit?' · '+esc(p.subjectCredit):'')+'</span>':''}
let homePhotoCreditsOpen=false,photoPreferenceSaved=true;
function photoSettings(trigger=null){
 const homeMode=page==='Home'&&trigger?.id==='homeMediaToggle';
 const anchor=homeMode?trigger.getBoundingClientRect().top:null;
 const query=homeMode?$('#homeQuery')?.value:null;
 const strip=homeMode?$('#atlasGallery .gallery-strip')?.scrollLeft:null;
 if(page==='Home'){
  homeBrief=homeBriefHistory();
  homeEditionArchiveOpen=$('#homeEditionArchive')?.open===true;
  homePhotoCoverageOpen=$('#homePhotoCoverage')?.open===true;
  const credits=$('.home-photo-credits');
  if(credits)homePhotoCreditsOpen=credits.open;
 }
 atlasPhotosEnabled=!atlasPhotosEnabled;
 try{
  localStorage.setItem('atlas.photos',atlasPhotosEnabled?'on':'off');
  photoPreferenceSaved=true;
 }catch{photoPreferenceSaved=false}
 // Swapping the entire media edition must not animate the anchor out of place.
 render(!homeMode);
 if(homeMode){
  if(query!==null&&query!==undefined)$('#homeQuery').value=query;
  const rail=$('#atlasGallery .gallery-strip');
  if(rail&&strip!==null&&strip!==undefined)rail.scrollLeft=strip;
  const toggle=$('#homeMediaToggle');
  revealAtlasAction(toggle,toggle.closest('.home-media-control'),anchor);
  storeNavigation();
 }
}

let viewerReturnFocus=null,viewerStartX=null,viewerSoloIndex=null,viewerGridIndex=null,viewerCountryIndices=null;
function openPhotoViewer(index=galleryIndex, trigger=null, fromGrid=false, countryIndices=null){
 if(!atlasPhotosEnabled||!ATLAS_PHOTOS[index])return;
 viewerCountryIndices=countryIndices;
 viewerGridIndex=fromGrid||countryIndices?index:null;
 viewerSoloIndex=trigger&&!fromGrid&&!countryIndices?index:null;
 if(viewerSoloIndex===null&&viewerGridIndex===null)galleryIndex=index;
 viewerStartX=null;
 viewerReturnFocus=trigger||document.activeElement;
 const el=$('#photoViewer');
 showPhotoViewer();
 if(typeof el.showModal==='function'){if(!el.open)el.showModal()}else el.setAttribute('open','');
 document.body.classList.add('viewer-open');
 $('#photoClose').focus();
}
function resetPhotoViewer(){
 document.body.classList.remove('viewer-open');
 const opener=viewerReturnFocus?.isConnected?viewerReturnFocus:viewerReturnFocus&&viewerSoloIndex===null?$('#atlasGallery [aria-label="View full photograph"]'):null;
 opener?.focus({preventScroll:true});
 viewerReturnFocus=null;viewerStartX=null;viewerSoloIndex=null;viewerGridIndex=null;viewerCountryIndices=null;
}
function closePhotoViewer(){
 const el=$('#photoViewer');
 if(el.open&&typeof el.close==='function')el.close();else el.removeAttribute('open');
 resetPhotoViewer();
}
function showPhotoViewer(){
 setShortlistMessage($('#viewerStopStatus'),'');
 const solo=viewerSoloIndex!==null,index=viewerSoloIndex??viewerGridIndex??galleryIndex,p=ATLAS_PHOTOS[index],indices=viewerCountryIndices??galleryIndices();
 $('.viewer-actions').hidden=solo||indices.length<2;
 syncViewerStops();
 const guide=$('#viewerGuide');
 guide.hidden=solo||!placeBy(p.place)||(page==='Place'&&p.place===currentPlace);
 $('#photoViewerBody').innerHTML='<div class="viewer-image"><div class="viewer-fallback">Image unavailable · '+esc(p.title)+'</div>'+photoImage(p,'viewer-photo')+'</div><div class="viewer-caption"><div><h2>'+esc(p.title)+'</h2>'+photoCredit(p)+'</div>'+(solo?'':'<span class="viewer-count">'+(indices.indexOf(index)+1)+' / '+indices.length+'</span>')+'</div>';
}
function viewerPlace(){
 const photo=ATLAS_PHOTOS[viewerSoloIndex??viewerGridIndex??galleryIndex];
 return photo&&placeBy(photo.place);
}
function syncViewerStops(){
 const p=viewerPlace(),save=$('#viewerSaveStop'),plan=$('#viewerPlanStops');
 const offered=!!p&&['Home','Country','Place'].includes(page);
 const count=offered?countryShortlist(p.countryId).length:0;
 if(plan===document.activeElement&&!count&&offered)save.focus();
 save.hidden=!offered;plan.hidden=!count;
 if(!offered)return;
 const on=tripShortlist.includes(p.id);
 save.textContent=on?'✓ Saved':'+ Save stop';
 save.setAttribute('aria-pressed',String(on));
 save.setAttribute('aria-label','Shortlist '+p.name);
 plan.textContent='Plan ('+count+')';
 plan.setAttribute('aria-label','Plan '+cBy(p.countryId).name+' shortlist ('+count+')');
}
function toggleViewerStop(){
 if(!$('#photoViewer').open||$('#viewerSaveStop').hidden)return;
 const p=viewerPlace();
 if(!p)return;
 toggleTripShortlist(p.id,$('#viewerSaveStop'),$('#viewerStopStatus'));
 syncViewerStops();
}
function planViewerStops(){
 if(!$('#photoViewer').open||$('#viewerPlanStops').hidden)return;
 const p=viewerPlace();
 if(!p||!countryShortlist(p.countryId).length)return;
 closePhotoViewer();
 startShortlistPlan(p.countryId);
}
function viewerStep(n){
 if(viewerSoloIndex!==null)return;
 const indices=viewerCountryIndices??galleryIndices();
 if(indices.length<2)return;
 if(viewerGridIndex!==null){
  viewerGridIndex=nextGalleryIndex(indices,viewerGridIndex,n);
  showPhotoViewer();
 }else{
  moveGalleryIndex(n);showPhotoViewer();showGallery(false,true);
 }
}
function openViewerGuide(){
 if(!$('#photoViewer').open||viewerSoloIndex!==null)return;
 const photo=ATLAS_PHOTOS[viewerGridIndex??galleryIndex];
 const place=photo&&placeBy(photo.place);
 if(!place||(page==='Place'&&place.id===currentPlace))return;
 const source=viewerCountryIndices
  ?[...document.querySelectorAll('.country-postcard')].find(card=>card.dataset.guidePlace===photo.place)
  :viewerGridIndex!==null
  ?[...document.querySelectorAll('#atlasGallery .gallery-grid-card')].find(card=>card.dataset.photoId===photo.place)
  :$('#atlasGallery .gallery-scene');
 closePhotoViewer();
 openPlace(place.id,source);
}
function initPhotoViewer(){
 const el=$('#photoViewer');
 el.addEventListener('cancel',e=>{e.preventDefault();closePhotoViewer()});
 el.addEventListener('close',()=>{if(!el.open)resetPhotoViewer()});
 el.addEventListener('keydown',e=>{if(viewerSoloIndex!==null)return;if(e.key==='ArrowRight'){e.preventDefault();viewerStep(1)}if(e.key==='ArrowLeft'){e.preventDefault();viewerStep(-1)}});
 el.addEventListener('pointerdown',e=>{if(viewerSoloIndex===null&&e.pointerType==='touch'&&e.target.closest('.viewer-image'))viewerStartX=e.clientX});
 el.addEventListener('pointerup',e=>{if(viewerStartX!==null){const delta=e.clientX-viewerStartX;viewerStartX=null;if(Math.abs(delta)>50)viewerStep(delta<0?1:-1)}});
 el.addEventListener('pointercancel',()=>viewerStartX=null);
}
function guidePhotoRail(p,placeCover=false){
 if(!p||!atlasPhotosEnabled)return '';
 return `<div class="guide-photo-rail"><div class="guide-photo-thumb" aria-hidden="true">${placeCover?guideCoverImage(p):photoImage(p)}</div><div><div class="eyebrow">From the photo atlas</div><strong>${esc(p.title)}</strong>${photoCredit(p)}</div><button class="guide-photo-trigger" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(p)},this)">${atlasActionIcon('expand')} <span>View full photograph</span></button></div>`;
}
function updateMobileNav(){let el=$('#mobileNav');if(!el)return;let items=[['Home','map','Home'],['Explore','sightseeing','Explore'],['World Map','map','Map'],['Trip Planner','route','Plan'],['My Collection','photo-spots','Saved']];el.innerHTML=items.map(([target,icon,label])=>{
 const active=atlasSectionActive(target);
 return `<button type="button" class="${active?'active':''}"${active?' aria-current="page"':''} onclick="go('${target}')" aria-label="${label}">${atlasIcon(icon)}<span>${label}</span></button>`;
 }).join('')}

function galleryRegions(){return [...new Set(ATLAS_PHOTOS.map(p=>cBy(p.country).region))].sort((a,b)=>a.localeCompare(b,'en'))}
function galleryIndices(region=galleryRegion,theme=galleryTheme){
 return ATLAS_PHOTOS.flatMap((p,i)=>!p.asset&&(!region||cBy(p.country)?.region===region)&&(!theme||placeBy(p.place)?.category===theme)?[i]:[]);
}
function nextGalleryIndex(indices,index,n){
 if(!indices.length)return index;
 const current=Math.max(0,indices.indexOf(index));
 return indices[(current+n+indices.length)%indices.length];
}
function moveGalleryIndex(n){
 galleryIndex=nextGalleryIndex(galleryIndices(),galleryIndex,n);
}
function galleryStep(n){moveGalleryIndex(n);showGallery(false,true)}
function selectGalleryRegion(region){
 if(region===galleryRegion||region&&!galleryRegions().includes(region))return;
 galleryRegion=region;showGallery(true);
}
function selectGalleryTheme(theme){
 if(theme===galleryTheme||theme&&!allCats.includes(theme))return;
 galleryTheme=theme;showGallery(true);
}
function clearGalleryFilters(){
 galleryRegion='';galleryTheme='';showGallery(true);
 $('#atlasGallery [data-gallery-theme=""]')?.focus({preventScroll:true});
 storeNavigation();
}
function galleryFilters(){
 const regions=['',...galleryRegions()].map(region=>{
  const label=region||'All regions',count=galleryIndices(region).length;
  return `<button type="button" class="gallery-filter" data-gallery-region="${esc(region)}" aria-label="${esc(label)}, ${count} ${count===1?'postcard':'postcards'}" aria-pressed="${region===galleryRegion}" onclick="selectGalleryRegion(this.dataset.galleryRegion)"><span>${esc(label)}</span><b aria-hidden="true">${count}</b></button>`;
 }).join('');
 const themes=['',...allCats].map(theme=>{
  const label=theme?catName(theme):'All interests',count=galleryIndices(galleryRegion,theme).length;
  return `<button type="button" class="gallery-theme" data-gallery-theme="${esc(theme)}" aria-label="${esc(label)}, ${count} ${count===1?'postcard':'postcards'}" aria-pressed="${theme===galleryTheme}" onclick="selectGalleryTheme(this.dataset.galleryTheme)">${atlasIcon(theme||'map')}<span>${esc(label)}</span><b aria-hidden="true">${count}</b></button>`;
 }).join('');
 return '<div class="gallery-themes" role="group" aria-label="Filter postcards by interest"><div class="gallery-chapter-title"><div class="eyebrow">From the photo atlas</div><strong>Find a scene worth the trip.</strong></div><div class="gallery-theme-list">'+themes+'</div></div><div class="gallery-filters" role="group" aria-label="Filter postcards by region"><div class="eyebrow">'+atlasIcon('map')+' Browse postcards</div><div class="gallery-filter-list">'+regions+'</div></div>';
}

function galleryStrip(indices){
 return '<div class="gallery-strip" aria-label="Photographic destinations">'+indices.map(i=>{
  const p=ATLAS_PHOTOS[i],c=cBy(p.country),place=placeBy(p.place),active=i===galleryIndex;
  return `<button class="gallery-thumb ${active?'active':''}" data-photo-id="${esc(p.place)}" aria-label="View ${esc(p.title)}" aria-pressed="${active}" onclick="galleryIndex=${i};showGallery(false,true)">${profileArt(c,place,false)}${photoImage(p,'',true,true)}<span class="thumb-label">${esc(place?.name||c.name)}</span></button>`;
 }).join('')+'</div>';
}
function selectGalleryLayout(layout){
 if(!['strip','grid'].includes(layout)||layout===galleryLayout)return;
 galleryLayout=layout;showGallery();
}
function galleryBrowse(indices){
 const mode=atlasPhotosEnabled?galleryLayout:'strip';
 const controls='<div class="gallery-layout" role="group" aria-label="Gallery layout"><span>'+indices.length+' '+(indices.length===1?'postcard':'postcards')+'</span>'+
 [['strip','Filmstrip'],['grid','Photo grid']].map(([key,label])=>`<button type="button" aria-pressed="${mode===key}" aria-label="${label}" onclick="selectGalleryLayout('${key}')">${label}</button>`).join('')+'</div>';
 if(mode==='strip')return (atlasPhotosEnabled?controls:'')+galleryStrip(indices);
 const tiles=indices.map(i=>{
  const p=ATLAS_PHOTOS[i],country=cBy(p.country),place=placeBy(p.place);
  return `<article class="gallery-grid-entry"><button type="button" class="gallery-grid-card" data-photo-id="${esc(p.place)}" aria-label="Open photograph: ${esc(p.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${i},this,true)"><span class="gallery-grid-media">${photoImage(p,'',true,true)}</span><span class="gallery-grid-caption"><span class="gallery-grid-country">${esc(country.name)}${place?' · '+esc(catName(place.category)):''}</span><strong>${esc(place?.name||p.title)}</strong></span>${atlasActionIcon('expand')}</button>${place?`<a class="gallery-grid-guide" data-gallery-guide="${esc(place.id)}" href="#/place/${esc(place.id)}" aria-label="Read the ${esc(place.name)} place guide" onclick="if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();this.focus({preventScroll:true});openPlace(this.dataset.galleryGuide,this.closest('.gallery-grid-entry').querySelector('.gallery-grid-card'))}">${actionLabel('Place guide')}</a>`:''}</article>`;
 }).join('');
 return controls+'<div class="gallery-grid" role="group" aria-label="Postcard photo grid">'+tiles+'</div>';
}
function observeDeferredPhotos(container){
 const images=container?.querySelectorAll('img[data-deferred-src],img[data-offline-photo]');
 if(!images?.length)return null;
 // Also clips the gallery to its horizontally scrollable rail.
 const observer=new IntersectionObserver((entries,seen)=>{
  for(const {isIntersecting,target:img} of entries){
   if(!isIntersecting||!img.isConnected)continue;
   const src=img.hasAttribute('data-offline-photo')
    ?ATLAS_PHOTOS.find(p=>(p.asset??p.place)===(img.dataset.photoAsset??img.dataset.photoId))?.url
    :img.dataset.deferredSrc;
   if(src)img.src=src;
   img.removeAttribute('data-offline-photo');
   img.removeAttribute('data-deferred-src');
   seen.unobserve(img);
  }
 },{rootMargin:'160px 0px'});
 images.forEach(img=>observer.observe(img));
 return observer;
}
let galleryThumbObserver=null,catalogThumbObserver=null,homeEditorialObserver=null,homeChapterObserver=null,countryEditionObserver=null,homeEditionObserver=null,homeEditionIndexObserver=null,cityDeskObserver=null,placeStoryObserver=null;
function stopGalleryThumbs(){
 galleryThumbObserver?.disconnect();
 galleryThumbObserver=null;
}
function stopCatalogThumbs(){
 catalogThumbObserver?.disconnect();
 catalogThumbObserver=null;
}
function galleryDepth(){if(!matchMedia('(min-width:1180px) and (hover:hover) and (prefers-reduced-motion:no-preference)').matches)return;const el=$('#atlasGallery .gallery-scene'),img=el?.querySelector('.gallery-photo');if(!img)return;el.onpointermove=e=>{const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;img.style.transform='scale(1.035) translate('+(-x*10)+'px,'+(-y*8)+'px)'};el.onpointerleave=()=>{img.style.transform=''}}

function galleryTripBar(c,p){
 return `<section class="gallery-trip-bar" aria-label="Plan from the photo atlas"><div><div class="eyebrow">From photograph to itinerary</div><strong>${esc(c.name)} trip shortlist</strong><p>Keep this stop while you browse. Plan your saved places together.</p></div><div class="gallery-trip-actions">${shortlistToggleMarkup(p,'data-gallery-return="save"')}${shortlistLaunchMarkup(c,'data-gallery-return="plan"')}</div><span class="atlas-visually-hidden" role="status" id="galleryTripStatus"></span></section>`;
}
function showGallery(filterChanged=false,loadCover=false){
 const el=$('#atlasGallery');if(!el)return;
 stopGalleryThumbs();
 const railOffset=filterChanged?0:el.querySelector('.gallery-strip')?.scrollLeft??0;
 const prior=document.activeElement,hasFocus=el.contains(prior);
 const focusLabel=hasFocus&&prior.getAttribute('aria-label'),focusPhoto=hasFocus&&prior.dataset.photoId;
 const focusRegion=hasFocus?prior.dataset.galleryRegion:undefined,focusTheme=hasFocus?prior.dataset.galleryTheme:undefined;
 const indices=galleryIndices();
 if(indices.length&&!indices.includes(galleryIndex))galleryIndex=indices[0];
 const p=indices.length?ATLAS_PHOTOS[galleryIndex]:null,c=p&&cBy(p.country),place=p&&placeBy(p.place);
 const position=String(indices.indexOf(galleryIndex)+1).padStart(2,'0')+' / '+String(indices.length).padStart(2,'0');
 el.innerHTML=galleryFilters()+(p?'<div class="gallery-scene"><div class="gallery-fallback">'+profileArt(c,null,false)+'</div>'+photoImage(p,'gallery-photo',false,!loadCover,loadCover)+'<div class="gallery-shade"></div><div class="gallery-copy"><div class="eyebrow" aria-live="polite">'+esc(galleryRegion||'Postcards from the world')+' · '+position+'</div><h2>'+esc(c.name)+'</h2><p>'+esc(p.title)+'</p><div class="gallery-destinations">'+(place?btn(actionLabel('Explore this place'),"openPlace('"+place.id+"',this)",'rust'):'')+btn('Country guide',"openCountry('"+c.id+"',this)",place?'':'rust')+'</div></div><div class="gallery-controls">'+(atlasPhotosEnabled?'<button data-gallery-return="expand" aria-label="View full photograph" onclick="openPhotoViewer()">'+atlasActionIcon('expand')+'</button>':'')+(indices.length>1?'<button aria-label="Previous photograph" onclick="galleryStep(-1)">'+atlasActionIcon('left')+'</button><button aria-label="Next photograph" onclick="galleryStep(1)">'+atlasActionIcon('right')+'</button>':'')+'</div></div><div class="gallery-meta">'+(atlasPhotosEnabled?photoCredit(p):'<span class="fine">Offline illustration</span>')+'</div>'+(place&&atlasPhotosEnabled?galleryTripBar(c,place):'')+galleryBrowse(indices):'<div class="gallery-no-scenes"><h2>No postcards in this selection.</h2><p>Choose another interest or region to see the available photographs.</p><button type="button" onclick="clearGalleryFilters()">Clear photo filters</button></div>');
 const img=el.querySelector('.gallery-photo');
 if(img){
  const show=()=>img.decode().then(()=>img.classList.add('is-ready'),()=>{});
  if(img.hasAttribute('src'))show();else img.addEventListener('load',show,{once:true});
 }
 if(focusRegion!==undefined||focusTheme!==undefined||focusPhoto||focusLabel){
  const button=[...el.querySelectorAll('button')].find(x=>focusRegion!==undefined?x.dataset.galleryRegion===focusRegion:focusTheme!==undefined?x.dataset.galleryTheme===focusTheme:focusPhoto?x.dataset.photoId===focusPhoto:x.getAttribute('aria-label')===focusLabel);
  button?.focus({preventScroll:true});
 }
 const rail=el.querySelector('.gallery-strip'),active=rail?.querySelector('.active');
 if(active){
  rail.scrollLeft=railOffset;
  const box=rail.getBoundingClientRect(),card=active.getBoundingClientRect();
  if(card.left<box.left||card.right>box.right)rail.scrollLeft+=card.left-box.left-(box.width-card.width)/2;
 }
 galleryThumbObserver=observeDeferredPhotos(el);galleryDepth();if(!restoringHistory)storeNavigation();
}

const atlasCountrySketches=new Map();
function atlasCountrySketch(c){
 if(atlasCountrySketches.has(c.id))return atlasCountrySketches.get(c.id);
 const x0=275,y0=106,sy=9.4,sx=sy*Math.max(.52,Math.cos(c.lat*Math.PI/180));
 const paths=[];
 for(const raw of POLYS){
  const poly=unwrapPolygon(raw);
  for(const off of [-360,0,360]){
   const pts=poly.map(([lon,lat])=>[x0+(lon+off-c.lon)*sx,y0+(c.lat-lat)*sy]);
   if(!pts.some(([x])=>x>=0)||!pts.some(([x])=>x<=480)||!pts.some(([,y])=>y>=0)||!pts.some(([,y])=>y<=220))continue;
   paths.push(pts.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join('')+'Z');
  }
 }
 const grid=[];
 for(let lon=Math.ceil((c.lon-x0/sx)/5)*5;lon<=c.lon+(480-x0)/sx;lon+=5){
  const x=(x0+(lon-c.lon)*sx).toFixed(1);grid.push('M'+x+' 0V220');
 }
 for(let lat=Math.ceil((c.lat-(220-y0)/sy)/5)*5;lat<=c.lat+y0/sy;lat+=5){
  const y=(y0+(c.lat-lat)*sy).toFixed(1);grid.push('M0 '+y+'H480');
 }
 const coord=(d,neg,pos)=>Math.abs(d).toFixed(2)+'° '+(d<0?neg:pos);
 const svg=`<svg class="atlas-map-sketch" viewBox="0 0 480 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <rect width="480" height="220" fill="#203f3c"/>
 <g fill="#4a6150" stroke="#92a18a" stroke-width=".75"><path d="${paths.join('')}"/></g>
 <path d="${grid.join('')}" stroke="#c0cead" stroke-width=".55" opacity=".38"/>
 <g fill="none" stroke="#f1d4a0">
  <circle cx="${x0}" cy="${y0}" r="16" stroke-opacity=".38"/><circle cx="${x0}" cy="${y0}" r="8" stroke-opacity=".85"/>
  <path d="M${x0-20} ${y0}h8m24 0h8M${x0} ${y0-20}v8m0 24v8" stroke-opacity=".62"/>
 </g><circle cx="${x0}" cy="${y0}" r="3" fill="#ffd7a0"/>
 <path d="M148 87v32m-7-22 7-10 7 10" fill="none" stroke="#f1d4a0" stroke-width="1.25" opacity=".85"/>
 <text x="148" y="80" text-anchor="middle" fill="#fff1d2" font-family="system-ui,sans-serif" font-size="8">N</text>
 <text x="${x0}" y="${y0+33}" text-anchor="middle" fill="#fff1d2" paint-order="stroke" stroke="#203f3c" stroke-width="2.5" font-family="monospace" font-size="9">${coord(c.lat,'S','N')} · ${coord(c.lon,'W','E')}</text>
 </svg>`;
 atlasCountrySketches.set(c.id,svg);
 return svg;
}
function art(c,p,includePhoto=true,thumbnail=true,catalog=false,deferPhoto=false,placeCover=false){
 const styles={beaches:['#6d9ba4','#c8d7ce','#34656d'],nature:['#527366','#b7c8a9','#284f42'],culture:['#a68b70','#e3c9a0','#705746'],food:['#b17c5d','#f1ce98','#795542'],nightlife:['#48546d','#d5b3b2','#253447'],'photo-spots':['#74868c','#d9c4a0','#435b65'],sightseeing:['#858574','#ded6bc','#4f6454']};
 const regions={'Asia':'culture','Europe':'sightseeing','Europe / Asia':'nature','North America':'photo-spots','South America':'nature','Africa':'beaches','Oceania':'beaches','Middle East':'culture'};
 const cat=p?.category||regions[c.region]||'nature',palette=styles[cat],id=p?.id||c.id,seed=[...id].reduce((a,x)=>a+x.charCodeAt(0),0),sunX=240+seed%100,shift=(seed%7-3)*9;
 const sky='<rect width="480" height="220" fill="'+palette[0]+'"/><circle cx="'+sunX+'" cy="58" r="35" fill="'+palette[1]+'" opacity=".9"/>';
 let scene='';
 if(cat==='beaches')scene='<path d="M0 113 Q100 96 190 115 T480 106V220H0Z" fill="'+palette[2]+'"/><path d="M0 156 Q100 129 240 158 T480 144V220H0Z" fill="'+palette[1]+'" opacity=".75"/><path d="M0 169 Q100 142 240 171 T480 157M0 123Q100 106 240 128T480 120" stroke="#fff9e9" stroke-width="2" fill="none" opacity=".65"/><path d="M0 190Q180 152 480 199V220H0Z" fill="#e1c59c"/>';
 else if(cat==='culture'||cat==='sightseeing')scene='<g fill="'+palette[2]+'"><path d="M0 181V135H65V103H116V181ZM332 183V120H397V93H455V183Z" opacity=".65"/><path d="M92 182V105H388V182Z"/><path d="M75 110 240 38 405 110Z"/><path d="M82 182H398V194H82Z"/></g><g stroke="'+palette[1]+'" stroke-width="9" opacity=".86"><path d="M126 120v58m48-58v58m66-58v58m66-58v58m48-58v58"/></g><path d="M0 194H480V220H0Z" fill="#344c40"/>';
 else if(cat==='food')scene='<circle cx="240" cy="149" r="88" fill="'+palette[2]+'" opacity=".65"/><circle cx="240" cy="145" r="74" fill="'+palette[1]+'"/><circle cx="240" cy="145" r="58" fill="#e9b574"/><g fill="#a14d37"><ellipse cx="219" cy="124" rx="19" ry="12"/><ellipse cx="266" cy="153" rx="21" ry="13"/><ellipse cx="213" cy="169" rx="15" ry="10"/></g><g stroke="#45674d" stroke-width="5" fill="none"><path d="M211 145q28-35 45-18m-15 49q-8-28 25-35"/></g><path d="M130 91 120 200M350 91 360 200" stroke="#f1dfc7" stroke-width="7" stroke-linecap="round"/>';
 else if(cat==='nightlife')scene='<path d="M0 220V115H55V155H92V85H152V142H190V65H240V131H282V101H324V155H366V83H421V122H480V220Z" fill="'+palette[2]+'"/>'+Array.from({length:15},(_,i)=>'<rect x="'+(12+i*32)+'" y="'+(165+(i%3)*13)+'" width="7" height="9" rx="1" fill="#f3d4a0" opacity="'+(i%2?.5:.9)+'"/>').join('');
 else scene='<path d="M-20 174 76 85 122 135 '+(205+shift)+' 36 305 152 368 92 500 180V220H-20Z" fill="'+palette[1]+'" opacity=".8"/><path d="M-20 194 104 135 159 174 252 107 327 168 413 120 500 175V220H-20Z" fill="'+palette[2]+'"/><path d="M0 202Q170 174 300 199T480 189V220H0Z" fill="'+palette[0]+'" opacity=".8"/><path d="M'+(205+shift)+' 36 178 87 209 70 236 91Z" fill="#fff9e9" opacity=".7"/>';
 const illustration=!p?atlasCountrySketch(c):'<svg viewBox="0 0 480 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+sky+scene+'<path d="M0 0H480V220H0Z" fill="#18382f" opacity=".08"/></svg>';
 const photo=includePhoto&&atlasPhoto(c,p);
 const preview=catalog&&atlasPhotosEnabled&&photo
  ?`<button class="catalog-photo-open" type="button" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(photo)},this)">${atlasActionIcon('expand')}</button>`
  :'';
 return `<div class="art" style="--art:${palette[0]}">${illustration}${placeCover?guideCoverImage(photo,true):photoImage(photo,'',thumbnail,catalog||deferPhoto)}<span class="art-index">ATLAS / ${p?catName(cat).toUpperCase():c.currency}</span><span class="tag">${esc(p?.city||c.region)}</span>${bookmarkButton(id,p?.name||c.name,true)}${preview}</div>`;
}
function destinationTile(c,p,options={}){
 const catalog=Boolean(options.catalog), home=Boolean(options.homeGuide), usePhoto=options.usePhoto!==false;
 const item=p||c, label=esc(item.name), action=`${p?'openPlace':'openCountry'}('${item.id}',this)`;
 const title=catalog||home
  ?`<button class="catalog-guide-open" ${home?'data-home-chapter-focus="editorial-'+esc(item.id)+'"':'data-catalog-result="'+esc(item.id)+'"'} type="button" aria-label="Explore ${label}" onclick="${home?'this.focus({preventScroll:true});':''}${action}">${label}</button>`
  :label;
 const attrs=catalog||home
  ?`onclick="if(!event.target.closest('button,a')){const b=this.querySelector('.catalog-guide-open');b?.focus({preventScroll:true});${p?'openPlace':'openCountry'}('${item.id}',b||this)}"`
  :`tabindex="0" role="button" aria-label="Explore ${label}" onclick="${action}" onkeydown="if(event.target===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();this.click()}"`;
 const details=p
  ?`<div class="muted">${esc(p.city)} · ${esc(c.name)}</div>`
  :'';
 const eyebrow=p?catName(p.category):esc(c.region)+' · '+c.places.length+' places';
 const footer=p
  ?`<span class="fine">Destination guide</span><span class="fine">View ${atlasActionIcon('diagonal')}</span>`
  :`<div><small>${options.seasonQuote?'Estimated group total':'Comfort / person / day*'}</small><b${options.seasonQuote?' data-season-total="'+options.seasonQuote.total+'"':''}>${rub(options.seasonQuote?.total??estimate(c,7,2).perPersonPerDay)}</b></div><span class="fine">Explore ${atlasActionIcon('diagonal')}</span>`;
 return `<article class="card tile" ${attrs}>${art(c,p,usePhoto,true,catalog,options.deferPhoto)}<div class="pad"><div class="eyebrow">${eyebrow}</div><h3 style="margin-top:10px">${title}</h3>${details}<p class="place-summary">${esc(item.description)}</p>${atlasPhotosEnabled&&usePhoto?photoCredit(atlasPhoto(c,p)):''}<div class="card-bottom">${footer}</div>${options.seasonAction&&!p?`<div class="season-card-actions">${seasonPlanButton(c)}${regionalSeasonButton(c)}</div>`:''}</div></article>`;
}
function countryCard(c,options={}){return destinationTile(c,null,options)}
function placeCard(p,options={}){return destinationTile(cBy(p.countryId),p,options)}


let atlasTheme='light';
try{atlasTheme=localStorage.getItem('atlas.theme')==='dark'?'dark':'light'}catch{}
function applyAtlasTheme(){document.documentElement.dataset.theme=atlasTheme;const b=$('#themeSwitch');if(b){b.innerHTML=atlasTheme==='dark'?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></svg>':atlasIcon('nightlife');b.setAttribute('aria-label',atlasTheme==='dark'?'Switch to light theme':'Switch to dark theme');b.setAttribute('aria-pressed',String(atlasTheme==='dark'));}}
function toggleAtlasTheme(){atlasTheme=atlasTheme==='dark'?'light':'dark';try{localStorage.setItem('atlas.theme',atlasTheme)}catch{}applyAtlasTheme();}
function profileArt(c,p,includePhoto=true,thumbnail=false){return art(c,p,includePhoto,thumbnail,false,false,Boolean(p)).replace(/<button[^>]*>[\s\S]*?<\/button>/g,'')}
function countryFacts(c){
 const facts=[['Curated places',c.places.length],['Travel hubs',new Set(c.places.map(p=>p.city)).size],['Local currency',c.currency],['Comfort estimate / person / day',rub(estimate(c,7,2).perPersonPerDay)]];
 return '<dl class="country-facts" aria-label="Country at a glance">'+facts.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>';
}
function categoryBars(c){return '<div class="category-bars">'+allCats.map(x=>{let count=c.places.filter(p=>p.category===x).length;return '<div class="category-bar"><div class="bar-label">'+atlasIcon(x)+'<span>'+catName(x)+'</span><b>'+count+'</b></div><div class="bar-track" role="img" aria-label="'+count+' out of '+c.places.length+' catalog entries"><span style="width:'+100*count/c.places.length+'%"></span></div></div>'}).join('')+'</div>'}
function revealAtlasCards(){if(matchMedia('(prefers-reduced-motion: reduce)').matches||guideMotion)return;const cards=[...document.querySelectorAll('#app .quick-card,#app .category-card,#app .tile')];cards.slice(0,18).forEach((el,i)=>{el.style.setProperty('--reveal',Math.min(i*36,250)+'ms');el.classList.add('atlas-reveal')})}

let currentPlace='', activeRouteKey='#/', navigationReady=false, restoringHistory=false, lastHandledHash='';
function validRoute(route){
 if(route.page==='Country'&&!cBy(route.id)||route.page==='Place'&&!placeBy(route.id))return {page:'Explore'};
 if(['Trip Planner','Essentials','Budget'].includes(route.page)&&route.id&&!cBy(route.id))return {page:route.page};
 return route;
}
function catalogHistory(){
 if(page!=='Explore'||!$('#catalogBudget'))return null;
 return {search,cat,limit:catalogLimit,marketFocus:document.activeElement?.dataset?.marketGuide,resultFocus:document.activeElement?.dataset?.catalogResult,filtersOpen:catalogFiltersOpen,
  fields:Object.fromEntries(['region','catalogType','catalogBudget','catalogMedia','sort'].map(id=>[id,$('#'+id).value]))};
}
function galleryHistory(){
 if(page!=='Home')return null;
 const focus=document.activeElement?.closest('#atlasGallery :is(.gallery-grid-card,[data-gallery-guide])');
 const action=document.activeElement?.closest('#atlasGallery [data-gallery-return]')?.dataset.galleryReturn;
 return {region:galleryRegion,theme:galleryTheme,layout:galleryLayout,index:galleryIndex,focus:focus?.dataset.photoId||focus?.dataset.galleryGuide,focusGuide:!!focus?.dataset.galleryGuide,action};
}
let countryInterest='',countryMapSubject='',regionalMonth=month,regionalTrip=null,regionalObserver=null;
function countryGuideFocus(){
 if(page!=='Country')return null;
 const node=document.activeElement,card=node?.closest('.country-postcard');
 if(node?.dataset?.countryTab)return [node.dataset.countryTab,'section-tab'];
 if(node?.dataset?.countryAction)return [node.dataset.countryAction,'action'];
 if(node?.dataset?.regionalAction)return [node.dataset.regionalAction,'regional'];
 if(node?.dataset?.atlasEditionFocus)return [node.dataset.atlasEditionFocus,'edition'];
 if(node?.closest('#countryAtlasEdition')&&node.matches('[data-shortlist-launch]'))return [null,'edition-plan'];
 if(card)return [card.dataset.guidePlace,node.classList.contains('country-postcard-image')?'photo':'guide'];
 const pick=node?.closest('[data-interest-place]');
 if(pick)return [pick.dataset.interestPlace,'interest-guide'];
 if(node?.id==='countryInterestPlan')return [null,'interest-plan'];
 if(node?.id==='cityPlanAction')return [null,'city-plan'];
 if(node?.matches('[data-city-photo]'))return [node.dataset.cityPhoto,'city-photo'];
 if(node?.matches('[data-city-photo-map]'))return [node.dataset.cityPhotoMap,'city-photo-map'];
 if(node?.id==='countryMapPlacePlan')return [null,'map-place-plan'];
 const result=node?.closest('[data-browse-place]');
 if(result)return [result.dataset.browsePlace,node.classList.contains('catalog-photo-open')?'browse-photo':'browse-guide'];
 if(node?.matches('[data-site-pin]'))return [node.dataset.sitePin,'site-pin'];
 if(node?.matches('[data-map-subject]'))return [node.dataset.mapSubject,'map-subject'];
 if(node?.id==='map')return [null,'map-canvas'];
 if(node?.id==='countryMapPreviewTitle')return [countryMapSubject,'map-preview-title'];
 if(node?.matches('.country-map-hub'))return [node.dataset.hub,'map-area'];
 if(node?.matches('[data-shortlist-launch]'))return [node.dataset.shortlistLaunch,'map-shortlist'];
 if(node?.id==='countryMapFeaturedGuide')return [null,'map-guide'];
 return node?.id==='guideJourneyPlan'?[null,'plan']:null;
}
function storeNavigation(){
 if(!navigationReady)return;
 try{history.replaceState({atlasKey:activeRouteKey,scroll:window.scrollY,selected,cat,city,profileTab,viewMode,countryInterest,countryMapSubject,regionalMonth,regionalTrip,catalog:catalogHistory(),countryFocus:countryGuideFocus(),placeFocus:page==='Place'?(document.activeElement?.dataset?.placeFocus||(document.activeElement?.matches('[data-shortlist-launch]')?'shortlist':null)):null,planner:plannerHistory(),budget:budgetHistory(),preparation:page==='Essentials'?prepContext:null,comparison:comparisonHistory(),gallery:galleryHistory(),homeChapter:homeChapterHistory(),discover:discoverHistory(),world:worldHistory(),seasons:seasonHistory(),collection:collectionHistory()},'')}catch{}
}
function applyNavigation(route, previous={}, restore=false){
 closeAtlasSectionMenu(false);
 page=route.page;search='';cat='all';city='all';profileTab='Overview';viewMode='list';countryInterest='';countryMapSubject='';
 if(page==='Explore')catalogFiltersOpen=restore&&previous.catalog?.filtersOpen===true;
 if(cBy(previous.selected))selected=previous.selected;
 budgetScope=page==='Budget'&&route.id?route.id:'';
 budgetEntryRestore=page==='Budget'&&restore?previous.budget?.draft:null;
 if(page==='Country'||['Trip Planner','Essentials','Budget'].includes(page)&&route.id)selected=route.id;
 if(page==='Essentials')prepContext=validPreparation(cBy(selected),previous.preparation);
 if(page==='Place'){currentPlace=route.id;selected=placeBy(currentPlace).countryId}
 if(page==='Country'){
  regionalMonth=Number.isInteger(previous.regionalMonth)&&previous.regionalMonth>=1&&previous.regionalMonth<=12?previous.regionalMonth:month;
  regionalTrip=validSeasonTrip(previous.regionalTrip);
  if(!restore&&previous.countrySeason===true&&ATLAS_REGIONAL_SEASONS[selected])profileTab='Seasons';
  const launch=!restore&&placeBy(previous.countryBrowseSeed?.place);
  if(launch&&launch.countryId===selected&&['Places','Map'].includes(previous.countryBrowseSeed.mode)){
   city=launch.city;
   profileTab=previous.countryBrowseSeed.mode;
   if(profileTab==='Map')countryMapSubject=launch.id;
  }
 }
 if(page==='Country'&&restore){
  if(typeof previous.profileTab==='string')profileTab=previous.profileTab;
  if(typeof previous.city==='string')city=previous.city;
  if(typeof previous.cat==='string')cat=previous.cat;
  if(typeof previous.countryMapSubject==='string')countryMapSubject=previous.countryMapSubject;
  if(allCats.includes(previous.countryInterest))countryInterest=previous.countryInterest;
  if(['list','grid'].includes(previous.viewMode))viewMode=previous.viewMode;
 }
 if(page==='Home'){
  homeChapterId=restore&&homeChapters.some(x=>x.id===previous.homeChapter?.id)?previous.homeChapter.id:homeChapters[0].id;
  homeBrief=restore?previous.homeChapter?.brief:null;
  homeEditionArchiveOpen=restore&&previous.homeChapter?.editionsOpen===true;
  homePhotoCoverageOpen=restore&&previous.homeChapter?.photoCoverageOpen===true;
  homePhotoCreditsOpen=restore&&previous.homeChapter?.coverCreditsOpen===true;
  const coverage=restore?previous.homeChapter?.photoCoverageView:null;
  homePhotoCoverageView={query:typeof coverage?.query==='string'?coverage.query.slice(0,100):'',region:coverage?.region||'',scope:coverage?.scope||'',page:Number.isInteger(coverage?.page)?coverage.page:0};
 }
 if(page==='Home'&&restore&&previous.gallery){
  const {region,theme,layout,index}=previous.gallery;
  galleryRegion=galleryRegions().includes(region)?region:'';
  galleryTheme=allCats.includes(theme)?theme:'';
  const indices=galleryIndices();
  galleryIndex=indices.includes(index)?index:indices[0]??0;
  if(['strip','grid'].includes(layout))galleryLayout=layout;
 }
 const filters=previous.catalog;
 if(page==='Explore'&&filters){
  search=typeof filters.search==='string'?filters.search:'';
  cat=allCats.includes(filters.cat)?filters.cat:'all';
 }
 if(page==='World Map'&&restore&&previous.world)loadWorldHistory(previous.world);
 if(page==='Seasons'&&restore&&previous.seasons)loadSeasonHistory(previous.seasons);
 if(page==='My Collection'&&restore)collectionScope=cBy(previous.collection?.scope)?.id||'';
 restoringHistory=true;
 render();
 if(page==='Home'&&restore&&typeof previous.homeChapter?.query==='string')$('#homeQuery').value=previous.homeChapter.query.slice(0,200);
 if(page==='Trip Planner'&&restore)restorePlannerHistory(previous.planner);
 if(page==='Trip Planner'&&!restore&&previous.budgetSeed)applyBudgetPlan(previous.budgetSeed);
 if(page==='Budget'&&restore&&Number.isInteger(previous.budget?.part)&&previous.budget.part>=0&&previous.budget.part<costPalette.length){budgetSelected=previous.budget.part;renderBudgetResult();}
 if(page==='Trip Planner'&&!restore&&previous.tripSeed)applyTripSeed(previous.tripSeed);
 if(page==='Trip Planner'&&!restore&&previous.savedTrip)showSavedItinerary(previous.savedTrip);
 if(page==='Trip Planner'&&!restore&&previous.shortlistSeed)applyShortlistSeed(previous.shortlistSeed);
 if(page==='Compare'&&restore)restoreComparisonHistory(previous.comparison);
 if(page==='Discover'&&restore)restoreDiscoverHistory(previous.discover);
 if(page==='Discover'&&!restore&&allCats.includes(previous.discoverInterest)){
  const brief=previous.homeTrip, numericLimits={days:[1,60],people:[1,20],limit:[0,1e8]};
  if(brief){
   if(Number.isInteger(brief.month)&&brief.month>=1&&brief.month<=12)$('#month').value=brief.month;
   if(['economy','comfort','premium'].includes(brief.tier))$('#tier').value=brief.tier;
   for(const [key,[min,max]] of Object.entries(numericLimits)){
    const value=brief[key];
    if(Number.isInteger(value)&&value>=min&&value<=max)$('#'+key).value=value;
   }
  }
  for(const chip of document.querySelectorAll('#app input[name=interest]'))chip.checked=chip.value===previous.discoverInterest;
  findTrips();
 }
 if(page==='Explore'&&filters){
  for(const [id,value] of Object.entries(filters.fields||{})){
   if(['region','catalogType','catalogBudget','catalogMedia','sort'].includes(id))$('#'+id).value=value;
  }
  catalogLimit=Number.isInteger(filters.limit)&&filters.limit>=24&&filters.limit<=places.length+24?filters.limit:24;
  results();
 }
 restoringHistory=false;
 document.title=($('#app h1')?.textContent?.trim()||page)+' | ATLAS TRAVEL';
 $('#app').focus({preventScroll:true});
 window.scrollTo({top:restore&&Number.isFinite(previous.scroll)?previous.scroll:0,left:0,behavior:'instant'});
 if(page==='Country'&&restore&&previous.countryFocus){
  const [id,kind]=previous.countryFocus;
  const button=kind==='section-tab'?[...document.querySelectorAll('[data-country-tab]')].find(el=>el.dataset.countryTab===id):kind==='action'?[...document.querySelectorAll('[data-country-action]')].find(el=>el.dataset.countryAction===id):kind==='plan'?$('#guideJourneyPlan'):[...document.querySelectorAll('.country-postcard')].find(card=>card.dataset.guidePlace===id)?.querySelector(kind==='photo'?'.country-postcard-image':'.country-postcard-guide');
  const browse=[...document.querySelectorAll('[data-browse-place]')].find(card=>card.dataset.browsePlace===id);
  const interest=[...document.querySelectorAll('[data-interest-place]')].find(card=>card.dataset.interestPlace===id)?.querySelector('button');
  const returnTarget=(kind==='regional'?[...document.querySelectorAll('[data-regional-action]')].find(x=>x.dataset.regionalAction===id):kind==='edition'?[...document.querySelectorAll('[data-atlas-edition-focus]')].find(x=>x.dataset.atlasEditionFocus===id):kind==='edition-plan'?$('#countryAtlasEdition [data-shortlist-launch]'):kind==='site-pin'?[...document.querySelectorAll('[data-site-pin]')].find(x=>x.dataset.sitePin===id):kind==='map-subject'?[...document.querySelectorAll('[data-map-subject]')].find(x=>x.dataset.mapSubject===id):kind==='map-canvas'?$('#map'):kind==='map-preview-title'?$('#countryMapPreviewTitle'):kind==='map-area'?[...document.querySelectorAll('.country-map-hub')].find(x=>x.dataset.hub===id):kind==='interest-guide'?interest:kind==='interest-plan'?$('#countryInterestPlan'):kind==='city-plan'?$('#cityPlanAction'):kind==='city-photo'?[...document.querySelectorAll('[data-city-photo]')].find(x=>x.dataset.cityPhoto===id):kind==='city-photo-map'?[...document.querySelectorAll('[data-city-photo-map]')].find(x=>x.dataset.cityPhotoMap===id):kind==='map-place-plan'?$('#countryMapPlacePlan'):kind==='map-shortlist'?$('[data-shortlist-launch]'):kind==='map-guide'?$('#countryMapFeaturedGuide'):kind==='browse-photo'?browse?.querySelector('.catalog-photo-open'):kind==='browse-guide'?browse?.querySelector('.catalog-guide-open'):button);
  if(['edition','edition-plan','interest-guide','interest-plan'].includes(kind))revealAtlasAction(returnTarget);
  else returnTarget?.focus({preventScroll:true});
 }
 if(page==='Place'&&restore&&previous.placeFocus){
  const placeReturn=previous.placeFocus==='shortlist'?$('[data-shortlist-launch]'):[...document.querySelectorAll('[data-place-focus]')].find(el=>el.dataset.placeFocus===previous.placeFocus);
  revealAtlasAction(placeReturn);
 }
 if(page==='Trip Planner'&&restore&&previous.planner?.focusStop){
  [...document.querySelectorAll('[data-plan-stop]')].find(el=>el.dataset.planStop===previous.planner.focusStop)?.focus({preventScroll:true});
 }
 if(page==='Trip Planner'&&restore&&previous.planner?.focusPreparation)revealAtlasAction($('#plannerPrep'));
 if(page==='Trip Planner'&&restore&&previous.planner?.focusSavedTrips)revealAtlasAction($('#savedTripCollection:not([hidden])'));
 if(page==='Trip Planner'&&restore&&plannerNumberFields.includes(previous.planner?.focusInput))revealAtlasAction(document.getElementById(previous.planner.focusInput));
 if(page==='Budget'&&restore){
  const context=previous.budget;
  if(Number.isInteger(context?.focusPart)&&context.focusPart>=0&&context.focusPart<costPalette.length)revealAtlasAction(budgetPartControl(context.focusPart));
  else if(['budgetPlanAction','budgetGeneralAction','budgetBreakdownTitle','budgetTripTitle','budgetReviewAction',...budgetFields].includes(context?.focus))revealAtlasAction(document.getElementById(context.focus));
 };
 if(page==='Compare'&&restore)restoreCompareFocus(previous.comparison);
 if(page==='My Collection'&&restore)restoreCollectionFocus(previous.collection);
 if(page==='Explore'&&restore){
  if(filters?.marketFocus)[...document.querySelectorAll('#marketDesk [data-market-guide]')].find(x=>x.dataset.marketGuide===filters.marketFocus)?.focus({preventScroll:true});
  else if(filters?.resultFocus)revealAtlasAction([...document.querySelectorAll('#results [data-catalog-result]')].find(x=>x.dataset.catalogResult===filters.resultFocus));
 }
 if(page==='World Map'&&restore)restoreWorldFocus(previous.world);
 if(page==='Seasons'&&restore)restoreSeasonFocus(previous.seasons);
 if(page==='Discover'&&restore)restoreDiscoverFocus(previous.discover);
 if(page==='Home'&&restore&&previous.homeChapter?.focus){
  const target=[...document.querySelectorAll('[data-home-chapter-focus]')].find(x=>x.dataset.homeChapterFocus===previous.homeChapter.focus);
  const focusKey=previous.homeChapter.focus;
  if(['trip-brief','find-trips'].includes(focusKey))revealAtlasAction(target,target?.closest('summary,.home-trip-submit')||target);
  else if(target&&(focusKey.startsWith('cover-')||focusKey.startsWith('editorial-')))revealAtlasAction(target,target.closest('.tile')||target);
  else target?.focus({preventScroll:true});
 }
 if(page==='Home'&&restore&&previous.gallery?.action){
  [...document.querySelectorAll('#atlasGallery [data-gallery-return]')].find(x=>x.dataset.galleryReturn===previous.gallery.action)?.focus({preventScroll:true});
 }
 if(page==='Home'&&restore&&previous.gallery?.focus){
  [...document.querySelectorAll(previous.gallery.focusGuide?'#atlasGallery [data-gallery-guide]':'#atlasGallery .gallery-grid-card')].find(card=>(card.dataset.galleryGuide||card.dataset.photoId)===previous.gallery.focus)?.focus({preventScroll:true});
 }
 storeNavigation();
}
function navigateAtlas(route, previous={}){
 cancelGuideMotion();
 commitNavigation(route,previous);
}
function commitNavigation(route, previous={}){
 storeNavigation();
 route=validRoute(route);
 const hash=AtlasRouter.encode(route), same=hash===activeRouteKey;
 try{history[same?'replaceState':'pushState']({atlasKey:hash},'',hash)}catch{}
 activeRouteKey=hash;lastHandledHash=location.hash;
 applyNavigation(route,previous);
}
function restoreNavigation(){
 cancelGuideMotion();
 const route=validRoute(AtlasRouter.decode(location.hash)), hash=AtlasRouter.encode(route);
 const previous=history.state?.atlasKey===hash?{...history.state}:{};
 // A new document starts with the valid saved budget; Back within it restores its draft.
 if(!navigationReady&&previous.budget?.draft)previous.budget={...previous.budget,draft:null};
 activeRouteKey=hash;
 if(location.hash&&location.hash!==hash)try{history.replaceState(previous,'',hash)}catch{}
 navigationReady=true;lastHandledHash=location.hash;
 applyNavigation(route,previous,true);
}
function initAtlasNavigation(){
 const sectionMenu=$('#atlasSectionMenu');
 sectionMenu?.addEventListener('cancel',e=>{e.preventDefault();closeAtlasSectionMenu()});
 const sidebar=matchMedia('(min-width:1180px)');
 sidebar.addEventListener?.('change',()=>{
  if(sidebar.matches&&sectionMenu?.open){closeAtlasSectionMenu(false);$('#nav [aria-current="page"]')?.focus({preventScroll:true});}
  showActiveAtlasRail();
 });
 if('scrollRestoration' in history)history.scrollRestoration='manual';
 window.addEventListener('popstate',restoreNavigation);
 window.addEventListener('hashchange',()=>{if(lastHandledHash!==location.hash)restoreNavigation()});
 let frame=0;
 window.addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;storeNavigation()})},{passive:true});
 restoreNavigation();
}
function go(n){navigateAtlas({page:n})}
let guideMotion=null;
const reducedGuideMotion=matchMedia('(prefers-reduced-motion: reduce)');
reducedGuideMotion.addEventListener?.('change',()=>{if(reducedGuideMotion.matches&&guideMotion)guideMotion.transition?.skipTransition()});
function finishGuideMotion(motion){
 if(guideMotion!==motion)return;
 motion.source.style.removeProperty('view-transition-name');
 motion.target?.style.removeProperty('view-transition-name');
 guideMotion=null;
 document.documentElement.classList.remove('atlas-guide-motion');
}
function cancelGuideMotion(){
 if(!guideMotion)return;
 const motion=guideMotion;
 motion.transition?.skipTransition();
 finishGuideMotion(motion);
}
function openGuide(page,id,trigger){
 const route={page,id:String(id)};
 const place=page==='Place'?placeBy(id):null,c=cBy(place?.countryId??id);
 const photo=c&&atlasPhoto(c,place);
 const from=trigger?.closest('.tile,.gallery-scene,.gallery-grid-card,.discover-match,.compare-country,.world-postcard,.season-postcard,.regional-season-card,.home-photo-card,.home-chapter-card,.country-interest-lead,.atlas-city-photo-card,.photo-shelf-card')?.querySelector('.atlas-photo');
 if(!from||!photo||from.dataset.photoId!==photo.place||!from.complete||!from.naturalWidth||
    reducedGuideMotion.matches||typeof document.startViewTransition!=='function'||document.visibilityState!=='visible'){
  navigateAtlas(route);return;
 }
 const rect=from.getBoundingClientRect();
 const visibleHeight=Math.min(rect.bottom,innerHeight)-Math.max(rect.top,0);
 if(rect.width<80||visibleHeight<Math.min(rect.height*.4,120)){navigateAtlas(route);return}
 cancelGuideMotion();
 const motion={source:from,target:null,transition:null};
 guideMotion=motion;
 document.documentElement.classList.add('atlas-guide-motion');
 from.style.viewTransitionName='atlas-guide-photo';
 try{
  motion.transition=document.startViewTransition(async()=>{
   if(guideMotion!==motion)return;
   from.style.removeProperty('view-transition-name');
   commitNavigation(route);
   const img=$('.profile-art .atlas-photo,.place-art .atlas-photo');
   if(!img||img.dataset.photoId!==photo.place){motion.transition?.skipTransition();return}
   motion.target=img;
   img.style.viewTransitionName='atlas-guide-photo';
   img.loading='eager';
   let timer;
   try{
    await Promise.race([img.decode(),new Promise((_,reject)=>{timer=setTimeout(reject,120)})]);
   }catch{motion.transition?.skipTransition()}finally{clearTimeout(timer)}
  });
  motion.transition.ready.catch(()=>{});
  motion.transition.finished.then(()=>finishGuideMotion(motion),()=>finishGuideMotion(motion));
 }catch{finishGuideMotion(motion);commitNavigation(route)}
}
function openCountry(id,trigger){openGuide('Country',id,trigger)}
function openPlace(id,trigger){openGuide('Place',id,trigger)}

const atlasSectionGroups=[['Explore',['Home','Explore','World Map','Discover','Seasons']],['Plan your trip',['Trip Planner','Budget','Compare','Essentials']],['Personal',['My Collection']]];
const atlasSectionIcons={Home:'map',Explore:'sightseeing','World Map':'map',Discover:'photo-spots',Seasons:'calendar','Trip Planner':'route',Budget:'wallet',Compare:'culture',Essentials:'nature','My Collection':'photo-spots'};
function atlasSectionActive(target){return page===target||target==='Explore'&&['Country','Place'].includes(page);}
function navMarkup(sheet=false){
 return atlasSectionGroups.map(([label,items])=>{
  const buttons=items.map(target=>{
   const active=atlasSectionActive(target),action=sheet?'chooseAtlasSection':'go';
   return `<button type="button" class="${active?'active':''}"${active?' aria-current="page"':''} onclick="${action}('${target}')"><span class="nav-icon">${atlasIcon(atlasSectionIcons[target])}</span><span>${target}</span></button>`;
  }).join('');
  return sheet?`<section class="atlas-section-group"><h3>${label}</h3><div>${buttons}</div></section>`:'<span class="desktop-nav-label">'+label+'</span>'+buttons;
 }).join('');
}
function showActiveAtlasRail(){
 const rail=$('#nav'),active=rail?.querySelector('[aria-current="page"]');
 if(!active||rail.scrollWidth<=rail.clientWidth)return;
 const viewport=rail.getBoundingClientRect(),item=active.getBoundingClientRect(),gutter=4;
 if(item.left<viewport.left+gutter)rail.scrollLeft-=viewport.left+gutter-item.left;
 else if(item.right>viewport.right-gutter)rail.scrollLeft+=item.right-viewport.right+gutter;
}
function openAtlasSectionMenu(){
 const dialog=$('#atlasSectionMenu'),trigger=$('#atlasSectionToggle');
 if(!trigger?.getClientRects().length||!dialog||dialog.open)return;
 if(typeof dialog.showModal!=='function'){showActiveAtlasRail();return;}
 $('#atlasSectionItems').innerHTML=navMarkup(true);
 dialog.showModal();
 trigger.setAttribute('aria-expanded','true');
 $('#atlasSectionClose').focus({preventScroll:true});
}
function closeAtlasSectionMenu(restoreFocus=true){
 const dialog=$('#atlasSectionMenu'),trigger=$('#atlasSectionToggle');
 if(!dialog?.open)return;
 dialog.close();
 trigger?.setAttribute('aria-expanded','false');
 if(restoreFocus&&trigger?.getClientRects().length)trigger.focus({preventScroll:true});
}
function chooseAtlasSection(target){
 if(!navs.includes(target))return;
 closeAtlasSectionMenu(false);
 go(target);
}

function render(animate=true){saveNotice();placeStoryObserver?.disconnect();placeStoryObserver=null;homePhotoShelfObserver?.disconnect();homePhotoShelfObserver=null;cityDeskObserver?.disconnect();cityDeskObserver=null;regionalObserver?.disconnect();regionalObserver=null;homeEditionObserver?.disconnect();homeEditionObserver=null;homeEditionIndexObserver?.disconnect();homeEditionIndexObserver=null;countryEditionObserver?.disconnect();countryEditionObserver=null;homeChapterObserver?.disconnect();homeChapterObserver=null;homeEditorialObserver?.disconnect();homeEditorialObserver=null;stopGalleryThumbs();stopCatalogThumbs();stopDiscoverThumbs();stopCollectionThumbs();stopSeasonThumbs();if(mapCleanup){mapCleanup();mapCleanup=null}$('#nav').innerHTML=navMarkup();showActiveAtlasRail();let app=$('#app');app.className='wrap';if(animate){void app.offsetWidth;app.classList.add('fade')}let fn={Home:home,Explore:explore,Country:country,Place:place,'World Map':worldMap,Discover:discover,Seasons:seasonExplorer,'Trip Planner':planner,Budget:budget,Compare:compare,Essentials:essentials,'My Collection':collection}[page];fn();revealAtlasCards();updateMobileNav();}

function homeSearch(){
 const input=$('#homeQuery');
 input.focus({preventScroll:true});
 navigateAtlas({page:'Explore'},{catalog:{search:input.value.trim(),cat:'all'}});
}
function homeCategory(category){navigateAtlas({page:'Explore'},{catalog:{search:'',cat:category}})}
const coverPostcards=['25-5','0-5','22-3'];
function homePhotoDeck(){
 const photos=coverPostcards.map(id=>ATLAS_PHOTOS.find(p=>p.place===id&&placeBy(id)));
 if(!atlasPhotosEnabled||photos.some(p=>!p))return '';
 const cards=photos.map((photo,i)=>{
  const place=placeBy(photo.place),country=cBy(photo.country),lead=i===0;
  return `<button type="button" class="home-photo-card${lead?' home-photo-lead':''}" data-home-chapter-focus="cover-${esc(place.id)}" aria-label="Open guide: ${esc(place.name)}, ${esc(country.name)}" onclick="this.focus({preventScroll:true});openPlace('${esc(place.id)}',this)">
   ${photoImage(photo,'',!lead,false,lead)}
   <span class="home-photo-index" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>
   <span class="home-photo-caption"><span><small>${esc(country.name)}</small><strong>${esc(place.id==='22-3'?'Oia, Santorini':place.name)}</strong></span><span class="home-photo-arrow" aria-hidden="true">${atlasActionIcon('diagonal')}</span></span>
  </button>`;
 }).join('');
 return `<section class="home-photo-deck" aria-label="Featured destinations"><div class="home-photo-heading"><span>Postcards from the atlas</span><span>03 place guides</span></div><div class="home-photo-mosaic">${cards}</div><div class="home-photo-colophon"><p>Choose a photograph to open its guide.</p><details class="home-photo-credits"${homePhotoCreditsOpen?' open':''}><summary>Photo credits</summary>${photos.map(photoCredit).join('')}</details></div></section>`;
}
const homeChapters=[
 {id:'nature',category:'nature',browse:'Browse nature spots',label:'Wild landscapes',title:'Go where the land opens up.',text:'Start with a canyon walk or a wildlife reserve. Open a place guide for the details, or see what fits your travel month and budget.',places:['13-6','17-9']},
 {id:'coast',category:'beaches',browse:'Browse beaches',label:'Life by the water',title:'Choose a coast, not just a country.',text:'Two classic city beaches, with very different backdrops. Compare destinations for your month before settling on a shore.',places:['29-3','30-1']},
 {id:'culture',category:'culture',browse:'Browse cultural places',label:'Culture and history',title:'Let one place tell the story.',text:'Follow temple gates in Kyoto or step into a former royal palace in Paris. Start with a guide, then build the rest of the trip.',places:['18-1','0-5']},
 {id:'photo',category:'photo-spots',browse:'Browse photo spots',label:'After the light changes',title:'See a city through the lens.',text:'Take in the pace of Tokyo’s crossing or the quieter glow along Amsterdam’s canals. Keep the places you want to photograph.',places:['0-1','35-2']},
 {id:'food',category:'food',browse:'Browse food spots',label:'Market tables',title:'Follow the market stalls.',text:'Start in Tokyo or Mexico City. Open a market guide for the details, or choose when and how much you want to spend on a food-focused trip.',places:['28-2','0-2']}
];
let homeChapterId=homeChapters[0].id,homeBrief=null;
const homeBriefFields=['month','days','people','limit','tier'];
function homeBriefHistory(){
 const form=$('#homeTripForm');
 if(!form)return null;
 return {open:$('#homeTripBrief').open,values:Object.fromEntries(homeBriefFields.map(k=>[k,form.elements[k].value]))};
}
function restoreHomeBrief(){
 const form=$('#homeTripForm');
 if(homeBrief){
  $('#homeTripBrief').open=homeBrief.open===true;
  for(const key of homeBriefFields){
   const el=form.elements[key],value=homeBrief.values?.[key];
   if(typeof value==='string'&&(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===value)))el.value=value;
  }
 }
 form.addEventListener('input',()=>{
  if(form.dataset.reviewed)reviewHomeBrief(form);
  storeNavigation();
 });
 $('#homeTripBrief').addEventListener('toggle',()=>{if(page==='Home'&&form.isConnected)storeNavigation()});
}
function reviewHomeBrief(form,move=false){
 const fields=homeBriefFields.map(k=>form.elements[k]).filter(el=>el.type==='number');
 const invalid=fields.filter(el=>!el.validity.valid);
 for(const el of fields){
  if(invalid.includes(el))el.setAttribute('aria-invalid','true');
  else el.removeAttribute('aria-invalid');
 }
 const first=invalid[0],status=$('#homeTripStatus');
 const message=first?'Enter '+first.dataset.quantity+' as a whole number from '+Number(first.min).toLocaleString('en-GB')+' to '+Number(first.max).toLocaleString('en-GB')+'.':'';
 if(status.textContent!==message)status.textContent=message;
 if(first&&move)revealAtlasAction(first,first.closest('label'));
 return !first;
}
function submitHomeBrief(form){
 if(page!=='Home')return;
 form.dataset.reviewed='true';
 if(!reviewHomeBrief(form,true)){storeNavigation();return}
 const [month,days,people,limit,tier]=homeBriefFields.map(k=>form.elements[k].value);
 $('#homeTripSubmit').focus({preventScroll:true});
 navigateAtlas({page:'Discover'},{discoverInterest:activeHomeChapter().category,homeTrip:{month:+month,days:+days,people:+people,limit:+limit,tier}});
}
function homeTripNumber(name,label,value,min,max){
 return `<label>${label}<input type="number" name="${name}" data-quantity="${esc(label.toLowerCase())}" aria-describedby="homeTripStatus" value="${value}" min="${min}" max="${max}" step="1" required></label>`;
}
function homeTripMarkup(){
 return `<details id="homeTripBrief" class="home-trip-brief"><summary data-home-chapter-focus="trip-brief"><span><small>02 / Make it yours</small><strong>Set your trip brief</strong></span><span class="home-trip-interest"><small>Selected interest</small><span id="homeTripInterest"></span></span></summary>
  <form id="homeTripForm" novalidate onsubmit="event.preventDefault();submitHomeBrief(this)">
   <div class="home-trip-fields"><label>Travel month<select name="month">${monthSelect()}</select></label>${homeTripNumber('days','Days',7,1,60)}${homeTripNumber('people','Travellers',2,1,20)}${homeTripNumber('limit','Total domestic budget (₽)',120000,0,1e8)}<label>Travel style<select name="tier">${tierSelect()}</select></label></div>
   <p class="home-trip-status" id="homeTripStatus" role="status" aria-atomic="true"></p>
   <div class="home-trip-submit"><p class="fine">Maximum for everyone in ₽, inside the destination. Airfare and intercity fares are not included.</p><div class="home-trip-actions"><button type="button" onclick="closeHomeTripBrief()">${actionLabel('Back to travel themes','left')}</button><button id="homeTripSubmit" data-home-chapter-focus="find-trips" type="submit" class="rust">${actionLabel('Find destinations')}</button></div></div>
  </form></details>`;
}
let homeEditionArchiveOpen=false,homePhotoCoverageOpen=false;
let homePhotoCoverageView={query:'',region:'',scope:'',page:0},homePhotoShelfObserver=null;
function homeChapterHistory(){
 if(page!=='Home')return null;
 return {id:homeChapterId,focus:document.activeElement?.dataset?.homeChapterFocus,brief:homeBriefHistory(),query:$('#homeQuery')?.value?.slice(0,200),editionsOpen:$('#homeEditionArchive')?.open===true,photoCoverageOpen:$('#homePhotoCoverage')?.open===true,coverCreditsOpen:$('.home-photo-credits')?.open??homePhotoCreditsOpen,photoCoverageView:{...homePhotoCoverageView}};
}
function activeHomeChapter(){return homeChapters.find(x=>x.id===homeChapterId)||homeChapters[0];}
function selectHomeChapter(id,button){
 if(page!=='Home'||!homeChapters.some(x=>x.id===id)||id===homeChapterId)return;
 homeChapterId=id;
 renderHomeChapter();
 button.focus({preventScroll:true});
 storeNavigation();
}
function homeChapterOpen(kind,button){
 if(page!=='Home')return;
 const category=activeHomeChapter().category;
 if(kind==='budget'){
  const brief=$('#homeTripBrief');
  brief.open=true;
  const summary=brief.querySelector('summary');
  revealAtlasAction(summary,summary,0);
  storeNavigation();
 }else{
  button.focus({preventScroll:true});
  homeCategory(category);
 }
}
function closeHomeTripBrief(){
 if(page!=='Home')return;
 const control=$('#homeChapterPanel [data-home-chapter-focus="budget"]');
 $('#homeTripBrief').open=false;
 revealAtlasAction(control,control?.closest('.home-chapter-actions'));
 storeNavigation();
}
function homeChapterCard(id,index){
 const p=placeBy(id),c=cBy(p?.countryId);
 if(!p||!c)return '';
 const photo=atlasPhotosEnabled&&atlasPhoto(c,p);
 return `<figure class="home-chapter-card ${index===0?'home-chapter-lead':''}" data-chapter-place="${esc(id)}">
  <button type="button" class="home-chapter-image" aria-label="Open guide: ${esc(p.name)}, ${esc(c.name)}" data-home-chapter-focus="place-${esc(id)}" onclick="openPlace('${esc(id)}',this)">
   ${profileArt(c,p,false)}${photoImage(photo,'',index!==0,true)}
   <span class="home-chapter-caption"><span><small>${esc(c.name)} / ${esc(catName(p.category))}</small><strong>${esc(p.name)}</strong></span>${atlasActionIcon('diagonal')}</span>
  </button>
  <figcaption>${photo?photoCredit(photo):'<span class="fine">Atlas illustration, not a photograph.</span>'}</figcaption>
 </figure>`;
}
function homeChaptersMarkup(){
 return `<section class="section home-chapters" id="homeChapters" aria-labelledby="homeChaptersTitle"><div class="home-chapters-heading"><div><div class="eyebrow">01 / Travel by interest</div><h2 id="homeChaptersTitle">Pick a reason to go.</h2></div><p>Start with a scene you’d like to see in person. Then find places and trips that fit.</p></div>
 <div class="home-chapter-controls" role="group" aria-label="Choose a journey theme">${homeChapters.map((x,i)=>`<button type="button" data-home-chapter="${esc(x.id)}" data-home-chapter-focus="theme-${esc(x.id)}" aria-pressed="${x.id===homeChapterId}" aria-controls="homeChapterPanel" onclick="selectHomeChapter(this.dataset.homeChapter,this)"><small>${String(i+1).padStart(2,'0')}</small>${atlasIcon(x.category)}<span>${esc(x.label)}</span></button>`).join('')}</div>
 <p id="homeChapterStatus" class="atlas-visually-hidden" role="status"></p><div id="homeChapterPanel"></div>${homeTripMarkup()}</section>`;
}
function renderHomeChapter(){
 const panel=$('#homeChapterPanel');
 if(!panel)return;
 const x=activeHomeChapter();
 homeChapterObserver?.disconnect();
 for(const button of document.querySelectorAll('[data-home-chapter]'))button.setAttribute('aria-pressed',String(button.dataset.homeChapter===x.id));
 $('#homeChapterStatus').textContent=x.label;
 $('#homeTripInterest').textContent=catName(x.category);
 panel.innerHTML=`<article class="home-chapter-spread" data-active-home-chapter="${esc(x.id)}"><div class="home-chapter-copy"><div class="eyebrow">${esc(x.label)}</div><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p><div class="home-chapter-actions"><button type="button" class="rust" aria-controls="homeTripBrief" data-home-chapter-focus="budget" onclick="homeChapterOpen('budget',this)">Find trips by season and budget ${atlasActionIcon('diagonal')}</button><button type="button" data-home-chapter-focus="browse" onclick="homeChapterOpen('browse',this)">${esc(x.browse)}</button></div></div><div class="home-chapter-media">${x.places.map(homeChapterCard).join('')}</div></article>`;
 homeChapterObserver=observeDeferredPhotos(panel);
}
function jumpCountryEditorial(kind){
 if(page!=='Country'||!['collections','edition','sections'].includes(kind))return;
 if(kind==='edition'&&!ATLAS_COUNTRY_EDITIONS[selected])return;
 if(kind!=='sections'&&profileTab!=='Overview'){profileTab='Overview';render()}
 const selector=kind==='edition'?'#countryAtlasEditionTitle':kind==='collections'?'#countryInterestTitle':'#countrySectionsTitle';
 const title=$(selector);
 revealAtlasAction(title,title?.closest('.country-edition-intro,.country-interest-head,.country-section-nav-head')||title,0);
 storeNavigation();
}
function jumpCountryAtlasEdition(){jumpCountryEditorial('edition')}
function countryEditorialLinks(c,kind){
 const cross=kind==='edition'?['collections','Explore themed collections']:ATLAS_COUNTRY_EDITIONS[c.id]?['edition','Browse the photo edition']:null;
 return `<div class="country-editorial-links" role="group" aria-label="Country editorial navigation">
 <button type="button" class="country-editorial-return" onclick="jumpCountryEditorial('sections')">${actionLabel('Back to guide sections','left')}</button>
 ${cross?`<button type="button" class="country-editorial-cross" onclick="jumpCountryEditorial('${cross[0]}')">${actionLabel(cross[1])}</button>`:''}</div>`;
}
function openHomeAtlasEdition(id,trigger){
 if(page!=='Home'||!ATLAS_COUNTRY_EDITIONS[id])return;
 trigger.focus({preventScroll:true});
 navigateAtlas({page:'Country',id});
 jumpCountryAtlasEdition();
}
function homeAtlasEdition(){
 const c=cBy('21'),edition=ATLAS_COUNTRY_EDITIONS[c.id],ids=['21-5','21-8'];
 return `<section class="section home-atlas-edition" id="homeAtlasEdition" aria-labelledby="homeAtlasEditionTitle"><div class="home-atlas-edition-copy"><div class="eyebrow">01 / Atlas photo edition</div><h2 id="homeAtlasEditionTitle">${esc(edition.title)}</h2><p>From tiled streets and palace towers to Atlantic cliffs. Explore seven scenes in Portugal, or follow the photo edition across Spain.</p><button type="button" class="rust" data-home-chapter-focus="atlas-edition-21" onclick="openHomeAtlasEdition('21',this)">${actionLabel('Open the Portugal photo edition')}</button><button type="button" class="home-atlas-companion" data-home-chapter-focus="atlas-edition-20" onclick="openHomeAtlasEdition('20',this)">${actionLabel('Open the Spain photo edition')}</button></div><div class="home-atlas-edition-images">${ids.map(id=>{
  const p=placeBy(id),photo=atlasPhotosEnabled?atlasPhoto(c,p):null;
  return `<figure><div class="home-atlas-edition-frame">${profileArt(c,p,false)}${photoImage(photo,'',true,true)}<strong>${esc(p.city)} / ${esc(p.name)}</strong></div><figcaption>${photo?photoCredit(photo):'<span class="fine">Atlas illustration, not a photograph.</span>'}</figcaption></figure>`;
 }).join('')}</div></section>`;
}
function homeEditionIndex(){
 const editions=Object.entries(ATLAS_COUNTRY_EDITIONS).sort((a,b)=>Number(b[1].number)-Number(a[1].number));
 const entry=([id,edition])=>{
  const c=cBy(id),place=placeBy(edition.scenes[0][0]),photo=atlasPhotosEnabled&&place?atlasPhoto(c,place):null;
  return `<article class="home-edition-entry" data-edition-country="${esc(id)}"><button type="button" class="home-edition-card" data-home-chapter-focus="atlas-edition-index-${esc(id)}" aria-label="Open the ${esc(c.name)} photo edition" onclick="openHomeAtlasEdition(this.closest('[data-edition-country]').dataset.editionCountry,this)">
   <span class="home-edition-image" aria-hidden="true">${profileArt(c,place||null,false)}${photoImage(photo,'',true,true)}<span class="home-edition-number">VOL. ${esc(edition.number.padStart(2,'0'))}</span></span>
   <span class="home-edition-card-copy"><span><strong>${esc(c.name)}</strong><small>${esc(place?.name||edition.scenes[0][1])}</small></span>${atlasActionIcon('diagonal')}</span>
  </button><div class="home-edition-credit">${photo?photoCredit(photo):'<span class="fine">Atlas illustration, not a photograph.</span>'}</div></article>`;
 };
 return `<section class="section home-editions" id="homeEditionIndex" aria-labelledby="homeEditionIndexTitle">
  <div class="home-editions-head"><div><div class="eyebrow">The atlas in photographs</div><h2 id="homeEditionIndexTitle">The photo editions.</h2><p>Real places, one country at a time. Open a guide to see its photographs and add places to your route.</p></div><div class="home-editions-count"><b>${editions.length}</b><span>Country guides</span></div></div>
  <div class="home-editions-grid" aria-label="Latest photo editions">${editions.slice(0,3).map(entry).join('')}</div>
  ${editions.length>3?`<details id="homeEditionArchive" class="home-edition-archive"${homeEditionArchiveOpen?' open':''}><summary data-home-chapter-focus="atlas-edition-archive"><span class="home-edition-archive-open">Browse ${editions.length-3} more photo editions</span><span class="home-edition-archive-close">Close the photo archive</span></summary><div class="home-editions-grid">${editions.slice(3).map(entry).join('')}</div></details>`:''}
 </section>`;
}
function photoCoverageRows(){
 const photographed=new Set(ATLAS_PHOTOS.map(photo=>photo.place));
 return DATA.map(country=>({country,count:country.places.filter(place=>photographed.has(place.id)).length,
  missing:country.places.filter(place=>!photographed.has(place.id))})).sort((a,b)=>a.country.name.localeCompare(b.country.name,'en'));
}
function photoCoverageSearch(value){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
function photoCoverageMatches(search,row){
 const {country}=row, terms=search.split(/\s+/).filter(Boolean);
 const base=photoCoverageSearch(country.name+' '+country.region);
 const hits=terms.length?country.places.filter(p=>terms.every(t=>(base+' '+photoCoverageSearch(p.city+' '+p.name)).includes(t))):[];
 return !terms.length||terms.every(t=>base.includes(t))||hits.length?{...row,hits:terms.every(t=>base.includes(t))?[]:hits}:null;
}
function photoCoverageShelf(rows=photoCoverageRows()){
 const take=6,view=homePhotoCoverageView, search=photoCoverageSearch(view.query);
 const filtered=rows.filter(({country,missing})=>(!view.region||country.region===view.region)&&(!view.scope||(view.scope==='complete'?!missing.length:missing.length>0))).map(row=>photoCoverageMatches(search,row)).filter(Boolean);
 const pages=Math.max(1,Math.ceil(filtered.length/take));view.page=Math.min(pages-1,Math.max(0,view.page));
 const start=view.page*take;
 const entries=filtered.slice(start,start+take).map(({country,count,missing,hits})=>{
  const id=esc(country.id),name=esc(country.name),photo=atlasPhotosEnabled&&atlasPhoto(country);
  const noun=country.places.length===1?'place':'places';
  return `<li><article class="photo-shelf-card"><button type="button" class="photo-shelf-country" data-home-chapter-focus="photo-country-${id}" data-coverage-country="${id}" onclick="this.focus({preventScroll:true});openCountry(this.dataset.coverageCountry,this)" aria-label="Open ${name} guide; ${count} of ${country.places.length} ${noun} photographed">
   <span class="photo-shelf-image" aria-hidden="true">${atlasCountrySketch(country)}${photoImage(photo,'',true,true)}<span class="photo-shelf-region">${esc(country.region)}</span></span>
   <span class="photo-shelf-caption"><span><strong>${name}</strong><b>${count} / ${country.places.length}</b></span><small>${missing.length?missing.length+' '+(missing.length===1?'place still without a photo':'places still without photos'):'All places photographed'}</small></span>
  </button>
  ${hits.length===1?`<button class="photo-shelf-place" type="button" data-home-chapter-focus="photo-match-${esc(hits[0].id)}" data-coverage-match="${esc(hits[0].id)}" onclick="this.focus({preventScroll:true});openPlace(this.dataset.coverageMatch,this)">${esc(hits[0].name)} ${atlasActionIcon('diagonal')}</button>`:hits.length>1?`<p class="photo-shelf-hit-count">${hits.length} matching places</p>`:''}
  <div class="photo-shelf-credit">${photo?photoCredit(photo):'<span class="fine">Atlas illustration, not a photograph.</span>'}</div></article></li>`;
 }).join('');
 const status=filtered.length===1?'1 country':filtered.length?`Countries ${start+1}–${Math.min(start+take,filtered.length)} of ${filtered.length}`:'No countries match these filters';
 const context=[search?'“'+view.query.trim()+'”':'',view.region,view.scope==='complete'?'All places photographed':view.scope==='gaps'?'Still missing photos':''].filter(Boolean);
 const edges={previous:view.page===0,next:view.page===pages-1};
 const pageLabel=`Page ${view.page+1} of ${pages}`;
 const topPager=pages>1?`<div class="photo-shelf-top-pager" role="navigation" aria-label="Browse country cover pages"><button type="button" aria-label="Earlier countries" data-photo-shelf-top-page="previous" onclick="pagePhotoCoverage(-1)"${edges.previous?' disabled':''}>${atlasActionIcon('left')} <span>Earlier</span></button><span>${pageLabel}</span><button type="button" aria-label="More countries" data-photo-shelf-top-page="next" onclick="pagePhotoCoverage(1)"${edges.next?' disabled':''}><span>More</span> ${atlasActionIcon('right')}</button></div>`:'';
 return `<div class="photo-shelf-resultsbar"><div class="photo-shelf-results-copy"><h4 id="photoCoverageShelfTitle" tabindex="-1" aria-describedby="photoCoverageRange" data-home-chapter-focus="photo-coverage-shelf">${context.length?'Matching countries':'Country covers'}</h4>
 <p class="photo-shelf-status" id="photoCoverageRange">${status}</p>
 ${context.length?`<ul class="photo-shelf-context" aria-label="Active search and filters">${context.map(label=>`<li title="${esc(label)}">${esc(label)}</li>`).join('')}</ul>`:''}</div>${topPager}</div>
 ${entries?`<ul class="photo-coverage-countries photo-shelf-grid">${entries}</ul>`:'<div class="photo-shelf-empty"><strong>Nothing in this view yet.</strong><p>Try a country, city or place name, or clear the filters.</p></div>'}
 ${pages>1?`<div class="photo-shelf-pager" role="navigation" aria-label="Photography index pages after the results"><button type="button" data-photo-shelf-page="previous" onclick="pagePhotoCoverage(-1)" ${edges.previous?'disabled':''}>← Previous</button><span>${pageLabel}</span><button type="button" data-photo-shelf-page="next" onclick="pagePhotoCoverage(1)" ${edges.next?'disabled':''}>Next →</button></div>`:''}`;
}
function refreshPhotoCoverage(announce=false){
 const results=$('#photoCoverageResults');
 if(!results||!$('#homePhotoCoverage')?.open)return;
 homePhotoShelfObserver?.disconnect();homePhotoShelfObserver=null;
 results.innerHTML=photoCoverageShelf();
 homePhotoShelfObserver=observeDeferredPhotos(results);
 const announcer=$('#photoCoverageAnnouncement'),message=announce?$('#photoCoverageRange').textContent:'';
 if(announcer&&announcer.textContent!==message)announcer.textContent=message;
}
function filterPhotoCoverage(form){
 homePhotoCoverageView={query:form.elements.query.value.slice(0,100),region:form.elements.region.value,scope:form.elements.scope.value,page:0};
 refreshPhotoCoverage(true);
 storeNavigation();
}
function resetPhotoCoverage(){
 const form=$('#photoCoverageFilters');
 if(!form)return;
 form.elements.query.value='';form.elements.region.value='';form.elements.scope.value='';
 filterPhotoCoverage(form);
 revealAtlasAction(form.elements.query,form);
 storeNavigation();
}
function pagePhotoCoverage(direction){
 if(!$('#photoCoverageShelfTitle')||![-1,1].includes(direction))return;
 homePhotoCoverageView.page+=direction;
 refreshPhotoCoverage();
 const title=$('#photoCoverageShelfTitle');
 revealAtlasAction(title,title?.closest('.photo-shelf-resultsbar'),0);
 storeNavigation();
}
function homePhotoCoverage(){
 const rows=photoCoverageRows(),covers=new Set(ATLAS_PHOTOS.map(photo=>photo.country)),view=homePhotoCoverageView;
 const regions=[...new Set(rows.map(({country})=>country.region))].sort((a,b)=>a.localeCompare(b,'en'));
 if(!regions.includes(view.region))view.region='';
 if(!['complete','gaps'].includes(view.scope))view.scope='';
 const complete=rows.reduce((n,row)=>n+row.count,0),missing=places.length-complete;
 return `<details id="homePhotoCoverage" class="photo-coverage"${homePhotoCoverageOpen?' open':''}>
 <summary data-home-chapter-focus="photo-coverage-summary"><span class="photo-coverage-summary-icon">${atlasIcon('photo-spots')}</span><span class="photo-coverage-heading"><span class="eyebrow">The photo atlas</span><strong>Photography index</strong></span><span class="photo-coverage-tally"><b>${complete} / ${places.length}</b><span>Places photographed</span></span>${atlasActionIcon('right')}</summary>
 <div class="photo-coverage-body"><div class="photo-coverage-intro"><div><strong>${covers.size} of ${DATA.length} countries with a cover</strong><p>Counts include photographs of the actual place, including labeled archival views. Atlas illustrations do not count.</p></div><meter min="0" max="${places.length}" value="${complete}" aria-label="Places photographed">${complete} of ${places.length}</meter></div>
 ${missing?`<div class="photo-coverage-missing"><h3>${missing} ${missing===1?'place without a photograph':'places without photographs'}</h3><div class="photo-coverage-gap-grid">${rows.flatMap(({country,missing})=>missing.map(place=>`<button type="button" class="photo-coverage-gap" data-home-chapter-focus="photo-gap-${esc(place.id)}" data-coverage-place="${esc(place.id)}" onclick="openPlace(this.dataset.coveragePlace,this)"><span><small>${esc(country.name)} · ${esc(place.city)}</small><strong>${esc(place.name)}</strong></span>${atlasActionIcon('diagonal')}</button>`)).join('')}</div></div>`:'<p class="photo-coverage-all">Every place has a photograph.</p>'}
 <section aria-labelledby="photoCoverageSearchTitle" class="photo-shelf"><div class="photo-shelf-head"><div class="eyebrow">From the field / Country covers</div><h3 id="photoCoverageSearchTitle">Find a country guide</h3></div>
 <form id="photoCoverageFilters" class="photo-shelf-filters" onsubmit="event.preventDefault();filterPhotoCoverage(this)" oninput="filterPhotoCoverage(this)">
  <label>Country, city or place<input type="search" name="query" value="${esc(view.query)}" placeholder="e.g. Georgia or Tbilisi" maxlength="100" autocomplete="off"></label>
  <label>Region<select name="region"><option value="">All regions</option>${regions.map(region=>`<option value="${esc(region)}"${view.region===region?' selected':''}>${esc(region)}</option>`).join('')}</select></label>
  <label>Photo coverage<select name="scope"><option value="">All countries</option><option value="complete"${view.scope==='complete'?' selected':''}>All places photographed</option><option value="gaps"${view.scope==='gaps'?' selected':''}>Still missing photos</option></select></label>
  <button type="button" onclick="resetPhotoCoverage()">Clear filters</button>
 </form>
 <p id="photoCoverageAnnouncement" class="atlas-visually-hidden" role="status"></p><div id="photoCoverageResults">${homePhotoCoverageOpen?photoCoverageShelf(rows):''}</div></section></div></details>`;
}
function offlineKitMarkup(){
 const {atlasEdition,atlasOfflineBytes,atlasOfflineAssembled}=document.body.dataset;
 if(!atlasEdition)return '';
 const local=atlasEdition==='offline',bytes=Number(atlasOfflineBytes);
 const size=Number.isSafeInteger(bytes)&&bytes>0?(bytes/1e6).toFixed(1)+' MB · ':'';
 return `<section class="section atlas-offline-kit" id="offlineKit" aria-labelledby="offlineKitTitle">
 <div class="atlas-offline-intro"><div class="eyebrow">${local?'This file / Offline edition':'Before you leave / Offline edition'}</div><h2 id="offlineKitTitle">${local?'Your atlas is ready offline.':'Take the atlas with you.'}</h2><p>${local?'This copy contains the atlas. You don’t need a connection to browse or plan in it.':'Download one HTML file while you’re online. Open it later in a browser to look up places or plan a trip without a connection.'}</p>
 ${local?'<span class="atlas-offline-ready">✓ No download needed</span>':`<div class="atlas-offline-download"><a href="./offline.html"${atlasOfflineAssembled?'':' download="ATLAS-TRAVEL.html"'}>${actionLabel('Save the atlas for offline use','right')}</a><span>${size}One HTML file</span></div>`}</div>
 <div class="atlas-offline-pass"><div class="atlas-offline-pass-grid"><span>${atlasIcon('map')} <strong>${DATA.length} countries</strong></span><span>${atlasIcon('sightseeing')} <strong>${places.length} places</strong></span><span>${atlasIcon('photo-spots')} <strong>${ATLAS_PHOTOS.length} photographs</strong></span><span>${atlasIcon('route')} <strong>Maps &amp; planner</strong></span></div><div class="atlas-offline-notes"><p>External links, tickets and bookings still need internet.</p><p>Saved trips on the website and in this file do not sync.</p></div></div></section>`;
}
function homeGalleryHeader(){
 const mode=atlasPhotosEnabled?'Destination photographs':'Atlas illustrations';
 const hint=atlasPhotosEnabled?'Real places with photographer credits.':'Browse with illustrated artwork instead of photos.';
 return `<div class="section-heading home-gallery-heading"><div><div class="eyebrow">Visual journeys</div><h2 id="homeGalleryTitle">Postcards from the world.</h2></div>
 <div class="home-media-control" data-home-media="${atlasPhotosEnabled?'photos':'illustrations'}"><span class="home-media-icon" aria-hidden="true">${atlasIcon(atlasPhotosEnabled?'photo-spots':'map')}</span>
 <div class="home-media-copy"><span class="eyebrow">Atlas display</span><strong>${mode}</strong><p id="homeMediaDescription">${hint}</p></div>
 <button type="button" id="homeMediaToggle" data-home-chapter-focus="media-mode" aria-describedby="homeMediaDescription${photoPreferenceSaved?'':' homeMediaWarning'}" onclick="photoSettings(this)">${atlasPhotosEnabled?'Use illustrations':'Enable photographs'}</button>
 ${photoPreferenceSaved?'':'<p class="home-media-warning" id="homeMediaWarning">Changed for this visit only. This browser could not save your preference.</p>'}</div></div>`;
}
function home(){
 const quick=[['map','World Map','World atlas','Rotate the globe and find a destination.'],['calendar','Seasons','Find your season','Explore the best months for every country.'],['route','Trip Planner','Build an itinerary','Design a single or multi-city journey.'],['wallet','Budget','Calculate a budget','Plan domestic costs for your group.']];
 const cards=quick.map(([ic,target,label,desc])=>'<button class="quick-card" onclick="go(\''+target+'\')">'+atlasIcon(ic)+'<strong>'+label+'</strong><small>'+desc+'</small></button>').join('');
 const categories=allCats.map(x=>'<button class="category-card" onclick="homeCategory(\''+x+'\')">'+atlasIcon(x)+'<strong>'+catName(x)+'</strong><small>'+places.filter(p=>p.category===x).length+' places</small></button>').join('');
 const photoDeck=homePhotoDeck();
 const searchForm='<form class="hero-search" onsubmit="event.preventDefault();homeSearch()"><input id="homeQuery" data-home-chapter-focus="cover-search" maxlength="200" oninput="storeNavigation()" placeholder="Country, city or hidden gem…" aria-label="Search destinations"><button type="submit">Search →</button></form>';
 $('#app').innerHTML='<section class="hero'+(photoDeck?' home-photo-hero':'')+'"><div class="home-hero-copy"><div class="eyebrow">The independent travel atlas</div><h1>The world is closer <em>than you think.</em></h1><p>Find remarkable places and plan a trip for your season and budget.</p><div class="hero-actions">'+btn('Explore the world →',"go('Explore')",'rust')+btn('Plan a journey',"go('Trip Planner')")+'</div>'+(photoDeck?'':searchForm)+'</div>'+(photoDeck?photoDeck+searchForm:'<div class="hero-visual"><canvas id="heroGlobe" width="650" height="500" aria-label="Interactive rotating globe"></canvas><div class="globe-note">Interactive atlas · drag to explore</div></div>')+'</section><div class="numbers"><div><b>'+DATA.length+'</b><span class="stat-label">Countries to explore</span></div><div><b>'+places.length+'</b><span class="stat-label">Curated places</span></div><div><b>7</b><span class="stat-label">Travel categories</span></div></div>'+
 homeChaptersMarkup()+homeAtlasEdition()+homeEditionIndex()+
 '<section class="section" aria-labelledby="homeGalleryTitle">'+homeGalleryHeader()+homePhotoCoverage()+'<div id="atlasGallery"></div></section>'+
 '<section class="section"><div class="section-heading"><div><div class="eyebrow">Your next adventure</div><h2>Make the world your own.</h2></div></div><div class="quick-grid">'+cards+'</div></section>'+offlineKitMarkup()+
 '<section class="section"><div class="section-heading"><div><div class="eyebrow">Explore by interest</div><h2>Travel your way.</h2></div>'+btn('All places →',"go('Explore')")+'</div><div class="category-grid">'+categories+'</div></section>'+
 '<section class="section"><div class="section-heading"><div><div class="eyebrow">Editor’s selection / Six country guides</div><h2>Where will the next trip take you?</h2></div>'+btn('All destinations →',"go('Explore')")+'</div><div class="grid three home-editorial-grid" id="homeEditorial">'+[0,25,22,10,24,21].map(i=>countryCard(DATA[i],{deferPhoto:true,homeGuide:true})).join('')+'</div></section><section class="section notice">* Estimated domestic costs only. '+sourceNote+' The downloadable offline edition includes all credited photos. Other artwork is illustrative.</section>';
 if(!photoDeck)mountMap($('#heroGlobe'),true,DATA,true);
 const coverCredits=$('.home-photo-credits');
 coverCredits?.addEventListener('toggle',()=>{
  if(coverCredits.isConnected&&!restoringHistory){homePhotoCreditsOpen=coverCredits.open;storeNavigation();}
 });
 homeEditorialObserver=observeDeferredPhotos($('#homeEditorial'));
 homeEditionObserver=observeDeferredPhotos($('#homeAtlasEdition'));
 homeEditionIndexObserver=observeDeferredPhotos($('#homeEditionIndex'));
 const coverage=$('#homePhotoCoverage');
 coverage.addEventListener('toggle',()=>{
  if(!coverage.isConnected)return;
  homePhotoCoverageOpen=coverage.open;
  if(coverage.open&&!$('#photoCoverageResults')?.firstElementChild)refreshPhotoCoverage();
  if(!coverage.open){homePhotoShelfObserver?.disconnect();homePhotoShelfObserver=null;$('#photoCoverageResults').replaceChildren();}
  if(!restoringHistory)storeNavigation();
 });
 if(coverage.open)homePhotoShelfObserver=observeDeferredPhotos($('#photoCoverageResults'));

 renderHomeChapter();
 restoreHomeBrief();
 showGallery();
}


let catalogView='grid',catalogLimit=24,catalogFiltersOpen=false;
try{catalogView=localStorage.getItem('atlas.catalogView')==='list'?'list':'grid'}catch{}
function setCatalogView(v){catalogView=v;try{localStorage.setItem('atlas.catalogView',v)}catch{}results()}
function setCatalogCategory(x){cat=x;catalogLimit=24;const k=$('#catalogType');if(k&&x!=='all')k.value='places';else if(k)k.value='auto';results()}
function toggleCatalogFilters(){
 catalogFiltersOpen=!catalogFiltersOpen;
 $('#catalogFilters').dataset.expanded=String(catalogFiltersOpen);
 $('#catalogFilterToggle').setAttribute('aria-expanded',String(catalogFiltersOpen));
 storeNavigation();
}
function resetCatalog(){
 search='';cat='all';catalogLimit=24;catalogFiltersOpen=false;explore();$('#q')?.focus();storeNavigation();
}
function catalogShowMore(){
 const prior=$('#results').querySelectorAll('[data-catalog-result]').length;
 catalogLimit+=24;results(prior);
 const marker=$('#catalogBatch-'+prior);
 const first=marker?.nextElementSibling?.querySelector('[data-catalog-result]');
 if(first){
  const context={getBoundingClientRect:()=>{
   const top=marker.getBoundingClientRect().top,bottom=first.getBoundingClientRect().bottom+10;
   return {top,bottom,height:bottom-top};
  }};
  revealAtlasAction(first,context);
 }
 storeNavigation();
}
function catalogBackToSearch(){
 revealAtlasAction($('#q'),$('.catalog-toolbar'));
 storeNavigation();
}
function catalogCards(items,begin,total,mode){
 const renderCard=mode==='places'?placeCard:countryCard;
 return items.map((item,offset)=>{
  const index=begin+offset;
  const marker=index>0&&index%24===0?`<div class="catalog-batch" id="catalogBatch-${index}"><span class="eyebrow">Next in this search</span><strong>${mode==='places'?'Places':'Countries'} ${index+1}–${Math.min(index+24,total)} of ${total}</strong></div>`:'';
  return marker+renderCard(item,{catalog:true});
 }).join('');
}
function catalogFilterSummary(rawBudget){
 const type=$('#catalogType').value,media=$('#catalogMedia').value,region=$('#region').value;
 const labels=[region,type==='places'||cat!=='all'?'Places':type==='countries'?'Countries':'',cat!=='all'?catName(cat):'',media==='photos'?'Real photographs':'',rawBudget<20000?'Up to '+rub(rawBudget):''].filter(Boolean);
 const count=Number(Boolean(region))+Number(type!=='auto')+Number(cat!=='all'&&type!=='places')+Number(media==='photos')+Number(rawBudget<20000);
 $('#catalogFilterCount').textContent=count?' ('+count+')':'';
 const summary=$('#catalogFilterSummary');
 summary.hidden=!labels.length;
 summary.innerHTML=labels.map(label=>'<span>'+esc(label)+'</span>').join('');
}
function catalogData(q,region,type,budget,sort,category,photoOnly=false){
 const query=photoCoverageSearch(q);
 const pool=DATA.filter(c=>(!region||c.region===region)&&(!budget||estimate(c,7,2).perPersonPerDay<=budget));
 let cc=pool.filter(c=>photoCoverageSearch([c.name,c.region,c.description].join(' ')).includes(query));
 let ids=new Set(pool.map(c=>c.id)),pp=places.filter(p=>ids.has(p.countryId)&&(category==='all'||p.category===category)&&photoCoverageSearch([p.name,p.city,p.country,p.description].join(' ')).includes(query));
 const placeMode=type==='places'||category!=='all'||type==='auto'&&query&&cc.length===0;
 if(photoOnly){
  const photographed=new Set(ATLAS_PHOTOS.map(p=>placeMode?p.place:p.country));
  if(placeMode)pp=pp.filter(p=>photographed.has(p.id));else cc=cc.filter(c=>photographed.has(c.id));
 }
 const order=(a,b)=>sort==='budget'?estimate(a,7,2).perPersonPerDay-estimate(b,7,2).perPersonPerDay:sort==='pop'?b.metrics[1]-a.metrics[1]:sort==='epi'?b.epi.score-a.epi.score:a.name.localeCompare(b.name);
 if(placeMode)pp.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):order(cBy(a.countryId),cBy(b.countryId))||a.name.localeCompare(b.name));else cc.sort(order);
 return {items:placeMode?pp:cc,placeMode};
}
function explore(){
 const regions=[...new Set(DATA.map(c=>c.region))].sort();
 $('#app').innerHTML=heading('The atlas','Explore destinations','Browse countries and places, compare estimated daily costs, or explore only entries with real photographs.')+
 '<div class="catalog-layout"><div class="catalog-toolbar"><input id="q" placeholder="Search countries, cities and places…" value="'+esc(search)+'" oninput="search=this.value;catalogLimit=24;results()" aria-label="Search destinations"><select id="sort" onchange="catalogLimit=24;results()" aria-label="Sort destinations"><option value="name">Name A–Z</option><option value="budget">Lowest cost</option><option value="pop">Popularity (editorial)</option><option value="epi">Environmental performance</option></select><div class="view-toggle"><button id="gridView" onclick="setCatalogView(\'grid\')">Grid</button><button id="listView" onclick="setCatalogView(\'list\')">List</button></div></div><aside class="card catalog-filters" id="catalogFilters" data-expanded="'+String(catalogFiltersOpen)+'"><button type="button" id="catalogFilterToggle" aria-expanded="'+String(catalogFiltersOpen)+'" aria-controls="catalogFilterFields" onclick="toggleCatalogFilters()"><span>Filters<span id="catalogFilterCount"></span></span><span aria-hidden="true">⌄</span></button><div id="catalogFilterFields"><h3>Refine your search</h3><div class="filter-group"><label for="region">Region</label><select id="region" onchange="catalogLimit=24;results()"><option value="">All regions</option>'+regions.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></div>'+
 '<div class="filter-group"><label for="catalogType">Show</label><select id="catalogType" onchange="cat=\'all\';catalogLimit=24;results()"><option value="auto">Smart search</option><option value="countries">Countries</option><option value="places" '+(cat!=='all'?'selected':'')+'>Places</option></select></div>'+
 '<div class="filter-group"><label for="catalogMedia">Imagery</label><select id="catalogMedia" onchange="catalogLimit=24;results()"><option value="all">All artwork</option><option value="photos">Real photographs only</option></select>'+(!atlasPhotosEnabled?'<small class="fine">Photographs are hidden in your display mode.</small>':'')+'</div>'+
 '<div class="filter-group"><label for="catalogBudget">Maximum daily budget</label><strong id="budgetLabel">Any budget</strong><input type="range" id="catalogBudget" min="0" max="20000" step="500" value="20000" oninput="catalogLimit=24;results()"><span class="fine">Comfort estimate per person, domestic costs only.</span></div>'+
 '<div class="filter-group categories"><span class="filter-label">Categories</span>'+['all',...allCats].map(x=>'<button class="category-filter" data-cat="'+x+'" onclick="setCatalogCategory(\''+x+'\')"><span>'+atlasIcon(x==='all'?'map':x)+(x==='all'?'All interests':catName(x))+'</span><small>'+(x==='all'?places.length:places.filter(p=>p.category===x).length)+'</small></button>').join('')+'</div><button style="width:100%" onclick="resetCatalog()">Reset filters</button></div></aside>'+
 '<section class="catalog-main"><div class="catalog-ledger"><div><div class="eyebrow">Destination directory</div><h2 id="catalogResultsTitle">Countries</h2></div><div class="catalog-count"><span id="count" role="status" aria-live="polite"></span><div class="catalog-progress" aria-hidden="true"><span id="catalogProgress"></span></div></div><div id="catalogFilterSummary" class="catalog-filter-summary" aria-label="Active filters" hidden></div></div><div id="marketDesk" hidden></div><div id="results" class="catalog-results" aria-labelledby="catalogResultsTitle"></div><div id="catalogTail" class="catalog-tail" hidden><p id="catalogTailLabel"></p><div id="catalogMore"></div><button type="button" class="catalog-search-return" onclick="catalogBackToSearch()">Back to search</button></div></section></div>';
 catalogLimit=24;results();
}
const atlasMarketStops=['28-2','0-2','20-3','21-2','6-2'];
function renderMarketDesk(data){
 const desk=$('#marketDesk');
 const ids=cat==='food'&&data.placeMode?new Set(data.items.map(p=>p.id)):new Set();
 const matches=atlasMarketStops.filter(id=>ids.has(id)).map(placeBy);
 desk.hidden=!matches.length;
 desk.innerHTML=!matches.length?'':`<section class="atlas-market-desk" aria-labelledby="marketDeskTitle"><div class="atlas-market-head"><div><div class="eyebrow">Food / Editor’s selection</div><h2 id="marketDeskTitle">Across the market counter.</h2></div><p>${matches.length} featured ${matches.length===1?'market matches':'markets match'} your filters. The full catalog is below.</p></div><div class="atlas-market-grid">${matches.map(p=>{
  const c=cBy(p.countryId),photo=atlasPhotosEnabled?atlasPhoto(c,p):null;
  return `<article class="atlas-market-card" data-market-place="${esc(p.id)}"><button type="button" class="atlas-market-guide" aria-label="Market guide: ${esc(p.name)}" data-market-guide="${esc(p.id)}" onclick="this.focus({preventScroll:true});openPlace(this.dataset.marketGuide,this)"><span class="atlas-market-image">${profileArt(c,p,false)}${photoImage(photo,'',true,true)}<span class="atlas-market-place">${esc(p.city)} / ${esc(c.name)}</span></span><span class="atlas-market-name">${esc(p.name)} ${atlasActionIcon('diagonal')}</span></button><div class="atlas-market-credit">${photo?photoCredit(photo):'<span class="fine">Atlas illustration, not a photograph.</span>'}</div></article>`;
 }).join('')}</div></section>`;
}
function results(appendFrom=0){
 stopCatalogThumbs();
 const v=+$('#catalogBudget').value,budget=v===20000?0:v===0?1:v;
 $('#budgetLabel').textContent=v===20000?'Any budget':'Up to '+rub(v);
 catalogFilterSummary(v);
 const data=catalogData(search,$('#region').value,$('#catalogType').value,budget,$('#sort').value,cat,$('#catalogMedia').value==='photos'),items=data.items,shown=items.slice(0,catalogLimit);
 const mode=data.placeMode?'places':'countries', remaining=items.length-shown.length;
 $('#catalogResultsTitle').textContent=data.placeMode?'Places':'Countries';
 $('#count').textContent='Showing '+shown.length+' of '+items.length+' '+mode;
 $('#catalogProgress').style.width=(items.length?100*shown.length/items.length:0)+'%';
 const grid=$('#results');
 grid.className='catalog-results'+(catalogView==='list'?' list':'');
 if(appendFrom>0)grid.insertAdjacentHTML('beforeend',catalogCards(shown.slice(appendFrom),appendFrom,items.length,mode));
 else{
  grid.innerHTML=catalogCards(shown,0,items.length,mode)||'<div class="catalog-empty">No destinations match. Try resetting filters or increasing your budget.</div>';
  renderMarketDesk(data);
 }
 catalogThumbObserver=observeDeferredPhotos($('.catalog-main'));
 $('#catalogTail').hidden=!shown.length;
 $('#catalogTailLabel').textContent=remaining?remaining+' more '+mode+' match this search.':items.length===1?'You’re viewing the only match.':'You’re viewing all '+items.length+' matching '+mode+'.';
 $('#catalogMore').innerHTML=remaining?'<button type="button" onclick="catalogShowMore()">Show '+Math.min(24,remaining)+' more</button>':'';
 ['grid','list'].forEach(v=>{const b=$('#'+v+'View');b.classList.toggle('active',catalogView===v);b.setAttribute('aria-pressed',String(catalogView===v))});
 document.querySelectorAll('.category-filter').forEach(b=>{b.classList.toggle('active',b.dataset.cat===cat);b.setAttribute('aria-pressed',String(b.dataset.cat===cat))});
 if(!restoringHistory)storeNavigation();
}

function metric(label,value,color,explain){return `<div class="metric"><div class="row"><b>${label}</b><b>${value==null?'Not available':value+'/10'}</b></div><div class="segments" role="img" aria-label="${esc(label)}: ${value==null?'not available':value+' out of 10'}" style="--color:${color}">${Array.from({length:10},(_,i)=>`<span class="${i<value?'on':''}"></span>`).join('')}</div><small>${explain}</small></div>`}function months(c){return `<div class="monthgrid">${MONTHS.map((m,i)=>`<div class="${c.months.includes(i+1)?'good':''}">${m.slice(0,3)}</div>`).join('')}</div><p class="fine">Highlighted months: broad editorial suggestions, not a local weather forecast.</p>`}function countryHubs(entries){
 const totals=new Map();
 for(const p of entries)totals.set(p.city,(totals.get(p.city)||0)+1);
 return [...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}
function showCountryPlaces(hub='all',category='all',mode='Places'){
 city=hub;cat=category;profileTab=mode==='Map'?'Map':'Places';render();
 revealCountryPlacesTitle();
 storeNavigation();
}
function renderCountryKeepingControl(keepFocus,source=document.activeElement){
 const origin=source?.getBoundingClientRect().top,scroll=window.scrollY;
 render();
 const control=keepFocus?.();
 if(!control){window.scrollTo({top:scroll,left:0,behavior:'instant'});storeNavigation();return;}
 // The full country hero and the compact city hero have different heights.
 // Anchor the initiating control in the viewport, not at an unrelated page offset.
 const narrow=matchMedia('(max-width:1000px)').matches;
 const upper=narrow?Math.max(14,Math.ceil($('body > header')?.getBoundingClientRect().bottom||0)+12):14;
 const mobileNav=$('#mobileNav'),lower=mobileNav?.getClientRects().length?mobileNav.getBoundingClientRect().top:window.innerHeight;
 const {top,height}=control.getBoundingClientRect();
 const position=Math.max(upper,Math.min((lower||window.innerHeight)-height-12,Number.isFinite(origin)?origin:upper));
 window.scrollTo({top:window.scrollY+top-position,left:0,behavior:'instant'});
 control.focus({preventScroll:true});
 storeNavigation();
}
function setCountryGuideFilter(field,value,from){
 if(field==='city')city=value;else cat=value;
 renderCountryKeepingControl(()=>from==='chip'?[...document.querySelectorAll('[data-guide-category]')].find(b=>b.dataset.guideCategory===value):$(field==='city'?'#countryHubFilter':'#countryCategoryFilter'));
}
function setCountryBrowseView(mode){
 profileTab=mode==='Map'?'Map':'Places';
 renderCountryKeepingControl(()=>$(profileTab==='Map'?'#countryViewMap':'#countryViewList'));
}
function openPlaceCity(id,mode,trigger){
 const p=placeBy(id);
 if(!p)return;
 trigger?.focus({preventScroll:true});
 mode=mode==='Map'?'Map':'Places';
 navigateAtlas({page:'Country',id:p.countryId},{countryBrowseSeed:{place:p.id,mode}});
 if(mode==='Map')focusCountryMapPreview(true);
 else revealCountryPlacesTitle();
 storeNavigation();
}
function openCityPlan(){
 if(page!=='Country'||city==='all'||!cBy(selected)?.places.some(p=>p.city===city))return;
 const departure=city,interest=allCats.includes(cat)?cat:'all';
 navigateAtlas({page:'Trip Planner',id:selected});
 $('#hub').value=departure;
 $('#focus').value=interest;
 makePlan();
}
function cityPhotoCard(p,photo,cover=false){
 return `<figure class="atlas-city-photo-card ${cover?'atlas-city-lead':''}">
 <button type="button" class="atlas-city-photo-link" data-city-photo="${esc(p.id)}" aria-label="Open photo guide: ${esc(p.name)}" onclick="openPlace('${esc(p.id)}',this)">
 ${photoImage(photo,'',!cover,!cover,cover)}<span><small>${esc(catName(p.category))}</small><strong>${esc(p.name)}</strong></span>${atlasActionIcon('diagonal')}</button>
 <figcaption>${photoCredit(photo)}${profileTab==='Places'?`<button type="button" class="atlas-city-photo-map" data-city-photo-map="${esc(p.id)}" aria-label="Show on map: ${esc(p.name)}" onclick="openCityPhotoMap(this.dataset.cityPhotoMap,this)">${atlasIcon('map')} <span>On the map</span></button>`:''}</figcaption></figure>`;
}
function openCityPhotoMap(id,from){
 const p=placeBy(id);
 if(page!=='Country'||profileTab!=='Places'||p?.countryId!==selected||p.city!==city||cat!=='all'&&p.category!==cat)return;
 from.focus({preventScroll:true});
 // These are two views of one country route, not a second history entry.
 profileTab='Map';countryMapSubject=id;render();
 focusCountryMapPreview(true);
 storeNavigation();
}
function revealCountryPlacesTitle(){
 const title=$('#countryPlacesTitle');
 revealAtlasAction(title,title?.closest('.atlas-city-cover-copy'));
}
function revealCountryMap(){
 const canvas=$('.country-map-main #map');
 if(!canvas)return;
 const rect=canvas.getBoundingClientRect();
 const header=$('body > header')?.getBoundingClientRect();
 const lower=$('#mobileNav')?.getBoundingClientRect();
 const top=header&&header.right>rect.left&&header.left<rect.right?Math.max(0,header.bottom):0;
 const bottom=lower?.height?Math.min(innerHeight,lower.top):innerHeight;
 const context=$('.country-map-main .country-map-edition');
 // Fit the map and its context when possible. On a short display, start
 // at the canvas rather than centering a map taller than the viewport.
 if(rect.height+16>bottom-top){
  window.scrollTo({top:window.scrollY+rect.top-top-8,left:0,behavior:'instant'});
  canvas.focus({preventScroll:true});
 }else revealAtlasAction(canvas,context||canvas);
}
function toggleCityPhotoMap(){
 if(page!=='Country'||city==='all')return;
 profileTab=profileTab==='Map'?'Places':'Map';
 render();
 if(profileTab==='Map')revealCountryMap();else revealCountryPlacesTitle();
 storeNavigation();
}
function citySpread(c,local,featured,photo){
 const filtered=local.filter(p=>cat==='all'||p.category===cat);
 const exact=filtered.filter(p=>ATLAS_SITE_PINS[p.id]).length;
 const photos=atlasPhotosEnabled?filtered.filter(p=>atlasPhoto(c,p)):[];
 const countWord=(n,w)=>n+' '+w+(n===1?'':'s');
 return `<section class="atlas-city-spread" aria-labelledby="countryPlacesTitle">
 <div class="atlas-city-cover atlas-city-edition ${photo?'has-photo':'is-illustration'}">
 ${!photo?`<div class="atlas-city-cover-image" aria-hidden="true">${atlasCountrySketch(c)}</div>`:''}
 <div class="atlas-city-cover-copy">
 <div class="eyebrow">${esc(c.region)} / ${esc(c.name)} / City guide</div>
 <h2 id="countryPlacesTitle" tabindex="-1">${esc(city)}</h2>
 <p>${cat==='all'?'Find places to visit, explore the map, or start a trip here.':'Currently browsing '+esc(catName(cat))+'. Your itinerary starts here with that focus.'}</p>
 <div class="atlas-city-proof"><span>${countWord(filtered.length,'matching place')}</span><span>${countWord(exact,'verified pin')}</span>${photos.length?`<span>${countWord(photos.length,'real photograph')}</span>`:''}</div>
 <div class="atlas-city-actions"><button type="button" id="cityPlanAction" class="rust" onclick="openCityPlan()">${atlasIcon('route')} Plan from ${esc(city)} ${atlasActionIcon('diagonal')}</button><button type="button" id="cityViewAction" onclick="toggleCityPhotoMap()">${atlasIcon(profileTab==='Map'?'sightseeing':'map')} ${profileTab==='Map'?'Back to city places':'Open city map'}</button></div>
 </div>
 ${photo?cityPhotoCard(featured,photo,true):'<div class="atlas-city-cover-label">Atlas illustration · regional map</div>'}
 </div>
 </section>`;
}
function countryCityPhotoDesk(c,local){
 if(!atlasPhotosEnabled||city==='all'||cat!=='all'||profileTab!=='Places')return '';
 const cover=$('.atlas-city-cover [data-city-photo]')?.dataset.cityPhoto;
 const companions=local.filter(p=>p.id!==cover&&atlasPhoto(c,p));
 return companions.length?`<section class="atlas-city-photo-desk" aria-labelledby="countryCityPhotoTitle"><div class="atlas-city-photo-desk-head"><div><div class="eyebrow">On location</div><h3 id="countryCityPhotoTitle">${esc(city)} in photographs</h3></div><p class="fine">Open a place guide or see its map reference.</p></div><div class="atlas-city-contact-sheet" data-city-photo-count="${companions.length}">${companions.map(p=>cityPhotoCard(p,atlasPhoto(c,p))).join('')}</div></section>`:'';
}
function countryBrowseCover(c,local){
 const editorCover={'Barcelona':'20-1','Lisbon':'21-1','Vladivostok':'1-0'}[city];
 const pool=city!=='all'&&cat!=='all'?local.filter(p=>p.category===cat):local;
 const featured=atlasPhotosEnabled&&(pool.find(p=>p.id===editorCover&&atlasPhoto(c,p))||pool.find(p=>atlasPhoto(c,p)));
 const photo=featured&&atlasPhoto(c,featured),activeCity=city!=='all';
 if(activeCity)return citySpread(c,local,featured,photo);
 const name=activeCity?city:c.name,photoLabel=photo?photo.title:'Atlas illustration · regional map';
 return `<div class="atlas-city-cover ${photo?'has-photo':'is-illustration'}">
  <div class="atlas-city-cover-image" aria-hidden="true">${atlasCountrySketch(c)}${photoImage(photo,'',false,false,true)}</div>
  <div class="atlas-city-cover-copy"><div class="eyebrow">${esc(c.region)} / ${esc(c.name)} / Place finder</div>
  <h2 id="countryPlacesTitle" tabindex="-1">${esc(activeCity?name:'Explore '+name)}</h2>
  <p>${local.length} catalogued ${local.length===1?'place':'places'} ${activeCity?'in this area':'across '+countryHubs(local).length+' areas'}.</p>
  </div>
  <div class="atlas-city-cover-label">${photo?`<details><summary>${esc(photoLabel)}</summary>${photoCredit(photo)}</details>`:photoLabel}</div>
 </div>`;
}
function countryBrowseTools(entries,local,count){
 const hubs=countryHubs(entries),totals=new Map();
 local.forEach(p=>totals.set(p.category,(totals.get(p.category)||0)+1));
 const option=(value,label)=>`<option value="${esc(value)}" ${cat===value?'selected':''}>${esc(label)}</option>`;
 return `<section class="atlas-city-controls" aria-labelledby="countryFilterTitle">
 <div class="atlas-city-filter-summary"><div><span class="eyebrow">Place finder</span><h3 id="countryFilterTitle" tabindex="-1">Filter destinations</h3><span role="status">${count} matching ${count===1?'place':'places'} · ${esc(city==='all'?'All cities / regions':city)}</span></div><button type="button" class="atlas-city-skip" onclick="jumpCountryBrowse('${profileTab==='Map'?'map':'countryResultsTitle'}')">${actionLabel(profileTab==='Map'?'Jump to map':'Jump to results')}</button></div>
 <div class="atlas-city-filterbar"><label for="countryHubFilter">City or region <select id="countryHubFilter" aria-label="Filter by city or region" onchange="setCountryGuideFilter('city',this.value)"><option value="all">All cities / regions</option>${hubs.map(([name])=>`<option value="${esc(name)}" ${city===name?'selected':''}>${esc(name)}</option>`).join('')}</select></label>
 <label for="countryCategoryFilter">Category <select id="countryCategoryFilter" aria-label="Filter by category" onchange="setCountryGuideFilter('category',this.value)">${option('all','All categories')}${allCats.map(x=>option(x,catName(x))).join('')}</select></label>
 <div class="atlas-city-views" aria-label="Destination view" role="group">${[['Places','List'],['Map','Map']].map(([mode,label])=>`<button id="countryView${label}" type="button" aria-pressed="${profileTab===mode}" onclick="setCountryBrowseView('${mode}')">${atlasIcon(mode==='Map'?'map':'sightseeing')} ${label}</button>`).join('')}</div></div>
 <div class="atlas-city-categories" aria-label="Place categories" role="group">${[['all',local.length],...allCats.map(x=>[x,totals.get(x)||0])].map(([x,n])=>`<button type="button" data-guide-category="${x}" aria-pressed="${cat===x}" onclick="setCountryGuideFilter('category',this.dataset.guideCategory,'chip')">${atlasIcon(x)}<span>${x==='all'?'All places':catName(x)}</span><b>${n}</b></button>`).join('')}</div></section>`;
}
function cityResultCard(p){
 const c=cBy(p.countryId),photo=atlasPhoto(c,p),label=esc(p.name);
 return `<article class="card tile atlas-city-result${profileTab==='Map'&&countryMapSubject===p.id?' is-map-selected':''}" data-browse-place="${esc(p.id)}">
 <div class="atlas-city-result-art">${profileArt(c,p,false)}${photoImage(photo,'',true)}
 ${atlasPhotosEnabled&&photo?`<button type="button" class="catalog-photo-open" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(photo)},this)">${atlasActionIcon('expand')}</button>`:''}</div>
 <div class="atlas-city-result-copy"><div class="eyebrow">${esc(catName(p.category))} · ${esc(p.city)}</div>
 <h3><button type="button" class="catalog-guide-open" aria-label="Explore ${label}" onclick="openPlace('${esc(p.id)}',this.closest('.tile'))">${label} ${atlasActionIcon('diagonal')}</button></h3>
 <p>${esc(p.description)}</p>${atlasPhotosEnabled?photoCredit(photo):''}</div></article>`;
}
function countryBrowse(c,entries){
 if(city!=='all'&&!entries.some(p=>p.city===city))city='all';
 if(!allCats.includes(cat))cat='all';
 const local=entries.filter(p=>city==='all'||p.city===city);
 const categoryEntries=entries.filter(p=>cat==='all'||p.category===cat);
 const results=local.filter(p=>cat==='all'||p.category===cat);
 const scope=cat==='all'?'All categories':catName(cat);
 const mapData=profileTab==='Map'?countryMapData(c,results):null;
 if(mapData&&city!=='all'&&!results.some(p=>p.id===countryMapSubject)){
  const pictured=x=>atlasPhotosEnabled&&atlasPhoto(c,x);
  countryMapSubject=(mapData.verified.find(pictured)||results.find(pictured)||mapData.verified[0]||results[0])?.id||'';
 }
 if(city==='all')countryMapSubject='';
 $('#profile').innerHTML=countryBrowseCover(c,local)+countryBrowseTools(entries,local,results.length)+(mapData?countryMapPanel(categoryEntries,results,mapData):'')+
 `<div class="atlas-city-results-heading"><div><h3 id="countryResultsTitle" tabindex="-1">${esc(scope)}</h3><p class="muted" id="countryPlacesCount">${results.length} ${results.length===1?'place':'places'}</p></div><button type="button" class="atlas-city-skip" onclick="jumpCountryBrowse('countryFilterTitle')">Back to filters ↑</button></div><div class="atlas-city-results" id="countryPlacesResults">${results.map(cityResultCard).join('')||`<div class="empty atlas-city-empty"><p>No places in this category for the selected area. Try another category or city.</p><button type="button" onclick="setCountryGuideFilter('category','all')">Clear category filter</button></div>`}</div>`;
 const desk=countryCityPhotoDesk(c,local);
 if(desk)$('#profile').insertAdjacentHTML('beforeend',desk);
 cityDeskObserver=observeDeferredPhotos($('.atlas-city-contact-sheet'));
 if(mapData){
  const canvas=$('#map');
  const selectMark=mountMap(canvas,false,mapData.points,false,mapData.focus,{
   local:mapData.local,coast:mapData.local?ATLAS_LOCAL_COASTS[city]:null,selectedPinKey:countryMapSubject?countryMapKey(placeBy(countryMapSubject)):null,
   label:mapData.local?'Filtered map of verified sites and approximate areas':'Overview map of filtered areas',
   onSelect:p=>{
    if(city==='all'||city!==p.city){selectCountryMapHub(p.city,'map');return}
    const id=p.pinKind==='site'?p.id:p.items.find(x=>x.id===countryMapSubject)?.id||p.items[0]?.id;
    if(id)selectCountryMapSubject(id,'map');
   }
  });
  canvas.refreshAtlasSelection=selectMark;
 }
}
function jumpCountryBrowse(id){
 if(page!=='Country'||!['map','countryResultsTitle','countryFilterTitle'].includes(id))return;
 if(id==='map')revealCountryMap();
 else{
  const target=$('#'+id);
  revealAtlasAction(target,target?.closest('.atlas-city-filter-summary,.atlas-city-results-heading'));
 }
 storeNavigation();
}
function countryHubCards(entries){
 const hubs=countryHubs(entries);
 return `<section class="country-hubs-section" aria-labelledby="countryHubsTitle"><div class="country-section-title"><div><div class="eyebrow">Plan by area</div><h2 id="countryHubsTitle">Cities &amp; regions</h2></div>${btn('Browse all '+entries.length+' places','showCountryPlaces()')}</div><div class="country-hub-grid">${hubs.slice(0,6).map(([name,n])=>`<button class="country-hub" data-hub="${esc(name)}" onclick="showCountryPlaces(this.dataset.hub)"><span>${atlasIcon('map')}<strong>${esc(name)}</strong><small>${n} ${n===1?'place':'places'}</small></span><i aria-hidden="true">→</i></button>`).join('')}</div></section>`;
}
function countryEditorialPhoto(c,p,i){
 const photo=atlasPhoto(c,p),index=ATLAS_PHOTOS.indexOf(photo),label=esc(p.name);
 return `<article class="card tile country-postcard" data-guide-place="${esc(p.id)}">
 <div class="art"><button type="button" class="country-postcard-image" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openCountryPhoto(${index},this)">${photoImage(photo,'',true)}<span class="country-postcard-index" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><span class="country-postcard-expand" aria-hidden="true">${atlasActionIcon('expand')}</span></button></div>
 <div class="country-postcard-caption"><div class="eyebrow">${esc(p.city)} · ${esc(catName(p.category))}</div><h3><button type="button" class="country-postcard-guide" aria-label="Explore ${label}" onclick="openPlace('${esc(p.id)}',this.closest('.country-postcard'))">${label} ${atlasActionIcon('diagonal')}</button></h3>${photoCredit(photo)}</div></article>`;
}
function openCountryPhoto(index,trigger){
 const ids=new Set([...document.querySelectorAll('.country-postcard')].map(card=>card.dataset.guidePlace));
 const indices=ATLAS_PHOTOS.flatMap((p,i)=>!p.asset&&ids.has(p.place)?[i]:[]);
 // Match the visible postcard order rather than the worldwide gallery order.
 const order=[...ids];
 indices.sort((a,b)=>order.indexOf(ATLAS_PHOTOS[a].place)-order.indexOf(ATLAS_PHOTOS[b].place));
 if(indices.includes(index))openPhotoViewer(index,trigger,false,indices);
}
function showCountryJourneyMap(){
 city='all';cat='all';profileTab='Map';render();
 revealCountryPlacesTitle();
 storeNavigation();
}
function countryJourney(c,entries){
 const hubs=countryHubs(entries).length;
 return `<section class="country-journey" aria-labelledby="countryJourneyTitle"><div class="country-journey-intro"><div class="eyebrow">From inspiration to itinerary</div><h2 id="countryJourneyTitle">Make it your trip</h2></div><div class="country-journey-actions">
 <button type="button" id="guideJourneyMap" class="country-journey-action" onclick="showCountryJourneyMap()"><span class="country-journey-icon">${atlasIcon('map')}</span><span><strong>Open country map</strong><small>${entries.length} places in ${hubs} ${hubs===1?'area':'areas'}</small></span>${atlasActionIcon('diagonal')}</button>
 <button type="button" id="guideJourneyPlan" class="country-journey-action" onclick="navigateAtlas({page:'Trip Planner',id:'${c.id}'})"><span class="country-journey-icon">${atlasIcon('route')}</span><span><strong>Build an itinerary</strong><small>Start with ${esc(c.name)}</small></span>${atlasActionIcon('diagonal')}</button></div></section>`;
}
function openCountryInterestPlan(category){
 if(page!=='Country'||!allCats.includes(category))return;
 $('#countryInterestPlan')?.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id:selected});
 $('#focus').value=category;
 makePlan();
}
function showCountryInterest(){jumpCountryEditorial('collections')}
function chooseCountryInterest(category){
 if(page!=='Country'||!allCats.includes(category))return;
 const entries=places.filter(p=>p.countryId===selected);
 if(!entries.some(p=>p.category===category))return;
 countryInterest=category;
 const section=$('#countryInterest');
 section.innerHTML=countryInterestMarkup(cBy(selected),entries);
 revealAtlasAction(section.querySelector('[data-interest-cat][aria-pressed="true"]'));
 storeNavigation();
}
function countryInterestMarkup(c,entries){
 const groups=new Map(allCats.map(key=>[key,entries.filter(p=>p.category===key)]));
 const available=[...groups].filter(([,items])=>items.length);
 const current=groups.get(countryInterest)?.length?countryInterest:
   available.find(([,items])=>atlasPhotosEnabled&&items.some(p=>atlasPhoto(c,p)))?.[0]??available[0]?.[0];
 if(!current)return '<p>No collections are available for this country yet.</p>';
 countryInterest=current;
 const items=groups.get(current);
 const lead=items.find(p=>atlasPhotosEnabled&&atlasPhoto(c,p))||items[0];
 const photo=atlasPhotosEnabled&&atlasPhoto(c,lead);
 const more=items.filter(p=>p.id!==lead.id);
 return `<div class="country-interest-head"><div><div class="eyebrow">The atlas collection / ${esc(c.name)}</div><h2 id="countryInterestTitle" tabindex="-1">Follow your interests.</h2></div><p>Browse places by theme. These are editorial collections, not a popularity ranking.</p></div>
 ${countryEditorialLinks(c,'collections')}
 <div class="country-interest-categories" role="group" aria-label="Country collections">${[...groups].map(([key,list])=>`<button type="button" data-interest-cat="${key}" aria-pressed="${key===current}" ${list.length?'':'disabled title="Not yet in the atlas"'} onclick="chooseCountryInterest(this.dataset.interestCat)">${atlasIcon(key)}<span>${esc(catName(key))}</span><b>${list.length}</b></button>`).join('')}</div>
 <div class="country-interest-body">
 <article class="country-interest-lead" data-interest-place="${esc(lead.id)}">
 <button class="country-interest-image" type="button" aria-label="Collection guide: ${esc(lead.name)}" onclick="openPlace(this.closest('article').dataset.interestPlace,this)">
 <span class="country-interest-art">${profileArt(c,lead,false).match(/<svg[\s\S]*?<\/svg>/)?.[0]||''}${photoImage(photo,'',true)}</span><span class="country-interest-caption"><small>${esc(lead.city)} · ${photo?'Photograph':'Atlas illustration'}</small><strong>${esc(lead.name)}</strong></span>${atlasActionIcon('diagonal')}</button>
 ${photo?'<div class="country-interest-credit">'+photoCredit(photo)+'</div>':''}</article>
 <div class="country-interest-reading"><div class="eyebrow">${esc(catName(current))} / ${items.length} ${items.length===1?'place':'places'}</div><h3>${esc(interestLabels[current])}</h3>
 <p>${esc(lead.description)}</p>
 ${more.length?`<ul class="country-interest-index" aria-label="More in this collection">${more.slice(0,3).map(p=>`<li data-interest-place="${esc(p.id)}"><button type="button" onclick="openPlace(this.closest('li').dataset.interestPlace,this)"><span><strong>${esc(p.name)}</strong><small>${esc(p.city)}</small></span>${atlasActionIcon('diagonal')}</button></li>`).join('')}</ul>`:''}</div></div>
 <div class="country-interest-actions" aria-label="Explore this category"><span class="fine" role="status">${esc(catName(current))} · ${items.length} in the atlas</span>
 <button type="button" id="countryInterestList" onclick="showCountryPlaces('all','${current}')">Full list ${atlasActionIcon('right')}</button>
 <button type="button" id="countryInterestMap" onclick="showCountryPlaces('all','${current}','Map')">${atlasIcon('map')} View map</button>
 <button type="button" id="countryInterestPlan" class="rust" onclick="openCountryInterestPlan('${current}')">${atlasIcon('route')} Plan around this</button></div>`;
}
const ATLAS_COUNTRY_EDITIONS={
 '16':{
  number:'38',
  title:'Morocco, from the medinas to the High Atlas and the dunes.',
  intro:'Start with the folds of Erg Chebbi near Merzouga. The gallery then moves between Marrakech and Fes, before turning to Chefchaouen, the Atlantic and the Imlil Valley. These are separate stops, not a single itinerary.',
  scenes:[
   ['16-9','The ridges of Erg Chebbi','Curves in the wind-shaped sand catch the light near Merzouga, with a dark ridge on the horizon.'],
   ['16-0','Across Jemaa el-Fnaa','The open square contrasts with the narrow streets of the Marrakech medina.'],
   ['16-1','Inside a courtyard of Bahia Palace','Tilework and carved details frame an open courtyard at the historic palace.'],
   ['16-2','The plants of Jardin Majorelle','A close photograph of the garden’s cactus collection shows the ridged stems and spines in detail.','https://www.jardinmajorelle.com/en/thegarden/','Jardin Majorelle visitor guide'],
   ['16-3','Down a lane in the Marrakech medina','The walls and turns of a small lane show a different side of Marrakech from its main square.','https://whc.unesco.org/en/list/331/','UNESCO: Medina of Marrakesh'],
   ['16-4','A side street in Fes el Bali','Buildings lean toward one another above a narrow side street.','https://whc.unesco.org/en/list/170/','UNESCO: Medina of Fez'],
   ['16-5','Looking down into Chouara Tannery','From above, the circular vats form a pattern within the tightly built old city.'],
   ['16-6','Blue lanes in Chefchaouen','Blue-painted walls frame a lane in the old medina.'],
   ['16-7','The Atlantic at Essaouira Beach','Sand opens onto the Atlantic at Essaouira, away from the narrow lanes and enclosed courtyards.'],
   ['16-8','Above the Imlil Valley','Settlements sit among the slopes of Toubkal National Park. This photograph shows the Imlil Valley, not the summit or a marked trail.']
  ]
 },
 '15':{
  number:'37',
  title:'Egypt, from the lanes of Cairo to the Nile and the Red Sea.',
  intro:'Approach Philae from the water, then look back through a different stretch of Egypt: Cairo’s market and citadel, the Giza plateau, and the monumental landscapes of Luxor. The final frames trade stone for saltwater around Giftun and the Sinai coast. These are separate stops, not a single itinerary.',
  scenes:[
   ['15-7','From the water to the Temple of Isis','The walls of Philae rise from Agilkia Island, where the temple complex was relocated. This photograph shows the approach by water.'],
   ['15-0','Under the market canopy','The covered lanes of Khan el-Khalili feel like a different city from the open Giza plateau.'],
   ['15-1','Outside the Egyptian Museum at Tahrir','In this 2010 photograph, palms flank the historic museum. This is the original museum beside Tahrir Square, not the Grand Egyptian Museum near Giza.','https://egymonuments.gov.eg/en/museums/egyptian-museum/','Egyptian Museum visitor guide'],
   ['15-2','The Citadel above Cairo','The historic fortress and the domes of the Mosque of Muhammad Ali look out across Cairo.'],
   ['15-3','The pyramids on the Giza plateau','The pyramids rise above the dry plateau west of Cairo.'],
   ['15-4','Facing the Great Sphinx','The limestone figure has a view of its own here, separate from the pyramids’ cover.'],
   ['15-5','The temple complex at Karnak','Obelisks rise over a sunlit stone courtyard in the Luxor temple complex.'],
   ['15-6','The dry folds of the Valley of the Kings','Ridges and tracks show how the tombs sit within the landscape. The photograph shows the valley, not a tomb interior.'],
   ['15-8','Blue water around the Giftun Islands','One of the Giftun islands near Hurghada sits on the horizon, beyond the blue Red Sea.'],
   ['15-9','At the edge of Ras Mohammed','The Sinai coast meets the Red Sea within Ras Mohammed National Park.']
  ]
 },
 '14':{
  number:'36',
  title:'United Arab Emirates, from old Dubai to the coast and mountains.',
  intro:'Start on a lane in Al Fahidi, then cross Dubai Creek and follow the waterfront past the souk and Al Seef. The next views span Dubai Marina, Kite Beach and the city from above before heading inland to Jebel Hafeet. The Abu Dhabi entries link to their official visitor guides.',
  scenes:[
   ['14-2','A narrow lane in Al Fahidi','Wood and ochre walls line this lane in the historic district. A wind tower rises past the turn.','https://www.visitdubai.com/en/places-to-visit/al-fahidi-historical-neighbourhood','Visit Dubai: Al Fahidi'],
   ['14-3','Across Dubai Creek by abra','A view from a small passenger boat shows the open channel and the boats along its banks. This photograph dates to 2009.'],
   ['14-5','Under the roof of the Gold Souk','The ribs of the covered lane lead between jewelry shops in this archival photograph of the Deira market.'],
   ['14-6','On Dubai Creek near Al Seef','A single wooden boat sits in the water near the Al Seef waterfront. The view looks across the creek, not into the district’s buildings.','https://www.visitdubai.com/en/places-to-visit/al-seef','Visit Dubai: Al Seef'],
   ['14-1','Boats against the Dubai Marina skyline','Boats sit in the basin below a band of towers. The name refers to the whole marina, not to an individual building.'],
   ['14-4','At Kite Beach in Jumeirah','This photograph shows Kite Beach, one of several public beaches along the Jumeirah coast.','https://www.visitdubai.com/en/explore-dubai/dubai-neighbourhoods/jumeirah','Visit Dubai: Jumeirah beaches'],
   ['14-0','Looking out from Burj Khalifa','A wide skyline photograph from the tower looks down over Dubai. It shows the view from Burj Khalifa, not the tower itself.','https://ticket.atthetop.ae/frequently-asked-questions/','At the Top visitor guide'],
   ['14-9','The ridges of Jebel Hafeet','Bare rock rises above the surrounding plain at Jebel Hafeet, near Al Ain.'],
   ['14-7','Visiting Sheikh Zayed Grand Mosque','No verified photograph is shown in this guide. The mosque’s visitor site has information on access and etiquette.','https://www.szgmc.gov.ae/en/individual-booking','Sheikh Zayed Grand Mosque visitor guide'],
   ['14-8','Visiting Louvre Abu Dhabi','No verified photograph is shown in this guide. The museum’s own site shows its exterior and explains its photography guidelines.','https://www.louvreabudhabi.ae/about-us/pressroom/photography-guidelines','Louvre Abu Dhabi photography guidelines']
  ]
 },
 '13':{
  number:'35',
  title:'Kazakhstan, from the shore at Kolsai to the skyline of Astana.',
  intro:'Begin beside Middle Kolsai Lake, then see the ravines of Charyn and the snowy slopes above Almaty. The city chapter goes from a mountain viewpoint to the Green Bazaar and pedestrian Panfilov Street. In Astana, look out from Baiterek and get close to goldwork from a steppe burial mound in the National Museum. These are separate stops, not a single itinerary.',
  scenes:[
   ['13-7','From the northern shore of Middle Kolsai','Fallen trunks line the shore. Beyond them, dark forest and pale cliffs reflect across Middle Kolsai Lake.'],
   ['13-6','The red walls of Charyn Canyon','Rock towers cast narrow shadows into the canyon, above a winding floor.'],
   ['13-3','Winter above Medeu’s gorge','Snow outlines the sides of Maloalmatinskoye Gorge from above. This photograph shows the wider Medeu nature park, not a rink session.'],
   ['13-4','Shymbulak beneath Talgar Pass','A white slope opens beneath the clouds at the head of the ski area. This is a landscape photograph, not a snow report.'],
   ['13-1','From Kok Tobe toward the mountain range','Trees and the outer city fall away below the snow-lined mountains. The camera looks out from Kok Tobe, not toward the hill.'],
   ['13-2','The yellow façade of Ascension Cathedral','Painted woodwork and towers frame the central entrance of Almaty’s cathedral.','https://visitalmaty.kz/activity/svyato-voznesenskij-kafedralnyj-sobor/','Visit Almaty: Ascension Cathedral'],
   ['13-0','Above the aisles of the Green Bazaar','Rows of produce counters fill the market hall, photographed from an upper level.'],
   ['13-5','Along pedestrian Panfilov Street','Benches, trees and an open walkway show a pedestrian section of the street in Almaty.'],
   ['13-8','Looking out from Baiterek','Broad avenues and the city’s skyline fill this 2021 view from the observation deck. It shows what you can see from the tower, not its exterior.','https://www.visitastana.kz/en/about-city/what-to-see/monument-astana-bayterek/','Visit Astana: Baiterek'],
   ['13-9','Gold from the Taksay burial mound','Five small gold plaques in a display case carry four stylized griffin heads each. Dated to the sixth to fifth centuries BCE, they come from the Taksay I burial ground in western Kazakhstan. The photograph shows the exhibits, not the museum exterior. Confirm access to the gold halls before you visit.','https://www.nmrk.kz/en/structure/exhibition-activities/','National Museum exhibition halls']
  ]
 },
 '12':{
  number:'34',
  title:'Armenia, from the basalt columns of Garni to the forests of Dilijan.',
  intro:'Stand beneath the basalt columns of Garni Gorge, see Geghard against its cliffs, then head north to the shores of Lake Sevan and Lake Parz. In Yerevan the guide goes from the Cascade at night to the jars and baskets of GUM Market. These are separate stops, not a single itinerary.',
  scenes:[
   ['12-6','The basalt columns of Garni Gorge','Rows of rock columns follow the curve of the gorge. Broken basalt at their feet makes it easy to see the polygonal cross sections.'],
   ['12-7','The courtyard at Geghard','The stone monastery sits below the steep sides of the Upper Azat Valley. Several churches and tombs in the complex were cut into the rock.','https://whc.unesco.org/en/list/960/','UNESCO World Heritage listing'],
   ['12-5','Garni Temple above the gorge','The temple’s colonnade stands on a high terrace at Garni.'],
   ['12-8','Looking across northern Lake Sevan','From the hills near the peninsula, the shore curves away beneath a line of distant mountains.'],
   ['12-9','Lake Parz at the forest edge','Trees fill the far shore of Lake Parz in Dilijan National Park. The close branches on the opposite bank frame the water.'],
   ['12-0','Looking down the Cascade after dark','Light picks out the terraces and patterned paving, with Tamanyan Street continuing into Yerevan beyond.'],
   ['12-1','Reflections in Republic Square','The lit façades reflect across the water after dark in this archival view of central Yerevan.','https://www.yerevan.am/en/square/','City of Yerevan: Republic Square'],
   ['12-2','The stone façade of the Matenadaran','A deep arch marks the entrance to the manuscript museum designed by Mark Grigoryan. This view shows the exterior, not the collection.','https://matenadaran.am/en/matenadaran/museum-and-gallery/museum-of-matenadaran/','Matenadaran Museum'],
   ['12-3','Honey and herbs at GUM Market','Stacked jars and bags of herbs fill a stall inside the market hall in Yerevan.'],
   ['12-4','At the corner of Saryan and Amiryan','A flight of steps and a shade tree mark this angle on the intersection. The photograph shows the corner rather than the length of Saryan Street.']
  ]
 },
 '11':{
  number:'33',
  title:'Georgia, from the towers of Svaneti to the Black Sea.',
  intro:'Start with the stone towers of Mestia and the forest trail toward Chalaadi Glacier. Then visit two hilltop landmarks, the bath quarter and markets of Tbilisi, and the seafront and city square of Batumi. These stops span several regions, not a single itinerary.',
  scenes:[
   ['11-6','The stone towers of Mestia','Square stone towers rise above the rooftops. Low clouds hang over the wooded Svaneti slopes behind them.'],
   ['11-7','Through the forest toward Chalaadi Glacier','Sunlight filters through conifers onto a rocky section of the trail. The photograph shows the trail, not the glacier.','https://georgia.travel/svan-glaciers-chalaati','Georgia Travel: Chalaati Glacier'],
   ['11-5','Gergeti Trinity Church above Stepantsminda','The church and its bell tower stand on a high ridge in the Caucasus.'],
   ['11-4','Jvari on the ridge above Mtskheta','Seen from Mtskheta, the monastery breaks the skyline at the end of a rocky ridge.'],
   ['11-0','Narikala above the rooftops','The stones of the fortress trace the rise of the hill above Tbilisi. This is an archival view, not an access update.'],
   ['11-1','The bath domes of Abanotubani','Brick domes sit low in the valley, with balconies and trees rising behind the baths.'],
   ['11-2','On a table at Dry Bridge Market','Metal pitchers, old utensils and small objects fill a table at the Tbilisi flea market.'],
   ['11-8','Under the palms on Batumi Boulevard','A palm-lined path runs parallel to the shore and separates the gardens from the beach.'],
   ['11-9','A view over Europe Square','The square opens out between the old façades, with newer towers beyond. This view shows the plaza in its wider city setting.'],
   ['11-3','Under canvas at Dezerter Bazaar','Daniela Majzlanová photographed this covered passage in 2016. The archival image shows the market at that time, not today’s layout or opening status.','https://georgia.travel/markets/deserters-bazaar','Georgia Travel: Dezerter Bazaar']
  ]
 },
 '9':{
  number:'32',
  title:'India, from Kerala’s backwaters to the gates of Agra.',
  intro:'Begin on the water near Alappuzha and follow the coast north to two very different beaches in Goa. Then see Jaipur’s façades and hillside fort, the stone gateways of Agra, and Delhi’s gardens, monuments and market lanes. These stops span several regions, not a single itinerary.',
  scenes:[
   ['9-9','Houseboats on the Alappuzha backwaters','Houseboats sit along a palm-lined bank. Warm morning light reflects across the still water.'],
   ['9-7','The shoreline at Palolem','The beach curves away past palms on one side and shallow water on the other.'],
   ['9-8','Anjuna’s rocky edge','From above the shore, dark rocks and red earth edge the Arabian Sea.'],
   ['9-5','The windows of Hawa Mahal after dark','Rows of small windows glow against the night in this 2019 photograph of Jaipur’s street-facing façade.'],
   ['9-6','Amber Fort across Maota Lake','The palace and its walls follow the slope above the lake outside Jaipur.'],
   ['9-3','The white marble of the Taj Mahal','The main dome and four minarets stand above the gardens at the Taj Mahal in Agra.'],
   ['9-4','The red stone of Amar Singh Gate','Birds cross the sky above the layered outer walls and gate of Agra Fort.'],
   ['9-0','Across the lawn to Humayun’s Tomb','Red sandstone arches sit beneath a pale dome, viewed from the gardens in Delhi.'],
   ['9-2','India Gate at dusk','The arch stands at the end of the broad avenue as the sky fades to pink over New Delhi.'],
   ['9-1','A lane in Chandni Chowk','This black-and-white photograph dates to 2014. It looks down a market lane in Old Delhi, where goods spill from the shopfronts.']
  ]
 },
 '5':{
  number:'31',
  title:'China, from the pillars of Zhangjiajie to Shanghai’s waterfront.',
  intro:'Begin among the sandstone pillars of Hunan, then follow the Li River past the karst peaks in Guangxi. The series also takes in the walls and courtyards near Beijing, a pit of terracotta figures near Xi’an, and historic lanes in Shanghai and Chengdu. These are separate stops across several provinces.',
  scenes:[
   ['5-7','Between the sandstone pillars of Zhangjiajie','Forested pillars rise across a deep valley in Zhangjiajie National Forest Park. The blue ridges behind them show how far the landscape extends.'],
   ['5-8','Karst peaks above the Li River','Near Xingping, steep karst peaks rise straight from the banks of the Li River.'],
   ['5-1','Along the ridge at Mutianyu','The stone wall follows the wooded ridge from one watchtower to the next.'],
   ['5-0','Across the Forbidden City courtyard','The Hall of Supreme Harmony stands beyond the long stone courtyard and terraces in Beijing.'],
   ['5-2','The blue roof of the Temple of Heaven','Overhanging branches frame the Hall of Prayer for Good Harvests in this 2024 photograph.'],
   ['5-6','Looking down into Pit 1','This 2007 photograph looks down the rows of Terracotta Warriors at the museum near Xi’an.','https://www.bmy.com.cn/jingtai/bmyweb/ticketing.html','Museum visitor information'],
   ['5-3','The historic side of the Bund','A 2015 street photograph shows the stone façades along Shanghai’s Huangpu riverfront, not the towers across the river in Pudong.'],
   ['5-4','The Exquisite Jade Rock in Yu Garden','Light falls through the openings in this ornamental stone inside the garden grounds.'],
   ['5-5','A narrow lane in Tianzifang','Parked scooters line a narrow alley between brick walls and shopfronts.'],
   ['5-9','Lanterns over Jinli Street','Red lanterns fill the upper frame in this 2009 street photograph from Chengdu.']
  ]
 },
 '29':{
  number:'30',
  title:'Brazil, from the spray of Iguaçu to the Rio waterfront.',
  intro:'Start with the falls seen from Brazil, then look down on two rivers meeting near Manaus. Head to Salvador for the façades of Pelourinho, São Paulo for the market and MASP, and Rio for the beaches and city hills. These stops span several regions, not a single itinerary.',
  scenes:[
   ['29-7','High water at Iguaçu Falls','In this 2015 photograph from the Brazilian side, red-brown water drops over a broad shelf of rock and throws mist into the trees.'],
   ['29-9','Where two rivers run side by side','From the air near Manaus, the dark Rio Negro and the much lighter Solimões meet in a long, visible seam.'],
   ['29-8','Along the cobbles in Pelourinho','The street curves past rows of façades and the towers of Nossa Senhora do Rosário dos Pretos in Salvador.'],
   ['29-5','Under the market’s vaulted roof','This 2025 photograph looks down an aisle of São Paulo’s Municipal Market beneath the long skylight.'],
   ['29-6','The red frame on Avenida Paulista','Lina Bo Bardi’s building stands above the pavement on red supports. This is a street view, not a photograph of the collection.','https://masp.org.br/en/about','MASP: the building and its history'],
   ['29-4','A tram on the Lapa arches','A yellow tram crosses the Carioca Aqueduct in this photograph from 2008. The image is not a guide to current tram service.'],
   ['29-0','Corcovado from across the lagoon','Look on the left ridge for the small silhouette of Christ the Redeemer. This landscape was photographed from Lagoa Rodrigo de Freitas, not the viewing platform.'],
   ['29-1','Sugarloaf above Guanabara Bay','The rounded summit stands above the water at the entrance to the bay.'],
   ['29-2','The arc of Copacabana','A photograph from 2011 follows Copacabana’s long curve of sand and its high-rise waterfront.'],
   ['29-3','Ipanema and the Two Brothers','Morro Dois Irmãos frames the coast beyond Ipanema Beach.']
  ]
 },
 '28':{
  number:'29',
  title:'Mexico, from mineral cliffs to the Caribbean.',
  intro:'Begin at the pale mineral cliffs outside Oaxaca. Follow the story through hilltop stone plazas, Mexico City streets and markets, then to the ruins and beaches of the Yucatán Peninsula. These photographs span several regions, not a single day trip.',
  scenes:[
   ['28-6','The mineral cliffs at Hierve el Agua','Pale mineral deposits spill over the edge of a green hillside. The cliff face looks like flowing water even when the rock is dry.'],
   ['28-5','The hilltop plazas of Monte Albán','In this 2010 panorama, stone platforms border the grassy terraces above the Oaxaca valley.'],
   ['28-4','Facing the Pyramid of the Sun','A broad view shows the stepped monument and the open ground around it at Teotihuacán.'],
   ['28-9','The steps of El Castillo at Chichén Itzá','This archival photograph from 1985 frames the pyramid beyond lower stonework. It is not a view of the similarly named building at Tulum.'],
   ['28-7','From the ruins to the Caribbean','Stonework rises above the bright water at Tulum, the site of a former Maya port.'],
   ['28-8','Along the arc of Playa Delfines','Rows of palapas give way to a wide sweep of sand and sea at this beach in Cancún.'],
   ['28-0','A view up to Chapultepec Castle','The photograph looks up at the hilltop castle from the former House of Mirrors.'],
   ['28-1','Across the Zócalo from above','From the balcony, the Metropolitan Cathedral is to the left of the broad main square.'],
   ['28-3','Street façades in Roma Norte','A 2016 street photograph shows buildings along Plaza Río de Janeiro, not the sculpture at its centre.'],
   ['28-2','At the produce stands in Coyoacán','Fruit and vegetables fill the counters at this market in Mexico City.']
  ]
 },
 '27':{
  number:'28',
  title:'The United States, from granite walls to city lights.',
  intro:'Start with the afternoon light across Yosemite Valley, then see the storm clouds over the Grand Canyon and the coast of California. The series crosses to New York for Bow Bridge, the steps of the Met and the lights of Times Square. These stops span several regions; treat them as separate trips.',
  scenes:[
   ['27-9','Across Yosemite Valley from Tunnel View','El Capitan rises above the trees on the left. On the other side of the valley, Bridalveil Fall drops from the granite wall.'],
   ['27-8','Storm clouds over the South Rim','Ridges and side canyons recede beneath a layer of clouds in this National Park Service photograph from the Rim Trail east of Mather Point.'],
   ['27-4','Above the fog at the Golden Gate','The bridge’s tower rises through a bank of fog at the mouth of San Francisco Bay.'],
   ['27-5','Along Santa Monica’s coastline','The wide beach stretches along the bay towards Pacific Palisades and Malibu.'],
   ['27-6','Griffith Observatory above Los Angeles','The domes sit above the hillside as the light fades over the city.'],
   ['27-7','Traffic lights on the Strip','A 2023 long exposure turns the traffic on Las Vegas Boulevard into ribbons of light.'],
   ['27-0','Reflections below Bow Bridge','The pedestrian bridge and the trees behind it are reflected in the lake at Central Park.'],
   ['27-1','On Fifth Avenue at the Met','The museum’s main entrance and stone façade face Fifth Avenue.'],
   ['27-3','Ninth Avenue at Chelsea Market','An archival street photograph from 2011 shows the lettering above the market entrance.'],
   ['27-2','Night on Seventh Avenue','Billboards and the crowds below them fill the street in this broad view of Times Square.']
  ]
 },
 '7':{
  number:'27',
  title:'Malaysia, from forest bridges to lantern-lit streets.',
  intro:'Start with the arc of Langkawi’s Sky Bridge, then look back towards the coast from Cenang Beach. On the mainland and Penang, follow the story through a railway cutting, covered walkways, limestone steps and tables set out after dark.',
  scenes:[
   ['7-8','High above the trees on Langkawi','The curved deck of the Sky Bridge spans the forested gap beneath the cable stays.'],
   ['7-7','Along the shore at Cenang Beach','The beach opens onto the Andaman Sea on the west side of Langkawi.'],
   ['7-5','On the slope at Penang Hill','The funicular tracks drop away through a green corridor above George Town.'],
   ['7-4','A story in steel on Stewart Lane','Lefty’s Narrowest Five Foot Way is part of the Marking George Town series. Wire figures flank the window of a covered walkway.','https://www.mbpp.gov.my/en/media/galeri/arca','Penang Island City Council: sculptures'],
   ['7-6','Shophouses along Chulia Street','Low shopfronts and covered entries line this street in George Town.'],
   ['7-1','At the steps to Batu Caves','In this 2016 photograph, the stairs rise between limestone walls. The steps have since been repainted.'],
   ['7-0','Twin towers against the night','The lit towers and their skybridge stand out against the dark sky.'],
   ['7-3','Lawns and fountains at KLCC Park','Trees and a terraced water feature sit below the city skyline.'],
   ['7-2','Tables after dark on Jalan Alor','In this street photograph, diners and stalls share the road with cars.'],
   ['7-9','Into the night market on Jonker Street','Market crowds fill the street between rows of shophouses in Melaka.']
  ]
 },
 '39':{
  number:'26',
  title:'Sri Lanka, from the hill-country railway to the Indian Ocean.',
  intro:'Begin with a train crossing the stone arches near Ella. Then look across the highlands, from Little Adam’s Peak to the rock fortress at Sigiriya, before following the coast south past Galle and Mirissa. The cities, hills and national park are separate stops, not a single-day loop.',
  scenes:[
   ['39-5','A train on the Nine Arches Bridge','The Denuwara Manike crosses the stone viaduct just above the green valley near Ella.'],
   ['39-6','Layers of green at Little Adam’s Peak','From the Ravana Cave trail, the ridges of Little Adam’s Peak stand above thick vegetation.'],
   ['39-2','Across to the rock fortress','The steep sides of Sigiriya rise above the trees, seen from nearby Pidurangala.'],
   ['39-3','Outside the caves at Dambulla','A white colonnade follows the base of the rock. This is the exterior of the cave temple, not the shrines or paintings inside.','https://ccf.gov.lk/heritage-sites/dambulla-cave-temple/','Central Cultural Fund: Dambulla'],
   ['39-4','Across Kandy Lake to the temple','The waterfront frames the Temple of the Sacred Tooth Relic. The photograph shows the exterior only.'],
   ['39-1','A market street in Pettah','An archival street photograph from 2007 shows pedestrians and tuk-tuks between Colombo’s shopfronts.'],
   ['39-0','Along the sea at Galle Face Green','The lights of Colombo line the Indian Ocean beyond the open waterfront. This is not Galle Fort.'],
   ['39-7','Galle Fort along the water','An archival photograph from 1992 shows the lighthouse above the sea wall.'],
   ['39-8','Palm shade at Mirissa','From the shade of the trees, the sand opens up towards the bay.'],
   ['39-9','A leopard in the shade at Yala','A leopard rests beside low brush. This is one photograph of a sighting, not a guarantee of seeing wildlife.']
  ]
 },
 '38':{
  number:'25',
  title:'The Philippines, from limestone lagoons to lantern-lit streets.',
  intro:'Begin between the limestone walls of El Nido, then look inland on Coron Island rather than out over its harbor. On other islands, see Cebu’s falls and historic basilica, Bohol’s hills and shore, and sunset on Boracay. Finish with a walk through the walled city and the streets of Manila.',
  scenes:[
   ['38-5','Between the cliffs of Big Lagoon','Calm green water fills the space between steep limestone walls in El Nido.'],
   ['38-6','Inside Coron Island at Kayangan Lake','The shaded lake is enclosed by limestone cliffs. This is the lake itself, not the harbor seen from the trail.'],
   ['38-4','The lower cascade at Kawasan Falls','Two streams of white water drop into the pool in Badian. The photograph shows the lower tier in 2026.'],
   ['38-3','Looking up at the Santo Niño Basilica','The dark stone façade rises against bright clouds over Cebu City.'],
   ['38-8','Across the Chocolate Hills','Rounded hills repeat across the inland Bohol landscape.'],
   ['38-9','At the waterline on Alona Beach','Palm trees line the coast of Panglao, above a stretch of turquoise shallows.'],
   ['38-7','Sails at sunset on White Beach','Sailboats are silhouetted against the setting sun off Boracay.'],
   ['38-0','Fort Santiago across the moat','The stone ramparts stand above still water at the edge of Intramuros.'],
   ['38-1','Across the plaza at Rizal Park','A line of flags leads towards Richard Kissling’s monument in Manila.'],
   ['38-2','Ongpin Street after dark','Red lanterns hang over the street in Manila’s Binondo neighborhood.']
  ]
 },
 '23':{
  number:'24',
  title:'Germany, from canal lights to hilltop castles.',
  intro:'Start with the lights reflected in Hamburg’s warehouse district. Follow Berlin’s waterfront and its surviving stretch of wall, then look over the rooftops of Munich before heading south to the Bavarian foothills. Heidelberg makes a separate stop on the Neckar.',
  scenes:[
   ['23-9','Canal lights in the Speicherstadt','Brick warehouses line two dark canals where they meet beneath the illuminated Wasserschloss.'],
   ['23-1','Across the Spree to Museum Island','The dome of the Bode Museum reflects in the river at the northern tip of the island.'],
   ['23-0','Sunrise at Brandenburg Gate','The pale sky brightens behind the columns at Pariser Platz.'],
   ['23-2','Along the Wall on Mühlenstraße','The wide street view shows the surviving stretch of wall beside the public pavement, without isolating an individual mural.'],
   ['23-3','Under the clouds in Kreuzberg','The canal bends under a low arched bridge in this high-dynamic-range photograph.'],
   ['23-4','High above Marienplatz','The spire and façade of the New Town Hall overlook the square below.'],
   ['23-5','A market stall at Viktualienmarkt','Bowls of olives and antipasti fill the stall in Munich’s open-air market.'],
   ['23-6','The Monopteros above the lawn','A white colonnade crowns a small hill in the English Garden.'],
   ['23-7','Neuschwanstein in winter','Seen from the Bavarian countryside, the castle stands on a ridge beneath the snowy slopes of the Tegelbergkopf and Hoher Straußberg.'],
   ['23-8','Heidelberg Castle above the roofs','The red sandstone ruins sit on a wooded hillside over the old town.']
  ]
 },
 '32':{
  number:'23',
  title:'New Zealand, from winter lakes to steaming terraces.',
  intro:'Start with the snow above Lake Wakatipu. Follow the glacier-fed river through Hooker Valley and see the slopes of Mitre Peak over Piopiotahi, then head north to Wellington, Waitomo and the geothermal terraces of Rotorua. These are separate stops, not a single-day loop.',
  scenes:[
   ['32-6','Winter above Lake Wakatipu','Snow remains along the hillside above Queenstown, with blue water and mountains beyond.'],
   ['32-8','Up the river in Hooker Valley','A rocky river bed leads towards snow-covered slopes beneath the clouds. Check current track conditions before setting out.'],
   ['32-7','Mitre Peak above Piopiotahi','Steep green slopes rise right out of the fiord. Te Anau is the planning hub, not the location of this photograph.'],
   ['32-9','Low tide at Tahunanui','At the edge of Nelson, a wide stretch of sand separates the promenade from the water.'],
   ['32-5','The waterfront at Te Papa','See the national museum from the city side of its waterfront block.'],
   ['32-4','Outside the Waitomo caves','The photograph shows the entrance and visitor centre, not the interior of the cave. Photography is not permitted inside the Waitomo Glowworm Caves.','https://www.waitomo.com/discover/more/frequently-asked-questions','Discover Waitomo photography rules'],
   ['32-3','Visiting the Hobbiton Movie Set','No visitor photograph is reproduced here. The operator’s terms limit visitor photographs to personal use.','https://www.hobbitontours.com/terms-and-conditions/','Hobbiton photography terms'],
   ['32-2','Steam across Te Puia','Steam drifts along the silica terraces beside the walkway in Rotorua.'],
   ['32-1','Across the lawn to the Auckland Museum','The museum’s colonnade faces the open grass of Auckland Domain.'],
   ['32-0','Looking straight up at Sky Tower','Seen from the base, the tower narrows to a ring against the clouds.']
  ]
 },
 '30':{
  number:'22',
  title:'Australia, from limestone stacks to the reef.',
  intro:'Start where the Southern Ocean meets the cliffs at Port Campbell. From there, see Melbourne’s market and public square, follow the harbor through Sydney, and head north to Brisbane and the Great Barrier Reef. For Uluṟu, the guide links to the park’s photography guidance instead of displaying a photograph.',
  scenes:[
   ['30-8','Last light at the Twelve Apostles','Waves curl around the limestone stacks below the cliffs at Port Campbell.'],
   ['30-4','At the doors of Queen Victoria Market','Across the tram tracks, the market’s ornate street frontage faces Melbourne.'],
   ['30-5','Across Federation Square','Sharp angles and patterned panels face a wide public plaza.'],
   ['30-2','Looking along The Rocks','Brick façades line the street with the Harbour Bridge rising behind them.'],
   ['30-3','The Harbour Bridge from Milsons Point','The steel arch crosses the water below a low bank of cloud.'],
   ['30-0','The sails of the Opera House','The white roof shells rise over the edge of Sydney Harbour.'],
   ['30-1','Bondi Beach from above','Surf traces the curve of the sand at Bondi.'],
   ['30-9','A walk into South Bank Parklands','Footpaths lead between planted beds into the Brisbane parklands.'],
   ['30-6','Below the surface at Agincourt Reef','Fish drift above coral along an outer reef off Queensland. Cairns is a planning hub, not the location of this underwater photograph.'],
   ['30-7','Visiting Uluṟu with care','This guide does not reproduce an image of Uluṟu. Consult Parks Australia for public viewpoints and Aṉangu photography guidance.', 'https://uluru.gov.au/things-do/activities/photography/', 'Parks Australia photography guide']
  ]
 },
 '10':{
  number:'21',
  title:'Türkiye, from marble libraries to a city on the water.',
  intro:'Begin at the Library of Celsus in Ephesus, then take in Pamukkale’s pale terraces and Antalya’s coast. Go inland to the rock-cut rooms of Göreme before ending among the rooftops and market passages of Istanbul.',
  scenes:[
   ['10-9','The Library of Celsus at Ephesus','Columns and niches stack across the restored façade, beside the arched gate.'],
   ['10-8','Pale pools at Pamukkale','The pale mineral ledges hold shallow pools above the valley.'],
   ['10-6','Sea and mountains at Konyaaltı','Small waves reach the dark shingle, with mountains on the horizon.'],
   ['10-7','After rain in Kaleiçi','Wet paving reflects the light between traditional houses in Antalya’s old town.'],
   ['10-4','Towers in the Göreme valleys','Rock formations rise above the paths and slopes of Cappadocia.'],
   ['10-5','Rock-cut rooms at Göreme','Openings mark the pale stone at the open-air museum.'],
   ['10-0','Across the fountain to Hagia Sophia','Minarets and a dome appear through the trees beyond the fountain.'],
   ['10-1','Under the bazaar’s painted arches','In the Grand Bazaar, lamps and merchandise line a covered passage.'],
   ['10-3','Between buildings, Galata Tower','The stone tower rises into a narrow view of the sky at the end of the street.'],
   ['10-2','Karaköy from the Golden Horn','The city rises behind the waterfront on the far side of the inlet.']
  ]
 },
 '37':{
  number:'20',
  title:'Croatia, from Plitvice falls to Adriatic harbors.',
  intro:'Start with water spilling over the cliffs at Plitvice. Follow the coast past Zadar’s Sea Organ and Split’s palace courtyard, then look down on Hvar’s harbor and Dubrovnik’s walls. Zagreb’s Dolac Market brings the journey back inland.',
  scenes:[
   ['37-6','Water over the cliffs at Plitvice','Streams fall from sunlit rock into the shadow below.'],
   ['37-7','At the waterline in Zadar','Nikola Bašić’s Sea Organ is set into stone steps that meet the Adriatic.'],
   ['37-3','Inside the Peristyle in Split','Pale columns line the courtyard at the heart of Diocletian’s Palace.'],
   ['37-4','Palms along the Riva','Palms and planted beds line Split’s waterfront promenade.'],
   ['37-5','Marjan Hill from the waterfront','The wooded ridge of Marjan rises behind the buildings along Split’s harbor.'],
   ['37-9','Hvar harbor from Fortica','Tiled roofs slope down toward moored boats, with islands just offshore.'],
   ['37-0','Around Dubrovnik’s old walls','Stone walls enclose a tight cluster of roofs above the coast.'],
   ['37-1','Looking down Stradun','The main street runs between stone façades toward Dubrovnik’s bell tower.'],
   ['37-2','The water off Banje Beach','Umbrellas line the pebbled shore, with swimmers in the clear water.'],
   ['37-8','Under the red umbrellas at Dolac','Stalls of fruit stand beneath the red umbrellas at Zagreb’s market.']
  ]
 },
 '34':{
  number:'19',
  title:'Czechia, from castle walls to sandstone towers.',
  intro:'Begin beside the Vltava at Český Krumlov. Follow the river to Prague’s towers, market stalls and autumn park paths, then look across Karlovy Vary’s colonnade, Brno’s hilltop fortress and the sandstone towers of Adršpach.',
  scenes:[
   ['34-6','Across the river in Český Krumlov','A narrow footbridge crosses the Vltava under the castle’s painted tower.'],
   ['34-0','A castle on the Prague skyline','Seen from Charles Bridge, the castle complex and cathedral rise behind rows of red roofs.'],
   ['34-1','Charles Bridge at dusk','Along the Vltava, the bridge takes on a warm glow as evening reaches the river.'],
   ['34-2','The spires of Old Town Square','Dark spires rise behind the pale façades that frame the square.'],
   ['34-3','Looking up at the National Museum','The façade fills the frame from street level, with the evening sky behind it.'],
   ['34-5','Along Havelská Street','Market awnings line the cobbles between the old façades.'],
   ['34-4','Autumn in Letná Park','Yellow leaves spill onto a path through Prague’s Letná Park.'],
   ['34-7','The Mill Colonnade','Columns and a stone balustrade trace the edge of this Karlovy Vary promenade.'],
   ['34-8','Up to Špilberk Castle','A brick-and-stone rampart frames the courtyard at Brno’s hilltop castle.'],
   ['34-9','Between the sandstone towers','Trees squeeze between steep walls in the rock city of Adršpach.']
  ]
 },
 '31':{
  number:'18',
  title:'Canada, from Niagara mist to Pacific shores.',
  intro:'Start with the arc of Horseshoe Falls and the lights of Toronto. Follow the water through the Rocky Mountains to Vancouver’s beaches and seawall, then end among the shopfronts and squares of Québec.',
  scenes:[
   ['31-5','Mist over Horseshoe Falls','The Niagara River bends around the edge of Horseshoe Falls before disappearing into a plume of spray.'],
   ['31-3','Toronto after dusk','Across Lake Ontario, the CN Tower rises above a line of lit buildings under a blue-grey sky.'],
   ['31-4','Under the lights at St Lawrence Market','Counters of produce and prepared foods line the interior of the Toronto market.'],
   ['31-6','Lake Louise beneath the mountains','The mountains beyond Lake Louise frame a long view across the water.'],
   ['31-7','Peyto Lake from Bow Summit','Turquoise water lies below dark forest and rocky peaks. The photograph shows Peyto Lake in Banff National Park, not Lake Louise.'],
   ['31-0','Last light along the Stanley Park seawall','The path follows a rocky edge where the last sunlight reaches the water.'],
   ['31-2','English Bay at street level','The beach sits beside grass and city apartment buildings, with the bay stretching out to the right.'],
   ['31-1','Fruit at Granville Island Public Market','Orange and red fruit fill the foreground beneath the market lights.'],
   ['31-8','An open square in Old Montréal','People cross Place Jacques-Cartier in front of historic stone buildings.'],
   ['31-9','Down the Rue du Petit-Champlain','Seen from above, pedestrians move between narrow shopfronts in Old Québec.']
  ]
 },
 '24':{
  number:'17',
  title:'Switzerland, from turquoise lakes to lantern-lit streets.',
  intro:'Start with the bright water of Lake Brienz below green ridges. Then see the Matterhorn from Gornergrat and Lucerne’s wooden bridge before following the water into Bern, Geneva and Zurich at dusk.',
  scenes:[
   ['24-5','Turquoise beneath the clouds','Lake Brienz catches the light between green ridges and cloud shadows.'],
   ['24-6','A roof above Interlaken','From above, the red roof at Harder Kulm stands out against the wooded slope.'],
   ['24-7','The Matterhorn from Gornergrat','The sharp outline of the Matterhorn anchors this view from the Gornergrat above Zermatt.'],
   ['24-4','Mount Pilatus in the clouds','Cloud curls around the rocky edge of the green ridge on Pilatus.'],
   ['24-3','Flowers on the Chapel Bridge','Flowers line the covered wooden bridge at Lucerne, leading toward its stone Water Tower.'],
   ['24-8','Roofs above the Aare','Rows of tile roofs in Bern’s old city sit between the greenery and a bend in the Aare.'],
   ['24-9','A white plume over Geneva','In this photograph, the Jet d’Eau rises against the blue sky over the lake.'],
   ['24-0','Blue hour on the Limmat','The lights of Zurich’s old town, including the twin towers of Grossmünster, reflect in the river.'],
   ['24-2','A street within Niederdorf','Looking down from above street level, the facades frame this narrow old-town lane.'],
   ['24-1','An orange sky over Lake Zurich','Warm clouds reflect in the lake, with a dark shoreline dividing water from sky.']
  ]
 },
 '33':{
  number:'16',
  title:'Austria, from Alpine ridges to Vienna’s courtyards.',
  intro:'Begin on the snow-streaked Nordkette above Innsbruck, then see the Alps reflected in Lake Hallstatt. Salzburg pairs a hilltop fortress with the flowerbeds of Mirabell; in Vienna, palace gardens give way to a crowded market and the red cabins of the Prater.',
  scenes:[
   ['33-9','Snow on the Nordkette','Seen from Seegrube, patches of snow catch the light along the rocky ridge above Innsbruck.'],
   ['33-7','Hallstatt in the water','The village and the mountains behind it reflect in the still water of Lake Hallstatt.'],
   ['33-8','Innsbruck’s gilded balcony','Look up from the old-town street to the tile-covered Golden Roof above its carved balcony.'],
   ['33-5','Salzburg beneath the fortress','The stone walls of Hohensalzburg rise above the facades of the old city.'],
   ['33-6','The flowerbeds of Mirabell','Formal beds fill the foreground, with the fortress visible in the distance.'],
   ['33-0','Schönbrunn along the garden axis','Paths cross the formal gardens below the palace, with Vienna spreading out behind it.'],
   ['33-2','The Upper Belvedere in reflection','The still pond mirrors the pale palace and the clouds above the garden.'],
   ['33-1','Stone and tile above the square','From below St Stephen’s Cathedral, Gothic stonework frames the patterned roof.'],
   ['33-3','Market stalls beneath the facades','Produce sits in open stalls at Vienna’s Naschmarkt, with decorated buildings rising behind the market.'],
   ['33-4','Red cabins over the Prater','The cabins of Vienna’s Giant Ferris Wheel trace an arc around the steel frame.']
  ]
 },
 '6':{
  number:'15',
  title:'South Korea, from Jeju’s craters to Seoul’s alleys.',
  intro:'See the blue sea curl around Seongsan Ilchulbong and clouds gather at Hallasan. Then look for the bright houses and fish stalls of Busan, the quiet lanes of Bukchon and the life of Seoul at street level.',
  scenes:[
   ['6-9','A green crater against the sea','From above, the rim of Seongsan Ilchulbong forms a near-circle where the land meets the blue water off Jeju.'],
   ['6-8','Clouds over Baengnokdam','Mist rolls over the rock above Baengnokdam, the crater lake at Hallasan’s summit.'],
   ['6-6','Colour across a Busan hillside','Bright houses fill the valley at Gamcheon Culture Village, with the green ridge rising behind them.'],
   ['6-7','Inside Jagalchi Fish Market','Rows of seafood tanks and baskets line the market aisle in Busan.'],
   ['6-5','At the waterline in Haeundae','A narrow strip of white surf meets the sand at Haeundae Beach. This view looks out to sea rather than back toward the skyline.'],
   ['6-1','Roses above the brick wall','A rosebush hangs over a quiet Bukchon lane bordered by traditional hanok houses.'],
   ['6-3','On foot through Hongdae','Pedestrians share a broad brick street, with shop signs on both sides.'],
   ['6-4','Seoul from above','Look south from N Seoul Tower across wooded slopes and the city beyond. This is the view from the tower, not its exterior.']
  ]
 },
 '4':{
  number:'14',
  title:'Indonesia, from island ridges to stone temples.',
  intro:'Start with the arc of a bay on Padar Island. On Bali, follow the green curves of the rice terraces into Ubud’s market and the island’s southern shores. The stonework of Borobudur and Prambanan takes the story to Java.',
  scenes:[
   ['4-9','A bay beneath Padar’s ridgeline','The last light catches the clouds above a curving bay in Komodo National Park. This is Padar Island, not the harbour at Labuan Bajo.'],
   ['4-0','Green terraces near Ubud','The rice terraces at Tegalalang step down through trees in a series of bright green curves.'],
   ['4-1','Two macaques on a branch','Warm light catches a young macaque beside an adult in Ubud’s Sacred Monkey Forest.'],
   ['4-2','Inside Ubud Market','Goods fill both sides of a narrow market aisle. This photograph captures the stalls rather than a view from the street.'],
   ['4-4','Evening on Kuta’s shore','Pale surf traces the evening shoreline at Kuta Beach. Buildings are visible beyond the water.'],
   ['4-5','A street in Seminyak','A daylight street scene shows another side of Seminyak, away from the sand.'],
   ['4-6','Warm light on Nusa Dua','Soft light falls along the beach at Nusa Dua, where the sandy shore gives way to the water.'],
   ['4-7','The stone stupas of Borobudur','Bell-shaped stone stupas stand against the hills of central Java. The atlas uses Yogyakarta as a planning hub, not as the temple’s address.'],
   ['4-8','Prambanan beyond the garden','A path through the grounds leads the eye toward Prambanan’s tall stone towers on Java.']
  ]
 },
 '36':{
  number:'13',
  title:'Iceland, from glacier ice to city glass.',
  intro:'Begin among the floating ice at Jökulsárlón, then compare the black shore near Vík with the rock, steam and falling water of the Golden Circle. Reykjavík’s architecture and the flowerbeds of Akureyri offer two quieter changes of pace.',
  scenes:[
   ['36-8','Ice on the lagoon','White and blue icebergs float against the dark ridges at Jökulsárlón. This is the lagoon itself, not the nearby beach.'],
   ['36-6','Sea stacks off the black shore','Waves cut a pale line between the black sand of Reynisfjara and the Reynisdrangar stacks. The photograph shows the coast, not where to stand or enter the water.'],
   ['36-3','Below the walls of Almannagjá','Dark rock rises above a strip of grass in Þingvellir National Park. This view stays low in the gorge rather than looking over the whole park.'],
   ['36-4','Steam and water at Strokkur','A burst of water and steam fills one side of the frame. The photograph shows Strokkur within the Geysir geothermal area, not the separate Great Geysir.'],
   ['36-5','White water at Gullfoss','People on the distant ledge show the scale of the falling water and spray at Gullfoss. This is a view of the falls, not an approach route.'],
   ['36-1','Harpa after dark','Blue and violet light picks out the glass of Harpa against the dark sky. The photograph shows Reykjavík’s concert hall from outside.'],
   ['36-0','A tower above the square','Seen from the square, the tower of Hallgrímskirkja rises behind the statue. Its stepped façade contrasts with the glass of Harpa.'],
   ['36-2','The museum from the street','A square tower and rounded corner frame the National Museum of Iceland. The photograph shows the building, not the exhibits.'],
   ['36-9','A garden path in Akureyri','Flowers and low stone edges follow a path at Akureyri Botanical Garden. This is one flowerbed in bloom, not a calendar of flowering dates.']
  ]
 },
 '22':{
  number:'12',
  title:'Greece, from cliffside monasteries to island shores.',
  intro:'Begin on the rock pillars of Meteora, then see Athens from a hilltop and at street level. The island photographs lead from Santorini and Mykonos to three very different sides of Crete: palace ruins, a shallow lagoon and a steep ravine.',
  scenes:[
   ['22-9','A monastery on the rock','At Meteora, the Roussanou Monastery sits above the trees on a high rock outcrop. The lower roofs show how steeply the terrain drops away.'],
   ['22-0','The Acropolis above the treetops','From Philopappos Hill, the Acropolis sits beyond a foreground of pines, with Athens spreading out behind it. This is a viewpoint, not the entrance to the Acropolis.'],
   ['22-1','Plaka beneath the lit Acropolis','Warm street lights pick out the lanes around Anafiotika, where the illuminated rock rises behind the houses. It is the same hill seen from close below.'],
   ['22-2','The museum behind its colonnade','Columns and red recesses mark the entrance of the National Archaeological Museum. The photograph shows the façade, not its collection.'],
   ['22-4','Red rock above the bay','Santorini’s Red Beach lies under rust-coloured cliffs, a different view of the island from whitewashed Oia. This image is not access or swimming advice.'],
   ['22-5','Light on Little Venice','The waterfront buildings of Mykonos reflect after dark. The photograph follows the edge of Little Venice rather than the inland lanes.'],
   ['22-6','At the north entrance of Knossos','Red columns and a painted bull stand above the stonework at the Palace of Knossos in Crete. The photograph shows the north entrance, not the whole site.'],
   ['22-7','The lagoon from above','From the air, pale shallows outline the sand at Elafonisi Beach. Compare this open coast with the enclosed rock walls of Samaria.'],
   ['22-8','Between the walls of Samaria','High walls leave a narrow strip of light along the rocky floor of Samaria Gorge. The image shows the ravine, not current trail conditions.']
  ]
 },
 '35':{
  number:'11',
  title:'The Netherlands, from garden paths to the North Sea.',
  intro:'Begin among the tulip beds at Keukenhof, then trade the garden paths for the windmills of Zaanse Schans and the streets of Amsterdam. Rotterdam and The Hague round out the guide with a painted market ceiling and a wide stretch of coast.',
  scenes:[
   ['35-5','Tulips beneath the trees','Bands of yellow, red and pink run beneath the trees at Keukenhof in Lisse. This is a photograph of the gardens in bloom, not a calendar of flowering dates.'],
   ['35-9','A green mill on the water','At Zaanse Schans, green timber and dark sails stand out against the river and sky. Smaller windmills stretch into the distance.'],
   ['35-0','Across the Rijksmuseum façade','Brick towers and stonework frame the Rijksmuseum’s north façade. The banners reflect the exhibitions at the time of the photograph.'],
   ['35-1','Across the Prinsengracht','The canal looks towards the Anne Frank House and its neighbours. The photograph shows the street-facing buildings, not the rooms or the entrance route.'],
   ['35-3','Between the market stalls','Awnings line both sides of Amsterdam’s Albert Cuyp Market. This is the outdoor market, a contrast with Rotterdam’s covered hall.'],
   ['35-4','The tower at the end of the street','At dusk, the Westerkerk tower rises between houses seen from the Jordaan. The scene looks along a street, not along a canal.'],
   ['35-6','Look up inside the Markthal','Oversized fruit and flowers colour the vaulted ceiling at Rotterdam’s Markthal. This view is an architectural detail rather than a view of the stalls.'],
   ['35-7','The museum across the pond','The Mauritshuis and the neighbouring Binnenhof sit across the Hofvijver in The Hague. The water and trees give the museum a wider city setting.'],
   ['35-8','Wet sand beneath the pier','At Scheveningen, wet sand reflects a cloudy sky beneath the pier and Ferris wheel. This is a view from the beach, not a report on tides.']
  ]
 },
 '2':{
  number:'10',
  title:'Thailand, from river light to open sea.',
  intro:'Start with Wat Arun across the Chao Phraya, then see Bangkok at street level. Head north in photographs to the temples and ridges near Chiang Mai, or south to Phuket and Krabi. Treat those regions as separate stops when you plan.',
  scenes:[
   ['2-1','Wat Arun across the water','At twilight, the lit towers of Wat Arun rise above the river. A passing boat makes the distance between the temple and the far bank visible.'],
   ['2-0','A closer look at the palace','Painted and gilded figures stand along the architecture inside Bangkok’s Grand Palace complex. This is a detail from the grounds, not a panorama of the palace.'],
   ['2-2','The signs come on in Yaowarat','Signs in red and gold light the upper floors in Bangkok’s Chinatown. It is an evening street portrait, not a list of places currently open.'],
   ['2-3','Khao San Road by day','The daylight view looks along the street between shopfronts and awnings. Compare it with the night photograph from Yaowarat.'],
   ['2-4','Gold above the courtyard','The gilded chedi rises over the temple courtyard at Wat Phra That Doi Suthep. This photograph shows the temple, not the surrounding mountain paths.'],
   ['2-5','Ridges beyond Doi Inthanon','Layers of forested ridges fade into the distance. The photograph shows the view from the mountain rather than the summit marker.'],
   ['2-6','The island beyond Kata Beach','Low waves meet the sand at Kata Beach, with Ko Pu on the horizon. This is a coastal portrait, not a report on sea conditions.'],
   ['2-7','Around the corner on Thalang Road','A white corner building faces a row of shophouses in Old Phuket Town. This is the town centre, a separate stop from the beach.'],
   ['2-9','A hilltop above Krabi','The Buddha at Tiger Cave Temple looks out past the hilltop terrace. The frame shows the upper temple, not the cave entrance.']
  ]
 },
 '3':{
  number:'09',
  title:'Vietnam, from mountain light to city nights.',
  intro:'Begin beneath a shaft of sunlight in the Marble Mountains. Then compare Hoi An’s riverside streets and coast with Hanoi’s courtyards and the busy streets of Ho Chi Minh City. Pick one region for a short trip, or plan time between them.',
  scenes:[
   ['3-6','Sunlight under stone','A shaft of daylight cuts through Huyen Khong Cave in the Marble Mountains near Da Nang. The photograph shows the cavern interior, not the route in.'],
   ['3-4','Ocher walls beside the river','Warm yellow façades and tiled roofs face the water in Hoi An Ancient Town. This is the historic quarter, distinct from the open beach nearby.'],
   ['3-5','A November sea at An Bang','The waves roll ashore beneath a low November sky. This is a photograph of one day on the coast, not a guide to swimming conditions.'],
   ['3-0','A morning in Hanoi’s Old Quarter','Motorbikes and cycle rickshaws share a narrow street. This 2008 frame captures one corner of the Old Quarter, rather than a list of present-day shops.'],
   ['3-1','Through the garden to Khue Van Cac','The red pavilion rises above a courtyard at the Temple of Literature. Compare its formal garden with the street scenes outside.'],
   ['3-2','A quieter edge of Hanoi','A figure looks out over Hoan Kiem Lake from beside a tree. The image is a lakeside portrait rather than a view of its landmarks.'],
   ['3-7','The museum from the street','The photograph shows the façade of the War Remnants Museum in Ho Chi Minh City, not an exhibition room.'],
   ['3-8','Under the market clock','The clock tower rises over the entrance to Ben Thanh Market. This is the exterior, distinct from the food and stalls inside.'],
   ['3-9','Bui Vien after dark','The lit street sign frames a crowd beneath rows of shopfronts. This is a nighttime street scene, not a list of current venues.']
  ]
 },
 '25':{
  number:'08',
  title:'Norway, from harbour to headland.',
  intro:'Start with the wooden waterfront in Bergen, then follow Norway’s photographs from urban roofs and markets to a fjord railway and two very different northern shores. Choose one base, or leave time to travel between them.',
  scenes:[
   ['25-3','The painted waterfront','From the water’s edge, Bryggen’s rows of wooden buildings reflect across Bergen harbour. Head above the city for the next view from Fløyen.'],
   ['25-4','Above Bergen harbour','From Mount Fløyen, the waterfront recedes into a wider sweep of roofs, hills and inlets. It is the same city from a different height.'],
   ['25-0','A roof made for walking','On Oslo’s waterfront, people cross the Opera House’s sloping white roof. The photograph shows the roof itself rather than the view from the opposite bank.'],
   ['25-1','Stone figures above the park','The Monolith crowns a sculpture-lined platform in Vigeland Park. This photograph shows the plateau and surrounding stone figures.'],
   ['25-2','Through the brick gable','The south entrance to Mathallen opens beneath a brick gable in Oslo’s Vulkan district. It is a different stop from the waterfront and sculpture park.'],
   ['25-6','A train in the valley','The photograph catches a Flåm Railway train between the valley slopes. It shows the railway, not a timetable or a promise of service.'],
   ['25-7','The edge above Lysefjord','Preikestolen stands above the fjord as a flat shelf of rock. This is a view of the landmark, not a hiking route.'],
   ['25-8','A triangle of light in Tromsø','The Arctic Cathedral’s lit façade rises above the snow. Compare this northern city stop with the open coastline at Haukland.'],
   ['25-9','A bay between mountains','Sand and low waves curve beneath the hills at Haukland Beach in Lofoten. Keep the islands and Tromsø as separate plans unless your itinerary connects them.']
  ]
 },
 '8':{
  number:'07',
  title:'Singapore, from river to rainforest.',
  intro:'Start with the indoor waterfall at Jewel Changi, then compare the city’s riverfront, hawker food and shaded gardens. Central stops cluster around the river; plan separate time for Changi and Sentosa.',
  scenes:[
   ['8-8','Rain beneath a glass roof','At Jewel Changi, the Rain Vortex drops through a canopy of steel and glass into terraced gardens. Keep this airport-side stop separate from a central waterfront walk.'],
   ['8-1','A boardwalk along the bay','The steps and palms trace the edge of Marina Bay Sands. This photograph shows the promenade itself, not just the skyline from across the bay.'],
   ['8-2','Across the water with the Merlion','From Merlion Park, the fountain frames the towers of Marina Bay Sands across the water. It is the opposite view from the boardwalk.'],
   ['8-3','The columns of the old City Hall','The former City Hall is part of National Gallery Singapore. This view shows its colonnaded exterior, rather than the exhibition rooms.'],
   ['8-4','Behind the hawker-centre sign','The low roof and front steps mark Maxwell Food Centre. Compare it with the narrow shopping streets of nearby Chinatown.'],
   ['8-5','Along Pagoda Street','This 2009 view looks down the sheltered shopfronts of Pagoda Street. Treat it as a street portrait, not a list of businesses you will find there today.'],
   ['8-6','Colour on the Singapore River','After dusk, Clarke Quay’s lights reflect across the river. Try the riverfront on its own rather than treating every waterfront stop as interchangeable.'],
   ['8-7','The still water of Swan Lake','Trees cast their reflection over Swan Lake in the Singapore Botanic Gardens. This is a different garden from Gardens by the Bay.'],
   ['8-9','Sand and palms on Sentosa','Palms frame the sand and water at Siloso Beach. Treat Sentosa as its own outing rather than the next stop on a city centre walk.']
  ]
 },
 '26':{
  number:'06',
  title:'Britain, beyond the city lights.',
  intro:'Begin at a hillside above Windermere. Then compare Edinburgh’s volcanic skyline, the stone and water of Bath, the Brighton seafront and four ways to see London. Choose the places that suit one trip, or save the others for another.',
  scenes:[
   ['26-8','Evening above Windermere','From Orrest Head, the northern waters of Windermere narrow between dark hills. Start here for the Lake District, not a detour from a London day.'],
   ['26-6','The hills inside Edinburgh','From Blackford, Salisbury Crags and Arthur’s Seat break the skyline above the city. This is a view of the hill, not a trail map.'],
   ['26-7','Stone reflected in Bath','At the Roman Baths, the green water of the Great Bath reflects the surrounding stone. Bath Abbey rises behind the terrace.'],
   ['26-9','Twilight on the Brighton shore','From Palace Pier, the shoreline curves towards the remains of the West Pier. Compare this open coast with the river scenes in London.'],
   ['26-0','A colonnade in Bloomsbury','The British Museum’s front steps and columns frame the way in. The photograph shows the exterior, not the galleries.'],
   ['26-2','Under the market canopy','The lettering and roofline identify Borough Market in Southwark. This is a food stop on the south side of the Thames.'],
   ['26-3','Between the shopfronts in Soho','Early light looks down Old Compton Street between restaurants and shopfronts. The picture captures the street at a particular moment, not its current traffic rules.'],
   ['26-4','A monochrome river crossing','Westminster Bridge and the Thames fill the frame. The photograph shows the bridge alongside the river, rather than a view from its deck.']
  ]
 },
 '17':{
  number:'05',
  title:'South Africa, from the Cape inland.',
  intro:'Follow the painted streets and harbours of the Cape, then compare the historic streets of Stellenbosch with Johannesburg’s streets and the wildlife of Kruger. Start with one base rather than trying to fit every scene into the same trip.',
  scenes:[
   ['17-3','Colour beneath Lion’s Head','The bright houses on Wale Street look towards the slopes above Cape Town. Bo-Kaap is a living neighbourhood, not just a photo backdrop.'],
   ['17-2','A working waterfront','Look across the water to the boats and cranes at the V&A Waterfront, a different Cape Town stop from the lanes of Bo-Kaap.'],
   ['17-4','Across the bay','The photograph shows the former prison on Robben Island. Treat the island visit as its own stop, not part of a waterfront walk.'],
   ['17-5','Above the Peninsula','The old lighthouse sits above the rocks at Cape Point. The image shows the landmark, not a trail or an entrance.'],
   ['17-8','A garden on Dorp Street','The shutters and garden at 47 Dorp Street show a quieter side of Stellenbosch. The photograph is a streetscape detail, not an invitation to enter the cottage.'],
   ['17-6','History at the threshold','The entrance exhibit depicts the racial segregation that the Apartheid Museum documents. The signage shown is part of the exhibit, not present-day visitor instructions.'],
   ['17-7','Johannesburg at street level','A patterned façade faces Commissioner Street in Maboneng. Use Johannesburg as its own base for this neighbourhood and the museum.'],
   ['17-9','A separate wildlife chapter','Elephants appear in Kruger National Park. Keep the park separate from a Cape Town or Johannesburg day out.']
  ]
 },
 '19':{
  number:'04',
  title:'Italy, from marble to mountain.',
  intro:'Rome at dusk, light on the Amalfi coast, and the long ridges of the Dolomites. Compare these places as separate bases, then shortlist the ones you want to explore.',
  scenes:[
   ['19-8','At the waterline in Amalfi','Look back from the shingle beach at Marina Grande to the houses climbing the slope. This is Amalfi town, not the beach of the same name in Positano.'],
   ['19-1','Stone and shadow in Rome','The portico of the Pantheon frames a sharp divide between the bright square and the dark colonnade.'],
   ['19-2','Across the river at dusk','In Trastevere, streetlights come on along Via della Scala. Compare an evening walk here with a morning in central Rome.'],
   ['19-4','A courtyard in Florence','From the Uffizi courtyard, look towards the tower of Palazzo Vecchio. The photograph shows the approach, not the museum galleries.'],
   ['19-5','Florence from the hillside','From Piazzale Michelangelo, the dome and towers rise above the Arno. This is a separate stop on the south side of the river.'],
   ['19-6','Venice from the basilica terrace','From above, the arcades of St Mark’s Square show the shape of the city’s famous open space.'],
   ['19-7','A street through old Naples','Via San Biagio dei Librai is a stretch of Spaccanapoli. The tight street gives a different sense of scale from the open squares of Rome and Venice.'],
   ['19-9','A separate Dolomites chapter','Faloria and Pomagagnon rise near Cortina d’Ampezzo. This is a landscape photograph, not a marked trail or a suggestion to cross from the coast in one day.']
  ]
 },
 '18':{
  number:'03',
  title:'France, beyond the boulevard.',
  intro:'From dawn on a Paris street to sea light in Nice and snow above Chamonix. Look through seven scenes, then choose a base rather than treating them as one route.',
  scenes:[
   ['18-9','A silhouette above the bay','The abbey rises above the stone houses of Mont Saint-Michel. This view is from the jetty, looking toward the island.'],
   ['18-2','Before Paris wakes','At Place Dalida, a curve in Rue de l’Abreuvoir frames the slope of Montmartre.'],
   ['18-3','Market colour in the city','Turn from the broad avenues to the outdoor displays on Rue Cler in the seventh arrondissement.'],
   ['18-5','Along the garden façade','The palace façade meets the formal gardens at Versailles. This is a separate stop from the central Paris walks.'],
   ['18-6','The Mediterranean curve','From the promenade in Nice, the curve of the beach leads towards Castle Hill.'],
   ['18-7','The Alps above Chamonix','Mont Blanc and Mont Maudit rise beyond the Aiguille du Midi. The image is a mountain view, not a suggested hike.'],
   ['18-8','Stone above the square','Seen at an angle from the square, the façade shows how the Palais des Papes rises above the street.']
  ]
 },
 '20':{
  number:'02',
  title:'Spain, from coast to caldera.',
  intro:'Start on the Barcelona shoreline, turn inland for Madrid and Andalusia, or make Tenerife its own trip. These are places to compare, not a single itinerary.',
  scenes:[
   ['20-7','The walls above Granada','From across the valley, the Alhambra holds the last light against the hills. The viewpoint and the palace are different stops.'],
   ['20-2','The Mediterranean edge','See a quieter side of Barcelona in a winter photograph of Barceloneta, with the city behind the sand.'],
   ['20-4','An afternoon with art','The tree-lined west façade opens the Madrid chapter. Let the Prado be a stop of its own rather than a quick detour.'],
   ['20-5','The old square','The arcades and the statue of Philip III frame a different Madrid stop, in the heart of Plaza Mayor.'],
   ['20-6','Madrid after dark','At Plaza del Dos de Mayo, lamps light the old square in Malasaña. It is a different side of Madrid from the museum district.'],
   ['20-8','A curve of tiles and towers','Look along the wide crescent of Seville’s Plaza de España, from one tower to the other.'],
   ['20-9','A volcanic island chapter','On Tenerife, the Roques de García sit below Teide. Treat the island as a separate base from mainland Spain.']
  ]
 },
 '21':{
  number:'01',
  title:'Portugal, along the Atlantic.',
  intro:'Tram tracks in Lisbon, palace towers in Sintra, and coastlines shaped by the ocean. Seven views to help you choose where to spend your time.',
  scenes:[
   ['21-1','Tiled streets and tram tracks','Lisbon’s steep streets are part of the picture. Start with Alfama, then decide whether you want more city time or a change of scene.'],
   ['21-5','A palace above the trees','See Sintra through the bright towers and wooded slopes around Pena Palace. Interior visits use a timed ticket.', 'https://www.parquesdesintra.pt/en/plan-your-visit/tickets-palace-of-pena','Check palace tickets'],
   ['21-6','Down to the Douro','Look at Porto from the river: tightly packed houses rise behind the Ribeira waterfront.'],
   ['21-8','Sand between the cliffs','Warm rock and Atlantic surf set the scene at Praia Dona Ana, near Lagos.'],
   ['21-9','A separate island chapter','On Madeira, Pico do Arieiro trades the mainland waterfront for mountain ridges. Plan the island separately from a mainland day out.'],
   ['21-3','Lisbon after dark','Bairro Alto takes on a different look after nightfall. Look down the narrow streets before deciding where to spend the evening.'],
   ['21-7','Inside a Porto bookshop','The staircase and stained glass of Livraria Lello are the focus of this interior. Compare it with the open river views of Ribeira.']
  ]
 }
};
function editionPhoto(index,trigger){
 const c=cBy(selected),edition=ATLAS_COUNTRY_EDITIONS[c?.id];
 if(!edition)return;
 const photos=edition.scenes.map(([id])=>ATLAS_PHOTOS.indexOf(atlasPhoto(c,placeBy(id)))).filter(i=>i>=0);
 if(photos.includes(index))openPhotoViewer(index,trigger,false,photos);
}
function countryAtlasEdition(c){
 const edition=ATLAS_COUNTRY_EDITIONS[c.id];
 if(!edition)return '';
 return `<section class="country-atlas-edition" id="countryAtlasEdition" aria-labelledby="countryAtlasEditionTitle"><div class="country-edition-intro"><div><div class="eyebrow">Atlas photo edition / ${esc(edition.number)}</div><h2 id="countryAtlasEditionTitle" tabindex="-1">${esc(edition.title)}</h2></div><p>${esc(edition.intro)}</p></div>
 ${countryEditorialLinks(c,'edition')}
 <div class="country-edition-grid">${edition.scenes.map(([id,title,copy,source,sourceLabel],i)=>{
  const p=placeBy(id),photo=atlasPhotosEnabled?atlasPhoto(c,p):null;
  const image=photo?`<button type="button" class="country-edition-zoom" data-atlas-edition-focus="photo-${id}" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="editionPhoto(${ATLAS_PHOTOS.indexOf(photo)},this)">${profileArt(c,p,false)}${photoImage(photo,'',i!==0,true)}<span>${atlasActionIcon('expand')}</span></button>`:`<div class="country-edition-zoom">${profileArt(c,p,false)}</div>`;
  return `<article class="country-edition-scene" data-edition-place="${id}">${image}<div class="country-edition-copy"><div class="eyebrow">${String(i+1).padStart(2,'0')} / ${esc(p.city)} · ${esc(catName(p.category))}</div><h3>${esc(title)}</h3><p>${esc(copy)}</p><div class="country-edition-actions"><button type="button" data-atlas-edition-focus="guide-${id}" onclick="openPlace('${id}',this)">${actionLabel('Explore '+p.name)}</button>${shortlistToggleMarkup(p)}</div>${source?`<p class="fine">${fieldSource(source,sourceLabel)}</p>`:''}<div class="country-edition-credit">${photo?photoCredit(photo):'<span class="fine">Atlas illustration, not a photograph.</span>'}</div></div></article>`;
 }).join('')}</div>
 <div class="country-edition-footer"><div><strong>Keep the places you’d make time for.</strong><p class="fine">This is a photo collection, not a single itinerary. Routes and transfers are separate.</p></div>${shortlistLaunchMarkup(c)}${shortlistStatusMarkup()}</div></section>`;
}
function countryVisualPlaces(c,entries){
 // Keep Japan’s overview balanced between Tokyo and Kyoto; Tsukiji appears in Food and the Tokyo guide.
 const overview=c.id==='0'?['0-0','0-1','0-5'].map(placeBy):entries;
 const pictured=atlasPhotosEnabled&&!ATLAS_COUNTRY_EDITIONS[c.id]?overview.filter(p=>atlasPhoto(c,p)).slice(0,3):[];
 const main=pictured.length?`<section class="country-spots country-editorial" aria-labelledby="countrySpotsTitle"><div class="country-editorial-head"><div><div class="eyebrow">Through the lens</div><h2 id="countrySpotsTitle">Places in photographs</h2></div><span>${pictured.length} ${pictured.length===1?'postcard':'postcards'} from ${esc(c.name)}</span></div><div class="country-spots-grid" data-count="${pictured.length}">${pictured.map((p,i)=>countryEditorialPhoto(c,p,i)).join('')}</div></section>`:'';
 const collections=`<section class="country-other-places country-interest" id="countryInterest" aria-labelledby="countryInterestTitle">${countryInterestMarkup(c,entries)}</section>`;
 return countryAtlasEdition(c)+main+collections+countryHubCards(entries)+countryJourney(c,entries);
}
function countryMapViewport(c,entries,hub){
 if(hub)return {lon:hub.lon,lat:hub.lat,zoom:4.7};
 if(!entries.length)return {lon:c.lon,lat:c.lat,zoom:2};
 const lons=[...new Set(entries.map(p=>(p.lon+360)%360))].sort((a,b)=>a-b);
 let start=lons[0],largest=-1;
 for(let i=0;i<lons.length;i++){
  const next=lons[i+1]??lons[0]+360;
  if(next-lons[i]>largest){largest=next-lons[i];start=next%360}
 }
 const span=360-largest,lats=entries.map(p=>p.lat),lo=Math.min(...lats),hi=Math.max(...lats);
 return {lon:wrapLongitude(start+span/2),lat:(hi+lo)/2,zoom:Math.min(5,250/Math.max(1,span),135/Math.max(1,hi-lo))};
}
function selectCountryMapHub(hub,from){
 const scroll=window.scrollY;
 city=hub;render();
 window.scrollTo({top:scroll,left:0,behavior:'instant'});
 const target=from==='map'?$('#map'):[...document.querySelectorAll('.country-map-hub')].find(x=>x.dataset.hub===hub);
 if(from==='map'&&matchMedia('(max-width:770px)').matches&&hub!=='all'&&$('#countryMapPreviewTitle'))focusCountryMapPreview();
 else target?.focus({preventScroll:true});
 storeNavigation();
}
function countryMapData(c,results){
 const local=city!=='all';
 const verified=local?results.filter(p=>ATLAS_SITE_PINS[p.id]):[];
 const hubs=new Set(verified.map(p=>p.id));
 const regional=results.filter(p=>!hubs.has(p.id));
 const precise=verified.map(p=>({...p,...ATLAS_SITE_PINS[p.id],pinKind:'site',pinKey:p.id}));
 const points=[...regional.map(p=>({...p,pinKind:'area',pinKey:p.city})),...precise];
 if(!precise.length)return {points,verified,regional,local:false,focus:countryMapViewport(c,results,local?results[0]:null)};
 const lats=points.map(p=>p.lat),lons=points.map(p=>p.lon);
 const minLat=Math.min(...lats),maxLat=Math.max(...lats),minLon=Math.min(...lons),maxLon=Math.max(...lons);
 return {points,verified,regional,local:true,focus:{
  lat:(minLat+maxLat)/2,lon:(minLon+maxLon)/2,
  zoom:Math.min(1800,240/Math.max(.05,maxLon-minLon),125/Math.max(.05,maxLat-minLat))
 }};
}
function showCountryMapResults(){
 jumpCountryBrowse('countryResultsTitle');
}
function countryMapLegend(data){
 return `<div class="country-map-legend"><span><i class="is-site"></i> Verified site</span><span><i class="is-hub"></i> Approximate area</span></div>
 <p class="fine">${city==='all'?'Choose a city or region to see any verified site pins. Overview pins are not exact places.':'Select a pin to preview its place. An approximate area pin is shared and does not locate an individual place.'}  ${data.local?(ATLAS_LOCAL_COASTS[city]?'Generalized coastline where covered; coordinate grid elsewhere. No streets or navigation.':'Local coordinate grid; streets and trails are not shown.'):'Offline overview; no street or trail navigation.'} ${data.local&&ATLAS_LOCAL_COASTS[city]?fieldSource('https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/','Natural Earth · 1:10m land'):''}</p>
 ${!data.points.length?'<p class="notice">There are no map pins for these filters.</p>':''}`;
}
function countryMapPinIndex(data){
 if(city==='all')return '';
 return `<div class="country-map-pin-index"><div class="eyebrow">Places on this map</div>
 ${data.verified.map(p=>{const pin=ATLAS_SITE_PINS[p.id];return `<div class="country-map-pin-row"><button type="button" data-site-pin="${esc(p.id)}" onclick="openPlace(this.dataset.sitePin,this)"><i class="is-site"></i><span><strong>${esc(p.name)}</strong><small>${esc(pin.kind)}</small></span>${atlasActionIcon('diagonal')}</button><a href="${esc(pin.source)}" target="_blank" rel="noopener">${esc(pin.credit)}</a></div>`}).join('')}
 ${data.regional.length?`<p class="fine"><strong>${data.regional.length}</strong> ${data.regional.length===1?'place has':'places have'} no verified point. All remain in the filtered list.</p><button type="button" onclick="showCountryMapResults()">See all filtered places ↓</button>`:''}</div>`;
}
function countryMapKey(p){return p?(ATLAS_SITE_PINS[p.id]?p.id:p.city):null}
function countryMapPreview(p){
 if(!p)return `<div class="country-map-empty"><div class="eyebrow">No places in this view</div><p>Change the category or select another area to continue.</p>${cat!=='all'?'<button type="button" onclick="clearCountryMapCategory()">Show all categories</button>':''}</div>`;
 const c=cBy(p.countryId),photo=atlasPhotosEnabled&&atlasPhoto(c,p),pin=ATLAS_SITE_PINS[p.id];
 return `<article class="country-map-feature country-map-preview tile" data-map-preview="${esc(p.id)}">
 <div class="country-map-preview-image ${photo?'has-photo':''}">${photo?photoImage(photo,'',true):profileArt(c,p,false)}<span class="country-map-preview-pill">${pin?'Verified site':'Approximate area only'}</span></div>
 <div class="country-map-feature-copy"><div class="eyebrow">${esc(catName(p.category))} · ${esc(p.city)}</div><h4 id="countryMapPreviewTitle" tabindex="-1">${esc(p.name)}</h4><p>${esc(p.description)}</p>
 <div class="country-map-preview-reference"><div><div class="eyebrow">On this map</div><p class="fine">${pin?esc(pin.kind):'This place shares an area marker. Its exact position is not verified.'}</p>${pin?'<p class="fine">'+fieldSource(pin.source,pin.credit)+'</p>':''}</div>
 <button type="button" class="country-map-view-pin" onclick="jumpCountryBrowse('map')">${atlasIcon('map')} View map above</button></div>${photo?photoCredit(photo):'<p class="fine">Atlas illustration, not a photograph.</p>'}
 <div class="country-map-preview-actions"><button type="button" id="countryMapFeaturedGuide" class="rust" onclick="openPlace('${esc(p.id)}',this)">${actionLabel('Open place guide')}</button><button type="button" id="countryMapPlacePlan" aria-label="Plan around ${esc(p.name)}" onclick="this.focus({preventScroll:true});openPlacePlan('${esc(p.id)}')">${atlasIcon('route')} Plan around here</button><button type="button" onclick="focusCountryMapResult('${esc(p.id)}')">Show in list</button>${shortlistToggleMarkup(p)}${shortlistLaunchMarkup(c)}<button type="button" class="country-map-choose-again" onclick="returnToCountryMapPicker()">${actionLabel('Choose another place','left')}</button></div></div></article>`;
}
function focusCountryMapPreview(forceScroll=false){
 const title=$('#countryMapPreviewTitle');
 if(!title)return;
 if(forceScroll||matchMedia('(max-width:770px)').matches){
  const photo=title.closest('[data-map-preview]')?.querySelector('.country-map-preview-image');
  const context=photo&&{getBoundingClientRect(){
   const top=photo.getBoundingClientRect().top,bottom=title.getBoundingClientRect().bottom;
   return {top,bottom,height:bottom-top};
  }};
  revealAtlasAction(title,context||title);
 }else title.focus({preventScroll:true});
}
function returnToCountryMapPicker(){
 const target=[...document.querySelectorAll('[data-map-subject]')].find(b=>b.dataset.mapSubject===countryMapSubject);
 target?.focus({preventScroll:true});
 target?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
 storeNavigation();
}
function clearCountryMapCategory(){
 setCountryGuideFilter('category','all');
 $('#countryCategoryFilter')?.scrollIntoView({block:'center',behavior:'instant'});
 storeNavigation();
}
function countryMapSelectors(results){
 if(city==='all'||!results.length)return '';
 return `<div class="country-map-subjects" aria-label="Choose a place to preview" role="group"><div class="country-map-picker-heading"><div class="eyebrow">Preview a place</div><small>${results.length} choices · site or area</small></div><div class="country-map-subject-list">${results.map(p=>`<button type="button" data-map-subject="${esc(p.id)}" aria-controls="countryMapPreview" aria-pressed="${countryMapSubject===p.id}" onclick="selectCountryMapSubject(this.dataset.mapSubject,'picker')"><i class="${ATLAS_SITE_PINS[p.id]?'is-site':'is-hub'}" aria-hidden="true"></i><span>${esc(p.name)}</span><small>${ATLAS_SITE_PINS[p.id]?'Site':'Area'}</small></button>`).join('')}</div></div>`;
}
function selectCountryMapSubject(id,from){
 const p=placeBy(id),preview=$('#countryMapPreview');
 if(page!=='Country'||profileTab!=='Map'||city==='all'||!p||p.countryId!==selected||p.city!==city||cat!=='all'&&p.category!==cat||!preview)return;
 countryMapSubject=p.id;
 preview.innerHTML=countryMapPreview(p);
 const status=$('#countryMapPreviewStatus');
 if(status)status.textContent=p.name+' · '+(ATLAS_SITE_PINS[p.id]?'Verified site':'Approximate area only');
 for(const b of document.querySelectorAll('[data-map-subject]'))b.setAttribute('aria-pressed',String(b.dataset.mapSubject===p.id));
 for(const card of document.querySelectorAll('#countryPlacesResults [data-browse-place]'))card.classList.toggle('is-map-selected',card.dataset.browsePlace===p.id);
 const canvas=$('#map');
 canvas?.refreshAtlasSelection(countryMapKey(p));
 if(from==='map'||from==='picker'&&matchMedia('(max-width:770px)').matches)focusCountryMapPreview();
 storeNavigation();
}
function focusCountryMapResult(id){
 const card=[...document.querySelectorAll('#countryPlacesResults [data-browse-place]')].find(el=>el.dataset.browsePlace===id);
 revealAtlasAction(card?.querySelector('.catalog-guide-open'),card);
 storeNavigation();
}
function countryMapPanel(entries,results,mapData){
 const hubs=countryHubs(entries),focused=city==='all'?'':city;
 const p=atlasPhotosEnabled&&results.find(p=>atlasPhoto(cBy(p.countryId),p));
 const photo=p&&atlasPhoto(cBy(p.countryId),p),resultCount=results.length+' '+(results.length===1?'place':'places');
 const areaButtons=`<div class="country-map-hubs" aria-label="Choose an area">${[['all',entries.length],...hubs].map(([hub,n])=>`<button class="country-map-hub" data-hub="${esc(hub)}" aria-pressed="${city===hub}" onclick="selectCountryMapHub(this.dataset.hub,'list')"><span>${esc(hub==='all'?'All areas':hub)}</span><b>${n}</b></button>`).join('')}</div>`;
 const side=`<aside class="card country-map-aside" aria-label="Map destinations"><div class="country-map-aside-heading"><div class="eyebrow">${focused?'Local atlas / Selected place':'Area navigator'}</div><h3>${esc(focused||'All areas')}</h3><span class="fine">${resultCount} in this view</span></div>`+
 (focused?`<p id="countryMapPreviewStatus" class="atlas-visually-hidden" role="status"></p>${shortlistStatusMarkup()}<div id="countryMapPreview" aria-label="Selected place">${countryMapPreview(placeBy(countryMapSubject))}</div><div class="eyebrow country-map-other-areas">Change area</div>`:'')+areaButtons+
 (!focused&&photo?`<div class="country-map-feature tile"><div class="art">${photoImage(photo,'',true)}</div><div class="country-map-feature-copy"><div class="eyebrow">From the photo atlas</div><strong>${esc(p.name)}</strong>${photoCredit(photo)}<button type="button" id="countryMapFeaturedGuide" class="rust" onclick="openPlace('${p.id}',this)">${actionLabel('Open place guide')}</button></div></div>`:'')+'</aside>';
 const scope=cat==='all'?'All categories':catName(cat);
 const mapLabel=focused?`<div class="country-map-edition-head"><div><div class="eyebrow">City atlas · Map view</div><h3>${esc(focused)}</h3><p>${esc(scope)} · ${resultCount}</p></div><button type="button" class="country-map-edition-return" onclick="toggleCityPhotoMap()">${actionLabel('Return to place list','left')}</button></div>`:'';
 return `<div class="country-map-workspace${focused?' is-area-map':''}"><div class="country-map-main"><div class="country-map-edition">${mapLabel}<div class="mapbox"><canvas id="map" width="1000" height="500"></canvas></div></div>${countryMapLegend(mapData)}</div>${focused&&results.length?`<div class="country-map-picker">${countryMapSelectors(results)}</div>`:''}${side}${focused&&results.length?`<div class="country-map-options">${countryMapPinIndex(mapData)}</div>`:''}</div>`;
}
function regionalSeasonSource(scene,note){
 return fieldSource(note?.[3]||scene.source,note?.[4]||scene.label);
}
function regionalSeasonRows(c){
 const edition=ATLAS_REGIONAL_SEASONS[c.id];
 return (edition?.scenes||[]).map(scene=>{
  const p=placeBy(scene.id);
  if(p?.countryId!==c.id)return '';
  const note=scene.windows.find(([months])=>months.includes(regionalMonth));
  return `<article class="card regional-season-card" data-regional-place="${esc(p.id)}">
   <div class="regional-season-photo" data-regional-photo="${esc(p.id)}">${regionalSeasonPhoto(c,p)}<div class="regional-season-area"><span>${atlasIcon(p.category)} ${esc(scene.area)}</span><h3>${esc(p.name)}</h3></div></div>
   <div class="regional-season-copy"><div class="eyebrow">Field note / ${esc(MONTHS[regionalMonth-1])}</div>
    <h4>${esc(note?.[1]||'What to check before you go')}</h4><p>${esc(note?.[2]||scene.fallback)}</p>
    <p class="regional-season-source fine">${regionalSeasonSource(scene,note)}</p>
    <div class="regional-season-actions"><button type="button" class="rust" data-regional-action="plan-${esc(p.id)}" onclick="startRegionalPlan('${esc(p.id)}',this)">${actionLabel('Plan from here')}</button>
    <button type="button" data-regional-action="guide-${esc(p.id)}" onclick="this.focus({preventScroll:true});openPlace('${esc(p.id)}',this)">${actionLabel('Place guide')}</button></div>
    <div class="regional-season-credit">${atlasPhotosEnabled&&atlasPhoto(c,p)?photoCredit(atlasPhoto(c,p)):'<span class="fine">Atlas illustration, not a photograph.</span>'}</div>
   </div></article>`;
 }).join('');
}
function regionalSeasonPhoto(c,p){
 const photo=atlasPhotosEnabled?atlasPhoto(c,p):null;
 if(!photo)return profileArt(c,p,false);
 return `<button type="button" class="regional-season-zoom" data-regional-action="photo-${esc(p.id)}" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(photo)},this)">${profileArt(c,p,false)}${photoImage(photo,'',true,true)}<span>${atlasActionIcon('expand')}</span></button>`;
}
function regionalSeasonGuide(c){
 const edition=ATLAS_REGIONAL_SEASONS[c.id];
 if(!edition)return '';
 const label=MONTHS[regionalMonth-1];
 return `<section id="regionalSeasons" class="regional-season-book" aria-labelledby="regionalSeasonTitle">
  <div class="regional-season-header">
   <div class="regional-season-intro"><div class="eyebrow">Atlas field guide / ${esc(c.name)}</div><h2 id="regionalSeasonTitle" tabindex="-1" aria-describedby="regionalSeasonIntro">${esc(edition.title)}</h2><p id="regionalSeasonIntro">${esc(edition.contrast)}</p></div>
   <div class="regional-season-month"><div class="regional-season-stamp"><span aria-hidden="true">${atlasIcon('calendar')} <b id="regionalSeasonNumber">${String(regionalMonth).padStart(2,'0')}</b></span><strong id="regionalSeasonLabel" data-regional-month-name>${esc(label)}</strong></div>
   <label for="regionalSeasonMonth">Travel month<select id="regionalSeasonMonth" data-regional-action="month" onchange="pickRegionalMonth(this.value)">${MONTHS.map((m,i)=>`<option value="${i+1}"${i+1===regionalMonth?' selected':''}>${esc(m)}</option>`).join('')}</select></label></div>
  </div>
  <div class="regional-season-context">
   <div class="regional-season-scope"><p class="fine" id="regionalSeasonStatus" role="status">${esc(label)} · ${edition.scenes.length} regions to compare</p><p class="fine">Regional patterns, not a live forecast. Photos show the places, not necessarily this month.</p></div>
   ${regionalTrip?`<div class="regional-season-brief"><div class="eyebrow">From your season search</div><p class="fine">Trip brief: ${esc(seasonTripLabel(regionalTrip))} · no flights. The planner recalculates for the chosen base.</p></div>`:''}
  </div>
  <div class="regional-season-grid" id="regionalSeasonRows">${regionalSeasonRows(c)}</div>
  <p class="fine regional-season-footer">Each card starts a route in that area. Separate bases are not presented as a single trip.</p>
 </section>`;
}
function pickRegionalMonth(value){
 const next=Number(value),c=cBy(selected);
 if(page!=='Country'||profileTab!=='Seasons'||!ATLAS_REGIONAL_SEASONS[c?.id]||!Number.isInteger(next)||next<1||next>12)return;
 regionalMonth=next;
 const label=MONTHS[next-1];
 $('#regionalSeasonNumber').textContent=String(next).padStart(2,'0');
 $('#regionalSeasonLabel').textContent=label;
 $('#regionalSeasonStatus').textContent=label+' · '+ATLAS_REGIONAL_SEASONS[c.id].scenes.length+' regions to compare';
 // Keep image nodes and controls alive; the same photo is used across months.
 for(const scene of ATLAS_REGIONAL_SEASONS[c.id].scenes){
  const copy=$('[data-regional-place="'+scene.id+'"] .regional-season-copy');
  if(!copy)continue;
  const note=scene.windows.find(([months])=>months.includes(next));
  copy.querySelector('.eyebrow').textContent='Field note / '+label;
  copy.querySelector('h4').textContent=note?.[1]||'What to check before you go';
  copy.querySelector('p').textContent=note?.[2]||scene.fallback;
  copy.querySelector('.regional-season-source').innerHTML=regionalSeasonSource(scene,note);
 }
 storeNavigation();
}
function startRegionalPlan(id,trigger){
 const p=placeBy(id);
 if(page!=='Country'||profileTab!=='Seasons'||p?.countryId!==selected||!ATLAS_REGIONAL_SEASONS[selected]?.scenes.some(scene=>scene.id===id))return;
 trigger.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id:p.countryId}, {tripSeed:{month:regionalMonth,category:p.category,anchor:p.id,trip:regionalTrip}});
}
const countryTabs=['Overview','Places','Seasons','Statistics','Map'];
function countrySectionNav(c){
 return `<nav class="tabs country-section-nav" aria-label="Country guide sections">
 <div class="country-section-nav-head"><div id="countrySectionsTitle" class="eyebrow" tabindex="-1">In this country guide</div><div class="country-section-shortcuts">${btn('Collections ↓','showCountryInterest()')}${ATLAS_COUNTRY_EDITIONS[c.id]?btn('Photo edition ↓','jumpCountryAtlasEdition()'):''}</div></div>
 <div class="country-section-choices">${countryTabs.map((t,i)=>`<button type="button" data-country-tab="${t}" aria-pressed="${profileTab===t}" aria-controls="profile" onclick="selectCountryTab(this.dataset.countryTab,this)"><span aria-hidden="true">${String(i+1).padStart(2,'0')}</span>${t}</button>`).join('')}</div>
 </nav>`;
}
function selectCountryTab(tab,trigger){
 if(page!=='Country'||!countryTabs.includes(tab))return;
 if(profileTab===tab){
  trigger?.focus({preventScroll:true});
  storeNavigation();
  return;
 }
 profileTab=tab;
 renderCountryKeepingControl(()=>[...document.querySelectorAll('[data-country-tab]')].find(button=>button.dataset.countryTab===tab),trigger);
}
function openCountryGuideAction(destination,trigger){
 if(page!=='Country'||!['Trip Planner','Budget'].includes(destination))return;
 trigger.focus({preventScroll:true});
 navigateAtlas({page:destination,id:selected});
}
function country(){const c=cBy(selected),entries=places.filter(p=>p.countryId===c.id);
 const browsing=['Places','Map'].includes(profileTab);
 $('#app').classList.toggle('atlas-city-browsing',browsing);
 $('#app').innerHTML=`${btn('← Explore',"go('Explore')")}<div class="profile-head country-hero section" style="margin-top:14px"><div class="profile-art" aria-hidden="true">${profileArt(c)}</div><div class="profile-copy"><div class="profile-index">ATLAS / ${String(Number(c.id)+1).padStart(2,'0')}</div><div class="eyebrow">${esc(c.region)} / Country guide</div><h1>${esc(c.name)}</h1><p>${esc(c.description)}</p><span class="guide-illustration-note">Atlas illustration · regional map</span><div class="row"><button type="button" class="rust" data-country-action="plan" onclick="openCountryGuideAction('Trip Planner',this)">Plan this trip</button><button type="button" data-country-action="budget" onclick="openCountryGuideAction('Budget',this)">Budget</button>${bookmarkButton(c.id,c.name)}</div></div></div>${countryFacts(c)}${guidePhotoRail(atlasPhoto(c))}${countrySectionNav(c)}<div id="profile"></div>`;let el=$('#profile');
 if(profileTab==='Overview'){el.innerHTML=countryVisualPlaces(c,entries)+`<div class="split"><div class="card pad"><h2>About ${esc(c.name)}</h2><p>${esc(c.description)}</p><p><b>Best for:</b> ${allCats.filter(key=>entries.some(p=>p.category===key)).map(key=>esc(interestLabels[key])).join(' · ')}</p><p><b>Local currency:</b> ${c.currency}</p>${c.guideSource?`<p class="fine"><a href="${esc(c.guideSource)}" target="_blank" rel="noopener">Tourism guide · external reference</a></p>`:''}<h3>Best months to explore</h3>${months(c)}<p class="fine">${esc(c.seasonNote)}</p>${ATLAS_REGIONAL_SEASONS[c.id]?`<button type="button" class="country-season-action" onclick="jumpRegionalGuide()">${atlasIcon('calendar')}${actionLabel('Compare regional seasons')}</button>`:''}<h3>Estimated domestic budget</h3><div class="numbers">${['economy','comfort','premium'].map(t=>`<div><b style="font-size:23px">${rub(estimate(c,7,2,t).perPersonPerDay)}</b>${catName(t)}</div>`).join('')}</div><p class="fine">Per person per day, 2 travellers, 7 days, shared room, includes reserve; excludes international travel.</p></div>${atlasScalePanel('Country characteristics',countryMetrics(c),sourceNote)}</div>${preparationSources(c)}`;
 if($('#countryAtlasEdition'))countryEditionObserver=observeDeferredPhotos($('#countryAtlasEdition'));
}else if(profileTab==='Places'||profileTab==='Map'){countryBrowse(c,entries);
}else if(profileTab==='Seasons'){el.innerHTML=regionalSeasonGuide(c)+`<section class="card pad regional-season-overview"><div class="eyebrow">Country overview</div><h2>Suggested months for ${esc(c.name)}</h2>${months(c)}<p>${esc(c.seasonNote)}</p><p class="fine">This is broad planning guidance. Monthly temperature, rainfall and sea-temperature statistics are not included.</p>${!ATLAS_REGIONAL_SEASONS[c.id]?'<p class="fine">We do not have a sourced regional field guide for this country yet.</p>':''}</section>`;regionalObserver=observeDeferredPhotos($('#regionalSeasons'))}else{el.innerHTML=`<div class="split">${atlasScalePanel('Country characteristics',countryMetrics(c),sourceNote)}<div class="card pad"><h2>Local catalog statistics</h2><p>${c.places.length} entries in ${new Set(c.places.map(p=>p.city)).size} hubs</p>${categoryBars(c)}<p class="fine">Counts are calculated from the local catalog, not national totals.</p><p class="fine">${sourceNote}</p></div></div>`}}
function countryMetrics(c){return `<div class="metrics">${metric('Expensiveness',c.metrics[0],colors[0],'Editorial estimate of relative domestic cost.')}${metric('Tourist popularity',c.metrics[1],colors[1],'Editorial estimate of international recognition.')}${metric('Crowdedness',c.metrics[2],colors[2],'Editorial estimate; varies by site and season.')}${metric('Environmental performance (EPI)',Math.max(1,Math.round(c.epi.score/10)),colors[3],'Yale EPI 2026: '+c.epi.score.toFixed(2)+'/100 · rank '+c.epi.rank+'/177. Rounded to 1–10; national index, not local cleanliness.')}${metric('Infrastructure',null,colors[1],'Comparable infrastructure data not yet sourced.')}</div><p class="fine"><a href="https://epi.envirocenter.yale.edu/indicator/2026/EPI" target="_blank" rel="noopener">Yale Environmental Performance Index 2026</a> · <a href="https://epi.envirocenter.yale.edu/2026-methodology" target="_blank" rel="noopener">Methodology</a>. EPI data stored locally.</p>`}
const fieldPack={
 nature:['Grippy shoes and weather-appropriate layers','Water and an offline map'],
 beaches:['Sun protection and water','Towel and footwear suitable for the shore'],
 culture:['Comfortable shoes','A saved ticket or venue details, if applicable'],
 food:['A translation of relevant dietary needs','A backup payment method'],
 nightlife:['A charged phone','A plan for getting back'],
 'photo-spots':['A charged phone or camera','A weather-appropriate layer'],
 sightseeing:['Comfortable shoes','A saved map or tickets']
};
const interestLabels={nature:'Scenery and time outdoors',beaches:'Coastal breaks',culture:'Art, history and local heritage',food:'Local flavours',nightlife:'Evenings out','photo-spots':'Photography and viewpoints',sightseeing:'Landmarks and city exploring'};
function fieldSource(url,label){
 return url?`<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)} ${atlasActionIcon('diagonal')}</a>`:'';
}
function atlasScalePanel(title,metrics,caption){
 return `<section class="atlas-field-scales card pad" aria-labelledby="fieldScalesTitle"><div class="eyebrow">Read the scales</div><h2 id="fieldScalesTitle">${esc(title)}</h2><p class="fine">${esc(caption)}</p><div class="metrics">${metrics}</div></section>`;
}
function placeScaleRows(note){
 const items=[['Visit cost',null,'No comparable site-level cost data.'],['Tourist demand',note.demand,'No comparable site-level demand data.'],
  ['Crowding',note.crowd,'No comparable site-level crowd data.'],['Environmental conditions',null,'National environmental scores cannot be applied to this location.'],
  ['Accessibility',null,'No verified accessibility score for this site.']];
 return items.map(([label,record,empty],i)=>metric(label,record?.score??null,colors[i%4],record?esc(record.note)+' '+fieldSource(record.source,record.label):esc(empty))).join('');
}
const tripShortlistKey='atlas.tripShortlist';
let tripShortlist=[];
try{
 const raw=JSON.parse(localStorage.getItem(tripShortlistKey)||'[]'),counts=new Map();
 if(Array.isArray(raw))for(const id of new Set(raw)){
  const p=placeBy(id);
  if(!p||(counts.get(p.countryId)||0)>=AtlasItinerary.SHORTLIST_LIMIT)continue;
  tripShortlist.push(p.id);counts.set(p.countryId,(counts.get(p.countryId)||0)+1);
 }
}catch{}
function countryShortlist(id){return AtlasItinerary.shortlistIds(cBy(id),tripShortlist)}
function shortlistToggleMarkup(p,extra=''){
 const on=tripShortlist.includes(p.id);
 return `<button type="button" class="trip-shortlist-toggle" ${extra} data-shortlist-id="${esc(p.id)}" aria-label="Shortlist ${esc(p.name)}" aria-pressed="${on}" onclick="toggleTripShortlist(this.dataset.shortlistId,this)">${on?'✓ Shortlisted':'+ Shortlist'}</button>`;
}
function shortlistLaunchMarkup(c,extra=''){
 const count=countryShortlist(c.id).length;
 return `<button type="button" ${extra} data-shortlist-launch="${esc(c.id)}" onclick="startShortlistPlan(this.dataset.shortlistLaunch,this)" ${count?'':'hidden'}>Plan shortlist (${count})</button>`;
}
function setShortlistMessage(status,text,failure=false){
 const viewer=status?.id==='viewerStopStatus';
 if(status){
  status.textContent=text;
  status.classList.toggle('atlas-save-error',failure);
  if(viewer)status.classList.toggle('atlas-visually-hidden',!failure);
 }
 if(!viewer)saveNotice(failure?text:'');
}
function toggleTripShortlist(id,trigger,status=$('#shortlistStatus')||$('#galleryTripStatus')){
 const p=placeBy(id);
 if(!p)return;
 const on=tripShortlist.includes(id),next=on?tripShortlist.filter(x=>x!==id):[...tripShortlist,id];
 if(!on&&countryShortlist(p.countryId).length>=AtlasItinerary.SHORTLIST_LIMIT){
  setShortlistMessage(status,'This country’s shortlist is full. Remove one place first.',true);
  return;
 }
 try{localStorage.setItem(tripShortlistKey,JSON.stringify(next));}
 catch{setShortlistMessage(status,on?'Stop not removed. This browser could not save the shortlist.':'Stop not saved. This browser could not save the shortlist.',true);return;}
 tripShortlist=next;
 if(page==='My Collection'){
  const pos=window.scrollY,anchor=trigger?.dataset.savedTripFocus;
  const oldCard=trigger?.closest('[data-shortlist-board]'),oldNext=oldCard?.querySelector('[data-shortlist-launch]')?.dataset.savedTripFocus;
  collection();
  window.scrollTo({top:pos,behavior:'instant'});
  if(!restoreCollectionFocus({focus:anchor})&&!restoreCollectionFocus({focus:oldNext}))
   ($('#collectionShortlistTitle')||$('#collectionExplore')||$('#app'))?.focus({preventScroll:true});
  status=$('#shortlistStatus');
 }
 for(const button of document.querySelectorAll('[data-shortlist-id]')){
  if(button.dataset.shortlistId===id){button.setAttribute('aria-pressed',String(!on));button.textContent=on?'+ Shortlist':'✓ Shortlisted';}
 }
 for(const button of document.querySelectorAll('[data-shortlist-launch]')){
  const n=countryShortlist(button.dataset.shortlistLaunch).length;
  button.hidden=!n;button.textContent='Plan shortlist ('+n+')';
 }
 setShortlistMessage(status,p.name+(on?' removed from':' added to')+' the '+cBy(p.countryId).name+' shortlist.');
 if(!$('#photoViewer').open)storeNavigation();
}
function startShortlistPlan(id,trigger){
 const selectedStops=countryShortlist(id);
 if(!selectedStops.length)return;
 trigger?.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id},{shortlistSeed:selectedStops});
}
function applyShortlistSeed(ids){
 const c=cBy($('#country')?.value);
 planMustVisit=AtlasItinerary.shortlistIds(c,ids);
 const first=placeBy(planMustVisit[0]);
 if(first&&[...$('#hub').options].some(o=>o.value===first.city))$('#hub').value=first.city;
 makePlan();
}
function shortlistStatusMarkup(){return '<p id="shortlistStatus" class="trip-shortlist-status fine" role="status"></p>';}
function openPlacePlan(id,visitMonth,trigger){
 const p=placeBy(id);
 if(!p)return;
 trigger?.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id:p.countryId});
 if([...$('#hub').options].some(o=>o.value===p.city))$('#hub').value=p.city;
 if(allCats.includes(p.category))$('#focus').value=p.category;
 $('#planAnchor').value=p.id;
 if(Number.isInteger(visitMonth)&&visitMonth>=1&&visitMonth<=12)$('#planMonth').value=String(visitMonth);
 planMustVisit=countryShortlist(p.countryId);
 makePlan();
}
const placeChapterLinks=[
 ['01','fieldAccessTitle','Getting there','Arrival advice'],
 ['02','fieldMapTitle','Map reference','Check location precision'],
 ['03','fieldNearbyTitle','More to explore','Places in the same area'],
 ['04','fieldStoryTitle','Photo story','See the place in different seasons'],
 ['05','fieldPackTitle','What to bring','Checklist and practical tips'],
 ['06','fieldBudgetTitle','Budget estimate','Daily costs, no flights']
];
function jumpPlaceGuide(target){
 if(page!=='Place'||(target!=='fieldContentsTitle'&&!placeChapterLinks.some(([,id])=>id===target)))return;
 const el=document.getElementById(target);
 if(!el?.closest('#app'))return;
 revealAtlasAction(el,el.closest('[data-field-heading]')||el,0);
 storeNavigation();
}
function placeContentsReturn(){
 return `<button type="button" class="atlas-place-contents-back" aria-controls="fieldContentsTitle" onclick="jumpPlaceGuide('fieldContentsTitle')">Back to guide contents <span aria-hidden="true">↑</span></button>`;
}
function placeContents(p,pin,hasNearby,hasStory){
 const available=placeChapterLinks.filter(([,id])=>(id!=='fieldNearbyTitle'||hasNearby)&&(id!=='fieldStoryTitle'||hasStory));
 return `<nav class="atlas-place-subnav" aria-labelledby="fieldContentsTitle">
 <div class="atlas-place-contents-head"><div class="atlas-place-contents-copy" data-field-heading><div class="eyebrow">On location / ${esc(catName(p.category))}</div><h2 id="fieldContentsTitle" tabindex="-1" data-place-focus="contents">Field guide contents</h2><p>${esc(p.name)} · ${esc(p.city)}</p></div><div class="atlas-place-map-stamp">${atlasIcon('map')}${pin?'Verified site reference':'Approximate area only'}</div></div>
 <div class="atlas-place-chapters">${available.map(([number,id,label,detail])=>`<button type="button" aria-controls="${id}" aria-label="${number} ${label}" onclick="jumpPlaceGuide('${id}')"><i>${number}</i><span>${label}<small>${detail}</small></span></button>`).join('')}</div>
 </nav>`;
}
function visitAccessPanel(p,pin){
 const info=PLACE_VISIT_ACCESS[p.id];
 const marker=pin?'Verified site reference':'Approximate area only';
 return `<section class="atlas-place-access card pad section" aria-labelledby="fieldAccessTitle">
 <div class="atlas-place-access-head"><div data-field-heading><div class="eyebrow">01 / Plan your visit</div><h2 id="fieldAccessTitle" tabindex="-1" data-place-focus="access">Getting there</h2><p>${esc(info?.where||p.city)}</p></div>${placeContentsReturn()}</div>
 <div class="atlas-place-access-grid">
 <div><h3>Approach</h3><p>${esc(info?.getting||(pin?'The atlas shows a checked reference point. Confirm the visitor entrance separately before relying on it.':'This guide does not yet have verified arrival directions. Confirm the exact address and how to get there locally.'))}</p>${info?fieldSource(info.source,info.label):''}</div>
 <div><h3>Before you leave</h3><p>${esc(info?.check||'Confirm opening, access and local conditions for your visit.')}</p>${info?.entry?fieldSource(info.entry,info.entryLabel):''}</div>
 <div class="atlas-place-coordinate"><h3>${marker}</h3><p>${pin?esc(pin.kind):'The map centres on the city or region, not this place.'}</p><button type="button" class="atlas-place-jump" aria-controls="fieldMapTitle" onclick="jumpPlaceGuide('fieldMapTitle')">See the atlas map ${atlasActionIcon('diagonal')}</button></div>
 </div></section>`;
}
function placeCompanions(p,c){
 const pair=PLACE_AREA_PAIR[p.id];
 const local=places.filter(x=>x.countryId===c.id&&x.city===p.city&&x.id!==p.id);
 const photoRank=x=>Number(atlasPhotosEnabled&&!!atlasPhoto(c,x));
 return local.sort((a,b)=>Number(b.id===pair?.id)-Number(a.id===pair?.id)||photoRank(b)-photoRank(a)||Number(b.category!==p.category)-Number(a.category!==p.category)).slice(0,3);
}
function placeCompanionCard(p,c,label){
 const photo=atlasPhotosEnabled&&atlasPhoto(c,p);
 return `<article class="card tile atlas-city-result atlas-companion-card">
 <div class="atlas-companion-cover ${photo?'has-photo':''}">${photo?photoImage(photo,'',true):profileArt(c,p,false)}<span>${esc(label||'Same city or region')}</span></div>
 <div class="atlas-city-result-copy"><div class="eyebrow">${esc(catName(p.category))}</div><h3><button type="button" class="catalog-guide-open" data-place-focus="related-${esc(p.id)}" aria-label="Explore ${esc(p.name)}" onclick="openPlace('${esc(p.id)}',this)">${esc(p.name)} ${atlasActionIcon('diagonal')}</button></h3><p>${esc(p.description)}</p>${photo?photoCredit(photo):'<p class="fine">Atlas illustration</p>'}</div></article>`;
}
function openPlaceStoryPhoto(index,trigger){
 if(page!=='Place')return;
 const indices=ATLAS_PHOTOS.flatMap((photo,i)=>photo.place===currentPlace?[i]:[]);
 if(indices.length>1&&indices.includes(index))openPhotoViewer(index,trigger,false,indices);
}
const PLACE_PHOTO_STORIES={
 '0-8':{title:'One shoreline, three seasons.',intro:'See how Lake Kawaguchi changes through the year. These photographs show specific days, not guaranteed blossom, foliage or mountain visibility.',source:'https://www.japan.travel/en/spot/1329/',label:'Check local season information from Japan’s tourism board'}
};
function placePhotoStory(p,cover){
 const meta=PLACE_PHOTO_STORIES[p.id],details=ATLAS_PHOTOS.filter(photo=>photo.place===p.id&&photo.asset&&photo.story);
 if(!cover||!meta||!details.length)return '';
 const lead=ATLAS_PHOTOS.indexOf(cover);
 return `<section class="atlas-place-story section" aria-labelledby="fieldStoryTitle">
 <div class="atlas-story-head"><div data-field-heading><div class="eyebrow">04 / A photo study</div><h2 id="fieldStoryTitle" tabindex="-1" data-place-focus="photo-story">${esc(meta.title)}</h2><p>${esc(meta.intro)}</p></div>
 <button type="button" class="atlas-story-view-all" data-place-focus="story-all" aria-haspopup="dialog" onclick="openPlaceStoryPhoto(${lead},this)">${atlasActionIcon('expand')} <span>View all ${details.length+1} photographs</span></button></div>
 <div class="atlas-story-grid">${details.map((photo,i)=>{const index=ATLAS_PHOTOS.indexOf(photo),{season,month,caption}=photo.story;
 return `<article class="atlas-story-card" data-story-asset="${esc(photo.asset)}">
 <button class="atlas-story-photo" type="button" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPlaceStoryPhoto(${index},this)">
 ${photoImage(photo,'',true,true)}<span class="atlas-story-marker"><b>${String(i+1).padStart(2,'0')}</b> ${esc(season)}</span><span class="atlas-story-expand" aria-hidden="true">${atlasActionIcon('expand')}</span></button>
 <div class="atlas-story-card-copy"><h3>${esc(photo.title)}</h3><p>${esc(caption)}</p>${photoCredit(photo)}
 <button type="button" class="atlas-story-plan" data-place-focus="story-plan-${month}" onclick="openPlacePlan('${esc(p.id)}',${month},this)">${actionLabel('Plan for '+MONTHS[month-1])}</button></div></article>`;}).join('')}</div>
 <div class="atlas-story-footer"><p class="atlas-story-note fine">Planning buttons set an example travel month. <a href="${esc(meta.source)}" target="_blank" rel="noopener">${esc(meta.label)}</a>.</p>${placeContentsReturn()}</div></section>`;
}
function place(){
 const p=placeBy(currentPlace),c=cBy(p.countryId),note=PLACE_FIELD_NOTES[p.id]||{};
 const photo=atlasPhotosEnabled&&atlasPhoto(c,p),pin=ATLAS_SITE_PINS[p.id];
 const nearby=placeCompanions(p,c),pair=PLACE_AREA_PAIR[p.id];
 $('#app').innerHTML=`${btn('← '+esc(c.name),`openCountry('${c.id}')`)}
 <div class="profile-head place-hero atlas-field-hero section" style="margin-top:14px"><div class="profile-copy"><div class="eyebrow">${esc(c.name)} / ${esc(p.city)} / ${esc(catName(p.category))}</div><h1>${esc(p.name)}</h1><p>${esc(note.bestFor||interestLabels[p.category])}</p>
 <div class="row"><button id="placePlanAction" data-place-focus="planner" class="rust" type="button" onclick="openPlacePlan('${p.id}',null,this)">Plan from ${esc(p.city)}</button>${bookmarkButton(p.id,p.name)}</div></div>
 <div class="place-art" aria-hidden="true">${profileArt(c,p)}</div></div>
 <div class="trip-shortlist-bar" aria-label="Trip shortlist"><div><div class="eyebrow">Build your trip</div><strong>Keep the places you want to visit</strong></div><div class="trip-shortlist-actions">${shortlistToggleMarkup(p)}${shortlistLaunchMarkup(c)}</div>${shortlistStatusMarkup()}</div>
 ${guidePhotoRail(atlasPhoto(c,p),true)}
 ${photo?'':'<p class="fine atlas-field-illustration">Illustration, not a photograph of this place.</p>'}
 <nav class="atlas-place-context" aria-label="Continue exploring this area"><div><div class="eyebrow">Explore the area</div><strong>${esc(p.city)}</strong></div><div><button type="button" data-place-focus="area-places" onclick="openPlaceCity('${p.id}','Places',this)">${esc(p.city)} places</button><button type="button" data-place-focus="area-map" onclick="openPlaceCity('${p.id}','Map',this)">Open area map</button></div></nav>
 ${placeContents(p,pin,nearby.length>0,Boolean(photo&&PLACE_PHOTO_STORIES[p.id]&&ATLAS_PHOTOS.some(item=>item.place===p.id&&item.asset&&item.story)))}
 ${visitAccessPanel(p,pin)}
 ${placePhotoStory(p,photo)}
 <div class="atlas-field-workspace section"><div class="atlas-field-main">
  <section class="atlas-field-about card pad"><div class="eyebrow">The field guide</div><h2>Visit overview</h2><p>${esc(p.description)}</p><div class="atlas-field-tags"><span>${atlasIcon(p.category)} ${esc(interestLabels[p.category])}</span><span>${atlasIcon('map')} ${esc(p.city)}, ${esc(c.name)}</span></div></section>
  <section class="atlas-field-pack card pad" aria-labelledby="fieldPackTitle"><div data-field-heading><div class="eyebrow">05 / Before you go</div><h2 id="fieldPackTitle" tabindex="-1" data-place-focus="packing-section">What to bring</h2></div><ul>${[...new Set([...(note.pack||fieldPack[p.category]||[]),...(ROUTE_PREPARATION[p.id]?.pack||[])])].map(t=>`<li>${esc(t)}</li>`).join('')}</ul><p>${esc(note.check||'Check local opening hours, entry rules and conditions before you go.')}</p>${fieldSource(note.source,note.label)}<div class="toolbar"><button type="button" data-place-focus="packing" onclick="this.focus({preventScroll:true});openPreparation('${c.id}','${p.id}')">Open packing checklist</button>${placeContentsReturn()}</div></section>
  <section class="atlas-field-season card pad"><div class="eyebrow">When to go</div><h2>Regional travel seasons</h2>${months(c)}<p>${esc(c.seasonNote)}</p><p class="fine">This is broad country guidance; site-specific conditions may differ.</p></section>
 </div><aside class="atlas-field-side">
  ${atlasScalePanel('Place characteristics',placeScaleRows(note),'Each 1–10 scale measures a different trait. Unmeasured traits are left blank.')}
  <section class="atlas-field-budget card pad" aria-labelledby="fieldBudgetTitle">
 <div data-field-heading><div class="atlas-field-budget-kicker"><span aria-hidden="true">${atlasIcon('wallet')}</span><div class="eyebrow">06 / Budget reference · ${esc(c.name)}</div></div>
 <h2 id="fieldBudgetTitle" tabindex="-1" data-place-focus="budget-section">${rub(estimate(c,7,2).perPersonPerDay)} <small>per person / day</small></h2></div>
 <ul aria-label="Estimate assumptions"><li>Comfort</li><li>2 travellers · shared room</li><li>No flights included</li></ul>
 <p>Country-level estimate, not an entry fee or live quote.</p>
 <div class="atlas-field-budget-handoff">
  <div><strong>Start in ${esc(p.city)}</strong><p>The planner starts with this city and includes this place in your route brief.</p></div>
  <button type="button" class="rust" data-place-focus="budget-planner" onclick="openPlacePlan('${p.id}',null,this)">Plan the domestic trip</button>
 </div>${placeContentsReturn()}</section>
 </aside></div>
 ${preparationSources(c,p)}
 <section class="atlas-field-map section" aria-labelledby="fieldMapTitle"><div class="atlas-place-map-head"><div data-field-heading><div class="eyebrow">02 / On the map</div><h2 id="fieldMapTitle" tabindex="-1" data-place-focus="map">${esc(p.city)}</h2></div><div class="atlas-place-map-stamp">${atlasIcon('map')}${pin?'Verified site reference':'Approximate area only'}</div>${placeContentsReturn()}</div><div class="mapbox"><canvas id="map" width="1000" height="460"></canvas></div><p class="fine">${pin?esc(pin.kind)+' · '+fieldSource(pin.source,pin.credit)+'. Offline reference, not street or trail navigation.':'Approximate city / regional hub, not a precise site location.'} ${pin&&ATLAS_LOCAL_COASTS[p.city]?'Generalized coastline: '+fieldSource('https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/','Natural Earth')+'.':''}</p></section>
 ${nearby.length?`<section class="section atlas-place-companions" aria-labelledby="fieldNearbyTitle"><div class="atlas-place-nearby-head"><div data-field-heading><div class="eyebrow">03 / More to explore</div><h2 id="fieldNearbyTitle" tabindex="-1" data-place-focus="nearby">Also in ${esc(p.city)}</h2><p class="fine">Ideas in the same city or wider area, not walking directions. Check transfers separately.</p></div>${placeContentsReturn()}</div><div class="atlas-city-results">${nearby.map(other=>placeCompanionCard(other,c,other.id===pair?.id?pair.label:null)).join('')}</div></section>`:''}`;
 placeStoryObserver=observeDeferredPhotos($('.atlas-place-story'));
 const point=pin?{...p,...pin,pinKind:'site'}:p;
 mountMap($('#map'),false,[point],false,{lon:point.lon,lat:point.lat,zoom:pin?130:4.7},
  {local:!!pin,coast:pin?ATLAS_LOCAL_COASTS[p.city]:null,label:pin?'Verified site map for '+p.name:'Approximate area map for '+p.city});
}

const DEG=Math.PI/180;
function wrapLongitude(lon){return ((lon+180)%360+360)%360-180}
function globeProject(x,y,lon,lat,r,w,h){
 const l=wrapLongitude(x-lon)*DEG,p=y*DEG,b=lat*DEG,cp=Math.cos(p);
 return [w/2+r*cp*Math.sin(l),h/2-r*(Math.cos(b)*Math.sin(p)-Math.sin(b)*cp*Math.cos(l)),Math.sin(b)*Math.sin(p)+Math.cos(b)*cp*Math.cos(l)>=0];
}
function mapProject(x,y,lon,lat,zoom,w,h){return [w/2+wrapLongitude(x-lon)*w/360*zoom,h/2-(y-lat)*w/360*zoom,true]}
function unwrapPolygon(poly){let prev=null;return poly.map(([x,y])=>{if(prev!==null)x=prev+wrapLongitude(x-prev);prev=x;return [x,y]})}
let atlasTexture=null;
function getAtlasTexture(){
 if(atlasTexture)return atlasTexture;
 const cv=document.createElement('canvas');cv.width=1440;cv.height=720;
 const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#779eaa';ctx.fillRect(0,0,1440,720);
 ctx.fillStyle='#a7b59a';ctx.strokeStyle='#657f70';ctx.lineWidth=.85;
 for(const poly of POLYS){const coords=unwrapPolygon(poly);for(const off of [-360,0,360]){ctx.beginPath();coords.forEach(([x,y],i)=>{const a=(x+off+180)*4,b=(90-y)*4;i?ctx.lineTo(a,b):ctx.moveTo(a,b)});ctx.closePath();ctx.fill();ctx.stroke()}}
 atlasTexture={pixels:ctx.getImageData(0,0,1440,720).data,w:1440,h:720,canvas:cv};return atlasTexture;
}
function makeSphereSamples(n){
 const samples=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=(2*(x+.5)/n-1),v=1-2*(y+.5)/n,rr=u*u+v*v;if(rr>1)continue;const z=Math.sqrt(1-rr);samples.push([4*(y*n+x),u,v,z,Math.max(.35,Math.min(1.17,.54+.56*z-.22*u+.19*v)),Math.min(1,(1-Math.sqrt(rr))*n/2)])}
 return samples;
}
function paintSphere(texture,samples,out,lon,lat){
 const b=lat*DEG,cb=Math.cos(b),sb=Math.sin(b),w=texture.w,h=texture.h,p=texture.pixels,d=out.data;
 for(const a of samples){const [i,u,v,z,light,alpha]=a;const dy=v*cb+z*sb,dx=z*cb-v*sb;
 const phi=Math.asin(Math.max(-1,Math.min(1,dy)))/DEG;
 const theta=wrapLongitude(Math.atan2(u,dx)/DEG+lon);
 const tx=Math.min(w-1,Math.max(0,Math.floor((theta+180)/360*w))),ty=Math.min(h-1,Math.max(0,Math.floor((90-phi)/180*h))),j=(ty*w+tx)*4;
 d[i]=p[j]*light;d[i+1]=p[j+1]*light;d[i+2]=p[j+2]*light;d[i+3]=255*alpha;
 }
 return out;
}
function mountMap(canvas,globe,points,hero=false,focus=null,options={}){
 const ctx=canvas.getContext('2d'),parent=canvas.parentElement;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let w=canvas.width,h=canvas.height,lon=focus?.lon??30,lat=focus?.lat??18,zoom=focus?.zoom??(focus?(globe?1:2.5):1),drag=null,hit=[],frame=0,stopped=false,tools=null,tip=null,hint=null,observer=null,resize=null,visible=true,dirty=true,last=0,velocityX=0,velocityY=0,auto=hero&&!reduced,hover=false,dpr=1;
 const sphere=document.createElement('canvas');let sphereCtx=null,samples=null,out=null,n=0;
 const grouped=new Map();for(const p of points){let key=p.pinKey||p.city||p.name,entry=grouped.get(key);if(entry)entry.items.push(p);else grouped.set(key,{...p,items:[p]})}
 const radius=()=>Math.min(w,h)*.43*zoom;
 function project(x,y){return globe?globeProject(x,y,lon,lat,radius(),w,h):mapProject(x,y,lon,lat,zoom,w,h)}
 function syncSize(){let rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;const ratio=Math.min(2,window.devicePixelRatio||1);const nw=Math.max(1,Math.round(rect.width*ratio)),nh=Math.max(1,Math.round(rect.height*ratio));if(canvas.width!==nw||canvas.height!==nh){canvas.width=nw;canvas.height=nh}w=rect.width;h=rect.height;dpr=ratio;ctx.setTransform(dpr,0,0,dpr,0,0);dirty=true}
 // A fixed CSS aspect ratio avoids a resize feedback loop when backing resolution changes.
 canvas.style.aspectRatio=globe&&hero?'650 / 500':'1100 / 760';canvas.style.objectFit='fill';canvas.style.height=hero?'auto':'100%';
 if(!hero&&parent&&!parent.classList.contains('hero-visual')&&!parent.closest('.atlas-map-main')){canvas.style.height='auto';canvas.style.aspectRatio='2 / 1'}
 function draw(){
  dirty=false;ctx.clearRect(0,0,w,h);hit=[];
  if(globe){
   const r=radius(),cx=w/2,cy=h/2;
   let glow=ctx.createRadialGradient(cx,cy,r*.78,cx,cy,r*1.14);glow.addColorStop(0,'#83b6a000');glow.addColorStop(.58,hero?'#97c3b548':'#83b6a032');glow.addColorStop(1,'#83b6a000');
   ctx.fillStyle=glow;ctx.beginPath();ctx.arc(cx,cy,r*1.14,0,Math.PI*2);ctx.fill();
   let want=Math.max(160,Math.min(420,Math.round(r*1.35/20)*20));
   if(want!==n){n=want;sphere.width=n;sphere.height=n;sphereCtx=sphere.getContext('2d');samples=makeSphereSamples(n);out=sphereCtx.createImageData(n,n)}
   paintSphere(getAtlasTexture(),samples,out,lon,lat);sphereCtx.putImageData(out,0,0);
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(sphere,cx-r,cy-r,r*2,r*2);
   ctx.strokeStyle=hero?'#d8e6d3aa':'#dce8df';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.stroke();
  }else if(options.local&&zoom>40){
   // Coastlines in the offline atlas are simplified for the world view, not for streets.
   const backdrop=ctx.createLinearGradient(0,0,w,h);
   const dark=atlasTheme==='dark';
   backdrop.addColorStop(0,dark?'#253f36':'#e7ece1');
   backdrop.addColorStop(1,dark?'#34584b':'#d1e1dc');
   ctx.fillStyle=backdrop;ctx.fillRect(0,0,w,h);
   const span=360/zoom,halfLat=span*h/w/2,coast=options.coast;
   const usesCoast=coast&&lon-span/2>=coast.bounds[0]&&lon+span/2<=coast.bounds[2]&&lat-halfLat>=coast.bounds[1]&&lat+halfLat<=coast.bounds[3];
   canvas.dataset.localBasemap=usesCoast?'coastline':'grid';
   if(usesCoast){
    // Avoid drawing synthetic boundary edges when the view is outside the clip.
    ctx.beginPath();
    for(const polygon of coast.polygons)for(const ring of polygon){
     ring.forEach(([x,y],i)=>{const [px,py]=project(x,y);if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
     ctx.closePath();
    }
    ctx.fillStyle=dark?'#495b45':'#e6e2c6';
    ctx.fill('evenodd');
    ctx.strokeStyle=dark?'#b3bda49c':'#6578629c';ctx.lineWidth=1.1;ctx.stroke();
   }
   const step=span>.8?.2:span>.24?.05:.02;
   const fromX=Math.floor((lon-span/2)/step)*step,fromY=Math.floor((lat-span*h/w/2)/step)*step;
   ctx.strokeStyle=dark?'#839d855f':'#708b7c55';ctx.lineWidth=1;
   ctx.beginPath();
   for(let x=fromX;x<lon+span/2+step;x+=step){const q=project(x,lat);ctx.moveTo(q[0],0);ctx.lineTo(q[0],h);}
   for(let y=fromY;y<lat+span*h/w/2+step;y+=step){const q=project(lon,y);ctx.moveTo(0,q[1]);ctx.lineTo(w,q[1]);}
   ctx.stroke();
  }else{
   if(options.local)canvas.dataset.localBasemap='overview';
   ctx.fillStyle=atlasTheme==='dark'?'#53776c':'#dce7e2';ctx.fillRect(0,0,w,h);const tex=getAtlasTexture(),tw=w*zoom,th=tw/2,base=w/2-(lon+180)/360*tw,top=h/2-(90-lat)/360*tw;
   for(let k=-Math.ceil(w/tw)-1;k<=Math.ceil(w/tw)+1;k++)ctx.drawImage(tex.canvas,base+k*tw,top,tw,th);
  }
  function line(arr){ctx.beginPath();let prev=null;for(const [x,y] of arr){const a=project(x,y);if(!a[2]){prev=null;continue}if(!prev||Math.abs(a[0]-prev[0])>w/2)ctx.moveTo(a[0],a[1]);else ctx.lineTo(a[0],a[1]);prev=a}ctx.stroke()}
  ctx.strokeStyle=hero?'#e4e6d12f':'#e5e9dd45';ctx.lineWidth=.65;for(let x=-180;x<180;x+=30)line(Array.from({length:61},(_,i)=>[x,-90+i*3]));for(let y=-60;y<=60;y+=30)line(Array.from({length:121},(_,i)=>[-180+i*3,y]));
  for(const p of grouped.values()){
   const [x,y,seen]=project(p.lon,p.lat);
   if(!seen||x<0||x>w||y<0||y>h)continue;
   const dpr=w/Math.max(1,canvas.clientWidth),site=p.pinKind==='site',area=p.pinKind==='area';
   const size=(hero?3.5:Math.min(8,4.5+Math.log2(p.items.length+1)))*dpr;
   const marked=(!site&&p.city&&p.city===options.selectedHub)||p.id===options.selectedId||options.selectedPinKey!=null&&p.pinKey===options.selectedPinKey;
   const label=site?p.name:p.city||p.name;
   ctx.fillStyle=site?'#f8e4baaf':marked?'#fff1c3bd':'#f6d5aa40';
   ctx.beginPath();ctx.arc(x,y,size+(marked?7:4)*dpr,0,2*Math.PI);ctx.fill();
   ctx.fillStyle=site?'#a4472f':area?'#f9efcc':marked?'#663c1a':'#a44b32';
   ctx.strokeStyle=area?'#4b6759':'#fff9e9';ctx.lineWidth=(area?2:1.3)*dpr;
   ctx.beginPath();
   if(site){ctx.moveTo(x,y-size-2*dpr);ctx.lineTo(x+size+2*dpr,y);ctx.lineTo(x,y+size+2*dpr);ctx.lineTo(x-size-2*dpr,y);ctx.closePath();}
   else ctx.arc(x,y,size,0,2*Math.PI);
   ctx.fill();ctx.stroke();hit.push({x,y,p});
   if(!hero&&(options.world?marked||points.length===1:focus||points.length<12)){
    ctx.font=(site?'650 ':'')+11*dpr+'px system-ui';ctx.lineWidth=3*dpr;
    ctx.strokeStyle='#e6ece2';ctx.fillStyle='#243a32';
    const offset=ctx.measureText(label).width+14*dpr;
    const labelX=x+offset>w?Math.max(3*dpr,x-offset):x+11*dpr;
    ctx.strokeText(label,labelX,y-9*dpr);ctx.fillText(label,labelX,y-9*dpr);
   }
  }
 }
 function matchPin(e){const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;return hit.map(t=>({...t,d:Math.hypot(x-t.x*rect.width/w,y-t.y*rect.height/h)})).sort((a,b)=>a.d-b.d)[0]}
 function requestDraw(){dirty=true;if(!frame&&!stopped&&visible)frame=requestAnimationFrame(tick)}
 function tick(t){frame=0;if(stopped||!visible)return;let dt=last?Math.min(50,t-last):16;last=t;const moving=!drag&&!reduced&&(Math.abs(velocityX)+Math.abs(velocityY)>.012);if(moving){lon=wrapLongitude(lon+velocityX*dt/16);lat=Math.max(-85,Math.min(85,lat+velocityY*dt/16));const f=Math.pow(.91,dt/16);velocityX*=f;velocityY*=f;dirty=true}else if(auto&&!drag&&!hover){lon=wrapLongitude(lon+dt*.007);dirty=true}if(dirty)draw();if(moving||auto&&!hover||dirty)frame=requestAnimationFrame(tick)}
 function reset(){lon=focus?.lon??30;lat=focus?.lat??18;zoom=focus?.zoom??(focus?(globe?1:2.5):1);velocityX=velocityY=0;requestDraw()}
 function scale(f){zoom=Math.max(.65,Math.min(globe?2.8:options.local?2400:8,zoom*f));requestDraw()}
 canvas.tabIndex=0;canvas.setAttribute('aria-label',(options.label||(options.onSelect?'Map of city and regional hubs':globe?'Rotating globe':'World map'))+'. Arrow keys to move, plus and minus to zoom, Home to reset.');
 canvas.onkeydown=e=>{const key=e.key;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(key))return;e.preventDefault();auto=false;velocityX=velocityY=0;if(key==='Home')reset();else if(key==='+'||key==='=')scale(1.2);else if(key==='-')scale(.83);else{const step=options.local?30/zoom:8;lon=wrapLongitude(lon+(key==='ArrowLeft'?-step:key==='ArrowRight'?step:0));lat=Math.max(-85,Math.min(85,lat+(key==='ArrowUp'?step:key==='ArrowDown'?-step:0)));requestDraw()}};
 canvas.onpointerenter=()=>{hover=true};canvas.onpointerdown=e=>{if(e.button!==0&&e.pointerType!=='touch')return;velocityX=velocityY=0;drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(!drag){if(tip&&e.pointerType!=='touch'){let m=matchPin(e);if(m&&m.d<16){tip.hidden=false;tip.textContent=(m.p.pinKind==='site'?m.p.name:m.p.city||m.p.name)+(m.p.items.length>1?' · '+m.p.items.length+' places':'');tip.style.left=Math.max(4,Math.min(canvas.clientWidth-tip.offsetWidth-5,e.offsetX+12))+'px';tip.style.top=Math.max(5,e.offsetY-35)+'px';canvas.style.cursor='pointer'}else{tip.hidden=true;canvas.style.cursor='grab'}}return}if(tip)tip.hidden=true;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved=drag.moved||Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>4;velocityX=-dx*(globe?.45:360/Math.max(1,canvas.clientWidth))/zoom;velocityY=dy*(globe?.38:360/Math.max(1,canvas.clientWidth))/zoom;lon=wrapLongitude(lon+velocityX);lat=Math.max(-85,Math.min(85,lat+velocityY));drag.x=e.clientX;drag.y=e.clientY;requestDraw()};
 canvas.onpointerup=e=>{const moved=drag?.moved;drag=null;if(moved){requestDraw();return}velocityX=velocityY=0;let m=matchPin(e);if(m&&m.d<16){let p=m.p;if(options.onSelect)options.onSelect(p);else if(p.countryId){if(page==='Country'){city=p.city;profileTab='Places';render()}else openPlace(p.id)}else openCountry(p.id)}};
 canvas.onpointercancel=()=>{drag=null;velocityX=velocityY=0;if(tip)tip.hidden=true};canvas.onpointerleave=()=>{hover=false;if(tip)tip.hidden=true;requestDraw()};
 canvas.onwheel=e=>{if(hero||options.world&&!e.ctrlKey&&!e.metaKey)return;e.preventDefault();scale(e.deltaY>0?.9:1.1)};
 if(!hero&&parent){tools=document.createElement('div');tools.className='map-tools';tools.innerHTML='<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Reset map view">⌂</button>'+(globe?'<button type="button" aria-label="Toggle automatic rotation" aria-pressed="false">↻</button>':'');[...tools.children].forEach((b,i)=>b.onclick=()=>{if(i===0)scale(1.25);else if(i===1)scale(.8);else if(i===2)reset();else{auto=!auto;hover=false;b.setAttribute('aria-pressed',String(auto));requestDraw()}});parent.appendChild(tools);tip=document.createElement('div');tip.className='map-tooltip';tip.hidden=true;parent.appendChild(tip);hint=document.createElement('div');hint.className='map-hint';hint.textContent=options.world?'Drag · arrow keys · + / −':globe?'Drag · arrow keys · zoom':'Pan · arrow keys · zoom';parent.appendChild(hint)}
 if(typeof ResizeObserver==='function'){resize=new ResizeObserver(()=>{syncSize();requestDraw()});resize.observe(canvas)}
 if(typeof IntersectionObserver==='function'){observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible){cancelAnimationFrame(frame);frame=0;last=0}else requestDraw()});observer.observe(canvas)}
 syncSize();draw();if(auto)requestDraw();
 mapCleanup=()=>{stopped=true;cancelAnimationFrame(frame);observer?.disconnect();resize?.disconnect();tools?.remove();tip?.remove();hint?.remove()};
 return key=>{options.selectedPinKey=key;requestDraw()};
}

let mapFocused='',mapQuery='',mapRegionValue='';
const mapRegions=()=>[...new Set(DATA.map(c=>c.region))].sort();
const worldEditorialIds=['25','0','29','16','31','32','10','3','22','17'];
function worldCamera(pool,focus,globe){
 if(focus||pool.length===1)return focus||pool[0];
 if(!pool.length||(!mapRegionValue&&!mapQuery.trim()))return null;
 // Find the narrowest longitude interval, including clusters across the date line.
 const lons=pool.map(c=>c.lon+180).sort((a,b)=>a-b);
 const gapIndex=lons.reduce((best,n,i)=>{
  const gap=j=>(lons[(j+1)%lons.length]-lons[j]+360)%360;
  return i>0&&gap(i)>gap(best)?i:best;
 },0);
 const start=lons[(gapIndex+1)%lons.length],span=(lons[gapIndex]-start+360)%360;
 const low=Math.min(...pool.map(c=>c.lat)),high=Math.max(...pool.map(c=>c.lat));
 const lon=wrapLongitude(start+span/2-180),lat=(low+high)/2;
 return {lon,lat,zoom:globe?1:Math.max(.7,Math.min(3,288/Math.max(1,span,(high-low)*2.65)))};
}
function worldPicks(pool){
 if(!pool.length)return '';
 const remaining=[...pool].sort((a,b)=>a.name.localeCompare(b.name)).map(c=>c.id);
 const ids=[...new Set([...worldEditorialIds,...remaining])].filter(id=>remaining.includes(id)).slice(0,3);
 const label=mapRegionValue||'The world',group=mapQuery.trim()?'Postcards from your search':`Postcards · ${label}`;
 return `<section class="world-edit" aria-labelledby="worldEditTitle"><div class="eyebrow">From the photo archive</div><h2 id="worldEditTitle">${esc(group)}</h2><div class="world-edit-grid">${ids.map(id=>{
  const c=cBy(id),photo=atlasPhotosEnabled&&atlasPhoto(c);
  return `<article class="card world-edit-card"><button type="button" class="world-edit-open" data-world-action="pick-${id}" onclick="chooseWorldPostcard('${id}')" aria-controls="mapFocusInfo" aria-label="View postcard for ${esc(c.name)}">${profileArt(c,null,false)}${photoImage(photo,'',true)}<span class="world-edit-label"><span><small>${esc(c.region)}</small><strong>${esc(c.name)}</strong></span>${atlasActionIcon('diagonal')}</span></button>${photo?photoCredit(photo):'<p class="fine">Atlas illustration</p>'}</article>`;
 }).join('')}</div></section>`;
}
function chooseWorldPostcard(id){
 focusMapCountry(id);
 jumpToWorldPostcard();
}
function worldHistory(){
 if(page!=='World Map'||!$('#mapCountries'))return null;
 const focus=document.activeElement;
 return {mode:mapMode,query:mapQuery,region:mapRegionValue,country:mapFocused,rail:$('#mapCountries').scrollTop,
  action:focus?.dataset.worldAction,locate:focus?.dataset.mapId};
}
function loadWorldHistory(snapshot){
 if(['globe','map'].includes(snapshot.mode))mapMode=snapshot.mode;
 mapQuery=typeof snapshot.query==='string'?snapshot.query.slice(0,80):'';
 mapRegionValue=mapRegions().includes(snapshot.region)?snapshot.region:'';
 mapFocused=mapPool().some(c=>c.id===snapshot.country)?snapshot.country:'';
}
function restoreWorldFocus(snapshot){
 if(!snapshot)return;
 const rail=$('#mapCountries');
 if(Number.isFinite(snapshot.rail))rail.scrollTop=snapshot.rail;
 const target=snapshot.action?[...document.querySelectorAll('[data-world-action]')].find(x=>x.dataset.worldAction===snapshot.action):[...rail.querySelectorAll('[data-map-id]')].find(x=>x.dataset.mapId===snapshot.locate);
 revealAtlasAction(target);
}
function worldMap(){
 $('#app').innerHTML=`<section class="world-stage" aria-labelledby="worldTitle">
 <div class="world-intro"><div><div class="eyebrow">The geography desk</div><h1 id="worldTitle">The world, at a glance.</h1><p>Follow a pin, find a country, and see where your next journey could begin.</p></div><p class="world-index"><strong>${DATA.length}</strong><span>countries in the atlas</span></p></div>
 <div class="atlas-map-workspace">
  <div class="world-map-filters"><label for="mapQuery">Find a country</label><input id="mapQuery" type="search" maxlength="80" data-world-action="search" aria-label="Search map countries" placeholder="Search countries…" value="${esc(mapQuery)}" oninput="mapQuery=this.value;showWorld()"><label for="mapRegion">Region</label><select id="mapRegion" data-world-action="region" aria-label="Filter map countries by region" onchange="changeMapRegion(this.value)"><option value="">All regions</option>${mapRegions().map(x=>`<option value="${esc(x)}" ${x===mapRegionValue?'selected':''}>${esc(x)}</option>`).join('')}</select><div id="mapCountryCount" class="fine" role="status"></div></div>
  <section class="atlas-map-main" aria-label="World map">
   <div class="map-mode-toolbar"><div class="world-projections" role="group" aria-label="Map projection"><button type="button" id="worldGlobe" data-world-action="globe" onclick="setWorldMode('globe')">3D Globe</button><button type="button" id="worldFlat" data-world-action="flat" onclick="setWorldMode('map')">Flat map</button></div><button type="button" class="world-reset" onclick="clearWorldSelection()">Reset view</button></div>
   <div class="mapbox"><canvas id="map" data-world-action="canvas" width="1100" height="760"></canvas><span class="world-map-stamp" id="worldMapStamp" aria-hidden="true">ATLAS / WORLD</span></div>
   <div class="world-selected" hidden id="worldSelected"><span><small>Selected destination</small><strong id="worldSelectedName"></strong></span><button type="button" class="world-reset" data-world-action="postcard-jump" aria-controls="mapFocusInfo" onclick="jumpToWorldPostcard()">View postcard ↓</button></div><p class="world-map-source fine"><span><i></i> Approximate gateway</span><span>Natural Earth · generalized boundaries</span></p>
  </section>
  <aside class="card map-directory" aria-labelledby="mapDirectoryTitle"><div class="eyebrow">Atlas index</div><h2 id="mapDirectoryTitle">Destinations</h2><p class="fine">Choose a country to highlight its gateway and see its postcard.</p><div class="map-country-list" id="mapCountries"></div></aside>
  <div id="mapFocusInfo" role="region" aria-label="Destination preview"></div><div id="worldEditorial"></div>
 </div></section>`;
 showWorld();
}
function setWorldMode(mode){
 if(mapMode===mode)return;
 mapMode=mode;showWorld();
}
function clearWorldSelection(){mapFocused='';showWorld()}
function jumpToWorldPostcard(){
 const title=$('#worldPostcardTitle');
 if(page!=='World Map'||!title)return;
 revealAtlasAction(title,title.closest('.world-postcard-heading'),0);
 storeNavigation();
}
function returnToWorldMap(){
 const gateway=$('#worldSelected'),action=gateway?.querySelector('[data-world-action="postcard-jump"]');
 if(!mapFocused||!gateway||gateway.hidden||!action)return;
 revealAtlasAction(action,gateway,0);
 storeNavigation();
}
function changeMapRegion(region){mapRegionValue=region;showWorld()}
function mapPool(){
 const q=mapQuery.toLowerCase().trim();
 return DATA.filter(c=>(!mapRegionValue||c.region===mapRegionValue)&&(!q||c.name.toLowerCase().includes(q)));
}
function worldPostcard(c){
 if(!c)return '';
 const cover=atlasPhotosEnabled&&atlasPhoto(c),place=cover&&placeBy(cover.place);
 const months=c.months.map(i=>MONTHS[i-1].slice(0,3)).join(' · ');
 return `<article class="card world-postcard" aria-labelledby="worldPostcardTitle">
 <div class="world-postcard-header">
  <div class="world-postcard-heading"><div class="eyebrow">${esc(c.region)} / Atlas postcard</div><h3 id="worldPostcardTitle" data-world-action="postcard-title" tabindex="-1">${esc(c.name)}</h3><span class="world-postcard-gateway">${atlasIcon('map')} Approximate gateway on the map</span></div>
  <div class="world-postcard-nav"><button type="button" aria-controls="worldSelected" onclick="returnToWorldMap()">Back to map ↑</button><button type="button" aria-controls="mapCountries" onclick="revealWorldDirectorySelection()">Find in directory ↑</button></div>
 </div>
 <figure class="world-postcard-photo">
 <div class="world-postcard-media"><div aria-hidden="true">${profileArt(c,null,false)}${photoImage(cover,'',false,false,true)}</div>${cover?`<button class="compare-photo-button" type="button" aria-label="View photograph: ${esc(cover.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(cover)},this)">${atlasActionIcon('expand')}</button>`:''}</div>
 <figcaption>${cover?`<span class="eyebrow">From the photo archive</span><strong>${esc(cover.title)}</strong>${photoCredit(cover)}`:'<span class="fine">Atlas illustration, not a photograph.</span>'}</figcaption>
 </figure>
 <div class="world-postcard-copy"><p>${esc(c.description)}</p><dl class="world-postcard-facts"><div><dt>Suggested months</dt><dd>${esc(months)}</dd></div><div><dt>Comfort estimate / person / day</dt><dd><b>${rub(estimate(c,7,2).perPersonPerDay)}</b> <span>Flights excluded</span></dd></div></dl>
 <div class="row"><button type="button" data-world-action="guide" class="rust" onclick="this.focus({preventScroll:true});openCountry('${c.id}',this)">Open country guide</button><button type="button" data-world-action="plan" onclick="this.focus({preventScroll:true});navigateAtlas({page:'Trip Planner',id:'${c.id}'})">Build itinerary ${atlasActionIcon('diagonal')}</button>${place?`<button type="button" data-world-action="place" onclick="this.focus({preventScroll:true});openPlace('${place.id}',this)">Visit ${esc(place.name)}</button>`:''}</div></div></article>`;
}
function showMapDirectory(pool){
 const list=[...pool].sort((a,b)=>a.name.localeCompare(b.name));
 const rail=$('#mapCountries'),scroll=rail.scrollTop,focused=rail.contains(document.activeElement)?document.activeElement?.dataset.mapId:undefined;
 $('#mapCountryCount').textContent=list.length+' '+(list.length===1?'country':'countries');
 rail.innerHTML=list.map(c=>{
  const selected=mapFocused===c.id,cover=selected&&atlasPhoto(c);
  const marker=`<button type="button" class="map-country-row map-focus" data-map-id="${c.id}" onclick="focusMapCountry(this.dataset.mapId,true)" aria-controls="worldSelected mapFocusInfo" aria-pressed="${selected}" aria-label="Focus map on ${esc(c.name)}"><span class="world-row-marker" aria-hidden="true"></span><span><strong>${esc(c.name)}</strong><small>${esc(c.region)} · ${c.places.length} places</small></span>${atlasActionIcon('diagonal')}</button>`;
  if(!selected)return marker;
  const media=photoImage(cover,'',true)||atlasIcon('map');
  return `<div class="world-directory-selection">${marker}<button class="world-directory-postcard" type="button" data-world-action="directory-postcard" aria-controls="mapFocusInfo" aria-label="Open ${esc(c.name)} postcard" onclick="openDirectoryPostcard(this)"><span class="world-directory-photo" aria-hidden="true">${media}</span><span><span class="eyebrow">On the map</span><strong>Open country postcard</strong></span>${atlasActionIcon('diagonal')}</button></div>`;
 }).join('')||'<p class="fine world-empty">No countries match. Try a different name or region.</p>';
 rail.scrollTop=scroll;
 if(focused!==undefined)[...rail.querySelectorAll('[data-map-id]')].find(x=>x.dataset.mapId===focused)?.focus({preventScroll:true});
}
function focusMapCountry(id,fromDirectory=false){
 if(!mapPool().some(c=>c.id===id))return;
 mapFocused=id;showWorld();
 if(fromDirectory)revealWorldDirectorySelection();
}
function revealWorldDirectorySelection(){
 const rail=$('#mapCountries'),group=rail.querySelector('.world-directory-selection');
 const marker=group?.querySelector('[data-map-id]');
 if(!marker)return;
 const bounds=rail.getBoundingClientRect(), item=group.getBoundingClientRect();
 const top=item.top-bounds.top,bottom=item.bottom-bounds.bottom;
 if(top<0||bottom>0)rail.scrollTop+=top<0?top:bottom;
 revealAtlasAction(marker,group);
 storeNavigation();
}
function openDirectoryPostcard(trigger){
 if(trigger.closest('.world-directory-selection'))jumpToWorldPostcard();
}
function showWorld(){
 if(mapCleanup)mapCleanup();
 const pool=mapPool(),focus=pool.find(c=>c.id===mapFocused);
 if(!focus)mapFocused='';
 const globe=mapMode==='globe',camera=worldCamera(pool,focus,globe);
 for(const [id,pressed] of [['worldGlobe',globe],['worldFlat',!globe]])$('#'+id).setAttribute('aria-pressed',String(pressed));
 mountMap($('#map'),globe,pool,false,camera,{world:true,label:globe?'Rotating world globe':'Flat world map',selectedId:mapFocused,onSelect:p=>focusMapCountry(p.id)});
 showMapDirectory(pool);
 $('#worldMapStamp').textContent='ATLAS / '+(mapRegionValue||'WORLD');
 const editorial=$('#worldEditorial'),edition=[pool.map(c=>c.id).join(','),mapRegionValue,Boolean(mapQuery.trim())].join('|');
 if(editorial.dataset.edition!==edition){editorial.dataset.edition=edition;editorial.innerHTML=worldPicks(pool)}
 $('#worldSelected').hidden=!focus;
 $('#worldSelectedName').textContent=focus?.name||'';
 const preview=$('#mapFocusInfo');
 if(preview.dataset.destination!==(focus?.id||'')||!preview.hasChildNodes()){
  preview.dataset.destination=focus?.id||'';
  preview.innerHTML=focus?worldPostcard(focus):`<div class="world-await"><span aria-hidden="true">${atlasIcon('map')}</span><p>Select a country or map pin to see its photograph, budget estimate and guide.</p></div>`;
 }
 if(!restoringHistory)storeNavigation();
}

const opts=(arr,v)=>arr.map(x=>`<option value="${esc(x)}" ${String(x)===String(v)?'selected':''}>${esc(catName(String(x)))}</option>`).join('');const readInt=(id,min,max)=>Math.max(min,Math.min(max,Math.floor(Number($('#'+id).value)||min)));const monthSelect=()=>MONTHS.map((m,i)=>`<option value="${i+1}" ${i+1===month?'selected':''}>${m}</option>`).join('');const tierSelect=()=>opts(['economy','comfort','premium'],'comfort');function discover(){
 discoverSort='match';
 $('#app').innerHTML=`<section class="discover-brief" aria-labelledby="discoverTitle"><div class="discover-brief-intro"><div class="eyebrow">01 / Personal discovery</div><h1 id="discoverTitle">Find your next journey</h1><p>Set the timing, choose what you love, and see which countries fit your budget.</p><span class="discover-brief-seal">${atlasIcon('map')} ATLAS / 40 COUNTRIES</span></div>
 <form class="card pad discover-brief-form" novalidate onsubmit="event.preventDefault();findTrips(true)"><div class="eyebrow">The trip brief</div><div class="fields"><label>Travel month<select id="month">${monthSelect()}</select></label>${budgetNumber('days','Days',7,1,60,true)}${budgetNumber('people','Travellers',2,1,20,true)}${budgetNumber('limit','Total domestic budget (₽)',120000,0,1e8,true)}<label>Travel style<select id="tier">${tierSelect()}</select></label></div>
 <fieldset class="discover-interests"><legend>Your interests</legend><div class="chips">${allCats.map(x=>`<label><input type="checkbox" name="interest" value="${x}"><span>${atlasIcon(x)}${catName(x)}</span></label>`).join('')}</div></fieldset><p class="fine">Estimates exclude airfare and intercity fares. The budget is a hard group limit. Leave interests unchecked to keep all categories open.</p><div class="toolbar"><button type="submit" id="discoverSubmit" class="rust">${actionLabel('Find destinations')}</button><span id="discoverDraftBrief" role="status"></span></div></form></section><div id="matches" class="section"></div>`;
 for(const field of document.querySelectorAll("#app input,#app select"))field.addEventListener("input",()=>{updateDiscoverDraft();storeNavigation()});
 findTrips();
}
function discoverPlan(id,trigger){
 const q=submittedDiscovery,c=cBy(id),card=trigger.closest('.discover-match');
 if(page!=='Discover'||!q||!c||card?.dataset.countryId!==id)return;
 if(discoverBriefState().errors.length){reviewDiscoverBrief();return;}
 const category=q.interests.length===1?q.interests[0]:'all';
 trigger.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id},{tripSeed:{month:q.m,category,interests:q.interests,trip:{days:q.days,people:q.people,limit:q.limit,tier:q.tier}}});
}
function discoverEvidence(c,x,q){
 const season=c.months.includes(q.m),matched=q.interests.filter(key=>c.places.some(p=>p.category===key)),notes=matched.map(catName).join(' · ');
 const reasons=[
  ['calendar',MONTHS[q.m-1],season?'Suggested travel month':'Outside the suggested months',season?'is-positive':''],
  ['photo-spots',q.interests.length?matched.length+' of '+q.interests.length+' interests in country':'All interests open',notes?notes+' · country catalog, not stops yet':(q.interests.length?'No selected category listed':'No interest filter applied'),matched.length?'is-positive':''],
  ['wallet',tripCapLabel(x.cost.total,q.limit),rub(q.limit)+' group limit','is-positive']
 ];
 return `<ul class="discover-reasons" aria-label="Why this destination matches">${reasons.map(([icon,label,note,style])=>`<li class="${style}">${atlasIcon(icon)}<div><strong>${esc(label)}</strong><small>${esc(note)}</small></div></li>`).join('')}</ul>`;
}
function discoverMatch(x,rank,q){
 const c=cBy(x.id),photo=atlasPhoto(c),lead=rank===0;
 const viewed=photo&&atlasPhotosEnabled;
 const leadTag=discoverSort==='cost'?'Lowest estimate':discoverSort==='season'?'First by season':'Top match';
 const art=profileArt(c,null,false);
 const media=viewed
  ?`<button type="button" class="discover-cover" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(photo)},this)">${art}${photoImage(photo,'',!lead,!lead)}${atlasActionIcon('expand')}</button>`
  :`<div class="discover-cover">${art}</div>`;
 return `<article class="discover-match ${lead?'discover-lead':''}" data-country-id="${esc(c.id)}">
  ${media}<div class="discover-copy"><div class="discover-kicker"><span>${lead?leadTag:String(rank+1).padStart(2,'0')} · ${esc(c.region)}</span><strong>${x.score}% match</strong></div>
   <h3>${esc(c.name)}</h3>${lead?`<p class="discover-copy-intro">${esc(c.description)}</p>`:''}${discoverEvidence(c,x,q)}
   <div class="discover-cost" data-discover-total="${x.cost.total}"><strong>${rub(x.cost.total)}</strong><span>Single-hub group estimate</span></div>
   <div class="discover-actions"><button type="button" class="rust" data-discover-action="plan-${esc(c.id)}" onclick="discoverPlan('${esc(c.id)}',this)">${actionLabel('Plan this trip')}</button><button type="button" class="discover-guide" data-discover-action="guide-${esc(c.id)}" onclick="this.focus({preventScroll:true});openCountry('${esc(c.id)}',this)">${actionLabel('View country')}</button></div>
   ${viewed?photoCredit(photo):''}
  </div></article>`;
}
let discoverThumbObserver=null,submittedDiscovery=null,discoverSort='match';
const discoverSortOptions={match:'Best match',cost:'Lowest cost',season:'Suggested season'};
function discoveryDraft(){
 return {m:+$('#month').value,days:$('#days').valueAsNumber,people:$('#people').valueAsNumber,limit:$('#limit').valueAsNumber,tier:$('#tier').value,interests:checkedDiscoverInterests()};
}
const discoverNumbers=['days','people','limit'];
function discoverBriefState(){
 const errors=validateTripNumberFields(discoverNumbers),draft=errors.length?null:discoveryDraft();
 return {errors,draft,changed:!!errors.length||JSON.stringify(draft)!==JSON.stringify(submittedDiscovery)};
}
function updateDiscoverDraft(){
 const status=$('#discoverDraftBrief'), gate=$('#discoverDraftGate');
 if(!status)return;
 const {errors,changed}=discoverBriefState();
 const label=errors.length?'Check '+errors.map(e=>e.label).join(', ')+'.':changed?'Changes not applied. Select Find destinations to refresh.':'';
 if(status.textContent!==label)status.textContent=label;
 if(gate){
  gate.hidden=!changed;
  $('#discoverDraftTitle').textContent=errors.length?'Fix the brief before planning':'Your edits aren’t applied yet';
  $('#discoverDraftResults').textContent=errors.length?'Showing results for the last submitted trip brief. You can still browse the guides and photos.':'Showing results for the last submitted trip brief. Plan last search uses those settings, not your edits.';
 }
 for(const button of $('#matches').querySelectorAll('[data-discover-action^="plan-"]')){
  const text=errors.length?'Review trip brief':changed?'Plan last search':'Plan this trip';
  if(button.firstElementChild.textContent!==text)button.firstElementChild.textContent=text;
  if(changed)button.setAttribute('aria-describedby','discoverDraftResults');
  else button.removeAttribute('aria-describedby');
 }
}
function reviewDiscoverBrief(){
 const target=discoverBriefState().errors[0]?.field||$('#discoverSubmit');
 revealAtlasAction(target,target?.closest('.budget-number,.toolbar')||target);
 storeNavigation();
}
function changeDiscoverSort(value){
 if(!Object.hasOwn(discoverSortOptions,value)||!submittedDiscovery)return;
 discoverSort=value;
 renderDiscoverMatches(submittedDiscovery);
 revealAtlasAction($('#discoverSort'),$('.discover-results-head'));
 storeNavigation();
}
const discoverFields=['month','days','people','limit','tier'];
const discoverFocusIds=new Set([...discoverFields,'discoverSubmit','discoverSort','discoverResultsTitle','discoverEdit']);
function restoreDiscoverFocus(snapshot){
 const key=snapshot?.focus;
 if(discoverFocusIds.has(key)){
  const target=document.getElementById(key);
  revealAtlasAction(target,target?.closest('.discover-results-head,.budget-number')||target);
 }else if(key){
  const target=[...document.querySelectorAll('#matches [data-discover-action]')].find(el=>el.dataset.discoverAction===key||el.dataset.discoverAction==='guide-'+key);
  revealAtlasAction(target,target?.closest('.discover-actions')||target);
 }
}
const checkedDiscoverInterests=()=>[...document.querySelectorAll('#app input[name=interest]:checked')].map(e=>e.value);
function stopDiscoverThumbs(){discoverThumbObserver?.disconnect();discoverThumbObserver=null}
function discoverHistory(){
 if(page!=='Discover'||!$('#matches'))return null;
 const element=document.activeElement;
 const focus=discoverFocusIds.has(element?.id)?element.id:element?.closest('#matches [data-discover-action]')?.dataset.discoverAction;
 return {draft:Object.fromEntries(discoverFields.map(id=>[id,$('#'+id).value])),interests:checkedDiscoverInterests(),submitted:submittedDiscovery,sort:discoverSort,focus};
}
function restoreDiscoverHistory(snapshot){
 if(!snapshot)return;
 for(const id of discoverFields){
  const field=$('#'+id),value=snapshot.draft?.[id];
  if(typeof value==='string'&&(field.tagName!=='SELECT'||[...field.options].some(o=>o.value===value)))field.value=value;
 }
 if(Array.isArray(snapshot.interests)){
  document.querySelectorAll('#app input[name=interest]').forEach(field=>{field.checked=snapshot.interests.includes(field.value)});
 }
 discoverSort=Object.hasOwn(discoverSortOptions,snapshot.sort)?snapshot.sort:'match';
 const p=snapshot.submitted;
 const bounded=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
 if(p&&bounded(p.m,1,12)&&bounded(p.days,1,60)&&bounded(p.people,1,20)&&bounded(p.limit,0,1e8)&&
    ['economy','comfort','premium'].includes(p.tier)&&Array.isArray(p.interests)){
  submittedDiscovery={m:p.m,days:p.days,people:p.people,limit:p.limit,tier:p.tier,interests:p.interests.filter(x=>allCats.includes(x))};
  renderDiscoverMatches(submittedDiscovery);
 }
}
function findTrips(revealResults=false){
 const {draft}=discoverBriefState();
 if(!draft){updateDiscoverDraft();reviewDiscoverBrief();return;}
 submittedDiscovery=draft;
 renderDiscoverMatches(submittedDiscovery);
 if(revealResults)revealAtlasAction($('#discoverResultsTitle'),$('.discover-results-head'),0);
 if(!restoringHistory)storeNavigation();
}
function editDiscoverBrief(){
 const field=$('#limit');
 revealAtlasAction(field,field?.closest('.budget-number'));
 storeNavigation();
}
function renderDiscoverMatches(q){
 const {m,days,people,limit,tier,interests}=q;
 const ds=DATA.map(c=>({...c,budgetTiers:{[tier]:tierRates(c,tier)},seasons:MONTHS.map((_,i)=>({suitability:c.months.includes(i+1)?9:5})),categories:[...new Set(c.places.map(p=>p.category))]}));
 const {matches,excluded,unknown}=recommendDestinations(ds,{month:m,days,people,budget:limit,tier,interests});
 if(discoverSort==='cost')matches.sort((a,b)=>a.cost.total-b.cost.total||b.score-a.score);
 if(discoverSort==='season')matches.sort((a,b)=>b.seasonalSuitability-a.seasonalSuitability||b.score-a.score||a.cost.total-b.cost.total);
 stopDiscoverThumbs();
 const results=$('#matches');
 const closest=excluded.reduce((best,row)=>!best||row.cost.total<best.cost.total?row:best,null);
 const details=matches.length?`${discoverMatch(matches[0],0,q)}${matches.length>1?`<div class="discover-grid">${matches.slice(1).map((x,i)=>discoverMatch(x,i+1,q)).join('')}</div>`:''}`
  :`<div class="card pad discover-empty"><div class="eyebrow">The budget stays firm</div><h3>No matches under this limit</h3><p>${closest?`The lowest estimate is ${rub(closest.cost.total)} for ${esc(cBy(closest.id).name)}, ${rub(closest.cost.total-limit)} above your group cap.`:'There are no comparable estimates for this search.'}</p><p class="fine">Try fewer days, a different travel style or a higher budget.</p></div>`;
 const order=matches.length>1?`<label class="discover-sort-label">Sort results<select id="discoverSort" onchange="changeDiscoverSort(this.value)">${Object.entries(discoverSortOptions).map(([key,label])=>`<option value="${key}" ${key===discoverSort?'selected':''}>${label}</option>`).join('')}</select></label>`:'';
 const rejected=[excluded.length?excluded.length+' over budget':'',unknown.length?unknown.length+' with insufficient data':''].filter(Boolean).join(' · ');
 results.innerHTML=`<section class="discover-results-head" aria-labelledby="discoverResultsTitle"><div class="discover-results-meta"><div><div class="eyebrow">Applied brief / ${esc(MONTHS[m-1])} · ${days} ${days===1?'day':'days'} · ${people} ${people===1?'traveller':'travellers'}</div><h2 id="discoverResultsTitle" tabindex="-1">${matches.length} ${matches.length===1?'match':'matches'}</h2></div><div class="discover-result-cap"><span>Group limit · ${esc(catName(tier))}</span><strong>${rub(limit)}</strong></div></div><div class="discover-result-tools"><button type="button" id="discoverEdit" onclick="editDiscoverBrief()">${actionLabel('Edit trip brief','left')}</button>${order}</div><p class="fine">Estimates exclude airfare and intercity fares.${rejected?' '+esc(rejected)+'.':''}</p><details class="discover-result-method"><summary>About the match score</summary><p class="fine">This planning score is not a probability. It weighs broad seasonal suitability (55%) and interest coverage (45%).</p></details></section><section id="discoverDraftGate" class="discover-draft-gate" aria-labelledby="discoverDraftTitle" hidden><div><div class="eyebrow">Search results / Last applied</div><h3 id="discoverDraftTitle">Update your search before planning</h3><p id="discoverDraftResults">Showing results for the last submitted trip brief. You can still browse the guides and photos.</p></div><button type="button" onclick="reviewDiscoverBrief()">${actionLabel('Review trip brief')}</button></section>${details}`;
 updateDiscoverDraft();
 discoverThumbObserver=observeDeferredPhotos(results);
}
function budgetNumber(id,label,value,min,max,required=false,{hint='',placeholder='',extra=''}={}){
 return `<div class="budget-number${id==='budgetCap'?' budget-limit-field':''}${extra?' '+extra:''}"><label for="${id}">${label}</label><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${value}" ${required?'required':''} ${hint?'data-number-hint="'+hint+'" aria-describedby="'+hint+'"':''} ${placeholder?'placeholder="'+placeholder+'"':''}><small class="budget-field-error" id="${id}-error" hidden></small></div>`;
}
function costForm(country){return `<div class="fields">${country?`<input type="hidden" id="country" value="${esc(country.id)}">`:`<label>Country<select id="country" onchange="selected=this.value;loadRates()">${selectCountry()}</select></label>`}${budgetNumber('days','Days',7,1,60,true)}${budgetNumber('people','Travellers',2,1,20,true)}<label>Travel style<select id="tier" onchange="loadRates()">${tierSelect()}</select></label>${budgetNumber('room','People per room',2,1,10,true)}${budgetNumber('reserve','Reserve (%)',10,0,100)}</div>`}
const costPalette=['#d9b786','#a2c6af','#8fb8c8','#d68f73','#c2b9d1','#e6e2d0'];
let budgetScope='',budgetSelected=-1,lastBudget=null,budgetDraft=null;
const budgetScopedDrafts=new Map();
let budgetEntryRestore=null;
const budgetIncompleteFields=new Set();
const budgetFields=['days','people','room','reserve','lodging','food','localTransport','activities','other','budgetCap'];
const budgetDraftKey='atlas.budgetDraft.v1';
const scopedBudgetKey=id=>budgetDraftKey+'.country.'+id;
function budgetHistory(){
 if(page!=='Budget'||!$('#budgetQuick'))return null;
 const draft=lastBudget?null:{scope:budgetScope,country:$('#country').value,tier:$('#tier').value,
  values:Object.fromEntries(budgetFields.map(id=>[id,$('#'+id).value])),
  incomplete:budgetFields.filter(id=>$('#'+id).validity.badInput||budgetIncompleteFields.has(id))};
 const node=document.activeElement,focusPart=node?.matches('#cost [data-budget-part]')?Number(node.dataset.budgetPart):null;
 return {part:budgetSelected,focus:node?.id,focusPart,draft};
}
function restoreBudgetEntry(){
 const saved=budgetEntryRestore;
 budgetEntryRestore=null;
 budgetIncompleteFields.clear();
 if(!saved||saved.scope!==budgetScope||!cBy(saved.country)||(budgetScope&&saved.country!==budgetScope)||
    !['economy','comfort','premium'].includes(saved.tier)||!budgetFields.every(id=>typeof saved.values?.[id]==='string'))return false;
 $('#country').value=saved.country;
 $('#tier').value=saved.tier;
 selected=saved.country;
 for(const id of budgetFields){
  const field=$('#'+id);
  field.value=saved.values[id];
  // Browser number fields cannot restore a partial number (such as a bare minus).
  // Keep the unresolved field paused instead of silently treating it as blank/zero.
  if((Array.isArray(saved.incomplete)&&saved.incomplete.includes(id))||(field.value===''&&saved.values[id]!==''))budgetIncompleteFields.add(id);
 }
 return true;
}
function reviewBudgetFields(){
 const first=validateTripNumberFields(budgetFields,budgetIncompleteFields)[0]?.field;
 if(!first)return;
 first.focus({preventScroll:true});
 first.scrollIntoView({block:'center',behavior:'instant'});
 storeNavigation();
}
function jumpBudgetBreakdown(){
 const title=$('#budgetBreakdownTitle');
 revealAtlasAction(title,title?.closest('.budget-breakdown-head'),0);
 storeNavigation();
}
function jumpBudgetInputs(){
 const title=$('#budgetTripTitle');
 revealAtlasAction(title,title?.parentElement,0);
 storeNavigation();
}
function planFromBudget(trigger){
 if(page!=='Budget'||!lastBudget)return;
 const {r,c,cap}=lastBudget,tier=$('#tier').value;
 const standard=tierRates(c,tier);
 const custom=Object.keys(standard).some(key=>readInt(key,0,1e8)!==standard[key]);
 trigger?.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id:c.id},{budgetSeed:{days:r.days,people:r.people,room:readInt('room',1,10),reserve:readInt('reserve',0,100),limit:cap,tier,custom}});
}
try{budgetDraft=JSON.parse(localStorage.getItem(budgetDraftKey)||'null')}catch{}
function restoreBudgetDraft(){
 let d=budgetDraft;
 if(budgetScope){
  if(!budgetScopedDrafts.has(budgetScope)){
   try{budgetScopedDrafts.set(budgetScope,JSON.parse(localStorage.getItem(scopedBudgetKey(budgetScope))||'null'))}catch{}
  }
  d=budgetScopedDrafts.get(budgetScope)||(budgetDraft?.country===budgetScope?budgetDraft:null);
  if(d?.country!==budgetScope)return false;
 }
 if(!d||!cBy(d.country)||!['economy','comfort','premium'].includes(d.tier)||!d.values||typeof d.values!=='object')return false;
 $('#country').value=d.country;$('#tier').value=d.tier;
 for(const id of budgetFields){
  const field=$('#'+id),raw=d.values[id];
  if(typeof raw==='string'&&(raw===''||/^\d+$/.test(raw)&&Number(raw)>=Number(field.min)&&Number(raw)<=Number(field.max)))field.value=raw;
 }
 return true;
}
function saveBudgetDraft(){
 const draft={country:$('#country').value,tier:$('#tier').value,values:Object.fromEntries(budgetFields.map(id=>{
  const field=$('#'+id);
  return [id,field.value===''?'':String(readInt(id,Number(field.min),Number(field.max)))];
 }))};
 if(budgetScope)budgetScopedDrafts.set(budgetScope,draft);else budgetDraft=draft;
 try{localStorage.setItem(budgetScope?scopedBudgetKey(budgetScope):budgetDraftKey,JSON.stringify(draft))}catch{}
}
function budgetDestination(c){
 const photo=atlasPhotosEnabled&&atlasPhoto(c);
 return `<section aria-labelledby="budgetDestinationTitle" class="budget-destination${photo?' has-photo':''}">
 <div class="budget-destination-copy"><div class="eyebrow">Destination calculator · ${esc(c.region)}</div>
 <h1 id="budgetDestinationTitle">Budget for ${esc(c.name)}</h1><p>Local expenses in ₽. Flights are excluded.</p>
 <button type="button" id="budgetGeneralAction" onclick="this.focus({preventScroll:true});go('Budget')">Open general calculator</button>
 <small>Changes here don’t affect your general budget draft.</small></div>
 ${photo?`<figure>${photoImage(photo,'',true,false,true)}<figcaption>${photoCredit(photo)}</figcaption></figure>`:''}</section>`;
}
function budget(){
 const country=cBy(budgetScope);
 budgetSelected=-1;
 $('#app').innerHTML=(country?budgetDestination(country):heading('Budget calculator','Know what to budget','All amounts in Russian rubles. International flights and travel outside the destination are excluded.'))+
 '<div id="budgetQuick" class="budget-quick" aria-label="Budget preview"><div><span class="eyebrow">Group estimate · no airfare</span><strong></strong><span id="budgetQuickState"></span></div><button type="button" id="budgetBreakdownAction" onclick="jumpBudgetBreakdown()">'+actionLabel('See expense breakdown')+'</button><button type="button" id="budgetReviewAction" hidden onclick="reviewBudgetFields()">'+actionLabel('Review marked fields')+'</button></div>'+
 '<div class="budget-workspace"><div class="card pad budget-inputs"><section aria-labelledby="budgetTripTitle" class="budget-trip-inputs"><div class="eyebrow">01 / Your trip</div><h2 id="budgetTripTitle" tabindex="-1">Set your budget</h2>'+costForm(country)+budgetNumber('budgetCap','Maximum group budget (₽) · 0 or blank = no limit',0,0,100000000)+'</section><section aria-labelledby="budgetRatesTitle" class="budget-trip-inputs"><div class="eyebrow">02 / Domestic expenses</div><h3 id="budgetRatesTitle">Editable rates</h3><p class="fine">Replace estimates with actual quotes. A blank or zero expense adds nothing to the total.</p><div class="fields">'+[['lodging','Room / night'],['food','Food / person / day'],['localTransport','Local transport / person / day'],['activities','Activities / person / day'],['other','Other / person / day']].map(([k,l])=>budgetNumber(k,l,0,0,100000000)).join('')+'</div></section><p id="budgetValidationStatus" class="budget-validation-status" role="status"></p><div class="toolbar">'+btn('Calculate budget','calc(true)','rust')+'</div></div><div id="cost" class="result"></div></div>';
 if(restoreBudgetEntry()||restoreBudgetDraft())calc();else loadRates();
 for(const id of budgetFields)$('#'+id).addEventListener('input',()=>{budgetIncompleteFields.delete(id);calc();});
}
function loadRates(){if(!$('#lodging'))return;let r=tierRates(cBy($('#country').value),$('#tier').value);Object.keys(r).forEach(k=>{$('#'+k).value=r[k];budgetIncompleteFields.delete(k);});calc()}
function budgetParts(r){return [...Object.entries(r.breakdown).map(([k,v])=>({name:k.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase()),value:v})),{name:'Reserve',value:r.reserve}]}
function donutGradient(parts,total){if(!total)return '#ffffff20';let pos=0;return 'conic-gradient('+parts.map((p,i)=>{const start=pos;pos+=100*p.value/total;return costPalette[i]+' '+start+'% '+pos+'%'}).join(',')+')'}
function budgetPartControl(i){return $('#cost [data-budget-part="'+i+'"]')}
function selectBudgetPart(i){
 if(!lastBudget||!budgetPartControl(i))return;
 budgetSelected=budgetSelected===i?-1:i;
 syncBudgetPart();
 revealAtlasAction(budgetPartControl(i));
 storeNavigation();
}
function budgetPartShare(amount,total){return total?Math.round(amount/total*100):0}
function syncBudgetPart(){
 if(!lastBudget)return;
 const {r}=lastBudget,part=budgetParts(r)[budgetSelected];
 const share=part?.name||'Total budget',percent=budgetPartShare(part?.value??r.total,r.total);
 for(const button of document.querySelectorAll('#cost [data-budget-part]')){
  const active=+button.dataset.budgetPart===budgetSelected;
  button.classList.toggle('is-active',active);
  button.setAttribute('aria-pressed',String(active));
 }
 $('#cost .budget-donut').setAttribute('aria-label',share+': '+percent+'% of estimated group total');
 $('#cost .budget-donut-center b').textContent=percent+'%';
 $('#cost .budget-donut-center span').textContent=share;
 $('#budgetShareStatus').textContent=r.total?(part?share+': '+percent+'% of the group total.':'Showing the full group total.'):'No expenses entered.';
}
function validateTripNumberFields(ids,incomplete){
 const errors=[];
 for(const id of ids){
  const field=$('#'+id),note=$('#'+id+'-error'),n=field.valueAsNumber,min=Number(field.min),max=Number(field.max);
  const optionalBlank=!field.required&&field.value===''&&!field.validity.badInput;
  const invalid=incomplete?.has(id)||!optionalBlank&&(!Number.isInteger(n)||n<min||n>max);
  note.hidden=!invalid;
  if(invalid){
   const label=field.labels[0].textContent.split(' · ')[0];
   note.textContent=(incomplete?.has(id)?'Re-enter ':'Enter ')+label.toLowerCase()+' as a whole number from '+min.toLocaleString('en-GB')+' to '+max.toLocaleString('en-GB')+'.';
   field.setAttribute('aria-invalid','true');
   field.setAttribute('aria-describedby',[field.dataset.numberHint,note.id].filter(Boolean).join(' '));
   errors.push({field,label});
  }else{
   field.removeAttribute('aria-invalid');
   if(field.dataset.numberHint)field.setAttribute('aria-describedby',field.dataset.numberHint);
   else field.removeAttribute('aria-describedby');
  }
 }
 return errors;
}
// Native number fields expose incomplete keystrokes as badInput and an empty value.
function noteNumberEdit(pending,field){
 if(field.validity.badInput)pending.add(field.id);
 else pending.delete(field.id);
}
function pendingNumbers(fields,pending){
 return fields.filter(id=>$('#'+id).validity.badInput||pending.has(id));
}
function restorePendingNumber(pending,field,value,incomplete){
 if((Array.isArray(incomplete)&&incomplete.includes(field.id))||
    (typeof value==='string'&&value!==''&&field.value===''))pending.add(field.id);
}
function budgetCapRecovery(id,description,action,attrs=''){
 return `<div id="${id}" class="budget-cap-recovery" hidden><div><strong>Choose what to do with the cap</strong><small>${description}</small></div><button type="button" ${attrs} onclick="${action}">Use no group cap</button></div>`;
}
function calc(focusError=false){
 const errors=validateTripNumberFields(budgetFields,budgetIncompleteFields),status=$('#budgetValidationStatus'),quick=$('#budgetQuick');
 const message=errors.length?'Check '+errors.length+' '+(errors.length===1?'field: ':'fields: ')+errors.map(e=>e.label).join(', ')+'.':'';
 if(status.textContent!==message)status.textContent=message;
 quick.classList.toggle('budget-quick-paused',errors.length>0);
 $('#budgetBreakdownAction').hidden=errors.length>0;
 $('#budgetReviewAction').hidden=!errors.length;
 if(errors.length){
  lastBudget=null;
  quick.querySelector('strong').textContent='Estimate paused';
  $('#budgetQuickState').textContent='Your edits stay here while you correct the marked fields.';
  $('#cost').innerHTML='<div class="budget-paused"><div class="eyebrow">Budget draft · no airfare</div><h3>Estimate paused</h3><p>Correct the marked fields to calculate the total, export it or build an itinerary. Incomplete edits don’t replace a valid budget saved on this device.</p></div>';
  if(focusError===true)reviewBudgetFields();
  else if(!restoringHistory)storeNavigation();
  return;
 }
 const value=id=>$('#'+id).valueAsNumber||0;
 const rates=Object.fromEntries(['lodging','food','localTransport','activities','other'].map(k=>[k,value(k)]));
 const r=calculateBudget({days:value('days'),people:value('people'),peoplePerRoom:value('room'),reservePercent:value('reserve'),rates});
 lastBudget={r,c:cBy($('#country').value),cap:value('budgetCap')};
 saveBudgetDraft();renderBudgetResult();
}
function budgetCapPanel(total,cap){
 if(!cap)return '';
 const difference=cap-total,state=difference<0?'over':difference===0?'exact':'under';
 const message=state==='over'?'Over budget by':state==='exact'?'At your limit':'Remaining budget';
 const percent=Math.min(100,total/cap*100);
 return `<section class="budget-cap" data-budget-state="${state}" aria-label="Group budget limit">
  <div class="budget-cap-head"><span class="budget-cap-kicker">Budget limit</span><span class="budget-cap-state">${state==='over'?'Over limit':state==='exact'?'At limit':'Within limit'}</span></div>
  <div class="budget-cap-status"><span>${message}</span><strong>${rub(Math.abs(difference))}</strong></div>
  <div class="budget-cap-meter" role="meter" aria-label="Estimated spending against group limit" aria-valuemin="0" aria-valuemax="${cap}" aria-valuenow="${Math.min(cap,total)}" aria-valuetext="${rub(total)} estimated of ${rub(cap)} limit"><i style="width:${percent}%"></i></div>
  <div class="budget-cap-scale"><span>${rub(total)} estimated</span><span>${rub(cap)} limit</span></div>
 </section>`;
}
function renderBudgetResult(){
 if(!lastBudget)return;
 const {r,c,cap}=lastBudget,parts=budgetParts(r);
 $('#budgetQuick strong').textContent=rub(r.total);
 $('#budgetQuickState').textContent=cap?(r.total>cap?'Over limit by '+rub(r.total-cap):r.total===cap?'At your limit':rub(cap-r.total)+' remaining'):'No limit set';
 $('#cost').innerHTML=`<div class="budget-total-label">Estimated group total · ${esc(c.name)}</div><strong>${rub(r.total)}</strong><p>${r.days} days · ${r.people} travellers · ${r.rooms} room(s) · ${r.nights} nights</p>
  <div class="budget-summary-grid"><div><small>Per person</small><b>${rub(r.perPerson)}</b></div><div><small>Per person / day</small><b>${rub(r.perPersonPerDay)}</b></div></div>
  ${budgetCapPanel(r.total,cap)}
  <div class="budget-breakdown-head"><div><div class="eyebrow">02 / Domestic costs</div><h3 class="budget-breakdown-title" id="budgetBreakdownTitle" tabindex="-1">Expense breakdown</h3></div><button type="button" onclick="jumpBudgetInputs()">${actionLabel('Back to budget inputs','left')}</button></div>
  <p class="fine budget-breakdown-note">${r.total?'Select a category to see its share. Percentages are rounded.':'No expenses entered. Add a rate to see the breakdown.'}</p>
  <div class="budget-donut-wrap"><div class="budget-donut" role="img" style="background:${donutGradient(parts,r.total)}"><div class="budget-donut-center"><b></b><span></span></div></div>
  <div class="budget-legend">${parts.map((p,i)=>`<button type="button" data-budget-part="${i}" aria-pressed="false" onclick="selectBudgetPart(${i})"><i aria-hidden="true" style="--series:${costPalette[i]}"></i><span>${esc(p.name)}</span><span class="budget-part-value"><b>${rub(p.value)}</b><small>${budgetPartShare(p.value,r.total)}% of total</small></span></button>`).join('')}</div></div><p class="atlas-visually-hidden" id="budgetShareStatus" role="status" aria-atomic="true"></p>
  <div class="budget-actions">${btn('Export budget','exportBudget()')}<button type="button" id="budgetPlanAction" onclick="planFromBudget(this)">${actionLabel('Build itinerary')}</button></div><p class="fine">The planner carries over your trip and group cap, but uses its own estimated rates.</p>`;
 syncBudgetPart();
}
function exportBudget(){if(!lastBudget)return;let {c,r,cap}=lastBudget;const lines=['ATLAS TRAVEL | '+c.name,r.days+' days · '+r.people+' travellers','Domestic costs only · estimates',...budgetParts(r).map(x=>x.name+': '+rub(x.value)),'Total: '+rub(r.total),'Per person: '+rub(r.perPerson),...(cap?['Group limit: '+rub(cap)]:[])];const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));let a=document.createElement('a');a.href=url;a.download='ATLAS-TRAVEL-budget.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}

let latestPlanText='',latestPlanStops=[],latestPlanTotal=null;
let planJournalDay=1,planInterests=[],planMustVisit=[],plannerBudgetOrigin=null;
function validPlanInterests(items){return Array.isArray(items)?allCats.filter(x=>items.includes(x)):[]}
const plannerNumberFields=['days','people','limit','room','reserve','transfer'];
const plannerIncompleteFields=new Set();
function plannerNumberErrors(){
 return validateTripNumberFields(plannerNumberFields,plannerIncompleteFields);
}
function plannerNumberEdited(field){
 noteNumberEdit(plannerIncompleteFields,field);
 makePlan();
}
function choosePlannerDuration(days){
 $('#days').value=String(days);
 plannerNumberEdited($('#days'));
}

const plannerFields=['days','people','tier','room','reserve','limit','hub','routeMode','maxHubs','focus','transfer','planMonth','planAnchor'];
function plannerHistory(){
 if(page!=='Trip Planner'||!$('#hub'))return null;
 return {country:$('#country').value,journalDay:planJournalDay,budgetOrigin:plannerBudgetOrigin,interests:planInterests,mustVisit:planMustVisit,focusStop:document.activeElement?.dataset?.planStop,focusPreparation:document.activeElement?.id==='plannerPrep',focusSavedTrips:document.activeElement?.id==='savedTripCollection',focusInput:plannerNumberFields.includes(document.activeElement?.id)?document.activeElement.id:null,incomplete:pendingNumbers(plannerNumberFields,plannerIncompleteFields),fields:Object.fromEntries(plannerFields.map(id=>[id,$('#'+id).value]))};
}
function restorePlannerHistory(snapshot){
 if(snapshot?.country!==$('#country')?.value||!snapshot?.fields)return;
 plannerIncompleteFields.clear();
 planJournalDay=Number.isInteger(snapshot.journalDay)?snapshot.journalDay:1;
 plannerBudgetOrigin=typeof snapshot.budgetOrigin==='boolean'?snapshot.budgetOrigin:null;
 refreshPlannerBudgetSource();
 planInterests=validPlanInterests(snapshot.interests);
 planMustVisit=AtlasItinerary.shortlistIds(cBy(snapshot.country),snapshot.mustVisit);
 for(const id of plannerFields){
  const field=$('#'+id), value=snapshot.fields[id];
  if(typeof value==='string'&&(field.type!=='select-one'||[...field.options].some(o=>o.value===value)))field.value=value;
  // A native number input cannot replay a partial token such as a bare minus.
  // Keep the unresolved field paused instead of silently turning it into an optional zero.
  if(plannerNumberFields.includes(id))restorePendingNumber(plannerIncompleteFields,field,value,snapshot.incomplete);
 }
 makePlan();
}
function refreshPlannerBudgetSource(){
 const note=$('#plannerBudgetSource');
 if(!note)return;
 note.hidden=plannerBudgetOrigin===null;
 note.textContent=plannerBudgetOrigin===true?'Trip settings and budget limit carried over. Your custom expense rates were not copied; this itinerary uses the planner’s estimates.':plannerBudgetOrigin===false?'Trip settings and budget limit carried over from the calculator. This itinerary uses estimated domestic costs.':'';
}
function applyBudgetPlan(seed){
 plannerBudgetOrigin=seed.custom===true;
 for(const id of ['days','people','room','reserve','limit']){
  const field=$('#'+id),value=seed[id];
  if(Number.isInteger(value)&&value>=Number(field.min)&&value<=Number(field.max))field.value=String(value);
 }
 if(['economy','comfort','premium'].includes(seed.tier))$('#tier').value=seed.tier;
 refreshPlannerBudgetSource();makePlan();
}
const planStateKey='atlas.savedPlan.';
let readyPlanChoices=[];
const savedPlanLimits={days:[1,60,7],people:[1,20,2],room:[1,10,2],reserve:[0,100,10],limit:[0,1e8,0],maxHubs:[2,4,3],transfer:[0,1e8,3000],planMonth:[1,12,1]};
function validSavedItinerary(country,value){
 const c=cBy(country);
 if(!c||value?.country!==c.id||!value.fields||typeof value.fields!=='object'||Array.isArray(value.fields))return null;
 const raw=value.fields,fields={};
 const integer=(n,min,max,fallback)=>n!==''&&n!=null&&['number','string'].includes(typeof n)&&Number.isFinite(+n)?Math.max(min,Math.min(max,Math.floor(+n))):fallback;
 if(raw.days===''||raw.days==null||raw.people===''||raw.people==null||!['number','string'].includes(typeof raw.days)||!['number','string'].includes(typeof raw.people)||!Number.isFinite(+raw.days)||!Number.isFinite(+raw.people))return null;
 for(const [key,limit] of Object.entries(savedPlanLimits))fields[key]=String(integer(raw[key],...limit));
 const hubs=[...new Set(c.places.map(p=>p.city))];
 fields.hub=hubs.includes(raw.hub)?raw.hub:hubs[0]||'';
 fields.tier=['economy','comfort','premium'].includes(raw.tier)?raw.tier:'comfort';
 fields.focus=allCats.includes(raw.focus)?raw.focus:'all';
 fields.routeMode=['single','rail','multi'].includes(raw.routeMode)?raw.routeMode:'single';
 const anchor=placeBy(raw.planAnchor);
 fields.planAnchor=anchor?.countryId===c.id&&anchor.city===fields.hub?anchor.id:'';
 return {country:c.id,journalDay:integer(value.journalDay,1,+fields.days,1),interests:validPlanInterests(value.interests),mustVisit:AtlasItinerary.shortlistIds(c,value.mustVisit),fields,estimate:Number.isFinite(value.estimate)&&value.estimate>=0?value.estimate:null,savedAt:Number.isFinite(value.savedAt)&&value.savedAt>=0&&value.savedAt<=8640000000000000?value.savedAt:null};
}
function readSavedItinerary(country){
 try{return validSavedItinerary(country,JSON.parse(localStorage.getItem(planStateKey+country)||'null'));}catch{return null;}
}
let pendingPlanReplacement=null;
const savedPlanUnavailable='This browser cannot save the itinerary. Try exporting it instead.';
function savedPlanFacts(s){
 const {days,people,hub,tier,planMonth}=s.fields;
 return {timing:MONTHS[+planMonth-1]+' · '+days+(days==='1'?' day':' days'),details:[hub,people+(people==='1'?' traveller':' travellers'),catName(tier)].filter(Boolean).join(' · ')};
}
function savedPlanDialog(){
 return `<dialog id="planReplaceDialog" class="plan-replace-dialog" aria-labelledby="planReplaceTitle" aria-describedby="planReplaceIntro planReplaceNote">
 <div class="eyebrow">Saved itineraries</div><h2 id="planReplaceTitle">Replace saved itinerary?</h2>
 <p id="planReplaceIntro"></p><div id="planReplaceComparison" class="plan-replace-comparison"></div>
 <p id="planReplaceNote" class="fine">Only one itinerary per country is stored on this device. Replacing it removes the previous saved settings.</p>
 <div class="plan-replace-actions"><button type="button" id="planReplaceCancel" autofocus onclick="finishPlanReplacement(false)">Cancel</button><button type="button" class="rust" onclick="finishPlanReplacement(true)">Replace itinerary</button></div>
 </dialog>`;
}
function savePlanSnapshot(snapshot,expectedRaw,message){
 const status=$('#planSaveStatus'),key=planStateKey+snapshot.country;
 try{
  if(localStorage.getItem(key)!==expectedRaw){
   refreshSavedTripAction();
   status.textContent='The saved itinerary changed. Review it before trying again.';
   return;
  }
  localStorage.setItem(key,JSON.stringify(snapshot));
  refreshSavedTripAction();
  status.textContent=message;
 }catch{status.textContent=savedPlanUnavailable;}
}
function savedPlannerFields(fields){
 return {...fields,...Object.fromEntries(Object.entries(savedPlanLimits).map(([id,[min,max]])=>[id,String(readInt(id,min,max))]))};
}
function saveReadyItinerary(){
 const current=plannerHistory(),status=$('#planSaveStatus');
 if(!current||!status||pendingPlanReplacement?.dialog.isConnected||latestPlanTotal===null||plannerNumberErrors().length)return;
 const snapshot=validSavedItinerary(current.country,{...current,fields:savedPlannerFields(current.fields),estimate:latestPlanTotal,savedAt:Date.now()});
 if(!snapshot)return;
 let raw,existing=null;
 try{raw=localStorage.getItem(planStateKey+snapshot.country);}catch{status.textContent=savedPlanUnavailable;return;}
 try{existing=validSavedItinerary(snapshot.country,JSON.parse(raw));}catch{}
 if(!existing){savePlanSnapshot(snapshot,raw,'Itinerary preferences saved on this device.');return;}
 const signature=({savedAt,...preferences})=>JSON.stringify(preferences);
 if(signature(existing)===signature(snapshot)){status.textContent='This itinerary is already saved on this device.';return;}
 const dialog=$('#planReplaceDialog');
 if(typeof dialog?.showModal!=='function'){
  status.textContent='This browser cannot confirm a replacement. Your saved itinerary is unchanged.';
  return;
 }
 $('#planReplaceIntro').textContent='You already have an itinerary for '+cBy(snapshot.country).name+'. Compare the two before replacing it.';
 $('#planReplaceComparison').innerHTML=[[existing,'Currently saved'],[snapshot,'This plan']].map(([plan,label])=>{
  const {timing,details}=savedPlanFacts(plan);
  return `<div class="plan-replace-card"><span>${label}</span><strong>${esc(timing)}</strong><small>${esc(details)}</small>${plan.estimate===null?'':`<small>Group estimate: ${rub(plan.estimate)}</small>`}</div>`;
 }).join('');
 status.textContent='';
 pendingPlanReplacement={dialog,snapshot,raw};
 try{dialog.showModal();$('#planReplaceCancel').focus();}
 catch{pendingPlanReplacement=null;status.textContent='The confirmation could not open. Your saved itinerary is unchanged.';}
}
function finishPlanReplacement(approved){
 const pending=pendingPlanReplacement;
 pendingPlanReplacement=null;
 if(!pending)return;
 if(pending.dialog.open)pending.dialog.close();
 if(!pending.dialog.isConnected||page!=='Trip Planner'||$('#country')?.value!==pending.snapshot.country)return;
 $('#saveItinerary')?.focus({preventScroll:true});
 if(approved&&!plannerNumberErrors().length)savePlanSnapshot(pending.snapshot,pending.raw,'Saved itinerary replaced on this device.');
 else $('#planSaveStatus').textContent='Your saved itinerary is unchanged.';
}
let pendingPlanLoad=null;
function savedLoadDialog(){
 return `<dialog id="planLoadDialog" class="plan-replace-dialog plan-load-dialog" aria-labelledby="planLoadTitle" aria-describedby="planLoadIntro">
 <div class="eyebrow">Saved itineraries / Restore a copy</div><h2 id="planLoadTitle">Load saved itinerary?</h2>
 <p id="planLoadIntro">This will replace the open draft, not the itinerary stored in this browser.</p>
 <div id="planLoadComparison" class="plan-replace-comparison"></div>
 <div class="plan-replace-actions"><button type="button" id="planLoadCancel" autofocus onclick="finishPlanLoad(false)">Keep editing</button><button type="button" class="rust" onclick="finishPlanLoad(true)">Load saved itinerary</button></div>
 </dialog>`;
}
function showSavedItinerary(country){
 const snapshot=country===$('#country')?.value&&readSavedItinerary(country);
 if(snapshot){
  restorePlannerHistory(snapshot);
  $('#planSaveStatus').textContent='Saved itinerary restored.';
 }else if($('#planSaveStatus'))$('#planSaveStatus').textContent='No saved itinerary for this country.';
}
function reportPlanLoad(message){
 const status=$('#planSaveStatus'),button=$('#loadReadyItinerary');
 if(!status||!button)return;
 status.textContent=message;
 // The paused-to-valid transition inserts route options above this newly rendered panel.
 revealAtlasAction(button.disabled?status:button,$('#planSavePanel'));
}
function loadReadyItinerary(){
 if(page!=='Trip Planner'||pendingPlanLoad?.dialog.isConnected)return;
 const country=$('#country').value,saved=readSavedItinerary(country),current=plannerHistory(),dialog=$('#planLoadDialog');
 if(!saved||!current){
  refreshSavedTripAction();
  reportPlanLoad('No saved itinerary for this country.');
  return;
 }
 const invalid=plannerNumberErrors().length>0;
 const normalized=invalid?null:validSavedItinerary(country,{...current,fields:savedPlannerFields(current.fields)});
 const preferences=plan=>JSON.stringify([plan.fields,plan.interests,plan.mustVisit]);
 if(normalized&&preferences(normalized)===preferences(saved)){
  planJournalDay=saved.journalDay;syncJournalIndex();storeNavigation();
  reportPlanLoad('The open brief already matches the saved itinerary.');
  return;
 }
 const card=(label,title,detail,extra='')=>`<div class="plan-replace-card"><span>${label}</span><strong>${esc(title)}</strong><small>${esc(detail)}</small>${extra?'<small>'+esc(extra)+'</small>':''}</div>`;
 const {timing,details}=savedPlanFacts(saved);
 const packageText=saved.estimate===null?'':'Group estimate when saved: '+rub(saved.estimate);
 const openTitle=invalid?'Needs review':MONTHS[+current.fields.planMonth-1]+' · '+current.fields.days+(current.fields.days==='1'?' day':' days');
 const openDetails=invalid?'Invalid inputs are kept if you keep editing.':savedPlanFacts(normalized).details;
 $('#planLoadComparison').innerHTML=card('Open draft',openTitle,openDetails)+card('Saved in '+esc(cBy(country).name),timing,details,packageText);
 pendingPlanLoad={dialog,country,saved};
 try{dialog.showModal();$('#planLoadCancel').focus();}
 catch{pendingPlanLoad=null;reportPlanLoad('Could not open the confirmation. Your draft is unchanged.');}
}
function finishPlanLoad(approved){
 const pending=pendingPlanLoad;
 pendingPlanLoad=null;
 if(!pending)return;
 if(pending.dialog.open)pending.dialog.close();
 if(!pending.dialog.isConnected||page!=='Trip Planner'||$('#country')?.value!==pending.country)return;
 if(!approved){reportPlanLoad('Your open draft is unchanged.');return;}
 const currentSaved=readSavedItinerary(pending.country);
 if(JSON.stringify(currentSaved)!==JSON.stringify(pending.saved)){
  refreshSavedTripAction();
  reportPlanLoad('The saved itinerary changed. Review it before trying again.');
  return;
 }
 restorePlannerHistory(currentSaved);
 reportPlanLoad('Saved itinerary restored. The stored copy is unchanged.');
 storeNavigation();
}
function refreshSavedTripAction(){
 const country=$('#country').value,saved=readSavedItinerary(country),facts=saved?savedPlanFacts(saved):null;
 $('#loadReadyItinerary').disabled=!saved;
 $('#savedTripCollection').hidden=!saved;
 $('#planSavedSummary').textContent=facts?facts.timing+' · '+facts.details:'One itinerary per country, stored in this browser.';
 $('#planSavedEstimate').textContent=saved?.estimate!=null?'Group estimate when saved · '+rub(saved.estimate):'';
 $('#planSavedTitle').textContent=saved?'Saved in '+cBy(country).name:'Keep this route';
}
function planSavePanel(paused=false){
 return `<section class="plan-save-panel" id="planSavePanel" aria-labelledby="planSavedTitle"><div class="plan-save-panel-head"><div class="plan-save-stamp" aria-hidden="true">${atlasIcon('calendar')}</div><div><div class="eyebrow">Your itinerary / In this browser</div><h3 id="planSavedTitle"></h3><p id="planSavedSummary"></p><p id="planSavedEstimate" class="fine"></p></div></div>
 <div class="plan-save-actions"><button type="button" class="rust" id="saveItinerary" ${paused?'disabled':''} onclick="saveReadyItinerary()">Save itinerary</button><button type="button" id="loadReadyItinerary" aria-haspopup="dialog" onclick="loadReadyItinerary()">Load saved</button><button type="button" id="savedTripCollection" hidden onclick="openSavedTripCollection()">View saved trips</button><button type="button" ${paused?'disabled':''} onclick="exportPlan()">Export itinerary</button></div>
 <p id="planSaveStatus" class="fine" role="status" tabindex="-1"></p></section>`;
}
function openSavedTripCollection(){
 $('#savedTripCollection')?.focus({preventScroll:true});
 collectionScope='';
 navigateAtlas({page:'My Collection'});
 const shelf=$('#collectionTripsTitle');
 if(shelf){
  shelf.setAttribute('tabindex','-1');
  revealAtlasAction(shelf,shelf.closest('.collection-shelf-head')||shelf);
  storeNavigation();
 }
}
function tripCapLabel(total,limit){
 return limit===0?'No budget cap':total===limit?'Exactly at your budget':total<limit?'Within your budget by '+rub(limit-total):'Over budget by '+rub(total-limit);
}
function pickReadyItinerary(key){
 const choice=readyPlanChoices.find(x=>x.id===key);
 if(!choice)return;
 $('#routeMode').value=choice.mode;
 $('#tier').value=choice.tier;
 makePlan();
 jumpToPlannerSection('plan');
}
function readyDayBreakdown(count){
 const labels=[['explore','days with stops','day with stops'],['transfer','transfer days','transfer day'],['flexible','flexible days','flexible day']];
 const text=labels.map(([key,many,one])=>count[key]+' '+(count[key]===1?one:many)).join(', ');
 return `<div class="ready-days" role="img" aria-label="${text}"><div class="ready-days-bar" aria-hidden="true">${labels.filter(([k])=>count[k]).map(([k])=>`<i class="ready-days-${k}" style="flex:${count[k]}"></i>`).join('')}</div>
 <div class="ready-days-label">${labels.filter(([k])=>count[k]).map(([k,many,one])=>`<span>${count[k]} ${count[k]===1?one:many}</span>`).join('')}</div></div>`;
}
function readyItineraries(c,choices,month,d,p,limit,tier,mode){
 const season=choices.season;
 const monthName=MONTHS[month-1];
 const note=season===true?'Suggested in the country guide':season===false?'Outside the broad suggested months':'Season not assessed';
 const seasonalDetail=season===false?' For an unfiltered trip, the itinerary prioritises culture, food and city stops.':'';
 const result=limit===0?'Add a budget cap to test these options.':choices.fits?'At least one option fits your estimated group budget.':'No suggested option fits this cap. The cheapest estimate is shown first.';
 const shownPaths=new Set(),shownPhotos=new Set();
 const cards=choices.options.map((o,i)=>{
  const hub=o.plan.route.stops[0],primary=o.plan.route.schedule.flatMap(day=>day.items);
  const path=o.plan.route.stops.map(x=>x.city).join(' → ');
  const samePath=shownPaths.has(path);
  const pictured=atlasPhotosEnabled&&!samePath&&primary.find(place=>atlasPhoto(c,place)&&!shownPhotos.has(place.id));
  const photo=pictured&&atlasPhoto(c,pictured);
  shownPaths.add(path);
  if(photo)shownPhotos.add(photo.place);
  const details=samePath?'Same route, different travel style':o.mode==='rail'?path:primary.slice(0,2).map(p=>p.name).join(' · ')||'Open days to explore';
  const selected=o.tier===tier&&o.mode===mode?' aria-current="true"':'';
  return `<article class="card ready-route" data-choice="${esc(o.id)}" data-fit="${o.fit===null?'uncapped':o.fit?'yes':'no'}"${selected}>
  <div class="ready-route-art" data-photo="${Boolean(photo)}">${profileArt(c,pictured||undefined,false)}${photoImage(photo,'',true)}<span>${i===0?(choices.fits===false?'Lowest estimate':'Suggested option'):o.mode==='single'?'One base':'Rail route'}</span></div>
  <div class="ready-route-info"><div class="ready-route-label"><div class="eyebrow">${catName(o.tier)} · ${o.mode==='rail'?'Connected by rail':'Single hub'}</div>${selected?'<span class="ready-route-current">In your plan</span>':''}</div><h3>${esc(hub.city)}${o.plan.route.stops.length>1?' + '+(o.plan.route.stops.length-1):''}</h3>
  <p>${esc(details)}</p>${readyDayBreakdown(o.dayCounts)}${shortlistRouteSummary(c,o.plan.route)}
  ${o.mode==='rail'?'<p class="fine ready-rail-note">Rail links verified. Fares and schedules are not included as live data.</p>':''}<strong class="ready-route-total">${rub(o.total)}</strong>
  <span class="ready-route-fit">${tripCapLabel(o.total,limit)}</span>
  ${photo?photoCredit(photo):''}
  <button type="button" class="${i===0?'rust':''}" onclick="pickReadyItinerary('${esc(o.id)}')">${selected?'View this itinerary':'Use this itinerary'} ${atlasActionIcon('diagonal')}</button></div></article>`;
 }).join('');
 const summary=`${d} ${d===1?'day':'days'} · ${p} ${p===1?'traveller':'travellers'}${limit?' · '+rub(limit)+' cap':''}`;
 return `<section class="ready-routes" aria-labelledby="readyRoutesTitle"><div class="ready-routes-head"><div><div class="eyebrow">02 / Route options</div><h2 id="readyRoutesTitle">Ready-to-use itineraries</h2><p class="ready-routes-scope">${summary}</p></div><button type="button" class="planner-chapter-link" onclick="jumpToPlannerSection('settings')">${actionLabel('Back to trip brief','left')}</button></div><div class="ready-season"><span>${atlasIcon('calendar')} ${esc(monthName)} · ${note}</span><p>Broad country guidance, not a local forecast.${seasonalDetail}</p></div><p class="fine" id="readyRouteStatus" role="status">${result} Estimates cover spending inside ${esc(c.name)} only. No airfare. Flexible days have no scheduled atlas stops.</p><div class="ready-routes-grid" data-count="${choices.options.length}">${cards}</div></section>`;
}

const journalKind=day=>day.transfer?'transfer':day.items.length?'explore':'flexible';
const journalKindLabel={transfer:'Transfer',explore:'Places to visit',flexible:'Flexible'};
function syncJournalIndex(){
 const rail=$('#atlasJournalIndex .journal-days');
 if(!rail)return null;
 const buttons=[...rail.querySelectorAll('[data-journal-day]')];
 const current=buttons[planJournalDay-1];
 if(!current)return null;
 for(const button of buttons){
  if(button===current)button.setAttribute('aria-current','step');
  else button.removeAttribute('aria-current');
 }
 $('#journalCurrentPosition').textContent='Day '+planJournalDay+' of '+buttons.length;
 $('#journalCurrentDetail').textContent=current.dataset.journalDetail;
 const picker=$('#journalPickDay');
 if(picker)picker.value=String(planJournalDay);
 // Restore only the horizontal strip, not the document’s independently restored scroll.
 const track=rail.getBoundingClientRect(),tab=current.getBoundingClientRect();
 const left=tab.left-track.left-3,right=tab.right-track.right+3;
 if(left<0||right>0)rail.scrollTo({left:rail.scrollLeft+(left<0?left:right),behavior:'instant'});
 return current;
}
function chooseJournalDay(day){
 if(!Number.isInteger(day))return;
 const target=$('#journal-day-title-'+day);
 if(!target)return;
 planJournalDay=day;
 syncJournalIndex();
 target.scrollIntoView({block:'start',behavior:'instant'});
 revealAtlasAction(target);
 storeNavigation();
}
function returnToJournalIndex(day){
 planJournalDay=day;
 const tab=syncJournalIndex();
 if(!tab)return;
 const index=tab.closest('.journal-index');
 index?.scrollIntoView({block:'center',behavior:'instant'});
 revealAtlasAction(tab);
 storeNavigation();
}
function journalIndex(schedule){
 const entries=schedule.map((day,i)=>{
  const n=i+1,kind=journalKind(day);
  const city=day.transfer?day.transfer.from+' to '+day.transfer.to:day.city;
  return {n,kind,detail:journalKindLabel[kind]+' · '+city};
 });
 const tabs=entries.map(({n,kind,detail})=>`<button type="button" class="is-${kind}" data-journal-day="${n}" data-journal-detail="${esc(detail)}" ${n===planJournalDay?'aria-current="step"':''} aria-label="${esc('Day '+n+': '+detail)}" aria-controls="journal-day-${n}" onclick="chooseJournalDay(${n})">${String(n).padStart(2,'0')}</button>`).join('');
 const picker=entries.length>7?`<form class="journal-picker" onsubmit="event.preventDefault();chooseJournalDay(Number(this.elements.day.value))"><label for="journalPickDay">Jump to a day<select name="day" id="journalPickDay">${entries.map(({n,detail})=>`<option value="${n}" ${n===planJournalDay?'selected':''}>${esc('Day '+n+' · '+detail)}</option>`).join('')}</select></label><button type="submit">Go to day</button></form>`:'';
 return `<nav id="atlasJournalIndex" class="journal-index" aria-label="Jump to an itinerary day">
 <div class="journal-index-head"><div class="eyebrow">03 / Travel journal</div><h3>Day by day</h3></div>
 <div class="journal-key"><span class="is-explore">Places</span><span class="is-transfer">Transfer</span><span class="is-flexible">Flexible</span></div>
 <div class="journal-current"><span class="eyebrow">Current day</span><strong id="journalCurrentPosition">${'Day '+planJournalDay+' of '+entries.length}</strong><span id="journalCurrentDetail">${esc(entries[planJournalDay-1]?.detail||'')}</span></div>
 ${picker}<div class="journal-days">${tabs}</div></nav>`;
}
function planDay(c,day,index){
 const n=index+1,label='Day '+n,number=String(n).padStart(2,'0'), titleAttrs='id="journal-day-title-'+n+'" tabindex="-1"';
 const header=`<div class="plan-day-head"><span class="plan-day-number" aria-hidden="true">${number}</span><div class="eyebrow">${label} · ${day.transfer?'Between hubs':day.items.length?'Explore':'At your pace'}</div></div>`;
 let content,media='';
 if(day.transfer){
  content=`<h3 ${titleAttrs}>Transfer day</h3><div class="plan-day-transfer">${atlasIcon('route')}<span>${esc(day.transfer.from)}</span><span aria-hidden="true">→</span><strong>${esc(day.transfer.to)}</strong></div><p class="fine">Approx. ${day.transfer.km.toLocaleString('en-GB')} km straight-line distance. ${day.transfer.ground?'Confirm dates, fares and seats with the operator.':'Ground transport not verified; confirm a connection before relying on this plan.'}</p>
  ${day.transfer.ground?'<p class="plan-operator">'+fieldSource(day.transfer.ground.url,day.transfer.ground.operator)+'</p>':''}`;
 }else{
  const pictured=atlasPhotosEnabled&&day.items.find(p=>atlasPhoto(c,p));
  if(pictured){
   const photo=atlasPhoto(c,pictured);
   media=`<figure class="plan-day-postcard"><button class="plan-day-photo" type="button" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(photo)},this)">${photoImage(photo,'',true)}<span aria-hidden="true">⛶</span></button><figcaption>${photoCredit(photo)}</figcaption></figure>`;
  }
  const places=day.items.map(p=>`<li><button class="plan-day-stop" type="button" data-plan-stop="${esc(p.id)}" onclick="openPlace('${esc(p.id)}',this)"><span class="plan-stop-icon">${atlasIcon(p.category)}</span><span><b>${esc(p.name)}</b><small>${catName(p.category)}${planMustVisit.includes(p.id)?' · Shortlisted':''}</small></span>${atlasActionIcon('diagonal')}</button></li>`).join('');
  content=`<h3 ${titleAttrs}>${esc(day.city)}</h3><div class="journal-day-content ${media?'has-photo':''}">${media}${places?'<ul class="plan-stop-list" aria-label="Places to visit">'+places+'</ul>':'<p class="muted">Flexible day · explore the local area or rest.</p>'}</div>`;
 }
 return `<li class="card pad route-day is-${journalKind(day)}" id="journal-day-${n}" aria-labelledby="journal-day-title-${n}">${header}${content}<div class="journal-day-actions"><button type="button" class="journal-return" onclick="returnToJournalIndex(${n})">Back to days ↑</button></div></li>`;
}
function plannerHero(c){
 const count=new Set(c.places.map(p=>p.city)).size;
 return `<section class="plan-hero card"><div class="plan-hero-copy"><div class="eyebrow">Itinerary studio · ${esc(c.region)}</div><h1>Plan a trip to ${esc(c.name)}</h1><p>Start in one hub or connect several. This itinerary and its budget cover travel within ${esc(c.name)}.</p><div class="row"><span class="plan-hub-count">${count} ${count===1?'hub':'hubs'} in the atlas</span>${btn('← Country guide',`openCountry('${c.id}')`)}</div></div><div class="plan-hero-media"><div aria-hidden="true">${profileArt(c,undefined,true,true)}</div>${atlasPhotosEnabled?photoCredit(atlasPhoto(c)):''}</div></section>`;
}
function jumpToPlannerSection(which){
 const selectors={options:'#readyRoutesTitle',settings:'#plannerInputTitle',budget:'#planBudgetTitle',plan:'#plannerDayPlanTitle'};
 const selector=Object.hasOwn(selectors,which)&&selectors[which],target=selector&&$(selector);
 if(!target)return;
 const context=target.closest('.ready-routes-head,.studio-controls-intro,.planner-budget-head,.planner-day-plan-head');
 target.setAttribute('tabindex','-1');
 revealAtlasAction(target,context||target,0);
 storeNavigation();
}
function studioQuote(c,r,limit,monthIndex,hub,focus){
 const category=planInterests.length?planInterests.length+' selected '+(planInterests.length===1?'interest':'interests'):focus==='all'?'All interests':catName(focus);
 return `<div class="studio-quote-inner">
 <div class="eyebrow">01 / Trip estimate</div>
 <h2 id="studioQuoteTitle">The trip at a glance</h2>
 <div class="studio-quote-path"><div>${atlasIcon('map')}<span>${esc(hub)}<small>Start city</small></span></div><div>${atlasIcon('calendar')}<span>${esc(MONTHS[monthIndex-1])}<small>${r.days} ${r.days===1?'day':'days'} · ${r.people} ${r.people===1?'traveller':'travellers'}</small></span></div></div>
 <p class="studio-quote-interest">${esc(category)} · Domestic travel in ${esc(c.name)}</p>
 <div class="studio-quote-price"><span>Estimated group total</span><strong>${rub(r.total)}</strong><small>${rub(r.perPerson)} per person · no airfare</small></div>
 ${limit?budgetCapPanel(r.total,limit):'<div class="studio-quote-uncapped">No budget cap set</div>'}
 <div class="studio-quote-actions"><button type="button" class="rust" onclick="jumpToPlannerSection('options')">Compare itineraries ${atlasActionIcon('diagonal')}</button><button type="button" onclick="jumpToPlannerSection('plan')">View your day plan ${atlasActionIcon('diagonal')}</button><button type="button" onclick="jumpToPlannerSection('budget')">See budget breakdown ${atlasActionIcon('diagonal')}</button></div>
 </div>`;
}
function planner(){
 pendingPlanReplacement=null;
 plannerIncompleteFields.clear();
 planJournalDay=1;planInterests=[];planMustVisit=[];plannerBudgetOrigin=null;
 $('#app').innerHTML=`<div id="plannerHero">${plannerHero(cBy(selected))}</div>
 <div class="studio-workspace"><section class="card studio-controls ready-route-controls" aria-labelledby="plannerInputTitle">
 <div class="studio-controls-intro"><div class="eyebrow">01 / Trip brief</div><h2 id="plannerInputTitle">Shape your trip</h2><p>Choose your base, timing and budget. The estimate updates as you edit.</p><p id="plannerBudgetSource" class="planner-budget-source" hidden></p></div>
 <fieldset class="studio-input-section"><legend>Where and when</legend><div class="studio-fields studio-fields-destination">
 <label>Country<select id="country">${selectCountry()}</select></label>
 <label>Start city / hub<select id="hub"></select></label>
 <label class="studio-travel-month">Travel month<select id="planMonth">${MONTHS.map((m,i)=>'<option value="'+(i+1)+'" '+(i+1===month?'selected':'')+'>'+esc(m)+'</option>').join('')}</select></label>
 ${budgetNumber('days','Days',7,1,60,true)}${budgetNumber('people','Travellers',2,1,20,true)}
 </div><div class="studio-durations" role="group" aria-label="Quick duration"><span>Quick duration</span>${[3,7,14,30].map(n=>`<button type="button" data-studio-duration="${n}" onclick="choosePlannerDuration(${n})">${n} days</button>`).join('')}</div></fieldset>
 <fieldset class="studio-input-section"><legend>Route and budget</legend><div class="studio-fields">
 <label>Primary focus<select id="focus"><option value="all">All categories</option>${allCats.map(x=>'<option value="'+x+'">'+catName(x)+'</option>').join('')}</select></label>
 <label>Route style<select id="routeMode"><option value="single">Single hub</option><option value="rail">Verified rail links only</option><option value="multi">Multiple cities · custom</option></select></label>
 <label>Travel style<select id="tier">${tierSelect()}</select></label>
 ${budgetNumber('limit','Group budget limit (₽)',150000,0,1e8,false,{hint:'plannerLimitHint'})}
 </div><p class="fine" id="plannerLimitHint">Zero or blank means no budget limit. All prices are domestic estimates.</p></fieldset>
 <fieldset class="studio-input-section studio-interests"><legend>Trip interests</legend><div class="studio-interest-choices">${allCats.map(x=>`<button type="button" data-planner-interest="${x}" aria-pressed="false" onclick="togglePlanInterest('${x}')">${atlasIcon(x)}${catName(x)}</button>`).join('')}</div><p class="fine">The route prioritises these categories where available. A guide may list places outside your planned stops.</p></fieldset>
 <div id="plannerMustVisit"></div>
 <fieldset class="studio-input-section studio-assumptions"><legend>Estimate assumptions</legend><div class="studio-fields">
 ${budgetNumber('room','People per room',2,1,10,true)}${budgetNumber('reserve','Reserve (%)',10,0,100,false,{hint:'plannerOptionalHint'})}
 <label>Maximum hubs<select id="maxHubs"><option>2</option><option selected>3</option><option>4</option></select></label>
 ${budgetNumber('transfer','Ground allowance / person / leg (₽)',3000,0,1e8,false,{hint:'plannerOptionalHint'})}
 </div><p class="fine" id="plannerOptionalHint">Blank reserve and ground allowance count as zero. A transfer allowance is not a fare quote. Travel days are placeholders, not verified journey times.</p></fieldset>
 <p id="plannerValidationStatus" class="budget-validation-status" role="status" aria-atomic="true"></p><input id="planAnchor" type="hidden" value=""></section>
 <aside id="studioQuote" class="studio-quote" aria-labelledby="studioQuoteTitle"></aside></div>
 <div id="readyOptions"></div><div id="plan" class="section"></div>${savedPlanDialog()}${savedLoadDialog()}`;
 $('#planReplaceDialog').addEventListener('cancel',e=>{e.preventDefault();finishPlanReplacement(false)});
 $('#planLoadDialog').addEventListener('cancel',e=>{e.preventDefault();finishPlanLoad(false)});
 $('#country').onchange=()=>{
  selected=$('#country').value;
  const hash=AtlasRouter.encode({page:'Trip Planner',id:selected});
  try{history.replaceState({...history.state,atlasKey:hash},'',hash);activeRouteKey=hash;lastHandledHash=location.hash}catch{}
  $('#plannerHero').innerHTML=plannerHero(cBy(selected));
  document.title=$('#app h1').textContent+' | ATLAS TRAVEL';
  $('#planAnchor').value='';planJournalDay=1;planMustVisit=[];plannerBudgetOrigin=null;refreshPlannerBudgetSource();
  hubs();makePlan();storeNavigation();
 };
 for(const field of plannerFields){
  const control=$('#'+field);
  if(control.type==='number')control.oninput=()=>plannerNumberEdited(control);
  else if(control.type==='select-one')control.onchange=makePlan;
 }
 hubs();makePlan();
}
function hubs(){let c=cBy($('#country').value);$('#hub').innerHTML=[...new Set(c.places.map(p=>p.city))].map(x=>'<option>'+esc(x)+'</option>').join('')}
const planCostColors=['#e6bf8c','#9fc6ae','#80b3bf','#d19379','#e4a866','#b8aed0','#e2e1cf'];
function planExpenseRows(r,allowance){
 const b=r.breakdown;
 return [
  ['Accommodation',b.accommodation],['Food',b.food],['Local transport',b.localTransport],['Activities',b.activities],
  ['Intercity allowance',allowance],['Other expenses',b.other-allowance],['Reserve',r.reserve]
 ];
}
function choosePlanTier(tier){
 if(!['economy','comfort','premium'].includes(tier))return;
 $('#tier').value=tier;
 makePlan();
 revealAtlasAction($('[data-plan-tier="'+tier+'"]'));
 storeNavigation();
}
function itineraryBudget(r,limit,tier,alternatives,transferTotal){
 const rows=planExpenseRows(r,transferTotal);
 return `<aside class="result plan-budget" aria-labelledby="planBudgetTitle"><div class="planner-budget-head"><div class="eyebrow">04 / Domestic budget</div>
 <h3 id="planBudgetTitle">What the trip costs</h3></div><span class="plan-budget-label">Estimated group total</span><strong>${rub(r.total)}</strong>
 <p class="plan-budget-fit">${tripCapLabel(r.total,limit)}</p><p class="plan-budget-meta">${rub(r.perPerson)} per person · ${r.nights} ${r.nights===1?'night':'nights'} · ${r.rooms} ${r.rooms===1?'room':'rooms'}</p>
 <div class="plan-budget-stack" aria-hidden="true">${rows.map(([name,value],i)=>value>0?`<i style="--share:${value};--expense:${planCostColors[i]}"></i>`:'').join('')}</div>
 <dl class="plan-budget-rows" aria-label="Estimated expenses">${rows.map(([name,value],i)=>`<div data-plan-expense="${i}" data-amount="${value}"><dt><i style="--expense:${planCostColors[i]}" aria-hidden="true"></i>${name}</dt><dd>${rub(value)}</dd></div>`).join('')}</dl>
 <p class="plan-budget-meta">Domestic estimates only. No airfare. The intercity allowance is already included, not added twice.</p>
 <h4>Compare travel styles</h4><p class="plan-budget-meta">Change the estimate without changing this route.</p>
 <div class="plan-budget-tiers" role="group" aria-label="Compare travel styles">${alternatives.map(({t,total})=>`<button type="button" data-plan-tier="${esc(t)}" aria-pressed="${tier===t}" onclick="choosePlanTier('${esc(t)}')"><span>${catName(t)}<small>${tier===t?'Current travel style':tripCapLabel(total,limit)}</small></span><b>${rub(total)}</b></button>`).join('')}</div>
 <div class="planner-chapter-actions"><button type="button" class="plan-budget-edit" onclick="jumpToPlannerSection('settings')">Edit trip brief ↑</button><button type="button" class="planner-chapter-link" onclick="jumpToPlannerSection('plan')">${actionLabel('Back to day plan','left')}</button></div></aside>`;
}
const plannerTiers=['economy','comfort','premium'];
function plannerTripInput(c,{hub,days,mode,maxHubs,focus,people,month,anchor,peoplePerRoom,reservePercent,transferAllowance,interests=[],mustVisit=[]}){
 const place=placeBy(anchor);
 return {country:c,groundLinks:ATLAS_RAIL_CORRIDORS[c.id]||[],hub,days,mode,maxHubs,focus,people,month,interests,mustVisit,
  anchor:place?.city===hub&&place?.countryId===c.id?place.id:null,
  peoplePerRoom,reservePercent,transferAllowance,ratesByTier:Object.fromEntries(plannerTiers.map(t=>[t,tierRates(c,t)]))};
}
function itineraryStops(route){return route.schedule.flatMap((day,i)=>day.transfer?[]:day.items.map(item=>({id:item.id,day:i+1})))}
function chooseComparedItinerary(mode){
 if(page!=='Trip Planner'||!['single','rail'].includes(mode)||!document.querySelector(`[data-compare-route-mode="${mode}"]`))return;
 $('#routeMode').value=mode;
 makePlan();
 revealAtlasAction($(`[data-compare-route-choice="${mode}"]`));
 storeNavigation();
}
function shortlistRouteSummary(c,route){
 const rows=AtlasItinerary.shortlistCoverage(c,route,planMustVisit);
 if(!rows.length)return '';
 const remaining=rows.filter(x=>x.status!=='scheduled');
 return `<p class="fine route-mode-shortlist"><b>${rows.length-remaining.length} of ${rows.length} must-visit places scheduled</b>${remaining.length?'<br>Not scheduled: '+esc(remaining.map(x=>placeBy(x.id).name).join(', ')):''}</p>`;
}
function compareItineraryModes(c,cases,monthIndex,days,people,limit,tier,mode){
 const single=cases.find(x=>x.mode==='single'),rail=cases.find(x=>x.mode==='rail');
 if(!single||!rail)return '';
 const columns=[single,rail].map(entry=>{
  const {route,transferTotal}=entry.plan,path=route.stops.map(x=>x.city),railMode=entry.mode==='rail';
  const baseCity=railMode?path.at(-1):path[0];
  const pictured=atlasPhotosEnabled&&route.schedule.filter(day=>day.city===baseCity&&!day.transfer).flatMap(day=>day.items).find(place=>atlasPhoto(c,place));
  const photo=pictured&&atlasPhoto(c,pictured);
  const scope=routeInterestCoverage(c,route,planInterests);
  const picked=entry.mode===mode;
  const label=railMode?'Verified rail links':'Single hub';
  const endpoints=path.join(' → ');
  const cap=tripCapLabel(entry.total,limit);
  const coverage=planInterests.length?`<p class="fine route-mode-coverage"><b>${scope.scheduled.length} of ${planInterests.length} interests scheduled</b><br>${scope.unscheduled.length||scope.notInCatalog.length?'Not scheduled: '+esc([...scope.unscheduled,...scope.notInCatalog].map(catName).join(', ')):'All selected interests scheduled'}</p>`:'';
  return `<article class="card route-mode-card" data-compare-route-mode="${entry.mode}" data-same-style-total="${entry.total}"><div class="route-mode-media" aria-hidden="true">${photoImage(photo,'',true)||profileArt(c,pictured||null,false)}<span>${atlasIcon('route')} ${label}</span></div><div class="route-mode-copy"><h3>${esc(endpoints)}</h3><div class="route-mode-amount">${rub(entry.total)}</div><p class="route-mode-cap ${entry.fit===false?'is-over':entry.fit?'is-fit':''}">${esc(cap)}</p>${readyDayBreakdown(entry.dayCounts)}${coverage}${shortlistRouteSummary(c,route)}
  ${railMode?`<p class="fine route-mode-fare-note">${rub(transferTotal)} group allowance before reserve, already included. Estimate only, not a fare or timetable.</p><div class="route-mode-operators">${route.legs.map(leg=>fieldSource(leg.ground.url,leg.ground.operator)).join(' ')}</div>`:''}${photo?photoCredit(photo):'<p class="fine">Atlas illustration</p>'}
  <button type="button" class="${picked?'':'rust'}" data-compare-route-choice="${entry.mode}" aria-pressed="${picked}" onclick="chooseComparedItinerary('${entry.mode}')">${picked?'Current route':railMode?'Use rail route':'Use one base'}${atlasActionIcon('diagonal')}</button></div></article>`;
 }).join('');
 const difference=rail.total-single.total;
 return `<section class="route-mode-compare" aria-labelledby="routeModeCompareTitle"><div class="route-mode-heading"><div class="eyebrow">02 / Same trip, different route</div><h2 id="routeModeCompareTitle">One base or travel by rail?</h2><p>${esc(MONTHS[monthIndex-1])} · ${days} ${days===1?'day':'days'} · ${people} ${people===1?'traveller':'travellers'} · ${catName(tier)}${limit?' · '+rub(limit)+' cap':''} · No airfare</p><p class="fine">${difference>0?rub(difference)+' more for the rail option, including the reserve on the allowance.':'Same estimated group total at the current allowance.'}</p></div><div class="route-mode-grid">${columns}</div></section>`;
}
function plannerShortlistRow(id){
 return [...document.querySelectorAll('#plannerMustVisit [data-shortlist-row]')].find(row=>row.dataset.shortlistRow===id);
}
function reportPlannerShortlistEdit(target,message){
 const notice=$('#plannerShortlistNotice');
 if(notice)notice.textContent=message;
 const context=target?.closest('[data-shortlist-row],.plan-shortlist-add,.planner-shortlist-head');
 const feedback=context?.querySelector('[data-shortlist-feedback]');
 if(feedback)feedback.textContent=message;
 revealAtlasAction(target,context||target);
 storeNavigation();
}
function changePlanShortlist(add,id){
 if(page!=='Trip Planner')return;
 const c=cBy($('#country').value),select=$('#addPlanShortlist');
 const placeId=add?select?.value:id, index=planMustVisit.indexOf(placeId);
 const place=placeBy(placeId);
 if(!place||(add?index>=0:index<0))return;
 const next=add?[...planMustVisit,placeId]:planMustVisit.filter(x=>x!==placeId);
 planMustVisit=AtlasItinerary.shortlistIds(c,next);
 makePlan();
 const neighbor=plannerShortlistRow(planMustVisit[Math.min(index,planMustVisit.length-1)]);
 const target=add?$('#addPlanShortlist')||plannerShortlistRow(placeId)?.querySelector('[data-must-visit-remove]'):neighbor?.querySelector('[data-must-visit-remove]')||$('#addPlanShortlist');
 reportPlannerShortlistEdit(target||$('#plannerShortlistTitle'),place.name+(add?' added to this trip.':' removed from this trip.'));
}
function prioritizePlanPlace(id){
 if(page!=='Trip Planner'||!planMustVisit.includes(id)||planMustVisit[0]===id)return;
 planMustVisit=[id,...planMustVisit.filter(x=>x!==id)];
 makePlan();
 const control=plannerShortlistRow(id)?.querySelector('[data-must-visit-priority]');
 reportPlannerShortlistEdit(control,placeBy(id).name+' moved to first in your shortlist.');
}
function renderPlannerShortlist(c,route){
 const el=$('#plannerMustVisit');
 if(!el)return;
 const rows=route?AtlasItinerary.shortlistCoverage(c,route,planMustVisit):AtlasItinerary.shortlistIds(c,planMustVisit).map(id=>({id,status:'pending'})),count=rows.filter(x=>x.status==='scheduled').length;
 const options=c.places.filter(p=>!planMustVisit.includes(p.id));
 const scores=rows.map(({id,day,status},i)=>{
  const p=placeBy(id),photo=atlasPhotosEnabled&&atlasPhoto(c,p);
  return `<li data-shortlist-row="${esc(id)}" data-shortlist-state="${status}">${photo?photoImage(photo,'',true):'<span class="shortlist-row-icon">'+atlasIcon(p.category)+'</span>'}<div class="shortlist-row-details"><strong><span class="shortlist-row-number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>${esc(p.name)}</strong><div><small>${esc(p.city)}</small><span class="shortlist-row-state">${status==='pending'?'Awaiting a valid trip brief':status==='scheduled'?'Day '+day:status==='other-hub'?'Not on this route':'No room in this trip'}</span></div></div><div class="shortlist-row-actions"><button type="button" data-must-visit-priority="${esc(id)}" aria-disabled="${i===0}" aria-label="${i===0?'Top priority: ':'Prioritize '}${esc(p.name)}" onclick="prioritizePlanPlace(this.dataset.mustVisitPriority)">${i===0?'First':'↑ First'}</button><button type="button" data-must-visit-remove aria-label="Remove ${esc(p.name)} from trip" onclick="changePlanShortlist(false,'${esc(id)}')">Remove</button></div><p class="planner-shortlist-feedback" data-shortlist-feedback aria-hidden="true"></p></li>`;
 }).join('');
 const canAdd=options.length&&rows.length<AtlasItinerary.SHORTLIST_LIMIT;
 const existing=countryShortlist(c.id).filter(id=>!planMustVisit.includes(id));
 el.innerHTML=`<section class="studio-input-section planner-shortlist" aria-labelledby="plannerShortlistTitle"><div class="planner-shortlist-head"><div class="eyebrow">Start with the places you picked</div><h3 id="plannerShortlistTitle" tabindex="-1">Must-visit places</h3><div class="planner-shortlist-summary"><span><strong>${rows.length}/${AtlasItinerary.SHORTLIST_LIMIT}</strong> places selected</span><span>${route?'<strong>'+count+'</strong> scheduled':'Schedule paused'}</span></div><p class="fine">${!route?'Your places stay here while you correct the trip brief. ':''}The list sets visit priority within each hub, not travel order between cities.</p><p class="planner-shortlist-feedback" data-shortlist-feedback aria-hidden="true"></p></div><p id="plannerShortlistNotice" class="atlas-visually-hidden" role="status"></p>
 ${scores?'<ul class="shortlist-rows">'+scores+'</ul>':''}
 ${canAdd?`<div class="plan-shortlist-add"><label for="addPlanShortlist">Add a place<select id="addPlanShortlist">${options.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.city)}</option>`).join('')}</select></label><button type="button" onclick="changePlanShortlist(true)">Add</button><p class="planner-shortlist-feedback" data-shortlist-feedback aria-hidden="true"></p></div>`:''}
 ${existing.length&&rows.length<AtlasItinerary.SHORTLIST_LIMIT?'<button type="button" id="importPlanShortlist" onclick="importPlanShortlist()">Use saved shortlist</button>':''}</section>`;
}
function importPlanShortlist(){
 if(page!=='Trip Planner')return;
 const c=cBy($('#country').value);
 const previous=planMustVisit.length;
 planMustVisit=AtlasItinerary.shortlistIds(c,[...planMustVisit,...countryShortlist(c.id)]);
 const added=planMustVisit.length-previous;
 makePlan();
 reportPlannerShortlistEdit($('#plannerShortlistTitle'),added+' '+(added===1?'place':'places')+' added from your saved shortlist.');
}
function reviewPlannerBrief(id){
 const errors=plannerNumberErrors(),issue=id?errors.find(e=>e.field.id===id):errors[0];
 if(!issue)return;
 const field=issue.field;
 revealAtlasAction(field,field.closest('.budget-number')||field);
 storeNavigation();
}
const plannerBlankLabels={limit:'Continue without a cap',reserve:'Use no reserve',transfer:'Use zero allowance'};
function clearPlannerIssue(id){
 if(!Object.hasOwn(plannerBlankLabels,id)||!plannerNumberErrors().some(e=>e.field.id===id))return;
 const field=document.getElementById(id);
 field.value='';
 plannerNumberEdited(field);
 const remaining=plannerNumberErrors();
 if(remaining.length)reviewPlannerBrief(remaining[0].field.id);
 else{
  const title=$('#studioQuoteTitle');
  title.setAttribute('tabindex','-1');
  revealAtlasAction(title,title.closest('.studio-quote-inner'));
 }
 storeNavigation();
}
function pausePlanner(c,errors){
 latestPlanText='';latestPlanTotal=null;latestPlanStops=[];readyPlanChoices=[];
 const quote=$('#studioQuote'),wasPaused=quote.classList.contains('studio-quote-paused');
 quote.classList.add('studio-quote-paused');
 if(!wasPaused){
  quote.innerHTML=`<div class="studio-quote-inner"><div class="eyebrow"></div>
  <h2 id="studioQuoteTitle">Itinerary paused</h2><p>No route or budget is calculated until your trip brief is valid.</p>
  <div class="planner-recovery"><div class="planner-recovery-head"><strong id="plannerRecoveryTitle"></strong><small>Correct the entries or explicitly clear an optional amount.</small></div><ul id="plannerRecoveryList" aria-labelledby="plannerRecoveryTitle"></ul></div>
  <div class="studio-quote-actions"><button type="button" class="rust" onclick="reviewPlannerBrief()">Review trip brief ${atlasActionIcon('diagonal')}</button></div></div>`;
  $('#readyOptions').replaceChildren();
  $('#plan').innerHTML=`<div class="card pad planner-paused-shelf"><div class="eyebrow">On this device</div><h2>Saved trips are unchanged</h2><p>Open your last saved itinerary or fix the current brief to save a new one.</p>${planSavePanel(true)}</div>`;
 }
 const list=$('#plannerRecoveryList'),key=errors.map(({field})=>field.id+':'+document.getElementById(field.id+'-error').textContent).join('|');
 if(list.dataset.issueKey!==key){
  $('#plannerRecoveryTitle').textContent=errors.length+(errors.length===1?' entry to review':' entries to review');
  list.innerHTML=errors.map(({field,label})=>`<li><div><b>${esc(label)}</b><small>${esc(document.getElementById(field.id+'-error').textContent)}</small></div><div class="planner-recovery-actions"><button type="button" data-planner-review="${field.id}" aria-label="Edit ${esc(label)}" onclick="reviewPlannerBrief('${field.id}')">${actionLabel('Edit')}</button>${Object.hasOwn(plannerBlankLabels,field.id)?`<button type="button" data-planner-empty="${field.id}" onclick="clearPlannerIssue('${field.id}')">${plannerBlankLabels[field.id]}</button>`:''}</div></li>`).join('');
  list.dataset.issueKey=key;
 }
 quote.querySelector('.eyebrow').textContent='01 / Trip estimate · '+c.name;
 renderPlannerShortlist(c,null);
 refreshSavedTripAction();
 for(const button of document.querySelectorAll('[data-studio-duration]'))button.setAttribute('aria-pressed',String(+button.dataset.studioDuration===$('#days').valueAsNumber));
}
function makePlan(){
 if(pendingPlanReplacement)finishPlanReplacement(false);
 if(pendingPlanLoad)finishPlanLoad(false);
 const errors=plannerNumberErrors(),status=$('#plannerValidationStatus');
 const message=errors.length?'Check '+errors.length+' '+(errors.length===1?'field: ':'fields: ')+errors.map(e=>e.label).join(', ')+'.':'';
 if(status.textContent!==message)status.textContent=message;
 for(const button of document.querySelectorAll('[data-planner-interest]'))button.setAttribute('aria-pressed',String(planInterests.includes(button.dataset.plannerInterest)));
 if(errors.length){
  pausePlanner(cBy($('#country').value),errors);
  if(!restoringHistory)storeNavigation();
  return;
 }
 $('#studioQuote').classList.remove('studio-quote-paused');
 const c=cBy($('#country').value),d=readInt('days',1,60),p=readInt('people',1,20),limit=readInt('limit',0,1e8),tier=$('#tier').value,hub=$('#hub').value,focus=$('#focus').value;
 const mode=$('#routeMode').value,planMonth=readInt('planMonth',1,12);
 const input=plannerTripInput(c,{hub,days:d,mode,maxHubs:+$('#maxHubs').value,focus,people:p,month:planMonth,anchor:$('#planAnchor').value,peoplePerRoom:readInt('room',1,10),reservePercent:readInt('reserve',0,100),transferAllowance:readInt('transfer',0,1e8),interests:planInterests,mustVisit:planMustVisit});
 const selectedPlan=AtlasItinerary.planItinerary(input), {route,costs,transferTotal}=selectedPlan;
 latestPlanStops=itineraryStops(route);
 renderPlannerShortlist(c,route);
 const shortlist=AtlasItinerary.itineraryOptions(input,{tier,limit,selectedPlan});
 readyPlanChoices=shortlist.options;
 $('#readyOptions').innerHTML=compareItineraryModes(c,shortlist.sameStyleModes,planMonth,d,p,limit,tier,mode)+readyItineraries(c,shortlist,planMonth,d,p,limit,tier,mode);
 let r=costs[tier],alternatives=plannerTiers.map(t=>({t,total:costs[t].total}));
 latestPlanTotal=r.total;
 $('#studioQuote').innerHTML=studioQuote(c,r,limit,planMonth,hub,focus);
 for(const button of document.querySelectorAll('[data-studio-duration]'))button.setAttribute('aria-pressed',String(+button.dataset.studioDuration===d));
 latestPlanText=formatItinerary(c,route,d,p,planMonth,r.total,transferTotal,planInterests,planMustVisit);
 const routeCheck=mode==='rail'&&!route.legs.length
  ?'<p class="notice">No verified rail connection was found for this start city or duration. This itinerary stays in one hub.</p>':'';
 planJournalDay=Math.min(route.schedule.length,Math.max(1,planJournalDay));
 const daysHtml=route.schedule.map((day,index)=>planDay(c,day,index)).join('');
 $('#plan').innerHTML='<div class="split"><div><div class="planner-day-plan-head"><div><div class="eyebrow">03 / Day plan</div><h2 id="plannerDayPlanTitle">'+esc(c.name)+' · '+d+' days</h2></div><div class="planner-chapter-actions"><button type="button" class="planner-chapter-link" onclick="jumpToPlannerSection(&quot;options&quot;)">'+actionLabel('Back to route options','left')+'</button><button type="button" class="planner-chapter-link" onclick="jumpToPlannerSection(&quot;budget&quot;)">'+actionLabel('Trip costs')+'</button></div></div><div class="route-track">'+route.stops.map((x,i)=>'<span>'+esc(x.city)+'</span>'+(i<route.stops.length-1?'<b>→</b>':'')).join('')+'</div>'+plannerInterestCoverage(c,route)+'<div class="plan-overview" aria-label="Itinerary at a glance"><div><strong>'+route.stops.length+'</strong><span>Travel hubs</span></div><div><strong>'+route.schedule.reduce((n,x)=>n+x.items.length,0)+'</strong><span>Planned places</span></div><div><strong>'+route.legs.length+'</strong><span>Transfer days</span></div></div><p class="notice">Suggested sequence only. A reserved transfer day does not guarantee that the connection is feasible. Confirm actual transport, accommodation, distances and hours.</p>'+routeCheck+planSavePanel()+'<div class="toolbar"><button type="button" id="plannerPrep" onclick="openPlanPreparation()">Prepare for this trip</button></div>'+journalIndex(route.schedule)+'<ol class="plan-timeline" aria-label="Day-by-day itinerary">'+daysHtml+'</ol></div>'+itineraryBudget(r,limit,tier,alternatives,transferTotal)+'</div>';
 syncJournalIndex();
 refreshSavedTripAction();
 if(!restoringHistory)storeNavigation();
}
function togglePlanInterest(category){
 if(page!=='Trip Planner'||!allCats.includes(category))return;
 planInterests=validPlanInterests(planInterests.includes(category)?planInterests.filter(x=>x!==category):[...planInterests,category]);
 makePlan();
}
function routeInterestCoverage(c,route,interests){
 const scheduled=new Set(route.schedule.flatMap(day=>day.items.map(place=>place.category)));
 const available=new Set(c.places.map(place=>place.category));
 return {scheduled:interests.filter(x=>scheduled.has(x)),unscheduled:interests.filter(x=>available.has(x)&&!scheduled.has(x)),notInCatalog:interests.filter(x=>!available.has(x))};
}
function plannerInterestCoverage(c,route){
 if(!planInterests.length)return '';
 const {scheduled,unscheduled,notInCatalog}=routeInterestCoverage(c,route,planInterests);
 const chip=(label,items,state)=>`<div><dt>${label}</dt><dd class="${state}">${items.length?items.map(x=>`<span>${atlasIcon(x)}${esc(catName(x))}</span>`).join(''):'None'}</dd></div>`;
 return `<section class="plan-interest-coverage" aria-label="Trip interest coverage"><div class="eyebrow">On this itinerary</div><h3>${scheduled.length} of ${planInterests.length} selected interests scheduled</h3><dl>${chip('Scheduled',scheduled,'is-scheduled')}${chip('In country guide, not scheduled',unscheduled,'is-unscheduled')}${notInCatalog.length?chip('Not in this country’s catalog',notInCatalog,'is-missing'):''}</dl></section>`;
}
function formatItinerary(c,route,d,p,planMonth,estimate,transferTotal,interests=[],mustVisit=[]){
 const name=route.stops.map(x=>x.city).join(' → ');
 const coverage=routeInterestCoverage(c,route,interests);
 const picked=AtlasItinerary.shortlistCoverage(c,route,mustVisit).map(x=>placeBy(x.id).name+': '+(x.day?'Day '+x.day:x.status==='other-hub'?'Not on this route':'No room in this trip'));
 const notes=interests.length?['Selected interests: '+interests.map(catName).join(', '),'Not scheduled: '+[...coverage.unscheduled,...coverage.notInCatalog].map(catName).join(', ')]:[];
 return ['ATLAS TRAVEL | '+c.name,name,d+' days / '+p+' travellers',MONTHS[planMonth-1]+' · domestic spending only, no airfare','Domestic estimate: '+rub(estimate),'Extra intercity allowance: '+rub(transferTotal),'Planning estimates only; confirm actual routes and costs.',...notes,...(picked.length?['Must-visit places:',...picked]:[]),...route.schedule.map((x,i)=>'Day '+(i+1)+' · '+x.city+': '+(x.transfer?'Transfer from '+x.transfer.from+' (approx. '+x.transfer.km+' km straight-line)'+(x.transfer.ground?' · '+x.transfer.ground.operator+' · '+x.transfer.ground.url:' · Ground transport not verified'):x.items.map(y=>y.name).join(', ')||'Flexible day'))].join('\n');
}
function downloadItinerary(text){const a=document.createElement('a');const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.href=url;a.download='ATLAS-TRAVEL-itinerary.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function exportPlan(){if(page==='Trip Planner'&&latestPlanText&&!plannerNumberErrors().length)downloadItinerary(latestPlanText)}
let seasonFilterRegion='',seasonFilterCategory='all',seasonMonth=month,seasonTrip=null,seasonRestore=null;
const seasonTripDefaults={days:7,people:2,limit:0,tier:'comfort'};
const seasonNumbers=['seasonDays','seasonPeople','seasonLimit'],seasonBriefFields=[...seasonNumbers,'seasonTier'];
const seasonIncompleteFields=new Set();
function validSeasonTrip(trip){
 if(!trip||!Number.isInteger(trip.days)||trip.days<1||trip.days>60||!Number.isInteger(trip.people)||trip.people<1||trip.people>20||!Number.isInteger(trip.limit)||trip.limit<0||trip.limit>1e8||!['economy','comfort','premium'].includes(trip.tier))return null;
 return {days:trip.days,people:trip.people,limit:trip.limit,tier:trip.tier};
}
function seasonBudgetForm(){
 const t=seasonTrip||seasonTripDefaults;
 return `<details class="season-trip" id="seasonTripPanel" ${seasonTrip?'open':''}><summary data-season-action="trip-panel"><span class="season-trip-icon">${atlasIcon('wallet')}</span><span><strong>Set trip budget</strong><small id="seasonTripSummary"></small></span><i aria-hidden="true">+</i></summary><form id="seasonTripForm" novalidate onsubmit="event.preventDefault();applySeasonBudget()">
 <div class="season-trip-fields">${budgetNumber('seasonDays','Days',t.days,1,60,true)}${budgetNumber('seasonPeople','Travellers',t.people,1,20,true)}<label>Travel style<select id="seasonTier">${opts(['economy','comfort','premium'],t.tier)}</select></label>${budgetNumber('seasonLimit','Group budget limit (₽)',t.limit,0,1e8,false,{hint:'seasonTripAssumptions'})}</div>
 <p class="fine" id="seasonTripAssumptions">Estimates are for one hub, up to 2 people per room, with a 10% reserve. No airfare or intercity legs. Zero or blank means no budget cap.</p>
 <p id="seasonBriefStatus" class="budget-validation-status" role="status" aria-atomic="true"></p>
 ${budgetCapRecovery('seasonCapRecovery','This only clears the draft cap. Apply the trip budget to update suggestions.','clearUnfinishedSeasonCap()','data-season-action="clear-cap"')}
 <div class="row"><button type="submit" class="rust" id="seasonSubmit" data-season-action="trip-submit">Apply trip budget</button><button type="button" id="seasonDiscardDraft" onclick="discardSeasonBrief()" hidden>Discard edits</button><button type="button" id="seasonClearTrip" onclick="clearSeasonBudget()" hidden>Remove trip budget</button></div></form></details>`;
}
function seasonBriefState(){
 const errors=validateTripNumberFields(seasonNumbers,seasonIncompleteFields);
 const trip=errors.length?null:validSeasonTrip({days:$('#seasonDays').valueAsNumber,people:$('#seasonPeople').valueAsNumber,limit:$('#seasonLimit').valueAsNumber||0,tier:$('#seasonTier').value});
 const applied=seasonTrip||seasonTripDefaults;
 return {errors,trip,dirty:!trip||Object.keys(applied).some(k=>trip[k]!==applied[k])};
}
function updateSeasonBrief(){
 const {errors,dirty}=seasonBriefState(),status=$('#seasonBriefStatus'),gate=$('#seasonDraftGate');
 const message=errors.length?'Check '+errors.map(e=>e.label).join(', ')+'. The calendar has not changed.':dirty?'Edits not applied. Apply the trip budget to refresh suggestions.':'';
 if(status.textContent!==message)status.textContent=message;
 $('#seasonTripSummary').textContent=dirty?'Unapplied edits · '+(seasonTrip?'last applied budget below':'no budget applied'):seasonTrip?seasonTripLabel(seasonTrip):'Narrow the calendar by a group estimate in ₽';
 $('#seasonDiscardDraft').hidden=!dirty;
 $('#seasonCapRecovery').hidden=!errors.some(e=>e.field.id==='seasonLimit');
 gate.hidden=!dirty;
 gate.querySelector('p').textContent=(errors.length?'Some entries need attention. ':'')+(seasonTrip?'Prices and suggestions below use the last applied budget.':'Suggestions below do not use your draft budget.');
 for(const button of $('#seasonResults').querySelectorAll('[data-season-plan]')){
  const label=dirty?'Review trip budget':'Plan '+MONTHS[seasonMonth-1]+' trip';
  button.querySelector('span').textContent=label;
  button.setAttribute('aria-label',dirty?label:label+' in '+cBy(button.dataset.seasonPlan).name);
 }
}
function applySeasonBudget(){
 const {trip}=seasonBriefState();
 if(!trip){updateSeasonBrief();reviewSeasonBrief();return;}
 seasonTrip=trip;
 seasonResults();
 showSeasonSuggestions();
}
function showSeasonSuggestions(){
 revealAtlasAction($('#seasonResultsTitle'),$('.season-results-head'),0);
 storeNavigation();
}
function editSeasonCalendar(){
 revealAtlasAction($('#seasonCalendarTitle'),$('.season-control-head'),0);
 storeNavigation();
}
function reviewSeasonBrief(){
 $('#seasonTripPanel').open=true;
 const target=seasonBriefState().errors[0]?.field||$('#seasonSubmit');
 revealAtlasAction(target,target.closest('.budget-number,.row')||target);
 storeNavigation();
}
function editSeasonBudget(){
 $('#seasonTripPanel').open=true;
 const limit=$('#seasonLimit');
 revealAtlasAction(limit,limit.closest('.budget-number'));
 storeNavigation();
}
function clearUnfinishedSeasonCap(){
 if(!seasonBriefState().errors.some(e=>e.field.id==='seasonLimit'))return;
 $('#seasonLimit').value='';
 seasonIncompleteFields.delete('seasonLimit');
 updateSeasonBrief();
 reviewSeasonBrief();
}
function setSeasonBrief(t){
 seasonIncompleteFields.clear();
 for(const [id,value] of [['seasonDays',t.days],['seasonPeople',t.people],['seasonLimit',t.limit],['seasonTier',t.tier]])$('#'+id).value=value;
}
function discardSeasonBrief(){
 setSeasonBrief(seasonTrip||seasonTripDefaults);
 $('#seasonSubmit').focus({preventScroll:true});
 updateSeasonBrief();
 storeNavigation();
}
function clearSeasonBudget(){
 seasonTrip=null;
 setSeasonBrief(seasonTripDefaults);
 const summary=$('#seasonTripPanel summary');
 seasonResults();
 revealAtlasAction(summary);
 storeNavigation();
}
function seasonTripLabel(t){
 return [t.days+(t.days===1?' day':' days'),t.people+(t.people===1?' traveller':' travellers'),catName(t.tier),t.limit?'Up to '+rub(t.limit):'No cap'].join(' · ');
}
function seasonHistory(){
 if(page!=='Seasons'||!$('#seasonResults'))return null;
 const current=document.activeElement, card=current?.closest('.season-country-list .tile');
 const guideId=current?.dataset.catalogResult;
 const action=current?.dataset.seasonAction||(seasonBriefFields.includes(current?.id)?current.id:guideId?'guide-'+guideId:card?.querySelector('[data-season-plan]')&&'guide-'+card.querySelector('[data-season-plan]').dataset.seasonPlan);
 return {month:seasonMonth,region:seasonFilterRegion,category:seasonFilterCategory,trip:seasonTrip,incomplete:pendingNumbers(seasonNumbers,seasonIncompleteFields),draft:Object.fromEntries(seasonBriefFields.map(id=>[id,$('#'+id).value])),panelOpen:$('#seasonTripPanel').open,action,monthFocus:current?.dataset.seasonMonth};
}
function loadSeasonHistory(snapshot){
 if(Number.isInteger(snapshot.month)&&snapshot.month>=1&&snapshot.month<=12)seasonMonth=snapshot.month;
 seasonFilterRegion=mapRegions().includes(snapshot.region)?snapshot.region:'';
 seasonFilterCategory=allCats.includes(snapshot.category)?snapshot.category:'all';
 seasonTrip=validSeasonTrip(snapshot.trip);
 seasonRestore=snapshot;
}
function restoreSeasonFocus(snapshot){
 if(!snapshot)return;
 const key=snapshot.action;
 const target=[...document.querySelectorAll('[data-season-action]')].find(x=>x.dataset.seasonAction===key)
  ||[...document.querySelectorAll('[data-season-month]')].find(x=>x.dataset.seasonMonth===snapshot.monthFocus)
  ||(seasonBriefFields.includes(key)?document.getElementById(key):null)
  ||[...document.querySelectorAll('.season-country-list [data-catalog-result]')].find(x=>'guide-'+x.dataset.catalogResult===key);
 revealAtlasAction(target,target?.closest('.season-results-head,.season-control-head,.budget-number,.season-postcard-actions,.season-card-actions')||target);
}
function seasonExplorer(){
 seasonIncompleteFields.clear();
 $('#app').innerHTML=`<section class="season-studio" aria-labelledby="seasonHeroTitle">
  <div class="season-masthead"><div class="season-masthead-photo" id="seasonMastheadPhoto" aria-hidden="true"></div><div class="season-masthead-copy"><div class="eyebrow">The atlas by month</div><h1 id="seasonHeroTitle">Where to go, month by month.</h1><p>Start with when you can travel. Find a destination, then turn the season into an itinerary.</p></div><div class="season-masthead-index" id="seasonMastheadIndex" aria-hidden="true"></div></div>
  <section class="card pad season-workspace" aria-labelledby="seasonCalendarTitle"><div class="season-control-head"><div><div class="eyebrow">01 / Travel window</div><h2 id="seasonCalendarTitle" tabindex="-1" data-season-action="calendar-title">Destination calendar</h2></div><div class="season-filters"><label>Region<select id="seasonRegion" data-season-action="region" onchange="seasonResults()"><option value="">All regions</option>${mapRegions().map(r=>`<option value="${esc(r)}" ${r===seasonFilterRegion?'selected':''}>${esc(r)}</option>`).join('')}</select></label><label>Interest<select id="seasonCat" data-season-action="interest" onchange="seasonResults()"><option value="all">All categories</option>${allCats.map(x=>`<option value="${esc(x)}" ${x===seasonFilterCategory?'selected':''}>${catName(x)}</option>`).join('')}</select></label></div></div><div id="seasonMonthGrid" class="season-month-grid" role="group" aria-label="Travel month"></div><div class="season-calendar-tail"><p class="fine season-explainer">Bars count the countries suggested for each month with these filters. They do not measure weather, demand or prices.</p><button type="button" id="seasonShowResults" data-season-action="show-results" onclick="showSeasonSuggestions()">${actionLabel('View suggestions')}</button></div>${seasonBudgetForm()}</section><section id="seasonDraftGate" class="season-draft-gate" aria-labelledby="seasonDraftTitle" hidden><div><div class="eyebrow">Trip budget / Draft</div><h2 id="seasonDraftTitle">Apply your edits before planning</h2><p></p></div><button type="button" onclick="reviewSeasonBrief()">${actionLabel('Review trip budget')}</button></section><div id="seasonResults" class="section"></div>
 </section>`;
 if(seasonRestore){
  for(const id of seasonBriefFields){
   const value=seasonRestore.draft?.[id];
   if(typeof value==='string'&&(id!=='seasonTier'||['economy','comfort','premium'].includes(value)))$('#'+id).value=value;
   if(seasonNumbers.includes(id))restorePendingNumber(seasonIncompleteFields,$('#'+id),value,seasonRestore.incomplete);
  }
  if(typeof seasonRestore.panelOpen==='boolean')$('#seasonTripPanel').open=seasonRestore.panelOpen;
  seasonRestore=null;
 }
 for(const id of seasonBriefFields)$('#'+id).addEventListener('input',()=>{
  if(seasonNumbers.includes(id))noteNumberEdit(seasonIncompleteFields,$('#'+id));
  updateSeasonBrief();storeNavigation();
 });
 seasonResults();
}
function selectSeasonMonth(index){
 if(index<1||index>12||!Number.isInteger(index))return;
 seasonMonth=index;seasonResults(index);
}
function clearSeasonFilters(){
 $('#seasonRegion').value='';$('#seasonCat').value='all';seasonResults();$('#seasonRegion').focus();storeNavigation();
}
let seasonThumbObserver=null;
function stopSeasonThumbs(){seasonThumbObserver?.disconnect();seasonThumbObserver=null}
function applyTripSeed(seed){
 if(!Number.isInteger(seed.month)||seed.month<1||seed.month>12)return;
 $('#planMonth').value=String(seed.month);
 $('#focus').value=allCats.includes(seed.category)?seed.category:'all';
 planInterests=validPlanInterests(seed.interests);
 const anchor=placeBy(seed.anchor);
 if(anchor?.countryId===selected&&[...$('#hub').options].some(o=>o.value===anchor.city)){
  $('#hub').value=anchor.city;$('#planAnchor').value=anchor.id;planMustVisit=countryShortlist(anchor.countryId);
 }
 const trip=validSeasonTrip(seed.trip);
 if(trip){
  for(const [id,value] of [['days',trip.days],['people',trip.people],['limit',trip.limit],['tier',trip.tier]])$('#'+id).value=value;
 }
 makePlan();
}
function startSeasonPlan(id,trigger){
 if(page!=='Seasons'||!cBy(id)?.months.includes(seasonMonth))return;
 if(seasonBriefState().dirty){reviewSeasonBrief();return;}
 trigger.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id}, {tripSeed:{month:seasonMonth,category:seasonFilterCategory,trip:seasonTrip}});
}
function regionalSeasonButton(c){
 if(!Object.hasOwn(ATLAS_REGIONAL_SEASONS,c.id))return '';
 return `<button class="season-region-action" type="button" data-season-action="regional-${esc(c.id)}" aria-label="Regional field guide: ${esc(c.name)}" onclick="startRegionalGuide('${esc(c.id)}',this)">${atlasIcon('calendar')}${actionLabel('Regional field guide')}</button>`;
}
function startRegionalGuide(id,trigger){
 const c=cBy(id),root=$('#seasonResults');
 if(page!=='Seasons'||!c||!ATLAS_REGIONAL_SEASONS[id]||!root?.contains(trigger)||trigger.dataset.seasonAction!=='regional-'+id)return;
 trigger.focus({preventScroll:true});
 navigateAtlas({page:'Country',id},{countrySeason:true,regionalMonth:seasonMonth,regionalTrip:seasonBriefState().dirty?null:seasonTrip});
 jumpRegionalGuide();
}
function jumpRegionalGuide(){
 if(page!=='Country'||!ATLAS_REGIONAL_SEASONS[selected])return;
 if(profileTab!=='Seasons'){profileTab='Seasons';render()}
 const title=$('#regionalSeasonTitle');
 revealAtlasAction(title,title?.closest('.regional-season-header'),0);
 storeNavigation();
}
function seasonPlanButton(c){
 const label='Plan '+MONTHS[seasonMonth-1]+' trip';
 return `<button class="season-plan-action" type="button" data-season-plan="${esc(c.id)}" data-season-action="plan-${esc(c.id)}" aria-label="${esc(label+' in '+c.name)}" onclick="startSeasonPlan('${esc(c.id)}',this)">${actionLabel(esc(label))}</button>`;
}
function seasonPostcard(c,cost){
 const photo=atlasPhoto(c),category=seasonFilterCategory==='all'?'Any interest':catName(seasonFilterCategory);
 return `<section class="season-postcard tile" aria-label="Photographic highlight" data-season-country="${esc(c.id)}">
  <button type="button" class="season-postcard-art" data-season-action="photo" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(photo)},this)">${profileArt(c)}<span class="season-photo-action">${atlasActionIcon('expand')}<span>View photograph</span></span></button>
  <div class="season-postcard-copy"><div class="eyebrow">Field notes · ${esc(MONTHS[seasonMonth-1])}</div><h3>${esc(c.name)}</h3><div class="season-postcard-region">${esc(c.region)}</div><p>${esc(c.seasonNote)}</p><dl class="season-highlight-facts"><div><dt>Trip interest</dt><dd>${esc(category)}</dd></div><div><dt>${seasonTrip?'Estimated group total':'Comfort / person / day'}</dt><dd${seasonTrip?' data-season-total="'+cost.total+'"':''}>${rub(seasonTrip?cost.total:cost.perPersonPerDay)} <small>no flights</small></dd></div></dl><div class="season-postcard-actions">${seasonPlanButton(c)}<button type="button" data-season-action="highlight-guide" onclick="this.focus({preventScroll:true});openCountry('${esc(c.id)}',this)">${actionLabel('Open country guide')}</button>${regionalSeasonButton(c)}</div>${photoCredit(photo)}</div>
 </section>`;
}
function seasonResults(focusMonth=0){
 stopSeasonThumbs();
 seasonFilterRegion=$('#seasonRegion').value;seasonFilterCategory=$('#seasonCat').value;
 const candidates=DATA.filter(c=>(!seasonFilterRegion||c.region===seasonFilterRegion)&&(seasonFilterCategory==='all'||c.places.some(p=>p.category===seasonFilterCategory)));
 const cost=c=>seasonTrip?estimate(c,seasonTrip.days,seasonTrip.people,seasonTrip.tier):estimate(c,7,2);
 const ranked=candidates.map(c=>({c,cost:cost(c)}));
 const eligible=ranked.filter(x=>!seasonTrip?.limit||x.cost.total<=seasonTrip.limit);
 const counts=MONTHS.map((_,i)=>eligible.filter(x=>x.c.months.includes(i+1)).length);
 const ceiling=Math.max(...counts,1);
 $('#seasonClearTrip').hidden=!seasonTrip;
 $('#seasonMastheadIndex').innerHTML=`<span>Travel window</span><strong>${String(seasonMonth).padStart(2,'0')}</strong><span>${esc(MONTHS[seasonMonth-1])}</span>`;
 $('#seasonMonthGrid').innerHTML=MONTHS.map((m,i)=>{
  const n=counts[i],index=i+1,label=n+' '+(n===1?'suggestion':'suggestions');
  return `<button data-season-month="${index}" data-season-count="${n}" aria-pressed="${index===seasonMonth}" aria-label="${esc(m)}: ${label}" onclick="selectSeasonMonth(${index})"><span>${esc(m.slice(0,3))}</span><b>${n}</b><span class="season-bar" aria-hidden="true"><i style="width:${100*n/ceiling}%"></i></span></button>`;
 }).join('');
 const sortKey=seasonTrip?'total':'perPersonPerDay';
 const matches=eligible.filter(x=>x.c.months.includes(seasonMonth)).sort((a,b)=>a.cost[sortKey]-b.cost[sortKey]||a.c.name.localeCompare(b.c.name));
 const excluded=seasonTrip?.limit?ranked.filter(x=>x.c.months.includes(seasonMonth)&&x.cost.total>seasonTrip.limit).length:0;
 const highlight=atlasPhotosEnabled?matches.find(x=>atlasPhoto(x.c)):null;
 const masthead=$('#seasonMastheadPhoto'),photo=highlight&&atlasPhoto(highlight.c);
 if(masthead.dataset.cover!==(photo?.place||'')){
  masthead.dataset.cover=photo?.place||'';
  masthead.innerHTML=photoImage(photo,'',true,false,true);
 }
 const other=matches.filter(c=>c!==highlight);
 const activeMonth=MONTHS[seasonMonth-1],scope=[seasonFilterRegion||'All regions',seasonFilterCategory==='all'?'All interests':catName(seasonFilterCategory)];
 $('#seasonShowResults').firstElementChild.textContent='View '+activeMonth+' suggestions';
 $('#seasonResults').innerHTML=`<section class="season-results-head" aria-labelledby="seasonResultsTitle"><div class="season-receipt-lead"><div class="season-result-month" aria-hidden="true"><span>MONTH</span><strong>${String(seasonMonth).padStart(2,'0')}</strong></div><div><div class="eyebrow">02 / Where to go</div><h2 id="seasonResultsTitle" class="season-results-title" data-season-action="results-title" tabindex="-1" role="status">${esc(activeMonth)} · ${matches.length} suggested ${matches.length===1?'country':'countries'}</h2><div class="season-result-scope">${scope.map(t=>'<span>'+esc(t)+'</span>').join('')}</div></div></div>
 <div class="season-result-notes"><p class="fine">Ordered by estimated ${seasonTrip?'group total':'daily cost'}. Seasonal guidance is broad, not a local weather forecast.</p>${seasonTrip?`<p class="season-applied"><strong>Applied: ${esc(seasonTripLabel(seasonTrip))}</strong><span>Domestic estimate · no flights${excluded?' · '+excluded+(excluded===1?' country':' countries')+' above cap':''}</span></p>`:''}</div>
 <div class="season-receipt-actions"><button type="button" data-season-action="edit-calendar" onclick="editSeasonCalendar()">${actionLabel('Back to calendar','left')}</button><button type="button" data-season-action="edit-budget" onclick="editSeasonBudget()">${actionLabel(seasonTrip?'Adjust trip budget':'Add a trip budget')}</button></div></section>`+
  (highlight?seasonPostcard(highlight.c,highlight.cost):'')+
  (other.length?`<div class="season-country-list">${highlight?'<h3>More suggestions this month</h3>':''}<div class="grid three">${other.map(({c,cost})=>countryCard(c,{catalog:true,seasonAction:true,seasonQuote:seasonTrip?cost:null})).join('')}</div></div>`:'')+
  (!matches.length?`<div class="card empty"><h3>No matching destinations this month</h3><p>${excluded?'The matching countries are above your budget cap. Raise the limit, choose fewer days or try Economy.':'Choose another month or broaden the filters.'}</p>${excluded?'<button type="button" onclick="editSeasonBudget()">Edit budget cap</button>':btn('Clear filters','clearSeasonFilters()')}</div>`:'');
 updateSeasonBrief();
 seasonThumbObserver=observeDeferredPhotos($('#seasonResults'));
 if(focusMonth)$('[data-season-month="'+focusMonth+'"]')?.focus({preventScroll:true});
 if(!restoringHistory)storeNavigation();
}

let compareIds=['0','2','18'];
let compareMonth=month;
const chartColors=['#719a83','#bd805e','#7598a8'];
const compareNumberFields=['compareDays','comparePeople','compareLimit'];
const compareIncompleteFields=new Set();
const compareFields=['compare0','compare1','compare2','compareDays','comparePeople','compareTier','compareMonth','compareLimit'];
function compareOptions(value,optional=false){return (optional?'<option value="">No third country</option>':'')+DATA.map(c=>'<option value="'+c.id+'" '+(c.id===value?'selected':'')+'>'+esc(c.name)+'</option>').join('')}
function compare(){
 compareIncompleteFields.clear();
 compareIds[0]=selected;
 $('#app').innerHTML=`<section class="compare-brief" aria-labelledby="compareTitle"><div class="compare-brief-intro"><div class="eyebrow">01 / Destination studio</div><h1 id="compareTitle">Compare destinations</h1><p>Same trip, different countries. See how far your budget goes before choosing where to travel.</p><div class="compare-brief-seal">${atlasIcon('map')} <span>ATLAS / FIELD EDITION</span></div></div>
  <div class="compare-controls"><span class="eyebrow">The shared trip brief</span><div class="compare-selectors">${['First country','Second country','Third country (optional)'].map((x,i)=>'<label>'+x+'<select id="compare'+i+'" onchange="compareRows()">'+compareOptions(compareIds[i],i===2)+'</select></label>').join('')}</div>
   <div class="fields compare-trip-settings" id="compareTripFields">${budgetNumber('compareDays','Days',7,1,60,true)}${budgetNumber('comparePeople','Travellers',2,1,20,true)}<label>Travel style<select id="compareTier">${tierSelect()}</select></label><label>Travel month<select id="compareMonth">${opts(MONTHS,MONTHS[compareMonth-1])}</select></label>${budgetNumber('compareLimit','Group budget cap (₽)','',0,100000000,false,{hint:'compareAssumptions',placeholder:'No limit',extra:'compare-cap-input'})}</div>
   <p class="fine compare-control-note" id="compareAssumptions">Single-hub estimates in ₽, with two people per room and 10% reserve. Airfare and intercity fares are not included. Month changes seasonal suggestions only. Leave the cap blank for no limit.</p>
   <div class="compare-live-preview"><div id="compareLiveSummary" role="status" aria-atomic="true"></div><button id="compareSeeMatch" type="button" data-compare-action="preview" aria-controls="compareMatchTitle" onclick="openComparePreview()">${actionLabel('See recommendation')}</button></div>
   ${budgetCapRecovery('compareCapRecovery','A blank cap compares all destinations without a spending limit.','clearUnfinishedCompareCap()','data-compare-action="clear-cap"')}
  </div></section><div id="compareRows"></div>`;
 compareFields.slice(3).forEach(id=>{
  const field=$('#'+id);
  // A blur-driven rebuild removes the button tapped immediately after editing.
  field.addEventListener(field.type==='number'?'input':'change',()=>{
   if(compareNumberFields.includes(id))noteNumberEdit(compareIncompleteFields,field);
   compareRows();
  });
 });
 compareRows();
}
function comparisonTrip(){
 return {days:$('#compareDays').valueAsNumber,people:$('#comparePeople').valueAsNumber,tier:$('#compareTier').value,limit:$('#compareLimit').valueAsNumber||0};
}
function openComparePreview(){
 const bad=$('.compare-trip-settings [aria-invalid="true"]');
 if(!bad){jumpToComparison('compareMatchTitle');return;}
 revealAtlasAction(bad,bad.closest('.budget-number')||bad);
 storeNavigation();
}
function clearUnfinishedCompareCap(){
 if(!validateTripNumberFields(compareNumberFields,compareIncompleteFields).some(e=>e.field.id==='compareLimit'))return;
 $('#compareLimit').value='';
 compareIncompleteFields.delete('compareLimit');
 compareRows();
 const bad=$('.compare-trip-settings [aria-invalid="true"]');
 if(bad)openComparePreview();
 else revealAtlasAction($('#compareSeeMatch'),$('.compare-live-preview'));
 storeNavigation();
}
function startComparisonPlan(id,trigger){
 if(page!=='Compare'||!compareIds.includes(id)||!cBy(id)||validateTripNumberFields(compareNumberFields,compareIncompleteFields).length)return;
 trigger.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id},{tripSeed:{month:compareMonth,category:'all',trip:comparisonTrip()}});
}
function comparisonData(ids,days,people,tier){return [...new Set(ids.filter(x=>x!==''))].map(id=>cBy(id)).filter(Boolean).map(c=>({c,cost:days===null?null:estimate(c,days,people,tier),metrics:[c.metrics[0],c.metrics[1],c.metrics[2],c.epi.score]}))}
function compareBars(rows,values,max,format){return rows.map((r,i)=>'<div class="compare-trackrow"><span title="'+esc(r.c.name)+'">'+esc(r.c.name)+'</span><div class="compare-track" role="img" aria-label="'+esc(Number.isFinite(values[i])?format(values[i]):'Not available')+'"><i style="width:'+Math.min(100,Math.max(0,(Number.isFinite(values[i])?values[i]:0)/(max||1)*100))+'%;--series:'+chartColors[i]+'"></i></div><b>'+esc(Number.isFinite(values[i])?format(values[i]):'Not available')+'</b></div>').join('')}
function compareFit(row,activeMonth,limit){
 const seasonal=row.c.months.includes(activeMonth),under=!limit||row.cost.total<=limit;
 return {seasonal,under,match:seasonal&&under,state:seasonal?(under?'match':'above-cap'):(under?'other-month':'both')};
}
function comparisonDecision(rows,activeMonth,limit){
 const order=(a,b)=>a.cost.total-b.cost.total;
 const matches=rows.filter(row=>compareFit(row,activeMonth,limit).match).sort(order);
 const suggested=rows.filter(row=>compareFit(row,activeMonth,limit).seasonal).sort(order);
 const within=limit?rows.filter(row=>row.cost.total<=limit).sort(order):rows;
 const lead=matches[0]||suggested[0]||within[0]||[...rows].sort(order)[0];
 return {lead,matchCount:matches.length,suggestedCount:suggested.length,withinCount:within.length};
}
function comparisonMatch(rows,activeMonth,limit,{lead,matchCount,suggestedCount,withinCount}){
 const fit=compareFit(lead,activeMonth,limit),{c,cost}=lead,monthName=MONTHS[activeMonth-1];
 const photo=atlasPhotosEnabled&&atlasPhoto(c);
 const seasonLabel=fit.seasonal?monthName+' is suggested':monthName+' is not highlighted';
 const capLabel=!limit?'No group cap set':tripCapLabel(cost.total,limit);
 const headline=matchCount?(limit?'Fits your month and budget':'Suggested for '+monthName):suggestedCount?'Suggested, but above your cap':'Try a different month';
 const explanation=matchCount
  ?matchCount+' of '+rows.length+' destinations '+(limit?'match both settings.':'are suggested for this month.')+' Showing the lowest estimate.'
  :suggestedCount?'None of the suggested destinations is within your cap. This has the smallest gap.'
  :(limit&&!withinCount?'None of the selected destinations is suggested this month, and all are over your cap.':'None of the selected destinations is suggested this month.');
 const label=matchCount?'Plan this trip':'Plan this option';
 return `<section class="compare-match" data-compare-match="${esc(c.id)}" data-compare-fit="${fit.state}" aria-labelledby="compareMatchTitle">
  <div class="compare-match-media">${atlasCountrySketch(c)}${guideCoverImage(photo)}</div>
  <div class="compare-match-copy"><div class="compare-route-heading"><div class="eyebrow">The decision / Month &amp; budget</div>
  <h2 id="compareMatchTitle">${esc(headline)}</h2></div><p class="compare-match-explanation">${esc(explanation)}</p>
  <div class="compare-match-name"><div><span class="eyebrow">${esc(c.region)}</span><strong>${esc(c.name)}</strong></div><div><b>${rub(cost.total)}</b><small>Estimated domestic group total</small></div></div>
  <ul class="compare-match-stamps"><li>${atlasIcon('calendar')}${esc(seasonLabel)}</li><li>${atlasIcon('wallet')}${esc(capLabel)}</li></ul>
  <div class="compare-match-actions"><button type="button" class="rust" data-compare-action="match-plan-${esc(c.id)}" onclick="startComparisonPlan('${esc(c.id)}',this)">${actionLabel(label)}</button>
  <button type="button" class="compare-match-month" aria-controls="compareSeasonTitle" onclick="jumpToComparison('compareSeasonTitle')">Explore other months</button></div>
  ${comparisonBack('compareSeeMatch')}
  ${photo?photoCredit(photo):'<p class="fine compare-match-illustration">Atlas illustration</p>'}</div></section>`;
}
function compareOverview(rows,monthIndex){
 const names=list=>list.map(r=>r.c.name).join(' · ');
 const lowest=Math.min(...rows.map(r=>r.cost.total));
 const knownCrowds=rows.filter(r=>Number.isFinite(r.metrics[2]));
 const quietest=Math.min(...knownCrowds.map(r=>r.metrics[2]));
 const inSeason=rows.filter(r=>r.c.months.includes(monthIndex));
 const takeaways=[
  ['wallet','Lowest estimated cost',names(rows.filter(r=>r.cost.total===lowest)),rub(lowest)+' total for the group'],
  ['calendar',MONTHS[monthIndex-1]+' shortlist',names(inSeason)||'No shortlisted country',inSeason.length+' of '+rows.length+' suggested this month'],
  ['nature','Lowest crowd score',names(knownCrowds.filter(r=>r.metrics[2]===quietest))||'Not available',Number.isFinite(quietest)?quietest+'/10 · editorial, not month-specific':'No comparable editorial data']
 ];
 return '<section class="compare-overview" aria-label="Comparison at a glance"><div class="compare-overview-head"><span class="eyebrow">Decision brief</span><h2>At a glance</h2></div><div class="compare-insights">'+takeaways.map(([icon,label,value,note])=>'<div class="compare-insight">'+atlasIcon(icon)+'<span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div>').join('')+'</div></section>';
}
function comparisonHistory(){
 if(page!=='Compare'||!$('#compare0'))return null;
 return {...Object.fromEntries(compareFields.map(id=>[id,$('#'+id).value])),focus:document.activeElement?.dataset?.compareAction,input:compareNumberFields.includes(document.activeElement?.id)?document.activeElement.id:null,incomplete:pendingNumbers(compareNumberFields,compareIncompleteFields)};
}
function restoreComparisonHistory(snapshot){
 if(!snapshot)return;
 for(const id of compareFields){
  const field=$('#'+id), value=snapshot[id];
  if(typeof value==='string'&&(field.type!=='select-one'||[...field.options].some(o=>o.value===value)))field.value=value;
  if(compareNumberFields.includes(id))restorePendingNumber(compareIncompleteFields,field,value,snapshot.incomplete);
 }
 compareRows();
}
function restoreCompareFocus(snapshot){
 const target=compareNumberFields.includes(snapshot?.input)?document.getElementById(snapshot.input):
  snapshot?.focus?[...document.querySelectorAll('[data-compare-action]')].find(el=>el.dataset.compareAction===snapshot.focus):null;
 if(target?.id==='compareSeeMatch'||target?.dataset.compareAction==='clear-cap'||compareNumberFields.includes(target?.id))
  revealAtlasAction(target,target.closest('.budget-number,.budget-cap-recovery,.compare-live-preview')||target);
 else target?.focus({preventScroll:true});
}
function comparisonCard({c,cost,metrics},index,best,limit){
 const photo=atlasPhotosEnabled&&atlasPhoto(c), season=c.months.includes(compareMonth),fitState=cost?compareFit({c,cost},compareMonth,limit).state:'paused';
 const crowd=Number.isFinite(metrics[2])?Math.max(0,Math.min(10,metrics[2])):null;
 const crowdMeter=crowd===null?'':`<div class="compare-crowd-track" aria-hidden="true">${Array.from({length:10},(_,i)=>`<i class="${i<crowd?'is-filled':''}"></i>`).join('')}</div>`;
 const media=`<div class="compare-cover"><div class="compare-cover-art" aria-hidden="true">${profileArt(c,null,true,true)}</div><div class="compare-cover-copy"><div class="eyebrow">${esc(c.region)} · ${esc(c.currency)}</div><h3>${esc(c.name)}</h3></div>${photo?`<button class="compare-photo-button" type="button" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(photo)},this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/></svg></button>`:''}</div>`;
 return `<article class="card compare-country" data-compare-country="${esc(c.id)}" data-compare-fit="${fitState}" style="--series:${chartColors[index]}">${media}<div class="pad"><div class="compare-card-badges">${limit&&fitState==='match'?'<span class="compare-match-badge">Fits both</span>':''}<span class="compare-season ${season?'is-suggested':''}">${esc(MONTHS[compareMonth-1])} · ${season?'Suggested':'Not highlighted'}</span>${cost&&cost.total===best?'<span class="compare-lowest">Lowest estimated cost</span>':''}</div>${cost?`<span class="fine">Estimated group total</span><b class="compare-price" data-compare-total="${cost.total}">${rub(cost.total)}</b><p class="fine compare-card-daily">${rub(cost.perPersonPerDay)} / person / day</p>${limit?`<p class="compare-cap-chip ${cost.total<=limit?'fits':'over'}">${esc(tripCapLabel(cost.total,limit))}</p>`:''}`:'<p class="fine compare-estimate-paused">Cost estimate paused</p>'}<div class="compare-card-crowd"><div><span>Typical crowds</span><strong>${crowd===null?'Not available':crowd+'/10'}</strong></div>${crowdMeter}<small>Editorial score · not month-specific</small></div>${photo?photoCredit(photo):'<p class="fine compare-illustration-note">Atlas illustration</p>'}<div class="compare-card-actions">${cost?`<button type="button" class="rust" data-compare-action="plan-${esc(c.id)}" onclick="startComparisonPlan('${esc(c.id)}',this)">${actionLabel('Plan this trip')}</button>`:''}<button type="button" data-compare-action="guide-${esc(c.id)}" onclick="this.focus({preventScroll:true});openCountry('${esc(c.id)}',this)">Open guide <span aria-hidden="true">→</span></button></div></div></article>`;
}
function chooseComparisonMonth(index){
 if(!MONTHS[index-1])return;
 $('#compareMonth').value=MONTHS[index-1];
 compareRows();
 revealAtlasAction($(`[data-compare-month="${index}"]`));
}
function comparisonSeasons(rows,activeMonth,limit){
 const priced=rows.every(row=>row.cost);
 const covered=rows.filter(({c})=>c.months.includes(activeMonth));
 const featured=priced?covered.reduce((best,row)=>!best||row.cost.total<best.cost.total?row:best,null):covered[0];
 const both=limit?covered.filter(row=>compareFit(row,activeMonth,limit).match).length:0;
 const monthName=MONTHS[activeMonth-1];
 const picker=MONTHS.map((m,i)=>{
  const n=rows.filter(({c})=>c.months.includes(i+1)).length;
  const matching=limit?rows.filter(row=>compareFit(row,i+1,limit).match).length:n;
  return `<button class="compare-month-choice" type="button" data-compare-month="${i+1}" aria-pressed="${activeMonth===i+1}" aria-label="${m}, ${n} suggested ${n===1?'country':'countries'}${limit?', '+matching+' within budget':''}" onclick="chooseComparisonMonth(${i+1})"><span>${m.slice(0,3)}</span><b>${limit?matching+'/'+n:n}</b></button>`;
 }).join('');
 const seasonal='<div class="compare-months" role="table" aria-label="Suggested months by country"><div class="compare-month-row" role="row"><span role="columnheader" aria-label="Country"></span>'+MONTHS.map((m,i)=>`<span role="columnheader" aria-label="${m}" title="${m}" class="month-letter${activeMonth===i+1?' is-current':''}">${m.slice(0,3)}</span>`).join('')+'</div>'+rows.map(({c},i)=>`<div class="compare-month-row" role="row"><span role="rowheader" class="month-label" title="${esc(c.name)}">${esc(c.name)}</span>`+MONTHS.map((m,j)=>{
  const good=c.months.includes(j+1),status=good?'Suggested':'Not highlighted';
  return `<span role="cell" aria-label="${m}: ${status}" title="${m} · ${status}" class="month-dot${good?' good':''}${activeMonth===j+1?' is-current':''}" style="--series:${chartColors[i]}"></span>`;
 }).join('')+'</div>').join('')+'</div>';
 const cover=featured&&atlasPhotosEnabled&&atlasPhoto(featured.c);
 const postcard=featured
  ?`<div class="compare-season-postcard"><div class="compare-season-art" aria-hidden="true">${profileArt(featured.c,null,true,true)}</div><div class="compare-season-caption"><div class="eyebrow">${monthName} · ${priced?'Lowest estimate among suggested countries':'Suggested country'}</div><h4>${esc(featured.c.name)}</h4>${priced?'<span>'+rub(featured.cost.total)+' total for the group</span>':''}${cover?photoCredit(cover):'<span class="fine">Atlas illustration</span>'}</div></div>`
  :`<div class="compare-season-empty"><div class="eyebrow">${monthName}</div><h4>No selected country is highlighted</h4><p>Choose another month or change the countries above.</p></div>`;
 return `<section class="card pad compare-season-panel" aria-labelledby="compareSeasonTitle"><div class="compare-season-workspace"><div><div class="compare-route-heading"><div class="eyebrow">04 / Travel window</div><h3 id="compareSeasonTitle">Season calendar</h3></div><div class="compare-month-picker" role="group" aria-label="Choose comparison month">${picker}</div><p class="fine compare-season-status" role="status">${monthName} · ${covered.length} of ${rows.length} selected countries suggested.${limit?' '+both+' also fit your budget.':''}</p>${seasonal}<p class="fine">Highlighted months are broad editorial suggestions, not climate records.${limit?' Each month shows within budget / suggested.':''}</p>${comparisonBack()}</div>${postcard}</div></section>`;
}
const comparisonJumps=[
 ['compareTitle','Trip settings','map'],
 ['compareMatchTitle','Recommendation','sightseeing'],
 ['compareShortlistTitle','Destinations','map'],
 ['compareLedgerTitle','Spending','wallet'],
 ['compareSeasonTitle','Season calendar','calendar'],
 ['compareDetailsTitle','Country details','sightseeing']
];
function jumpToComparison(id){
 if(page!=='Compare'||!(['compareSectionTitle','compareReferenceTitle','compareSeeMatch'].includes(id)||comparisonJumps.some(([key])=>key===id)))return;
 const target=$('#'+id);
 if(!target)return;
 if(!target.matches('button'))target.setAttribute('tabindex','-1');
 revealAtlasAction(target,target.closest('.compare-route-heading')||target,0);
}
function compareJumpLinks(rows,activeMonth,paused=false){
 const links=paused?[comparisonJumps[0],['compareReferenceTitle','Destinations','map'],comparisonJumps[4]]:comparisonJumps;
 const count=rows.length+' '+(rows.length===1?'destination':'destinations');
 return `<nav class="compare-section-index" aria-label="Comparison sections">
 <div class="compare-route-heading compare-index-head"><div class="eyebrow">Atlas / Side by side</div><h2 id="compareSectionTitle">Jump to a section</h2><p>${esc(MONTHS[activeMonth-1])} · ${count}${paused?' · Estimates paused':''}</p></div>
 <div class="compare-jump-links">${links.map(([id,label,icon])=>`<button type="button" aria-controls="${id}" onclick="jumpToComparison('${id}')">${atlasIcon(icon)}<span>${label}</span></button>`).join('')}</div>
 </nav>`;
}
function comparisonBack(settings='compareTitle'){
 return `<div class="compare-section-actions"><button class="compare-back-index" type="button" aria-controls="compareSectionTitle" onclick="jumpToComparison('compareSectionTitle')">Back to sections <span aria-hidden="true">↑</span></button><button class="compare-back-brief" type="button" aria-controls="${settings}" onclick="jumpToComparison('${settings}')">${settings==='compareSeeMatch'?'Back to trip brief':'Back to trip settings'} <span aria-hidden="true">↑</span></button></div>`;
}
function comparisonShortlist(rows,limit){
 const fitting=rows.filter(r=>r.cost.total<=limit), names=fitting.map(r=>r.c.name).join(' · ');
 const caption=limit?fitting.length+' of '+rows.length+' destinations fit your '+rub(limit)+' group cap'+(names?' · '+names:''):'Same domestic trip assumptions for every country · No group budget cap';
 return `<div class="compare-shortlist-head"><div class="compare-route-heading"><div class="eyebrow">02 / The shortlist</div><h2 id="compareShortlistTitle">Trips side by side</h2></div><p class="compare-cap-overview" role="status">${esc(caption)}</p></div>`;
}
function comparisonLedger(rows){
 const columns=rows.map(({cost})=>budgetParts(cost));
 const totalMax=Math.max(1,...rows.map(({cost})=>cost.total));
 const items=columns[0].map((p,i)=>[p.name,i]);
 const bars=rows.map(({c,cost},i)=>`<div class="compare-ledger-bar"><div><strong>${esc(c.name)}</strong><b>${rub(cost.total)}</b></div><div class="compare-ledger-track" aria-hidden="true">${columns[i].map(({value},j)=>value?`<i style="width:${value/totalMax*100}%;--expense:${costPalette[j]}"></i>`:'').join('')}</div></div>`).join('');
 return `<section class="card pad compare-ledger" data-compare-columns="${rows.length}" aria-labelledby="compareLedgerTitle"><div class="compare-route-heading"><div class="eyebrow">03 / Travel costs</div><h3 id="compareLedgerTitle">Where your budget goes</h3></div><p class="fine">Estimated domestic group spending. Bars use the same scale; amounts include the reserve once.</p><div class="compare-ledger-bars">${bars}</div><div class="compare-table-scroll" tabindex="0" role="region" aria-label="Estimated expenses by country"><table class="compare-table"><thead><tr><th scope="col">Expense</th>${rows.map(({c})=>`<th scope="col">${esc(c.name)}</th>`).join('')}</tr></thead><tbody>${items.map(([name,j])=>`<tr><th scope="row"><i aria-hidden="true" style="--expense:${costPalette[j]}"></i>${esc(name)}</th>${columns.map(parts=>`<td data-compare-expense="${parts[j].value}">${rub(parts[j].value)}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Group total</th>${rows.map(({cost})=>`<td data-compare-ledger-total="${cost.total}">${rub(cost.total)}</td>`).join('')}</tr></tfoot></table></div>${comparisonBack()}</section>`;
}
function compareRows(){
 compareMonth=MONTHS.indexOf($('#compareMonth').value)+1;
 compareIds=[0,1,2].map(i=>$('#compare'+i).value);
 const errors=validateTripNumberFields(compareNumberFields,compareIncompleteFields),live=$('#compareLiveSummary'),jump=$('#compareSeeMatch');
 $('#compareCapRecovery').hidden=!errors.some(e=>e.field.id==='compareLimit');
 live.closest('.compare-live-preview').classList.toggle('compare-estimates-paused',errors.length>0);
 const jumpLabel=errors.length?'Review trip brief':'See recommendation';
 if(jump.textContent.trim()!==jumpLabel)jump.innerHTML=actionLabel(jumpLabel);
 jump.setAttribute('aria-controls',errors.length?'compareTripFields':'compareMatchTitle');
 if(errors.length){
  const summary='Check '+errors.map(e=>e.label).join(', ')+'. Country guides and seasons are still available.';
  if(live.querySelector('small')?.textContent!==summary)live.innerHTML=`<span class="eyebrow">Trip brief needs attention</span><strong>Estimates paused</strong><small>${esc(summary)}</small>`;
  const refs=comparisonData(compareIds,null,0,'');
  $('#compareRows').innerHTML=compareJumpLinks(refs,compareMonth,true)+`<section class="section compare-reference" aria-labelledby="compareReferenceTitle"><div class="compare-route-heading"><div class="eyebrow">Destination reference</div><h2 id="compareReferenceTitle">Keep exploring while you edit</h2></div><p class="fine">Photography, seasonal suggestions and country guides are available without a trip estimate.</p><div class="compare-cards" style="--compare-count:${refs.length}">${refs.map((row,i)=>comparisonCard(row,i,null,0)).join('')}</div>${comparisonBack()}</section>`+comparisonSeasons(refs,compareMonth,0);
  if(!restoringHistory)storeNavigation();
  return;
 }
 const {days,people,tier,limit}=comparisonTrip();
 const rows=comparisonData(compareIds,days,people,tier),count=rows.length;
 const decision=comparisonDecision(rows,compareMonth,limit),lead=decision.lead;
 const summary=limit?(decision.matchCount?decision.matchCount+' '+(decision.matchCount===1?'match':'matches')+' this month and within budget':'No match for both settings'):(decision.matchCount?decision.matchCount+' '+(decision.matchCount===1?'option':'options')+' suggested this month':'No option suggested this month');
 live.innerHTML=`<span class="eyebrow">Preview · ${esc(MONTHS[compareMonth-1])}</span><strong>${esc(lead.c.name)} · ${rub(lead.cost.total)}</strong><small>${esc(summary)} · domestic group estimate</small>`;
 const best=Math.min(...rows.map(r=>r.cost.total));
 const cards=rows.map((row,i)=>comparisonCard(row,i,best,limit)).join('');
 const legend='<div class="compare-legend">'+rows.map(({c},i)=>'<span><i style="--series:'+chartColors[i]+'"></i>'+esc(c.name)+'</span>').join('')+'</div>';
 const intensity=['Expensiveness · editorial','Tourist popularity · editorial','Crowdedness · editorial','Environmental performance · EPI 2026'].map((label,j)=>'<div class="compare-metric"><strong>'+label+'</strong>'+compareBars(rows,rows.map(r=>r.metrics[j]),j===3?100:10,v=>j===3?v.toFixed(2)+'/100':v+'/10')+'</div>').join('');
 const table=[['Region',...rows.map(r=>r.c.region)],['Currency',...rows.map(r=>r.c.currency)],['Per person',...rows.map(r=>rub(r.cost.perPerson))],['Rooms / nights',...rows.map(r=>r.cost.rooms+' / '+r.cost.nights)],['EPI 2026 rank',...rows.map(r=>'#'+r.c.epi.rank)],...allCats.map(x=>[catName(x)+' (catalog entries)',...rows.map(r=>r.c.places.filter(p=>p.category===x).length)])];
 $('#compareRows').innerHTML='<div class="section" style="margin-top:22px">'+compareJumpLinks(rows,compareMonth)+comparisonMatch(rows,compareMonth,limit,decision)+comparisonShortlist(rows,limit)+'<div class="compare-cards" style="--compare-count:'+count+'">'+cards+'</div>'+(count<compareIds.filter(Boolean).length?'<p class="notice">Duplicate countries are shown only once.</p>':'')+compareOverview(rows,compareMonth)+'<div class="compare-panels"><div class="card pad compare-panel"><h3>Destination intensity</h3>'+legend+intensity+'<p class="fine">Scores describe intensity, not quality. EPI is a national index; it does not measure individual attractions.</p></div>'+comparisonLedger(rows)+'</div>'+comparisonSeasons(rows,compareMonth,limit)+'<div class="card pad tablewrap compare-detail" data-compare-columns="'+count+'"><div class="compare-route-heading"><div class="eyebrow">05 / Country profiles</div><h3 id="compareDetailsTitle">Detailed comparison</h3></div><div class="compare-table-scroll" tabindex="0" role="region" aria-label="Detailed comparison table"><table class="compare-table"><thead><tr><th scope="col">Characteristic</th>'+rows.map(r=>'<th scope="col">'+esc(r.c.name)+'</th>').join('')+'</tr></thead><tbody>'+table.map(x=>'<tr>'+'<th scope="row">'+esc(x[0])+'</th>'+x.slice(1).map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><p class="fine">'+days+' days · '+people+' travellers · '+catName(tier)+' · shared room assumptions. '+sourceNote+'</p>'+comparisonBack()+'</div></div>';
 if(!restoringHistory)storeNavigation();
}

const prepKey='atlas.prepared.v1',packedItemPrefix='atlas.packed.v2:';
const packingKnown=new Map(),packingPending=new Map();
let prepContext={month:1,category:'nature',place:''},prepUndo=null,prepStorageFailed=false;
function validPreparation(c,value={}){
 const p=placeBy(value?.place),valid=p?.countryId===c.id;
 const ids=new Set(),stops=[];
 for(const raw of Array.isArray(value?.stops)?value.stops.slice(0,400):[]){
  if(placeBy(raw?.id)?.countryId!==c.id||ids.has(raw.id)||!Number.isInteger(raw.day)||raw.day<1||raw.day>60)continue;
  ids.add(raw.id);stops.push({id:raw.id,day:raw.day});
 }
 const itinerary=stops.length>0&&value?.itinerary===true&&!valid;
 return {place:valid?p.id:'',category:itinerary?'all':valid?p.category:value?.category==='all'||allCats.includes(value?.category)?value.category:'nature',
  month:Number.isInteger(value?.month)&&value.month>=1&&value.month<=12?value.month:month,stops,itinerary};
}
function openPreparation(id,place='',travelMonth=month,category='nature',tripStops=[]){
 const c=cBy(id);if(!c)return;
 navigateAtlas({page:'Essentials',id:c.id},{preparation:{place,month:travelMonth,category,stops:tripStops,itinerary:!place&&tripStops.length>0}});
}
function openPlanPreparation(){
 if(page!=='Trip Planner'||latestPlanTotal===null||plannerNumberErrors().length)return;
 $('#plannerPrep')?.focus({preventScroll:true});
 const c=cBy($('#country')?.value);
 if(!c)return;
 // Preparing a trip always begins with its scheduled stops, even when it started from a place guide.
 openPreparation(c.id,'',readInt('planMonth',1,12),$('#focus')?.value,latestPlanStops);
}
function renderPrepRoute(){
 const area=$('#prepRoute');
 const scroll=area.querySelector('.atlas-prep-route-stops')?.scrollTop||0;
 area.innerHTML=preparationRoute();
 const rail=area.querySelector('.atlas-prep-route-stops');
 if(!rail)return null;
 rail.scrollTop=scroll;
 const active=rail.querySelector('button[aria-pressed="true"]');
 if(!active)return null;
 // Restore the inner scroller without changing the saved document position.
 const bounds=rail.getBoundingClientRect(),tab=active.getBoundingClientRect();
 const top=tab.top-bounds.top-3,bottom=tab.bottom-bounds.bottom+3;
 if(top<0||bottom>0)rail.scrollTo({top:rail.scrollTop+(top<0?top:bottom),behavior:'instant'});
 return active;
}
function changePrepRouteScope(id){
 if(page!=='Essentials'||(id&&!prepContext.stops?.some(x=>x.id===id)))return;
 prepContext=validPreparation(cBy(selected),{...prepContext,place:id,itinerary:!id});
 const active=refreshPreparation();
 revealAtlasAction(active);
 storeNavigation();
}
function preparationRoute(){
 const {stops,place,itinerary,month:travelMonth,category}=prepContext;
 if(!stops?.length)return '';
 const picked=placeBy(place),stop=stops.find(x=>x.id===place);
 const name=itinerary?'Entire route':picked?.name||(category==='all'?'Country checklist':catName(category)+' checklist');
 const count=stops.length+' '+(stops.length===1?'stop':'stops'),daysWithStops=new Set(stops.map(x=>x.day)).size;
 const daysLabel=daysWithStops+' '+(daysWithStops===1?'day':'days')+' with stops';
 const activeScope=itinerary?'Whole itinerary':stop?'Scheduled stop':picked?'Not on this route':'General checklist';
 const detail=(itinerary?count+' scheduled · '+daysLabel:picked?(stop?'Day '+stop.day+' · ':'')+picked.city:cBy(selected).name)+' · '+MONTHS[travelMonth-1];
 const summary=`<div id="prepScopeSummary" class="atlas-prep-scope-summary"><div><div class="eyebrow">Selected checklist / ${esc(activeScope)}</div><strong>${esc(name)}</strong><small>${esc(detail)}</small></div><button type="button" class="rust" aria-controls="packing" onclick="openPackingChecklist()">Open selected checklist ${atlasActionIcon('diagonal')}</button></div>`;
 return `<section class="atlas-prep-route card pad" aria-labelledby="prepRouteTitle"><div class="atlas-prep-route-head"><div><div class="eyebrow">From your planner</div><h2 id="prepRouteTitle">Pack for these stops</h2></div><div class="atlas-prep-route-facts"><span>${atlasIcon('route')}${count} scheduled</span><span>${atlasIcon('calendar')}${esc(MONTHS[travelMonth-1])}</span></div></div><p class="fine">The whole-route list combines only your scheduled stops. Choose a stop to keep its own checkmarks for this travel month.</p><div class="atlas-prep-route-stops" role="group" aria-label="Packing scope"><button type="button" class="atlas-prep-route-all" data-prep-route="" aria-pressed="${itinerary}" onclick="changePrepRouteScope('')"><span>Entire route</span><small>${count} · ${daysLabel}</small></button>${stops.map(({id,day})=>{
  const p=placeBy(id);
  return `<button type="button" data-prep-route="${esc(id)}" aria-pressed="${place===id}" onclick="changePrepRouteScope(this.dataset.prepRoute)"><span>${esc(p.name)}</span><small>Day ${day} · ${esc(p.city)}</small></button>`;
 }).join('')}</div>${summary}</section>`;
}

function preparationSources(c,p,withButton=true){
 const entry=ENTRY_RESOURCES[c.id],local=ROUTE_PREPARATION[p?.id];
 const health='https://wwwnc.cdc.gov/travel/destinations/traveler/none/'+CDC_DESTINATIONS[c.id];
 const entryBody=entry
  ?fieldSource(entry[0],entry[1])
  :'<p class="fine">A local entry authority is not listed here yet. Use the consulate for your passport and check every country you transit through.</p>';
 return `<section class="atlas-prep-sources" aria-labelledby="prepSourceTitle"><div class="atlas-prep-source-head"><div><div class="eyebrow">Official references / ${esc(c.name)}</div><h2 id="prepSourceTitle">Check before you travel.</h2></div>
 ${withButton?btn('Open travel essentials',`openPreparation('${c.id}','${p?.id||''}')`):''}</div>
 <div class="atlas-prep-source-grid">
 <article><span>${atlasIcon('map')} Travel health</span><h3>${esc(c.name)}</h3><p>Use destination-specific health guidance for your planned regions and activities. If unsure, ask a travel-health professional what applies to you.</p>${fieldSource(health,'CDC · Traveller guidance')}</article>
 <article><span>${atlasIcon('route')} Passport &amp; transit</span><h3>Entry requirements</h3><p>Confirm with the destination authorities for your passport, purpose and transit. The atlas does not determine eligibility.</p>${entryBody}</article>
 ${local?`<article><span>${atlasIcon('nature')} Site-specific notice</span><h3>${esc(p.name)}</h3><p>${esc(local.note)}</p>${fieldSource(local.source,local.label)}</article>`:''}</div>
 <p class="fine atlas-prep-foot">External references require internet access. Check the latest advice and rules before departure.</p></section>`;
}
function prepHero(c){
 const p=placeBy(prepContext.place),placePhoto=p&&atlasPhoto(c,p);
 const routePhoto=prepContext.itinerary&&prepContext.stops.map(x=>atlasPhoto(c,placeBy(x.id))).find(Boolean);
 const photo=atlasPhotosEnabled&&(placePhoto||routePhoto||atlasPhoto(c));
 const label=prepContext.itinerary?'Whole itinerary':p?'Specific place':'Country checklist', placeLabel=p?p.name:c.name;
 return `<section class="atlas-prep-hero atlas-departure-hero"><div class="atlas-departure-copy"><div class="eyebrow">Departure desk / ${esc(c.region)}</div><h1>Pack for your journey.</h1><p>Build a checklist for your destination and travel month. Download a copy to take it with you.</p><div class="atlas-departure-scope"><span>${esc(label)}</span><strong>${esc(placeLabel)}</strong><small>${esc(p?p.city+' · '+c.name:c.name)} · ${esc(MONTHS[prepContext.month-1])}</small></div><div class="atlas-prep-hero-progress"><span id="prepQuickCount"></span><button type="button" onclick="openPackingChecklist()">${actionLabel('Open packing list')}</button></div></div><div class="atlas-prep-hero-art"><div class="atlas-prep-hero-image">${profileArt(c,p,false)}${photoImage(photo,'',false,false,true)}${photo?`<span class="atlas-prep-photo-caption">${routePhoto?'Planned stop photograph':(p&&!placePhoto||prepContext.itinerary)?'Country photograph':'Atlas photograph'}</span><button class="compare-photo-button" type="button" aria-label="View photograph: ${esc(photo.title)}" aria-haspopup="dialog" onclick="openPhotoViewer(${ATLAS_PHOTOS.indexOf(photo)},this)">${atlasActionIcon('expand')}</button>`:''}</div>${photo?photoCredit(photo):'<p class="fine">Atlas illustration</p>'}</div></section>`;
}
function essentials(){
 const c=cBy(selected);
 $('#app').innerHTML=`<div id="prepHero">${prepHero(c)}</div><section class="atlas-prep-controls card pad" aria-labelledby="prepScopeTitle"><div class="atlas-prep-control-head"><div class="eyebrow">01 / Trip context</div><h2 id="prepScopeTitle">Where are you going?</h2></div><div class="fields">
 <label>Country<select id="country" onchange="changePreparation('country',this.value)">${selectCountry()}</select></label>
 <label>Travel month<select id="month" onchange="changePreparation('month',this.value)">${MONTHS.map((m,i)=>`<option value="${i+1}" ${i+1===prepContext.month?'selected':''}>${esc(m)}</option>`).join('')}</select></label>
 <label>Activity<select id="activity" onchange="changePreparation('category',this.value)">${opts(['all',...allCats],prepContext.category).replace('>All</option>','>Any activity</option>')}</select></label>
 <label>Place or route <select id="prepPlace" onchange="changePreparation('place',this.value)"></select></label>
 </div></section><div id="prepRoute"></div><div id="packing" class="section"></div>${offlineKitMarkup()}`;
 updatePreparationPlaces(c);renderPrepRoute();pack();
}

function updatePreparationPlaces(c){
 $('#activity').value=prepContext.category;
 const select=$('#prepPlace'),stops=prepContext.stops,scheduled=new Set(stops.map(x=>x.id));
 const placeOption=(p,day)=>`<option value="${esc(p.id)}">${day?'Day '+day+' · ':''}${esc(p.name)} · ${esc(p.city)}</option>`;
 const remaining=c.places.filter(p=>!scheduled.has(p.id));
 const general='<option value="'+(stops.length?'@activity':'')+'">Country or activity only</option>';
 select.innerHTML=stops.length
  ?'<option value="">Entire route</option>'+general+'<optgroup label="Scheduled stops">'+stops.map(({id,day})=>placeOption(placeBy(id),day)).join('')+'</optgroup>'+(remaining.length?'<optgroup label="Other places">'+remaining.map(p=>placeOption(p)).join('')+'</optgroup>':'')
  :general+c.places.map(p=>placeOption(p)).join('');
 select.value=prepContext.itinerary?'':prepContext.place||(stops.length?'@activity':'');
}
function changePreparation(field,value){
 if(field==='country'){
  const c=cBy(value);if(!c)return;
  selected=c.id;
  prepContext=validPreparation(c,{...prepContext,place:'',stops:[],itinerary:false});
  const hash=AtlasRouter.encode({page:'Essentials',id:selected});
  try{history.replaceState({...history.state,atlasKey:hash},'',hash);activeRouteKey=hash;lastHandledHash=location.hash}catch{}
 }else{
  if(field==='month')prepContext.month=Number(value);
  if(field==='category'){prepContext.place='';prepContext.category=value;prepContext.itinerary=false;}
  if(field==='place'){prepContext.place=value==='@activity'?'':value;prepContext.itinerary=value===''&&prepContext.stops.length>0;}
  prepContext=validPreparation(cBy(selected),prepContext);
 }
 refreshPreparation();storeNavigation();
}
function refreshPreparation(){
 const c=cBy(selected);
 $('#prepHero').innerHTML=prepHero(c);
 updatePreparationPlaces(c);
 const active=renderPrepRoute();
 pack();
 return active;
}
function scopedPackingKey(){
 const scope=prepContext.itinerary?'route='+prepContext.stops.map(x=>x.id).sort().join(','):prepContext.place||prepContext.category;
 return [selected,scope,prepContext.month].join(':');
}
const prepBasics=['Identification and travel insurance details','Offline maps and accommodation details','Charged phone and power bank'];
function preparationItems(p,category){
 const gear=PLACE_FIELD_NOTES[p?.id]?.pack||fieldPack[category]||[];
 const site=ROUTE_PREPARATION[p?.id]?.pack||[];
 return [...new Set([...gear,...site,...prepBasics])];
}
function currentPackingItems(p,category){
 if(!prepContext.itinerary)return preparationItems(p,category);
 return [...new Set(prepContext.stops.flatMap(({id})=>{const place=placeBy(id);return preparationItems(place,place.category)}))];
}
function exportPackingList(){
 syncPackingControls();
 const c=cBy(selected),p=placeBy(prepContext.place),states=[...document.querySelectorAll('#packing input[type="checkbox"]')];
 const heading=prepContext.itinerary?'Whole itinerary':p?p.name:prepContext.category==='all'?'Any activity':catName(prepContext.category);
 const text=['ATLAS TRAVEL | Packing list',c.name+' · '+heading+' · '+MONTHS[prepContext.month-1],
  ...(prepContext.itinerary?['Scheduled stops: '+prepContext.stops.map(({id})=>placeBy(id).name).join(' → ')]:[]),'',...states.map(x=>(x.checked?'[x] ':'[ ] ')+x.value)].join('\n');
 const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download='ATLAS-TRAVEL-packing-list.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function openPackingChecklist(){
 const title=$('#packTitle');
 title?.scrollIntoView({block:'start',behavior:'instant'});
 revealAtlasAction(title);
 storeNavigation();
}
function packingScopePrefix(scope){return packedItemPrefix+encodeURIComponent(scope)+'|'}
function packingItemKey(scope,item){return packingScopePrefix(scope)+encodeURIComponent(item)}
function pendingPackingScope(scope){
 const prefix=packingScopePrefix(scope);
 return [...packingPending].filter(([key])=>key.startsWith(prefix));
}
function readPacking(scope,items){
 let savedReadable=true;
 try{
  // Keep the old data as a read-only fallback. Each changed item has its own key;
  // independent items can be saved by different tabs without rewriting a shared map.
  const storedLegacy=localStorage.getItem(prepKey);
  let legacy=null;
  if(storedLegacy)try{legacy=JSON.parse(storedLegacy)}catch{}
  const defaults=new Set(Array.isArray(legacy?.[scope])?legacy[scope]:[]);
  for(const item of items){
   const key=packingItemKey(scope,item),saved=localStorage.getItem(key);
   packingKnown.set(key,saved==='1'||(saved!=='0'&&defaults.has(item)));
  }
 }catch{savedReadable=false}
 prepStorageFailed=!savedReadable;
 const checked=new Set();
 for(const item of items){
  const key=packingItemKey(scope,item);
  if(packingPending.has(key))prepStorageFailed=true;
  if((packingPending.get(key)??packingKnown.get(key))===true)checked.add(item);
 }
 return checked;
}
function writePackingItem(key,value){
 try{
  localStorage.setItem(key,value?'1':'0');
  packingPending.delete(key);
  packingKnown.set(key,value);
 }catch{packingPending.set(key,value)}
}
function editPacking(scope,values,checked){
 for(const item of values)writePackingItem(packingItemKey(scope,item),checked);
}
function packingInputs(){return [...document.querySelectorAll('#packing input[type="checkbox"]')]}
function syncPackingControls(){
 const inputs=packingInputs(),checked=readPacking(scopedPackingKey(),inputs.map(input=>input.value));
 let changed=false;
 for(const input of inputs){
  const next=checked.has(input.value);
  if(next!==input.checked){input.checked=next;changed=true}
 }
 updatePackedCount();
 return changed;
}
function setPackingSync(message){
 const status=$('#packSyncStatus');
 if(status&&status.textContent!==message)status.textContent=message;
}
function retryPackingSave(){
 const retry=$('#retryPackSave'),focused=retry===document.activeElement;
 for(const [key,value] of pendingPackingScope(scopedPackingKey()))writePackingItem(key,value);
 syncPackingControls();
 if(prepStorageFailed){
  setPackingSync('Could not save this list yet. Your edits are still in this tab.');
 }else{
  setPackingSync('These changes are now saved in this browser.');
  if(focused)revealAtlasAction($('#packCount'),$('#packSaveCard'));
 }
}
window.addEventListener('storage',event=>{
 if(page!=='Essentials'||!$('#packCount'))return;
 const key=event.key;
 if(key!==null&&key!==prepKey&&!key.startsWith(packingScopePrefix(scopedPackingKey())))return;
 if(syncPackingControls())setPackingSync('Updated from another tab.');
});
function packingResetMessage(verb,count){
 const detail=verb+' '+count+' '+(count===1?'checkmark':'checkmarks')+'.';
 return prepStorageFailed?detail+' This change was not saved in this browser.':detail;
}
function showPackingResetStatus(message){
 const status=$('#packResetStatus'),recovery=$('#packRecovery');
 if(!status||!recovery)return;
 recovery.hidden=!message;
 status.textContent=message;
}
function markPacked(input){
 const key=scopedPackingKey();
 editPacking(key,[input.value],input.checked);
 if(prepUndo?.key===key)prepUndo=null;
 syncPackingControls();
 showPackingResetStatus('');
 setPackingSync('');
}
function updatePackedCount(){
 const inputs=packingInputs(),done=inputs.filter(i=>i.checked).length;
 const count=done+' / '+inputs.length+' packed',complete=done===inputs.length;
 const status=prepStorageFailed?'Not saved in this browser. Download the packing list to keep a copy.':complete?'Packing list complete':done?'Saved on this device':'No items checked yet';
 // Avoid re-announcing unchanged text when a background tab checks another item.
 for(const id of ['packCount','prepQuickCount'])if($('#'+id).textContent!==count)$('#'+id).textContent=count;
 $('#packProgress').max=Math.max(inputs.length,1);$('#packProgress').value=done;
 $('#packing').classList.toggle('atlas-pack-complete',complete);
 if($('#packStatus').textContent!==status)$('#packStatus').textContent=status;
 $('#packStatus').classList.toggle('atlas-pack-volatile',prepStorageFailed);
 $('#undoPackedAction').hidden=prepUndo?.key!==scopedPackingKey();
 $('#retryPackSave').hidden=!pendingPackingScope(scopedPackingKey()).length;
}
function resetPacked(){
 const key=scopedPackingKey(),inputs=packingInputs();
 const shown=inputs.filter(input=>input.checked).map(input=>input.value);
 const saved=readPacking(key,inputs.map(input=>input.value));
 const values=shown.filter(item=>saved.has(item));
 if(!values.length){
  syncPackingControls();
  if(prepUndo?.key===key){revealAtlasAction($('#undoPackedAction'),$('#packRecovery'));return;}
  showPackingResetStatus(saved.size?'This list changed in another tab. Review the current checkmarks.':'No checkmarks to clear.');
  revealAtlasAction($('#resetPackedAction'),$('#packActions'));
  return;
 }
 prepUndo={key,values};
 editPacking(key,values,false);
 syncPackingControls();
 setPackingSync('');
 showPackingResetStatus(packingResetMessage('Cleared',values.length));
 revealAtlasAction($('#undoPackedAction'),$('#packRecovery'));
 storeNavigation();
}
function undoPacked(){
 const key=scopedPackingKey();
 if(prepUndo?.key!==key)return;
 const checked=readPacking(key,packingInputs().map(input=>input.value));
 const values=prepUndo.values.filter(item=>!checked.has(item));
 prepUndo=null;
 editPacking(key,values,true);
 syncPackingControls();
 setPackingSync('');
 showPackingResetStatus(values.length?packingResetMessage('Restored',values.length):'These checkmarks are already on this list.');
 revealAtlasAction($('#resetPackedAction'),$('#packActions'));
 storeNavigation();
}
function pack(){
 const c=cBy(selected),{month,category,place}=prepContext,p=placeBy(place);
 const local=PLACE_FIELD_NOTES[p?.id],route=ROUTE_PREPARATION[p?.id];
 const gear=currentPackingItems(p,category).filter(item=>!prepBasics.includes(item));
 const checked=readPacking(scopedPackingKey(),[...gear,...prepBasics]);
 const group=(title,items)=>`<fieldset class="atlas-pack-group"><legend>${title}</legend>${items.map(item=>`<label><input type="checkbox" value="${esc(item)}" ${checked.has(item)?'checked':''} onchange="markPacked(this)"><span>${esc(item)}</span></label>`).join('')}</fieldset>`;
 $('#packing').innerHTML=`<div class="atlas-prep-workspace"><section class="atlas-prep-check card pad" aria-labelledby="packTitle"><div class="eyebrow">02 / Pack your bag</div><h2 id="packTitle" tabindex="-1">${esc(prepContext.itinerary?'Whole itinerary':p?.name||(category==='all'?'Any activity':catName(category)))}</h2><div class="atlas-pack-progress" id="packSaveCard"><div><p aria-live="polite" id="packCount" tabindex="-1" class="atlas-prep-count"></p><span class="atlas-pack-scope-month">${esc(MONTHS[month-1])}</span></div><progress id="packProgress" value="0" max="1" aria-label="Packing progress"></progress>
 <div class="atlas-pack-save-line"><span id="packStatus" role="status"></span><button type="button" id="retryPackSave" onclick="retryPackingSave()" hidden>Retry saving</button></div><span id="packSyncStatus" role="status"></span></div>
 <div class="atlas-prep-items">${gear.length?group(prepContext.itinerary?'For your scheduled stops':'For this destination',gear):''}${group('Trip basics',prepBasics)}</div>
 <div id="packActions" class="atlas-pack-actions"><div class="eyebrow">Checklist tools</div><div class="atlas-pack-actions-buttons"><button type="button" onclick="exportPackingList()">Download packing list</button><button type="button" id="resetPackedAction" onclick="resetPacked()">Reset this list</button></div><div class="atlas-pack-recovery" id="packRecovery" hidden><p id="packResetStatus" role="status"></p><button type="button" id="undoPackedAction" class="rust" aria-describedby="packResetStatus" onclick="undoPacked()" hidden>Undo reset</button></div></div></section>
 <section class="atlas-prep-season card pad" aria-labelledby="prepSeasonTitle"><div class="eyebrow">03 / ${esc(c.name)} field notes</div><h2 id="prepSeasonTitle">${esc(MONTHS[month-1])}</h2>
 <p class="atlas-prep-season-status">${c.months.includes(month)?'Within the broadly suggested months':'Outside the broadly suggested months'}</p><p>${esc(c.seasonNote)}</p><p class="fine">Not a site forecast. Check local conditions and opening times close to departure.</p>
 ${local?.check?`<div class="atlas-prep-local"><p><b>${esc(p.name)}:</b> ${esc(local.check)}</p>${fieldSource(local.source,local.label)}</div>`:''}
 ${route?`<div class="atlas-prep-local"><p>${esc(route.note)}</p></div>`:''}</section></div>${preparationSources(c,p,false)}`;
 updatePackedCount();
 if(prepUndo?.key===scopedPackingKey())showPackingResetStatus(packingResetMessage('Cleared',prepUndo.values.length));
}

let collectionScope='';
function collectionHistory(){
 if(page!=='My Collection')return null;
 return {scope:collectionScope,focus:document.activeElement?.dataset?.savedTripFocus};
}
function restoreCollectionFocus(snapshot){
 const el=snapshot?.focus&&[...document.querySelectorAll('[data-saved-trip-focus]')].find(x=>x.dataset.savedTripFocus===snapshot.focus);
 revealAtlasAction(el);
 return Boolean(el&&document.activeElement===el);
}
function reorderCollectionStart(id){
 if(page!=='My Collection')return;
 const p=placeBy(id),ids=p?countryShortlist(p.countryId):[];
 if(!ids.includes(id)||ids[0]===id)return;
 const first=tripShortlist.indexOf(ids[0]),next=tripShortlist.filter(stop=>stop!==id);
 next.splice(first,0,id);
 try{localStorage.setItem(tripShortlistKey,JSON.stringify(next));}
 catch{setShortlistMessage($('#shortlistStatus'),'Starting stop unchanged. This browser could not save the shortlist.',true);return;}
 const top=window.scrollY;
 tripShortlist=next;collection();
 window.scrollTo({top,behavior:'instant'});
 const button=[...document.querySelectorAll('[data-saved-trip-focus]')].find(el=>el.dataset.savedTripFocus==='shortlist-guide-'+id);
 revealAtlasAction(button,button?.closest('li'));
 setShortlistMessage($('#shortlistStatus'),p.name+' is the starting stop. The planner will begin in '+p.city+'.');
 storeNavigation();
}
function resumeCollectionTrip(id,trigger){
 if(page!=='My Collection'||!readSavedItinerary(id))return;
 trigger.focus({preventScroll:true});
 navigateAtlas({page:'Trip Planner',id},{savedTrip:id});
}
function calculateSavedRoute(saved){
 const c=cBy(saved.country),f=saved.fields;
 const input=plannerTripInput(c,{hub:f.hub,days:+f.days,mode:f.routeMode,maxHubs:+f.maxHubs,focus:f.focus,people:+f.people,month:+f.planMonth,anchor:f.planAnchor,peoplePerRoom:+f.room,reservePercent:+f.reserve,transferAllowance:+f.transfer,interests:saved.interests,mustVisit:saved.mustVisit});
 return AtlasItinerary.planItinerary(input);
}
function downloadCollectionTrip(id){
 if(page!=='My Collection')return;
 const saved=readSavedItinerary(id);
 if(!saved)return;
 const {route,costs,transferTotal}=calculateSavedRoute(saved),f=saved.fields;
 downloadItinerary(formatItinerary(cBy(id),route,+f.days,+f.people,+f.planMonth,costs[f.tier].total,transferTotal,saved.interests,saved.mustVisit));
}
function prepareCollectionTrip(id,trigger){
 if(page!=='My Collection')return;
 const saved=readSavedItinerary(id);
 if(!saved)return;
 const {route}=calculateSavedRoute(saved),f=saved.fields,stops=itineraryStops(route);
 trigger.focus({preventScroll:true});
 openPreparation(id,'',+f.planMonth,f.focus,stops);
}
let removedTrip=null, collectionTripResult=null;
function revealAtlasAction(control,region=control,anchorTop=null){
 if(!control||!region)return;
 // Keep the control and its local context between the sticky header and phone shortcuts.
 const rect=control.getBoundingClientRect();
 const position=(el)=>el?.getBoundingClientRect();
 const header=position(document.querySelector('body > header')), footer=position($('#mobileNav'));
 const top=header&&header.right>rect.left&&header.left<rect.right?Math.max(0,header.bottom):0;
 const bottom=footer?.height?Math.min(innerHeight,footer.top):innerHeight;
 const context=region.getBoundingClientRect(), target=context.height<=bottom-top-16?context:rect;
 if(Number.isFinite(anchorTop)&&rect.height+16<=bottom-top){
  const destination=Math.max(top+8+rect.top-target.top,Math.min(anchorTop,bottom-8+rect.top-target.bottom));
  if(Math.abs(rect.top-destination)>0.5)window.scrollTo({top:window.scrollY+rect.top-destination,behavior:'instant'});
 }else if(target.top<top+8||target.bottom>bottom-8){
  window.scrollTo({top:window.scrollY+(target.top+target.bottom-top-bottom)/2,behavior:'instant'});
 }
 control.focus({preventScroll:true});
}
function removeCollectionTrip(id,trigger){
 if(page!=='My Collection')return;
 const saved=readSavedItinerary(id);
 if(!saved)return;
 try{localStorage.removeItem(planStateKey+id);}
 catch{
  const status=trigger?.closest('.collection-trip')?.querySelector('[data-trip-action-status]');
  if(status){
   status.textContent='This browser could not remove the saved trip.';
   revealAtlasAction(trigger,trigger.closest('.collection-trip-actions'));
  }
  return;
 }
 removedTrip=saved;
 collectionTripResult=null;
 collection();
 const undo=$('#undoCollectionTrip');
 revealAtlasAction(undo,undo?.closest('.collection-trip-notice'));
 storeNavigation();
}
function undoCollectionTrip(){
 if(page!=='My Collection'||!removedTrip)return;
 const trip=removedTrip,id=trip.country,key=planStateKey+id;
 let conflict;
 try{
  conflict=localStorage.getItem(key)!==null;
  if(!conflict)localStorage.setItem(key,JSON.stringify(trip));
 }catch{
  const status=$('#collectionTripStatus'),undo=$('#undoCollectionTrip');
  if(status)status.textContent='This browser could not restore the saved trip. You can try again.';
  revealAtlasAction(undo,undo?.closest('.collection-trip-notice'));
  return;
 }
 removedTrip=null;
 collectionTripResult={id,text:conflict?'A trip for '+cBy(id).name+' is already saved. It was not replaced.':cBy(id).name+' trip restored.'};
 collection();
 const status=$('#collectionTripStatus');
 const resume=[...document.querySelectorAll('[data-saved-trip-focus]')].find(el=>el.dataset.savedTripFocus===id);
 revealAtlasAction(resume||status,resume?.closest('.collection-trip-actions')||status);
 storeNavigation();
}
function collectionTripNotice(empty){
 const c=removedTrip&&cBy(removedTrip.country);
 if(c)return `<div class="collection-trip-notice"><span class="collection-trip-notice-icon" aria-hidden="true">${atlasIcon('calendar')}</span><div class="collection-trip-notice-copy"><div class="eyebrow">Saved itineraries</div><p id="collectionTripStatus" role="status">${esc(c.name)} trip removed from this browser.</p>${empty?'<small>No other saved itineraries.</small>':''}</div><button id="undoCollectionTrip" type="button" class="rust" aria-describedby="collectionTripStatus" onclick="undoCollectionTrip()">Undo removal</button></div>`;
 return collectionTripResult?`<p id="collectionTripStatus" class="collection-trip-result" role="status" tabindex="-1">${esc(collectionTripResult.text)}</p>`:'';
}
function collectionSavedItineraries(){
 return DATA.map(({id})=>readSavedItinerary(id)).filter(Boolean).sort((a,b)=>(b.savedAt||0)-(a.savedAt||0)||cBy(a.country).name.localeCompare(cBy(b.country).name));
}
function collectionShelfHeading(id,title,kicker,description,summary=''){
 const section=id==='collectionShortlistTitle'?'shortlist':id==='collectionTripsTitle'?'trips':'bookmarks';
 return `<div class="collection-${section}-head collection-shelf-heading"><div class="collection-heading-copy"><div class="eyebrow">${kicker}</div><h2 id="${id}" tabindex="-1" data-saved-trip-focus="shelf-${section}">${title}</h2><p class="fine">${description}</p></div><div class="collection-shelf-tools">${summary?'<span class="collection-shortlist-summary">'+summary+'</span>':''}<button type="button" class="collection-overview-return" aria-controls="collectionTitle" onclick="jumpCollectionShelf('collectionTitle')">Collection overview <span aria-hidden="true">↑</span></button></div></div>`;
}
function collectionEmpty(icon,title,text,id,label,destination){
 return `<div class="card collection-empty"><div class="collection-empty-icon" aria-hidden="true">${atlasIcon(icon)}</div><div><h3>${title}</h3><p>${text}</p></div><button id="${id}" data-saved-trip-focus="${id}" type="button" class="rust" onclick="this.focus({preventScroll:true});go('${destination}')">${actionLabel(label)}</button></div>`;
}
function collectionFeature(groups,trips){
 if(!atlasPhotosEnabled)return null;
 for(const id of tripShortlist){
  const p=placeBy(id),photo=p&&atlasPhoto(cBy(p.countryId),p);
  if(photo)return {photo,caption:p.name,source:'On your shortlist'};
 }
 for(const group of groups){
  for(const p of group.places){
   const photo=atlasPhoto(group.country,p);
   if(photo)return {photo,caption:p.name,source:'Your bookmarks'};
  }
  if(group.guide){
   const photo=atlasPhoto(group.country);
   if(photo)return {photo,caption:group.country.name,source:'Your bookmarked guide · Country photograph'};
  }
 }
 for(const trip of trips){
  const c=cBy(trip.country),photo=atlasPhoto(c);
  if(photo)return {photo,caption:c.name,source:'Your saved itinerary · Country photograph'};
 }
 return null;
}
function collectionOverview(groups,trips,guideCount,placeCount){
 const feature=collectionFeature(groups,trips);
 const index=[
  ['Shortlisted stops',tripShortlist.length,'Shortlist places for your next route','route','collectionShortlistTitle'],
  ['Saved itineraries',trips.length,'Pack, resume or export your trips','calendar','collectionTripsTitle'],
  ['Bookmarks',guideCount+placeCount,'Revisit your places and guides','photo-spots','collectionBookmarksTitle']
 ];
 const nav=index.map(([label,count,copy,icon,id])=>`<button type="button" aria-controls="${id}" onclick="jumpCollectionShelf('${id}')">${atlasIcon(icon)}<strong>${count}</strong><span>${label}</span><small>${copy}</small></button>`).join('');
 return `<section class="collection-hero${feature?' has-collection-photo':''}" aria-labelledby="collectionTitle"><div class="collection-overview-copy"><div class="eyebrow">Atlas / Personal travel notebook</div><h1 id="collectionTitle" tabindex="-1" data-saved-trip-focus="overview">My Collection</h1><p>Keep places for later and turn your shortlist into a trip.</p><span class="collection-local-note">${atlasIcon('culture')} Saved in this browser</span></div>${feature?`<figure class="collection-overview-photo">${photoImage(feature.photo,'',true,false,true)}<figcaption><span class="eyebrow">${esc(feature.source)}</span><strong>${esc(feature.caption)}</strong>${photoCredit(feature.photo)}</figcaption></figure>`:''}<nav class="collection-totals" aria-label="Collection sections">${nav}</nav></section>`;
}
function savedTripsShelf(trips){
 const resultInCard=trips.some(trip=>trip.country===collectionTripResult?.id);
 const tiles=trips.map(({country,fields,estimate})=>{
  const c=cBy(country), exact=ATLAS_PHOTOS.find(x=>x.country===country&&placeBy(x.place)?.city===fields.hub),photo=atlasPhotosEnabled&&(exact||atlasPhoto(c));
  const media=photo?photoImage(photo,'',trips.length!==1,true):profileArt(c,null,false);
  const title=fields.hub||c.name,timing=MONTHS[+fields.planMonth-1]+' · '+fields.days+' '+(+fields.days===1?'day':'days')+' · '+fields.people+' '+(+fields.people===1?'traveller':'travellers');
  return `<article class="card collection-trip" data-collection-trip="${esc(country)}"><div class="collection-trip-cover"><div class="collection-trip-image" aria-hidden="true">${media}</div>${photo&&!exact?'<span class="collection-trip-photo-kind">Country photo</span>':''}<div class="collection-trip-destination"><div class="eyebrow">${esc(c.name)} · Saved itinerary</div><h3>${esc(title)}</h3></div></div><div class="collection-trip-content"><div class="collection-trip-timing">${atlasIcon('calendar')}${esc(timing)}</div><p class="fine">${esc(catName(fields.tier))} · ${fields.routeMode==='single'?'Single hub':fields.routeMode==='rail'?'Verified rail links only':'Multiple cities · custom'}</p>${estimate===null?'':`<div class="collection-trip-quote"><small>Group estimate when saved · no airfare</small><strong>${rub(estimate)}</strong></div>`}<div class="collection-trip-actions"><button type="button" class="rust" data-saved-trip-focus="${esc(country)}" aria-label="Resume trip in ${esc(c.name)}" onclick="resumeCollectionTrip('${esc(country)}',this)">${actionLabel('Resume trip')}</button><button type="button" aria-label="Prepare trip in ${esc(c.name)}" data-saved-trip-focus="prepare-${esc(country)}" onclick="prepareCollectionTrip('${esc(country)}',this)">Packing list</button><button type="button" aria-label="Download trip in ${esc(c.name)}" onclick="downloadCollectionTrip('${esc(country)}')">Download</button><button type="button" class="collection-trip-remove" aria-label="Remove trip in ${esc(c.name)}" onclick="removeCollectionTrip('${esc(country)}',this)">Remove</button><p class="collection-trip-result" data-trip-action-status role="status"${collectionTripResult?.id===country?' id="collectionTripStatus"':''}>${collectionTripResult?.id===country?esc(collectionTripResult.text):''}</p></div>${photo?`<div class="collection-trip-credit">${exact?'Base city photograph':'Country photograph · not the base city'}<br>${photoCredit(photo)}</div>`:'<div class="collection-trip-credit">Atlas illustration</div>'}</div></article>`;
 });
 return `<section class="collection-trips section" aria-labelledby="collectionTripsTitle">${collectionShelfHeading('collectionTripsTitle','Your planned trips','02 / Saved itineraries','Resume a trip, open its packing list or export it. You can save one trip per country in this browser.')}${!resultInCard?collectionTripNotice(!trips.length):''}<div class="collection-trips-grid" data-count="${trips.length}">${tiles.join('')}</div>${!trips.length&&!removedTrip?collectionEmpty('calendar','No saved itineraries yet','Create a route and select Save itinerary when it’s ready.','collectionEmptyPlanner','Start a trip plan','Trip Planner'):''}</section>`;
}

function collectionGroups(){
 const groups=new Map();
 for(const id of new Set(saved)){
  const place=placeBy(id),c=cBy(place?.countryId??id);
  if(!c)continue;
  if(!groups.has(c.id))groups.set(c.id,{country:c,guide:false,places:[]});
  const group=groups.get(c.id);
  if(place)group.places.push(place);else group.guide=true;
 }
 return [...groups.values()].sort((a,b)=>a.country.name.localeCompare(b.country.name));
}
function selectCollectionCountry(id){
 collectionScope=id;collection();
 revealAtlasAction($('#collectionCountry'),$('.collection-tools'));storeNavigation();
}
function refreshCollectionAfterSave(id){
 const buttons=[...document.querySelectorAll('.collection-group [data-save]')];
 const prev=buttons.findIndex(x=>x.dataset.save===id);
 const wasFocused=buttons.includes(document.activeElement);
 collection();
 if(wasFocused){
  const remaining=[...document.querySelectorAll('.collection-group [data-save]')];
  revealAtlasAction(remaining[Math.min(Math.max(0,prev),remaining.length-1)]||$('#collectionCountry')||$('#collectionExplore'));
 }
}
let collectionThumbObserver=null;
function stopCollectionThumbs(){
 collectionThumbObserver?.disconnect();
 collectionThumbObserver=null;
}
function collectionPostcard(c,p=null,usePhoto=true){
 const item=p||c, photo=usePhoto&&atlasPhoto(c,p);
 const type=p?'Place postcard':'Country guide';
 const action=p?'openPlace':'openCountry';
 return `<article class="card tile collection-postcard" data-collection-id="${item.id}">
  ${art(c,p,usePhoto,true,true)}
  <div class="collection-postcard-caption">
   <div class="eyebrow">${type} · ${esc(p?catName(p.category):c.region)}</div>
   <h3><button class="catalog-guide-open" type="button" aria-label="Explore ${esc(item.name)}" data-saved-trip-focus="bookmark-guide-${esc(item.id)}" onclick="${action}('${item.id}',this)">${esc(item.name)}</button></h3>
   <p>${esc(p?p.city+' · '+c.name:c.places.length+' places in the guide')}</p>
   ${p?shortlistToggleMarkup(p,'data-saved-trip-focus="bookmark-save-'+p.id+'"'):''}
   ${atlasPhotosEnabled&&photo?photoCredit(photo):''}
  </div>
 </article>`;
}
function collectionShortlistShelf(){
 const groups=DATA.map(c=>({c,ids:countryShortlist(c.id)})).filter(g=>g.ids.length);
 const total=groups.reduce((n,g)=>n+g.ids.length,0);
 const description='Choose the first stop to set the starting city. This won’t change a saved itinerary.';
 const head=collectionShelfHeading('collectionShortlistTitle','Trip shortlists','01 / Saved stops',description,`${total} ${total===1?'stop':'stops'} · ${groups.length} ${groups.length===1?'country':'countries'}`);
 const empty=collectionEmpty('route','No stops shortlisted yet','Open a place and choose Add to shortlist to keep it for a future route.','collectionEmptyStops','Find places to shortlist','Explore');
 return `<section class="section collection-shortlists" aria-labelledby="collectionShortlistTitle">${head}${groups.length?'':empty}<div class="collection-shortlist-grid">${groups.map(({c,ids})=>{
  const stop=placeBy(ids[0]),photos=atlasPhotosEnabled?ids.map(id=>atlasPhoto(c,placeBy(id))).filter(Boolean):[],photo=photos[0];
  const cityCount=new Set(ids.map(id=>placeBy(id).city)).size;
  return `<article class="card collection-shortlist-card" data-shortlist-board="${esc(c.id)}"><div class="collection-shortlist-art"><div class="collection-board-image" aria-hidden="true">${photo?photoImage(photo,'',false,true):profileArt(c,stop,false)}</div><div class="collection-board-label"><div class="eyebrow">${esc(c.region)} / ${ids.length} ${ids.length===1?'stop':'stops'}</div><h3>${esc(c.name)}</h3><div>${esc(stop.city)} start · ${cityCount} ${cityCount===1?'city':'cities'}</div></div></div><div class="collection-board-body"><ol>${ids.map((id,index)=>{
   const p=placeBy(id),img=atlasPhotosEnabled&&atlasPhoto(c,p);
   return `<li data-board-stop="${esc(id)}"><div class="collection-board-stop-photo" aria-hidden="true">${img?photoImage(img,'',true,true):atlasIcon(p.category)}</div><div class="collection-board-stop-copy"><div class="eyebrow">${index===0?'Starting stop':String(index+1).padStart(2,'0')} · ${esc(p.city)}</div><button type="button" class="shortlist-collection-guide" data-saved-trip-focus="shortlist-guide-${esc(id)}" onclick="openPlace('${esc(id)}',this)">${esc(p.name)}</button></div><div class="collection-board-stop-actions">${index>0?`<button type="button" class="collection-board-priority" aria-label="Make ${esc(p.name)} the first stop" onclick="reorderCollectionStart('${esc(id)}')">Make first</button>`:''}${shortlistToggleMarkup(p,'data-saved-trip-focus="shortlist-save-'+id+'"')}</div></li>`;
  }).join('')}</ol><div class="collection-board-footer"><button class="rust" type="button" data-shortlist-launch="${esc(c.id)}" data-saved-trip-focus="shortlist-${esc(c.id)}" onclick="startShortlistPlan(this.dataset.shortlistLaunch,this)">${actionLabel('Plan shortlist ('+ids.length+')')}</button>${photos.length?`<details class="collection-board-credits"><summary>Photo credits (${photos.length})</summary><div>${photos.map(photoCredit).join('')}</div></details>`:''}</div></div></article>`;
 }).join('')}</div></section>`;
}
function jumpCollectionShelf(id){
 if(page!=='My Collection'||!['collectionTitle','collectionShortlistTitle','collectionTripsTitle','collectionBookmarksTitle'].includes(id))return;
 const title=$('#'+id);
 if(!title)return;
 revealAtlasAction(title,title.closest('.collection-heading-copy,.collection-overview-copy')||title,0);
 storeNavigation();
}
function collection(){
 stopCollectionThumbs();
 const groups=collectionGroups();
 if(collectionScope&&!groups.some(g=>g.country.id===collectionScope))collectionScope='';
 const shown=collectionScope?groups.filter(g=>g.country.id===collectionScope):groups;
 const guideCount=groups.filter(g=>g.guide).length,placeCount=groups.reduce((n,g)=>n+g.places.length,0),trips=collectionSavedItineraries();
 const intro=collectionOverview(groups,trips,guideCount,placeCount);
 const tripShelf=savedTripsShelf(trips);
 const bookmarks=collectionShelfHeading('collectionBookmarksTitle','Bookmarks','03 / Photo notes',guideCount+' '+(guideCount===1?'guide':'guides')+' · '+placeCount+' '+(placeCount===1?'place':'places'));
 const empty=collectionEmpty('photo-spots','No bookmarks yet','Use the heart on a country or place card to save it here.','collectionExplore','Explore destinations','Explore');
 $('#app').innerHTML=intro+shortlistStatusMarkup()+collectionShortlistShelf()+tripShelf+bookmarks+(!groups.length?empty:`<div class="collection-tools"><label>Show country<select id="collectionCountry" data-saved-trip-focus="bookmark-filter" onchange="selectCollectionCountry(this.value)"><option value="">All countries</option>${groups.map(g=>`<option value="${g.country.id}" ${g.country.id===collectionScope?'selected':''}>${esc(g.country.name)}</option>`).join('')}</select></label><p class="fine" role="status">Showing ${shown.length} of ${groups.length} ${groups.length===1?'country':'countries'}</p></div>`+shown.map(g=>{
  const c=g.country,count=g.places.length;
  return `<section class="collection-group" aria-labelledby="collection-${c.id}"><div class="collection-group-head"><div><div class="eyebrow">${esc(c.region)} · ${count} saved ${count===1?'place':'places'}${g.guide?' · Guide saved':''}</div><h2 id="collection-${c.id}">${esc(c.name)}</h2></div><div class="collection-group-actions">${btn('Country guide',`openCountry('${c.id}')`)}${btn('Plan this trip',`navigateAtlas({page:'Trip Planner',id:'${c.id}'})`,'rust')}</div></div><div class="collection-grid">${(g.guide?collectionPostcard(c,null,!g.places.some(p=>p.id===atlasPhoto(c)?.place)):'')+g.places.map(p=>collectionPostcard(c,p)).join('')}</div></section>`;
 }).join(''));
 collectionThumbObserver=observeDeferredPhotos($('#app'));
}
applyAtlasTheme();initPhotoViewer();initAtlasNavigation();
