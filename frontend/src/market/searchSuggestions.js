import {productSearchText} from '../website/productSearchText.js';
export function searchSuggestions(query,products,shops,categories){
  const q=query.trim().toLowerCase();if(!q)return [];
  const matching=products.filter(p=>[productSearchText(p),p.category,p.shopId?.shopName].join(' ').toLowerCase().includes(q));
  matching.sort((a,b)=>Number(b.name.toLowerCase().startsWith(q))-Number(a.name.toLowerCase().startsWith(q))||Number(b.inStock)-Number(a.inStock));
  return [...matching.slice(0,5).map(p=>({id:'product-'+p._id,type:'product',label:p.name,detail:[p.brand,p.unit,p.shopId?.shopName].filter(Boolean).join(' · '),image:p.imageUrl,price:p.price,path:'/product/'+p._id})),...categories.filter(c=>c.name.toLowerCase().includes(q)).slice(0,2).map(c=>({id:'category-'+c._id,type:'category',label:c.name,detail:'Explore category',path:'/search?category='+encodeURIComponent(c.name)})),...shops.filter(s=>s.shopName.toLowerCase().includes(q)).slice(0,2).map(s=>({id:'shop-'+s._id,type:'shop',label:s.shopName,detail:[s.category,s.city].filter(Boolean).join(' · '),path:'/shop/'+s.subdomain}))].slice(0,8);
}
export const maxRadiusKm = 100;
export function radiusKm(value,unit){
  const km = Number(value) / (unit === 'm' ? 1000 : 1);
  return Number.isFinite(km) && km > 0 && km <= maxRadiusKm ? km : null;
}
export function savedRadius(location, fallback = 3){
  const km = Number(location?.radius);
  return Number.isFinite(km) && km > 0 ? Math.min(maxRadiusKm, km) : fallback;
}
export function marketArea(location){
  if (location?.lat != null && location?.lng != null) {
    return {lat: location.lat, lng: location.lng, radius: savedRadius(location)};
  }
  return location?.city ? {city: location.city} : {};
}
