export type Place={id:string;name:string;country:string;iso:string;lat:number;lon:number;tags:string[];description:string;sights:string[];source:string;image:string;credit:string;license:string;best?:string;currency?:string;stays?:{name:string;url:string;source:string;address:string;tier:string}[];photoSource?:string;gallery?:{image:string;credit:string;license:string;photoSource:string}[];food?:string;tip?:string;countryGuide?:string;climate?:{months:number[];period:string;source:string;date:string};visa?:string;visaSource?:string;visaDate?:string;rate?:number;rateDate?:string};
export type Query={origin:string;where:string;date:string;nights:number;guests:number;budget:string;tier:string;type:string;temp?:string;visaFree?:boolean};
export const tiers=['Эконом','Стандарт','Комфорт','Премиум'];
export const defaults:Query={origin:'Москва',where:'',date:'',nights:7,guests:2,budget:'',tier:'Стандарт',type:''};
export const rub=(n:number)=>Math.round(n).toLocaleString('ru-RU')+' ₽';
export function read<T>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem('atlas:'+key)||'null')??fallback}catch{return fallback}}
export function save(key:string,value:unknown){try{localStorage.setItem('atlas:'+key,JSON.stringify(value))}catch{}}
export function nav(path:string){location.hash=path}
export function endDate(start:string,n:number){if(!start)return '';const date=new Date(start+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+n);return date.toISOString().slice(0,10)}
export const expenseNames=['Билеты туда и обратно','Багаж сверх тарифа','Проживание','Питание','Местный транспорт','Экскурсии','Развлечения','Визы','Страховка','Туристические сборы','Дополнительные расходы','Резерв'];
export type Costs=(number|null)[];
export function costs(id:string,tier:string,q:Query):Costs{return read('budget/'+[id,tier,q.origin,q.date,q.nights,q.guests].join('/'),Array(expenseNames.length).fill(null))}
export function storeCosts(id:string,tier:string,q:Query,c:Costs){save('budget/'+[id,tier,q.origin,q.date,q.nights,q.guests].join('/'),c)}
export const tierInfo=[['Хостел или гостевой дом','Общественный транспорт','Самостоятельные прогулки'],['Отель 3★','Поезд и городской транспорт','Групповая экскурсия'],['Отель 4★','Такси и трансфер','Экскурсия с местным гидом'],['Люкс или частная вилла','Индивидуальный трансфер','Персональная программа']];
export const cities=['Москва','Санкт-Петербург','Калининград','Владивосток','Хабаровск','Екатеринбург','Новосибирск','Казань','Сочи'];
export const photo=(p:Place)=>p.image;
export function countLabel(n:number,a:string,b:string,c:string){return n+' '+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c)}


export const monthFor=(q:Query)=>q.date?Number(q.date.slice(5,7))-1:new Date().getMonth();
