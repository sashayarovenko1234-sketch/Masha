// Pure routing and planning logic. It uses only coordinates, categories and budget inputs.
const AtlasItinerary = (({calculateBudget, integer, money}) => {
  function distanceKm(a,b){const rad=Math.PI/180,dl=(b.lat-a.lat)*rad,dn=(b.lon-a.lon)*rad,x=Math.sin(dl/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dn/2)**2;return Math.round(6371*2*Math.asin(Math.sqrt(Math.min(1,x))))}
  const sheltered=new Set(['culture','food','sightseeing','nightlife']);
  function seasonFit(country,month){
    if(!Array.isArray(country.months)||!country.months.length||!Number.isInteger(month)||month<1||month>12)return null;
    return country.months.includes(month);
  }
  function groundConnection(links,from,to){
    for(const entry of links){
      if(entry.from===from&&entry.to===to&&entry.url)return {operator:entry.operator,url:entry.url};
      if(entry.to===from&&entry.from===to&&entry.reverseUrl)return {operator:entry.operator,url:entry.reverseUrl};
    }
    return null;
  }
  function countRouteDays(route){
    const count={explore:0,transfer:0,flexible:0};
    for(const day of route.schedule)count[day.transfer?'transfer':day.items.length?'explore':'flexible']++;
    return count;
  }
  const SHORTLIST_LIMIT=8;
  function shortlistIds(country,ids){
    if(!Array.isArray(ids))return [];
    const known=new Set(country?.places?.map(p=>p.id)||[]);
    return [...new Set(ids.filter(id=>typeof id==='string'&&known.has(id)))].slice(0,SHORTLIST_LIMIT);
  }
  function shortlistCoverage(country,route,ids){
    const schedule=new Map(route.schedule.flatMap((day,i)=>day.items.map(p=>[p.id,i+1])));
    const cities=new Set(route.stops.map(x=>x.city));
    const places=new Map(country.places.map(p=>[p.id,p]));
    return shortlistIds(country,ids).map(id=>{
      const place=places.get(id),day=schedule.get(id);
      return {id,day:day??null,status:day?'scheduled':cities.has(place.city)?'no-room':'other-hub'};
    });
  }
  function buildRoute(country,hub,days,mode,cap,focus,month,anchor,groundLinks,interests,mustVisit){

    const inSeason=seasonFit(country,month);
    const priority=new Map(shortlistIds(country,mustVisit).map((id,i)=>[id,500-50*i]));
    const score=p=>Number(p.id!=null&&p.id===anchor)*1000+(priority.get(p.id)||0)+Number(p.category===focus)*10+Number(focus==='all'&&inSeason===false&&sheltered.has(p.category));
    const groups=[...new Set(country.places.map(p=>p.city))].map(city=>{
      const items=country.places.filter(p=>p.city===city);
      const {lat,lon}=items[0]; // itinerary order must not move the approximate city pin
      items.sort((a,b)=>score(b)-score(a));
      return {city,lat,lon,items};
    });
    const first=groups.find(g=>g.city===hub)||groups[0];if(!first)return {stops:[],schedule:[],legs:[]};
    const stops=[first],remaining=groups.filter(g=>g!==first),max=['multi','rail'].includes(mode)?Math.min(cap,groups.length,Math.floor((days+1)/3)||1):1;
    while(stops.length<max&&remaining.length){
      const previous=stops[stops.length-1];
      const next=remaining.filter(g=>mode!=='rail'||groundConnection(groundLinks,previous.city,g.city))
        .sort((a,b)=>distanceKm(previous,a)-distanceKm(previous,b))[0];
      if(!next)break;
      stops.push(next);remaining.splice(remaining.indexOf(next),1);
    }
    const legs=stops.slice(1).map((g,i)=>{
      const from=stops[i].city,to=g.city,ground=groundConnection(groundLinks,from,to);
      return {from,to,km:distanceKm(stops[i],g),...(ground?{ground}:{})};
    });
    const usable=days-legs.length,base=Math.floor(usable/stops.length),extra=usable%stops.length,schedule=[];
    const requested=new Set(Array.isArray(interests)?interests:[]),covered=new Set();
    function selectStops(items,count){
      if(!requested.size)return items;
      const available=items.slice(),ordered=[];
      const priority=p=>score(p)+Number(requested.has(p.category))*(covered.has(p.category)?15:35);
      while(available.length&&ordered.length<count){
        let index=0;
        for(let i=1;i<available.length;i++)if(priority(available[i])>priority(available[index]))index=i;
        const [picked]=available.splice(index,1);
        ordered.push(picked);covered.add(picked.category);
      }
      return ordered;
    }
    stops.forEach((g,i)=>{
      if(i)schedule.push({city:g.city,transfer:legs[i-1],items:[]});
      const stayDays=base+(i<extra?1:0),items=selectStops(g.items,stayDays*2);
      for(let j=0;j<stayDays;j++)schedule.push({city:g.city,items:items.slice(j*2,j*2+2)});
    });
    return {stops,schedule,legs};
  }

  // Adds domestic intercity allowances without mutating the proposed cost rates.
  function planItinerary({country, hub, days, mode, maxHubs, focus, month, anchor, people, peoplePerRoom, reservePercent, transferAllowance, ratesByTier, groundLinks=[], interests=[], mustVisit=[]}) {
    integer(days, 'days', 1, 365);
    integer(maxHubs, 'maxHubs', 1, 100);
    money(transferAllowance, 'transferAllowance');
    const route = buildRoute(country, hub, days, mode, maxHubs, focus, month, anchor, groundLinks, interests,mustVisit);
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
    const modes=['single','rail'];
    const ids=new Set();
    for(const mode of modes){
      const plan=mode===input.mode&&selectedPlan?selectedPlan:planItinerary({...input,mode});
      // A straight-line distance does not establish a ground connection.
      if(!plan.route.stops.length||mode==='rail'&&(!plan.route.legs.length||plan.route.legs.some(l=>!l.ground)))continue;
      for(const style of order){
        const cost=plan.costs[style];
        if(!cost)continue;
        const id=(mode==='rail'?'multi':mode)+':'+style;
        if(ids.has(id))continue;
        ids.add(id);
        const matching=plan.route.schedule.reduce((n,day)=>n+day.items.filter(p=>p.category===input.focus).length,0);
        options.push({id,mode,tier:style,total:cost.total,fit:limit>0?cost.total<=limit:null,plan,matching,dayCounts:countRouteDays(plan.route),
          modePenalty:mode===input.mode||mode==='rail'&&input.mode==='multi'?0:1,tierPenalty:Math.abs(order.indexOf(tier)-order.indexOf(style))});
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
      sameStyleModes:options.filter(o=>o.tier===tier),season:seasonFit(input.country,input.month),fits:limit>0?fitting.length>0:null};
  }
  return Object.freeze({planItinerary,itineraryOptions,seasonFit,countRouteDays,shortlistIds,shortlistCoverage,SHORTLIST_LIMIT});
})(typeof module !== 'undefined' && module.exports ? require('./atlas-budget.js') : AtlasBudget);
if (typeof module !== 'undefined' && module.exports) module.exports = AtlasItinerary;
