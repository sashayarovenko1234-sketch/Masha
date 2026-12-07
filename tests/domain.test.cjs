const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateBudget } = require('../src/atlas-budget.js');
const { planItinerary } = require('../src/atlas-itinerary.js');

test('counts seven room nights and eight days of meals, excluding airfare', () => {
 const result = calculateBudget({days:8, people:2, reservePercent:0, rates:{lodging:4000, food:875, airfare:50000}});
 assert.equal(result.nights, 7);
 assert.equal(result.rooms, 1);
 assert.equal(result.total, 42000);
 assert.equal(result.perPerson, 21000);
 assert.equal(result.perPersonPerDay, 2625);
});

test('one-day visit has no overnight cost and missing rates contribute zero', () => {
 const result = calculateBudget({days:1, people:1, reservePercent:0, rates:{lodging:4000, food:875}});
 assert.deepEqual(result.breakdown, {accommodation:0,food:875,localTransport:0,activities:0,other:0});
 assert.equal(result.total, 875);
});

test('rounds rooms up; applies shared/per-person charges and reserve once', () => {
 const result = calculateBudget({days:3,people:3,peoplePerRoom:2,reservePercent:10,
  rates:{lodging:1500,food:200,localTransport:100,localTransportShared:300,
   activities:100,oneTimePerPerson:200,oneTimeShared:100}});
 assert.equal(result.rooms,2);
 assert.deepEqual(result.breakdown,{accommodation:6000,food:1800,localTransport:1800,activities:900,other:700});
 assert.equal(result.subtotal,11200);
 assert.equal(result.reserve,1120);
 assert.equal(result.total,12320);
 assert.equal(result.perPersonPerDay,1368.89);
});

test('rejects invalid quantities, rates and reserve', () => {
 for(const patch of [{days:0},{nights:4},{people:1.5},{peoplePerRoom:0},{rates:{food:-1}},{rates:{food:Infinity}},{reservePercent:101}])
  assert.throws(()=>calculateBudget({days:3,people:3,...patch}),RangeError);
});

const country={places:Object.freeze([
 Object.freeze({id:'m1',city:'Base',lat:0,lon:0,category:'food'}),
 Object.freeze({id:'m2',city:'Base',lat:0,lon:0,category:'nature'}),
 Object.freeze({id:'m3',city:'Farther',lat:0,lon:3,category:'food'}),
 Object.freeze({id:'m4',city:'Nearby',lat:0,lon:1,category:'nature'})
])};
const defaults={country,hub:'Base',days:8,mode:'multi',maxHubs:3,focus:'nature',people:2,peoplePerRoom:2,reservePercent:0,transferAllowance:1000,ratesByTier:{comfort:{food:500,oneTimePerPerson:100},premium:{food:800}}};

test('multi-city route uses nearest hubs and reserves one day per transfer', () => {
 const {route,costs,transferTotal}=planItinerary(defaults);
 assert.deepEqual(route.stops.map(x=>x.city),['Base','Nearby','Farther']);
 assert.deepEqual(route.legs.map(x=>x.km),[111,222]);
 assert.equal(route.schedule.length,8);
 assert.equal(route.schedule.filter(x=>x.transfer).length,2);
 assert.equal(route.schedule[0].items[0].id,'m2');
 assert.equal(transferTotal,4000);
 assert.equal(costs.comfort.total,12200);
 assert.equal(costs.premium.total,16800);
 assert.equal(defaults.ratesByTier.comfort.oneTimePerPerson,100);
});

test('single-hub and short multi-city trips do not add transfers', () => {
 for(const patch of [{mode:'single',hub:'Nearby'},{days:2,hub:'Nearby'}]){
  const {route,transferTotal}=planItinerary({...defaults,...patch});
  assert.deepEqual(route.stops.map(x=>x.city),['Nearby']);
  assert.equal(route.schedule.length,patch.days??8);
  assert.equal(transferTotal,0);
 }
});

test('planner respects hub cap, falls back to first city and handles an empty catalog', () => {
 const {route}=planItinerary({...defaults,hub:'missing',maxHubs:2});
 assert.deepEqual(route.stops.map(x=>x.city),['Base','Nearby']);
 const empty=planItinerary({...defaults,country:{places:[]}});
 assert.deepEqual(empty.route,{stops:[],schedule:[],legs:[]});
 assert.equal(empty.transferTotal,0);
});

const router=require('../src/atlas-router.js');
test('route round trips cover primary pages, countries and destinations', () => {
 for(const page of ['Home','Explore','World Map','Discover','Seasons','Trip Planner','Budget','Compare','Essentials','My Collection'])
  assert.deepEqual(router.decode(router.encode({page})),{page});
 for(const route of [{page:'Country',id:'0'},{page:'Trip Planner',id:'18'},{page:'Place',id:'0-0'},{page:'Place',id:'location/with space'}])
  assert.deepEqual(router.decode(router.encode(route)),route);
 for(const hash of ['','#','#/broken','#/budget/123','#/planner/18/extra','#/country','#/place/%GG','#/place/a/extra'])
  assert.deepEqual(router.decode(hash),{page:'Home'});
});
