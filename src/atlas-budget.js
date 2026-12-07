// Pure budget calculations. No DOM, storage, network, or mutable state.
const AtlasBudget = (() => {
  function integer(n,name,min,max=Infinity){if(!Number.isInteger(n)||n<min||n>max)throw new RangeError(`${name} must be an integer from ${min} to ${max}`);return n;}
  function money(n,name){if(typeof n!=='number'||!Number.isFinite(n)||n<0)throw new RangeError(`${name} must be a non-negative number`);return n;}
  function roundRUB(n){return Math.round(n*100)/100;}
  // All rates are in RUB. International flights and arrival/departure transport outside the country are deliberately absent.
  // lodging = per room per night; localTransportShared = per group per day; all other daily costs = per person.
  function calculateBudget({days,people,nights=days-1,peoplePerRoom=2,rates,reservePercent=10}){
    integer(days,'days',1,365);integer(people,'people',1,100);integer(nights,'nights',0,days);integer(peoplePerRoom,'peoplePerRoom',1,100);money(reservePercent,'reservePercent');if(reservePercent>100)throw new RangeError('reservePercent cannot exceed 100');
    const keys=['lodging','food','localTransport','localTransportShared','activities','other','oneTimePerPerson','oneTimeShared'];
    const r=Object.fromEntries(keys.map(k=>[k,money(rates?.[k]??0,k)]));
    const rooms=Math.ceil(people/peoplePerRoom);
    const breakdown={accommodation:roundRUB(r.lodging*rooms*nights),food:roundRUB(r.food*people*days),localTransport:roundRUB((r.localTransport*people+r.localTransportShared)*days),activities:roundRUB(r.activities*people*days),other:roundRUB(r.other*people*days+r.oneTimePerPerson*people+r.oneTimeShared)};
    const subtotal=roundRUB(Object.values(breakdown).reduce((a,b)=>a+b,0));const reserve=roundRUB(subtotal*reservePercent/100);const total=roundRUB(subtotal+reserve);
    return {currency:'RUB',days,nights,people,rooms,breakdown,subtotal,reserve,total,perPerson:roundRUB(total/people),perPersonPerDay:roundRUB(total/people/days)};
  }
  return Object.freeze({calculateBudget, integer, money});
})();
if (typeof module !== 'undefined' && module.exports) module.exports = AtlasBudget;
