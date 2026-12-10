// Stable routes for both a hosted site and a standalone file:// build.
const AtlasRouter = (() => {
 const slugs = Object.freeze({
  Home:'', Explore:'explore', 'World Map':'map', Discover:'discover', Seasons:'seasons',
  'Trip Planner':'planner', Budget:'budget', Compare:'compare', Essentials:'essentials',
  'My Collection':'collection', Country:'country', Place:'place'
 });
 const pages = new Map(Object.entries(slugs).map(([page, slug])=>[slug,page]));
 const isGuide = page=>page==='Country'||page==='Place';
 const hasScope = page=>isGuide(page)||page==='Trip Planner'||page==='Essentials'||page==='Budget';
 function encode({page,id}) {
  if(!Object.hasOwn(slugs,page)||isGuide(page)&&!id) return '#/';
  return '#/'+slugs[page]+(hasScope(page)&&id?'/'+encodeURIComponent(id):'');
 }
 function decode(hash) {
  const clean=hash.replace(/^#\/?/,'');
  const [slug,id,...extra]=clean.split('/');
  const page=pages.get(slug);
  if(!page||extra.length||id&&!hasScope(page)||!id&&isGuide(page)||id==='')return {page:'Home'};
  if(!id)return {page};
  try{return {page,id:decodeURIComponent(id)}}catch{return {page:'Home'}}
 }
 return Object.freeze({encode,decode});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasRouter;
