const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../src/atlas-data.js'),'utf8');
const read=name=>JSON.parse(src.match(new RegExp('^const '+name+'=(.*);$','m'))[1]);
const media=new Set(read('ATLAS_PHOTOS').map(row=>row.place));
const countries=read('DATA').map(country=>{
 const missing=country.places.filter(place=>!media.has(place.id)).map(({id,name,city})=>({id,name,city}));
 const noPhotoAreas=[...new Set(country.places.map(p=>p.city))].filter(city=>!country.places.some(p=>p.city===city&&media.has(p.id)));
 return {name:country.name,id:country.id,places:country.places.length,covered:country.places.length-missing.length,noPhotoAreas,missing};
});
const total=countries.reduce((a,x)=>a+x.places,0),withPhoto=countries.reduce((a,x)=>a+x.covered,0);
const covered=countries.filter(x=>x.covered>0).length;
if(process.argv.includes('--json'))console.log(JSON.stringify({countryCovers:covered,countries,cataloguedPlaces:total,placePhotographs:withPhoto},null,2));
else {
 console.log(covered+' / '+countries.length+' countries have a photograph; '+withPhoto+' / '+total+' places have their own photograph.');
 for(const c of countries)console.log(c.name+': '+c.covered+'/'+c.places+(c.noPhotoAreas.length?' · no photographs in '+c.noPhotoAreas.join(', '):''));
}
