// Pure routing and planning logic. It uses only coordinates, categories and budget inputs.
const AtlasItinerary = (({calculateBudget, integer, money}) => {
  function distanceKm(a,b){const rad=Math.PI/180,dl=(b.lat-a.lat)*rad,dn=(b.lon-a.lon)*rad,x=Math.sin(dl/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dn/2)**2;return Math.round(6371*2*Math.asin(Math.sqrt(Math.min(1,x))))}
  const sheltered=new Set(['culture','food','sightseeing','nightlife']);
  function seasonFit(country,month){
    if(!Array.isArray(country.months)||!country.months.length||!Number.isInteger(month)||month<1||month>12)return null;
    return country.months.includes(month);
  }
  function buildRoute(country,hub,days,mode,cap,focus,month,anchor){
    const inSeason=seasonFit(country,month);
    const score=p=>Number(p.id!=null&&p.id===anchor)*100+Number(p.category===focus)*10+Number(focus==='all'&&inSeason===false&&sheltered.has(p.category));
    const groups=[...new Set(country.places.map(p=>p.city))].map(city=>{
      const items=country.places.filter(p=>p.city===city);
      const {lat,lon}=items[0]; // itinerary order must not move the approximate city pin
      items.sort((a,b)=>score(b)-score(a));
      return {city,lat,lon,items};
    });
    const first=groups.find(g=>g.city===hub)||groups[0];if(!first)return {stops:[],schedule:[],legs:[]};
    const stops=[first],remaining=groups.filter(g=>g!==first),max=mode==="multi"?Math.min(cap,groups.length,Math.floor((days+1)/3)||1):1;
    while(stops.length<max&&remaining.length){const previous=stops[stops.length-1];remaining.sort((a,b)=>distanceKm(previous,a)-distanceKm(previous,b));stops.push(remaining.shift())}
    const legs=stops.slice(1).map((g,i)=>({from:stops[i].city,to:g.city,km:distanceKm(stops[i],g)}));
    const usable=days-legs.length,base=Math.floor(usable/stops.length),extra=usable%stops.length,schedule=[];
    stops.forEach((g,i)=>{if(i)schedule.push({city:g.city,transfer:legs[i-1],items:[]});for(let j=0;j<base+(i<extra?1:0);j++)schedule.push({city:g.city,items:g.items.slice(j*2,j*2+2)})});
    return {stops,schedule,legs};
  }

  // Adds domestic intercity allowances without mutating the proposed cost rates.
  function planItinerary({country, hub, days, mode, maxHubs, focus, month, anchor, people, peoplePerRoom, reservePercent, transferAllowance, ratesByTier}) {
    integer(days, 'days', 1, 365);
    integer(maxHubs, 'maxHubs', 1, 100);
    money(transferAllowance, 'transferAllowance');
    const route = buildRoute(country, hub, days, mode, maxHubs, focus, month, anchor);
    const transferPerPerson = transferAllowance * route.legs.length;
    const costs = Object.fromEntries(Object.entries(ratesByTier).map(([tier, rates]) => [
      tier, calculateBudget({days, people, peoplePerRoom, reservePercent, rates: {
        ...rates, oneTimePerPerson: (rates.oneTimePerPerson ?? 0) + transferPerPerson
      }})
    ]));
    return {route, costs, transferTotal: transferPerPerson * people};
  }
  // Estimates only: shortlist alternative configurations without silently
  // changing either the departure hub, travel days, or number of travellers.
  function itineraryOptions(input,{tier,limit,selectedPlan}){
    money(limit,'limit');
    const order=['economy','comfort','premium'],options=[];
    const modes=['single','multi'];
    const ids=new Set();
    for(const mode of modes){
      const plan=mode===input.mode&&selectedPlan?selectedPlan:planItinerary({...input,mode});
      // Don't propose long hops as ready-made routes: we don't have verified
      // transport timetables. Manual mode remains available with a disclaimer.
      if(!plan.route.stops.length||mode==='multi'&&(!plan.route.legs.length||plan.route.legs.some(l=>l.km>650)))continue;
      for(const style of order){
        const cost=plan.costs[style];
        if(!cost)continue;
        const id=mode+':'+style;
        if(ids.has(id))continue;
        ids.add(id);
        const matching=plan.route.schedule.reduce((n,day)=>n+day.items.filter(p=>p.category===input.focus).length,0);
        options.push({id,mode,tier:style,total:cost.total,fit:limit>0?cost.total<=limit:null,plan,matching,
          modePenalty:mode===input.mode?0:1,tierPenalty:Math.abs(order.indexOf(tier)-order.indexOf(style))});
      }
    }
    const fitting=options.filter(o=>o.fit!==false);
    const preferred=(fitting.length?fitting:options).slice().sort((a,b)=>fitting.length
      ?a.modePenalty-b.modePenalty||a.tierPenalty-b.tierPenalty||b.matching-a.matching||a.total-b.total
      :a.total-b.total||a.modePenalty-b.modePenalty)[0];
    const cheapest=options.slice().sort((a,b)=>a.total-b.total)[0];
    const different=options.filter(o=>o.mode!==preferred?.mode).sort((a,b)=>Number(b.fit===true)-Number(a.fit===true)||a.tierPenalty-b.tierPenalty||a.total-b.total)[0];
    const next=options.filter(o=>o.id!==preferred?.id&&o.id!==cheapest?.id).sort((a,b)=>Number(b.fit===true)-Number(a.fit===true)||a.tierPenalty-b.tierPenalty||a.total-b.total)[0];
    return {options:[...new Map([preferred,cheapest,different,next].filter(Boolean).map(o=>[o.id,o])).values()].slice(0,3),
      season:seasonFit(input.country,input.month),fits:limit>0?fitting.length>0:null};
  }
  return Object.freeze({planItinerary,itineraryOptions,seasonFit});
})(typeof module !== 'undefined' && module.exports ? require('./atlas-budget.js') : AtlasBudget);
if (typeof module !== 'undefined' && module.exports) module.exports = AtlasItinerary;
