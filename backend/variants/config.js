const {randomUUID}=require('node:crypto');
const {normalizeBarcode}=require('../shopping/barcode');
const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e;};
const text=(v,max,label,empty=false)=>{if(typeof v!=='string'||v.length>max||(!empty&&!v.trim()))fail(400,'Check '+label+'.');return v.trim();};
const count=v=>{if(!Number.isSafeInteger(v)||v<0||v>999999)fail(400,'Variant stock must be a whole number from 0 to 999999.');return v;};
const price=(v,label)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1000000000||Math.abs(v*100-Math.round(v*100))>0.00001)fail(400,'Enter a valid '+label+' with up to two decimal places.');return v;};
const safeId=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(v);
const image=v=>{if(!v)return '';text(v,1500000,'variant image',true);if(!/^https?:\/\/[^\s]+$/i.test(v)&&!/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(v)&&!/^\/(?:demo-products|themes|uploads)\/[a-zA-Z0-9_./-]+$/.test(v))fail(400,'Choose a PNG, JPEG, WebP or HTTP(S) variant image.');if(v.startsWith('/')&&v.includes('..'))fail(400,'Invalid variant image path.');return v;};
function normalizeConfiguration(input={},previous={}){
 const rawOptions=input.options??previous.options??[],rawVariants=input.variants??previous.variants??[],rawCustom=input.customizations??previous.customizations??[];
 if(!Array.isArray(rawOptions)||rawOptions.length>4)fail(400,'Use up to four product option groups.');
 const options=rawOptions.map(o=>{if(!o||!Array.isArray(o.values)||!o.values.length||o.values.length>30)fail(400,'Each option needs between 1 and 30 values.');const name=text(o.name,40,'option name');const values=o.values.map(v=>text(v,60,'option value'));if(new Set(values.map(v=>v.toLowerCase())).size!==values.length)fail(400,'Option values must be unique.');return {name,values};});
 if(new Set(options.map(o=>o.name.toLowerCase())).size!==options.length)fail(400,'Option names must be unique.');
 if(!Array.isArray(rawVariants)||rawVariants.length>100||Boolean(options.length)!==Boolean(rawVariants.length))fail(400,'Add option groups and 1–100 variant combinations together, or remove both.');
 const previousById=new Map((previous.variants||[]).map(v=>[v.id,v]));
 const variants=rawVariants.map(v=>{
  if(!v||typeof v!=='object')fail(400,'Invalid variant.');const id=v.id||randomUUID();if(!safeId(id))fail(400,'Invalid variant reference.');
  if(!Array.isArray(v.selections)||v.selections.length!==options.length)fail(400,'Each variant must select one value from every option.');
  const selections=options.map(o=>{const matches=v.selections.filter(s=>s&&s.name===o.name);if(matches.length!==1||!o.values.includes(matches[0].value))fail(400,'A variant contains an unsupported option value.');return {name:o.name,value:matches[0].value};});
  const old=previousById.get(id);if(old&&JSON.stringify(old.selections)!==JSON.stringify(selections))fail(400,'Generate a new variant when its option combination changes.');
  const amount=price(v.price,'variant price');const mrp=v.mrp===''||v.mrp==null?null:price(v.mrp,'variant MRP');if(mrp!==null&&mrp<amount)fail(400,'Variant MRP cannot be below its selling price.');
  const barcode=normalizeBarcode(v.barcode??old?.barcode,true);
  return {id,selections,price:amount,mrp,stockQuantity:count(v.stockQuantity),enabled:v.enabled!==false,imageUrl:image(v.imageUrl),sku:text(v.sku||'',80,'variant SKU',true),unit:text(v.unit||'',80,'variant selling unit',true),...(barcode&&{barcode})};
 });
 if(new Set(variants.map(v=>v.id)).size!==variants.length||new Set(variants.map(v=>JSON.stringify(v.selections))).size!==variants.length)fail(400,'Each variant reference and option combination must be unique.');
 const barcodes=variants.map(v=>v.barcode).filter(Boolean);
 if(new Set(barcodes).size!==barcodes.length)fail(400,'Use a separate barcode for each variant of this product.');
 if(!Array.isArray(rawCustom)||rawCustom.length>3)fail(400,'Use up to three personalisation fields.');
 const customizations=rawCustom.map(c=>{if(!c)fail(400,'Invalid personalisation field.');const name=text(c.name,60,'personalisation label');const maxLength=c.maxLength??100;if(!Number.isInteger(maxLength)||maxLength<1||maxLength>200)fail(400,'Personalisation length must be 1–200 characters.');return {name,required:c.required===true,maxLength};});
 if(new Set(customizations.map(c=>c.name.toLowerCase())).size!==customizations.length)fail(400,'Personalisation labels must be unique.');
 return {options,variants,customizations};
}
function verifiedLine(product,item){
 const variants=product.variants||[];let v;
 if(variants.length){if(!safeId(item.variantId))fail(400,'Choose the options for '+product.name+'.');v=variants.find(v=>v.id===item.variantId);if(!v||!v.enabled)fail(409,'The selected option for '+product.name+' is unavailable.');}
 else if(item.variantId)fail(409,'The options for '+product.name+' changed. Choose this product again.');
 const raw=item.customizations??[];if(!Array.isArray(raw)||raw.length>3)fail(400,'Check the product personalisation.');
 if(new Set(raw.map(c=>c?.name)).size!==raw.length||raw.some(c=>!c||!(product.customizations||[]).some(d=>d.name===c.name)))fail(400,'Unsupported product personalisation.');
 const customizations=(product.customizations||[]).map(c=>{const value=text(raw.find(r=>r.name===c.name)?.value||'',c.maxLength,c.name,true);if(c.required&&!value)fail(400,'Enter '+c.name+' for '+product.name+'.');return {name:c.name,value};}).filter(c=>c.value);
 const currentPrice=v?v.price:product.price;if(Number(item.price)!==currentPrice)fail(409,'A product option price changed. Refresh your bag.');
 return {productId:String(product._id),variantId:v?.id||'',name:product.name,price:currentPrice,qty:item.qty,selections:v?.selections||[],customizations,sku:v?.sku||'',unit:v?.unit||product.unit||'Piece',imageUrl:v?.imageUrl||product.imageUrl||''};
}
const lineKey=i=>JSON.stringify([String(i.productId||i.id),i.variantId||'',(i.customizations||[]).filter(c=>c.value).map(c=>[c.name,c.value]).sort((a,b)=>a[0].localeCompare(b[0]))]);
const stockPath=i=>`stock.${i.productId}`+(i.variantId?`.variants.${i.variantId}`:'');
module.exports={normalizeConfiguration,verifiedLine,lineKey,stockPath,safeId};
