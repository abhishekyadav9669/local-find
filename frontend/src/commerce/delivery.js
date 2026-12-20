export const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(value);
export const time=value=>value?new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
export function addressKey(){try{return 'localfind:delivery-address:'+JSON.parse(localStorage.getItem('user'))?.id;}catch{return 'localfind:delivery-address:guest';}}
export function savedAddress(){try{return JSON.parse(localStorage.getItem(addressKey()))||{text:'',lat:'',lng:'',confirmed:false};}catch{return {text:'',lat:'',lng:'',confirmed:false};}}
export function saveAddress(address){try{localStorage.setItem(addressKey(),JSON.stringify(address));}catch{/* Address remains available in this page. */}}
export const quoteKey=(shopId,address,items)=>JSON.stringify([shopId,address,items]);
