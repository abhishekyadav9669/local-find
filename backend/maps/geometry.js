function point(lat,lng){
  if([lat,lng].some(v=>v==null||typeof v==='boolean'||String(v).trim()===''))return null;
  lat=Number(lat);lng=Number(lng);
  return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;
}
function decodePolyline(encoded){
  if(typeof encoded!=='string'||encoded.length>500000)throw Error('Invalid route geometry');
  let i=0,lat=0,lng=0;const coordinates=[];
  const next=()=>{let n=0,shift=0,b;do{if(i>=encoded.length||shift>30)throw Error('Invalid route geometry');b=encoded.charCodeAt(i++)-63;if(b<0||b>63)throw Error('Invalid route geometry');n|=(b&31)<<shift;shift+=5;}while(b>=32);return n&1?~(n>>1):n>>1;};
  while(i<encoded.length){lat+=next();lng+=next();const p=point(lat/1e5,lng/1e5);if(!p)throw Error('Invalid route geometry');coordinates.push([p.lng,p.lat]);}
  if(coordinates.length<2)throw Error('Route geometry unavailable');return coordinates;
}
function normalizeRoute(data){
  const route=data.routes?.[0];if(!route)throw Error('No road route was found. Try another starting point.');
  const legs=route.legs||[];
  if(!legs.length)throw Error('Route distance unavailable');
  const distanceMeters=legs.reduce((n,l)=>n+Number(l.distance?.value??l.distance),0);
  const durationSeconds=legs.reduce((n,l)=>n+Number(l.duration?.value??l.duration),0);
  if(!Number.isFinite(distanceMeters)||!Number.isFinite(durationSeconds)||distanceMeters<0||durationSeconds<0)throw Error('Route distance unavailable');
  return {provider:'Ola Maps',mode:'driving',distanceMeters,durationSeconds,geometry:{type:'LineString',coordinates:decodePolyline(route.overview_polyline?.points||route.overview_polyline)},steps:legs.flatMap(l=>(l.steps||[]).map(s=>({instruction:String(s.instructions||s.html_instructions||'Continue').replace(/<[^>]*>/g,''),distanceMeters:Number(s.distance?.value??s.distance)||0}))),warnings:route.warnings||[]};
}
module.exports={point,decodePolyline,normalizeRoute};
