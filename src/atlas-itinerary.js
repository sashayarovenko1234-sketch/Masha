// Pure routing and planning logic. It uses only coordinates, categories and budget inputs.
const AtlasItinerary = (({calculateBudget, integer, money}) => {
  function distanceKm(a,b){const rad=Math.PI/180,dl=(b.lat-a.lat)*rad,dn=(b.lon-a.lon)*rad,x=Math.sin(dl/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dn/2)**2;return Math.round(6371*2*Math.asin(Math.sqrt(Math.min(1,x))))}
  function buildRoute(country,hub,days,mode,cap,focus){
    const groups=[...new Set(country.places.map(p=>p.city))].map(city=>{const items=country.places.filter(p=>p.city===city).sort((a,b)=>Number(b.category===focus)-Number(a.category===focus));return {city,lat:items[0].lat,lon:items[0].lon,items}});
    const first=groups.find(g=>g.city===hub)||groups[0];if(!first)return {stops:[],schedule:[],legs:[]};
    const stops=[first],remaining=groups.filter(g=>g!==first),max=mode==="multi"?Math.min(cap,groups.length,Math.floor((days+1)/3)||1):1;
    while(stops.length<max&&remaining.length){const previous=stops[stops.length-1];remaining.sort((a,b)=>distanceKm(previous,a)-distanceKm(previous,b));stops.push(remaining.shift())}
    const legs=stops.slice(1).map((g,i)=>({from:stops[i].city,to:g.city,km:distanceKm(stops[i],g)}));
    const usable=days-legs.length,base=Math.floor(usable/stops.length),extra=usable%stops.length,schedule=[];
    stops.forEach((g,i)=>{if(i)schedule.push({city:g.city,transfer:legs[i-1],items:[]});for(let j=0;j<base+(i<extra?1:0);j++)schedule.push({city:g.city,items:g.items.slice(j*2,j*2+2)})});
    return {stops,schedule,legs};
  }

  // Adds domestic intercity allowances without mutating the proposed cost rates.
  function planItinerary({country, hub, days, mode, maxHubs, focus, people, peoplePerRoom, reservePercent, transferAllowance, ratesByTier}) {
    integer(days, 'days', 1, 365);
    integer(maxHubs, 'maxHubs', 1, 100);
    money(transferAllowance, 'transferAllowance');
    const route = buildRoute(country, hub, days, mode, maxHubs, focus);
    const transferPerPerson = transferAllowance * route.legs.length;
    const costs = Object.fromEntries(Object.entries(ratesByTier).map(([tier, rates]) => [
      tier, calculateBudget({days, people, peoplePerRoom, reservePercent, rates: {
        ...rates, oneTimePerPerson: (rates.oneTimePerPerson ?? 0) + transferPerPerson
      }})
    ]));
    return {route, costs, transferTotal: transferPerPerson * people};
  }
  return Object.freeze({planItinerary});
})(typeof module !== 'undefined' && module.exports ? require('./atlas-budget.js') : AtlasBudget);
if (typeof module !== 'undefined' && module.exports) module.exports = AtlasItinerary;
