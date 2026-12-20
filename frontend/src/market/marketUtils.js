export const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(value)||0);
export function stored(key,fallback=null){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
export function distance(location,shop){
  const coords=shop?.location?.coordinates;if(!location||location.lat==null||location.lng==null||!coords?.every(Number.isFinite))return null;
  const rad=n=>n*Math.PI/180,[lng,lat]=coords,dLat=rad(lat-location.lat),dLng=rad(lng-location.lng);
  return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.sin(dLat/2)**2+Math.cos(rad(location.lat))*Math.cos(rad(lat))*Math.sin(dLng/2)**2)));
}
export const distanceLabel=n=>n==null?'':n<1?Math.round(n*1000)+' m':n.toFixed(1)+' km';
export function openState(shop){
  if(!/^\d{2}:\d{2}$/.test(shop.openTime)||!/^\d{2}:\d{2}$/.test(shop.closeTime)||shop.openTime===shop.closeTime)return null;
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
  const minute=Number(parts.find(x=>x.type==='hour').value)*60+Number(parts.find(x=>x.type==='minute').value);
  const toMin=s=>Number(s.slice(0,2))*60+Number(s.slice(3)),start=toMin(shop.openTime),end=toMin(shop.closeTime);
  return start<end?minute>=start&&minute<end:minute>=start||minute<end;
}
// Only group listings when their brand, name, unit and complete listed specifications match.
export function matchKey(p){
  const clean=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
  if(!clean(p.brand)||!clean(p.unit)||!clean(p.name))return null;
  return JSON.stringify([clean(p.brand),clean(p.name),clean(p.unit),clean(p.category),(p.attributes||[]).map(a=>[clean(a.label),clean(a.value)]).sort((a,b)=>a[0].localeCompare(b[0]))]);
}
