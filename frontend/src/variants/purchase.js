export const emptySelection=()=>({productId:'',options:{},quantity:1,customizations:{}});
export const selectionFor=(product,value)=>value?.productId===product?._id?value:{...emptySelection(),productId:product?._id||''};
export const optionSummary=values=>(values||[]).map(s=>s.name+': '+s.value).join(' · ');
export const lineKey=item=>JSON.stringify([String(item.productId||item.id),item.variantId||'',(item.customizations||[]).filter(c=>c.value).map(c=>[c.name,c.value.trim()]).sort((a,b)=>a[0].localeCompare(b[0]))]);
export function purchaseFor(product,value){
 if(!product)return {ready:false,message:'',price:0,stockQuantity:0,qty:1,selections:[],customizations:[]};
 const selection=selectionFor(product,value),options=product.options||[],variants=product.variants||[];
 const missing=options.filter(o=>!selection.options[o.name]);
 const variant=variants.find(v=>options.every(o=>v.selections.some(s=>s.name===o.name&&s.value===selection.options[o.name])));
 const qty=Number(selection.quantity),customizations=(product.customizations||[]).map(c=>({name:c.name,value:String(selection.customizations[c.name]||'').trim()})).filter(c=>c.value);
 const required=(product.customizations||[]).find(c=>c.required&&!customizations.some(v=>v.name===c.name));
 const tooLong=(product.customizations||[]).find(c=>(customizations.find(v=>v.name===c.name)?.value.length||0)>c.maxLength);
 const stockQuantity=variant?.stockQuantity??(variants.length?0:product.stockQuantity??0);
 const inStock=Boolean(product.inStock&&(variants.length?variant?.inStock:true));
 const message=missing.length?'Choose '+missing.map(o=>o.name.toLowerCase()).join(' and ')+'.':variants.length&&!variant?'This combination is unavailable. Choose another option.':!inStock?'This selection is currently out of stock.':required?'Enter '+required.name.toLowerCase()+'.':tooLong?'Shorten '+tooLong.name.toLowerCase()+'.':!Number.isInteger(qty)||qty<1||qty>99||qty>stockQuantity?'Choose a quantity up to '+Math.min(99,stockQuantity)+'.':'';
 return {ready:!message,message,variant,variantId:variant?.id||'',price:variant?.price??product.price,mrp:variant?.mrp??(variants.length?null:product.mrp),unit:variant?.unit||product.unit||'Piece',imageUrl:variant?.imageUrl||product.imageUrl||'',stockQuantity,inStock,qty,selections:variant?.selections||[],customizations,sku:variant?.sku||'',from:variants.length>0&&!variant};
}
export function purchaseForLine(product,item){
 const variant=(product?.variants||[]).find(v=>v.id===item.variantId);
 if((item.customizations||[]).some(c=>!(product?.customizations||[]).some(d=>d.name===c.name)))return {ready:false,message:'Personalisation options changed. Choose this product again.',price:0,stockQuantity:0,inStock:false,qty:item.qty};
 if(item.variantId&&!variant)return {ready:false,message:'This option is unavailable. Choose this product again.',price:0,stockQuantity:0,inStock:false,qty:item.qty};
 return purchaseFor(product,{productId:product?._id,options:Object.fromEntries((variant?.selections||[]).map(s=>[s.name,s.value])),quantity:item.qty,customizations:Object.fromEntries((item.customizations||[]).map(s=>[s.name,s.value]))});
}
export const cartSnapshot=(product,purchase)=>({variantId:purchase.variantId,selections:purchase.selections,customizations:purchase.customizations,price:purchase.price,imageUrl:purchase.imageUrl,unit:purchase.unit,sku:purchase.sku,name:product.name});
export function loadSelection(id){try{const value=JSON.parse(sessionStorage.getItem('localfind:purchase:'+id));return value?.productId===id?value:{...emptySelection(),productId:id||''};}catch{return {...emptySelection(),productId:id||''};}}
export function saveSelection(value){try{sessionStorage.setItem('localfind:purchase:'+value.productId,JSON.stringify(value));}catch{/* The current page can still hold a selection without browser storage. */}}
export function cartProblem(lines){const pools=new Map();for(const line of lines){if(!line.product)return 'A product is no longer available.';if(line.product.saleMode==='enquiry')return 'Contact the store about enquiry-only products.';const purchase=line.purchase||purchaseForLine(line.product,line);if(!purchase.ready)return purchase.message;const key=JSON.stringify([line.product._id,purchase.variantId]);const qty=(pools.get(key)||0)+line.qty;pools.set(key,qty);if(qty>purchase.stockQuantity)return 'The combined quantity for '+line.product.name+' exceeds its available stock.';}return '';}
