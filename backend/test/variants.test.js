const {test,before,after}=require('node:test');const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const {startLocalAppFixture}=require('./localAppFixture');const {normalizeConfiguration}=require('../variants/config');
let f;const auth=()=>({Authorization:'Bearer '+f.owner.token});
before(async()=>{f=await startLocalAppFixture();});after(async()=>{if(f)await f.stop();});
const configuration=(stock=3)=>({options:[{name:'Size',values:['M','L']},{name:'Colour',values:['Black','White']}],variants:[{id:'black-m',selections:[{name:'Size',value:'M'},{name:'Colour',value:'Black'}],price:100,mrp:150,stockQuantity:stock,enabled:true,sku:'BLACK-M',unit:'pair'},{id:'black-l',selections:[{name:'Size',value:'L'},{name:'Colour',value:'Black'}],price:120,stockQuantity:2,enabled:true},{id:'white-m',selections:[{name:'Size',value:'M'},{name:'Colour',value:'White'}],price:100,stockQuantity:0,enabled:true}],customizations:[{name:'Gift message',required:false,maxLength:30}]});
async function create(stock=3){const r=await f.request('/api/products',{method:'POST',headers:auth(),body:{shopId:f.shopId,name:'Variant test item',price:100,...configuration(stock)}});assert.equal(r.status,201,JSON.stringify(r));return r.data.product;}
const read=async p=>(await f.request('/api/product/'+p._id)).data;
const buyer=(p,items,requestId=randomUUID())=>({shopId:f.shopId,customerName:'Variant buyer',customerPhone:'9999999999',customerAddress:'Test only',requestId,items:items||[{productId:p._id,variantId:'black-m',price:100,qty:1}]});
const order=body=>f.request('/api/orders',{method:'POST',headers:auth(),body});
const cancel=o=>f.request('/api/orders/'+o._id+'/status',{method:'PUT',headers:auth(),body:{status:'Cancelled'}});
test('all 13 category option templates produce configurable combinations; invalid definitions are rejected',()=>{
 const templates=require('../../shared/productOptionProfiles.json');assert.equal(Object.keys(templates).length,13);
 for(const options of Object.values(templates)){const selections=options.map(o=>({name:o.name,value:o.values[0]}));assert.equal(normalizeConfiguration({options,variants:[{id:'a',selections,price:50,stockQuantity:1}]}).variants.length,1);}
 for(const patch of [{options:[{name:'Size',values:['M','m']}]},{variants:[{...configuration().variants[0],id:'x.y'}]},{variants:[configuration().variants[0],configuration().variants[0]]}])assert.throws(()=>normalizeConfiguration({...configuration(),...patch}));
});
test('selected options are required and unavailable, unknown, tampered-price and excessive-quantity requests fail',async()=>{
 const p=await create();assert.equal(p.variants.length,3);assert.deepEqual(p.priceRange,{min:100,max:120});assert.equal(p.stockQuantity,5);
 for(const [patch,status]of [[{variantId:undefined},400],[{variantId:'missing'},409],[{variantId:'white-m'},409],[{price:1},409],[{qty:4},409],[{customizations:[{name:'Unknown',value:'x'}]},400]])assert.equal((await order(buyer(p,[{productId:p._id,variantId:'black-m',price:100,qty:1,...patch}]))).status,status);
 assert.equal((await read(p)).variants[0].stockQuantity,3);
});
test('different variants form separate lines and immutable snapshots survive catalogue price changes and cancellation',async()=>{
 const p=await create(),items=[{productId:p._id,variantId:'black-m',price:100,qty:1,customizations:[{name:'Gift message',value:'For A'}]},{productId:p._id,variantId:'black-l',price:120,qty:2}];
 const r=await order(buyer(p,items));assert.equal(r.status,201,JSON.stringify(r));assert.equal(r.data.order.totalAmount,340);assert.equal(r.data.order.items[0].selections[0].value,'M');assert.equal(r.data.order.items[0].customizations[0].value,'For A');assert.equal(r.data.order.items[0].sku,'BLACK-M');
 const current=await read(p);assert.deepEqual(current.variants.map(v=>v.stockQuantity),[2,0,0]);
 const updated=await f.request('/api/products/'+p._id,{method:'PUT',headers:auth(),body:{...current,variants:current.variants.map(v=>({...v,price:v.id==='black-m'?110:v.price})),stockRevision:current.stockRevision}});assert.equal(updated.status,200,JSON.stringify(updated));
 const history=(await f.request('/api/my/orders',{headers:auth()})).data.find(o=>o._id===r.data.order._id);assert.equal(history.items[0].price,100);
 const cancellations=await Promise.all([cancel(r.data.order),cancel(r.data.order),cancel(r.data.order)]);assert.ok(cancellations.every(r=>[200,409].includes(r.status)));assert.deepEqual((await read(p)).variants.map(v=>v.stockQuantity),[3,2,0]);
});
test('ten buyers cannot oversell a variant, and other option stock is independent',async()=>{
 const p=await create();const results=await Promise.all(Array.from({length:10},()=>order(buyer(p))));assert.equal(results.filter(r=>r.status===201).length,3,JSON.stringify(results.map(r=>r.status)));const latest=await read(p);assert.equal(latest.variants[0].stockQuantity,0);assert.equal(latest.variants[1].stockQuantity,2);
});
test('personalised lines share one variant stock pool; multi-line reservation and retry are atomic',async()=>{
 const p=await create(),line=(qty,message)=>({productId:p._id,variantId:'black-m',price:100,qty,customizations:[{name:'Gift message',value:message}]});
 assert.equal((await order(buyer(p,[line(2,'A'),line(2,'B')]))).status,409);assert.equal((await read(p)).variants[0].stockQuantity,3);
 const payload=buyer(p,[line(1,'A'),line(2,'B')]);const results=await Promise.all(Array.from({length:4},()=>order(payload)));assert.ok(results.every(r=>[200,201].includes(r.status)),JSON.stringify(results));assert.equal(new Set(results.map(r=>r.data.order._id)).size,1);assert.equal((await read(p)).variants[0].stockQuantity,0);const retried=await order(payload);assert.equal(retried.status,200,JSON.stringify(retried));assert.equal(retried.data.order._id,results[0].data.order._id);await cancel(results[0].data.order);assert.equal((await read(p)).variants[0].stockQuantity,3);
});
test('variant stock edits check ownership/revisions and pending reservations prevent unsafe option removal',async()=>{
 const p=await create();let update=body=>f.request('/api/products/'+p._id+'/variants/black-m/stock',{method:'PUT',headers:auth(),body});
 assert.equal((await f.request('/api/products/'+p._id+'/variants/black-m/stock',{method:'PUT',headers:{Authorization:'Bearer '+f.other.token},body:{stockQuantity:8,stockRevision:p.stockRevision}})).status,403);
 const r=await order(buyer(p));assert.equal(r.status,201);assert.equal((await update({stockQuantity:8,stockRevision:p.stockRevision})).status,409);
 let latest=await read(p);assert.equal((await update({stockQuantity:8,stockRevision:latest.stockRevision})).status,200);latest=await read(p);
 assert.equal((await f.request('/api/products/'+p._id,{method:'PUT',headers:auth(),body:{...latest,options:[],variants:[],stockQuantity:10}})).status,409);
 await cancel(r.data.order);latest=await read(p);assert.equal(latest.variants[0].stockQuantity,9);
 const converted=await f.request('/api/products/'+p._id,{method:'PUT',headers:auth(),body:{...latest,options:[],variants:[],stockQuantity:11}});assert.equal(converted.status,200,JSON.stringify(converted));assert.equal(converted.data.product.variants.length,0);assert.equal(converted.data.product.stockQuantity,11);
});
test('required product messages, global sales pause and legacy quantity-only products keep their rules',async()=>{
 const p=await create(),latest=await read(p);const result=await f.request('/api/products/'+p._id,{method:'PUT',headers:auth(),body:{...latest,customizations:[{name:'Cake message',required:true,maxLength:20}]}});assert.equal(result.status,200);
 assert.equal((await order(buyer(p))).status,400);assert.equal((await order(buyer(p,[{productId:p._id,variantId:'black-m',price:100,qty:1,customizations:[{name:'Cake message',value:'x'.repeat(21)}]}]))).status,400);
 const current=await read(p);assert.equal((await f.request('/api/products/'+p._id+'/stock',{method:'PUT',headers:auth(),body:{stockRevision:current.stockRevision}})).status,200);
 assert.equal((await order(buyer(p,[{productId:p._id,variantId:'black-m',price:100,qty:1,customizations:[{name:'Cake message',value:'Happy birthday'}]}]))).status,409);
 const legacy=(await f.request('/api/product/'+f.productId)).data;const o=await order(buyer(legacy,[{productId:legacy._id,price:legacy.price,qty:2}]));assert.equal(o.status,201);assert.equal((await read(legacy)).stockQuantity,legacy.stockQuantity-2);await cancel(o.data.order);assert.equal((await read(legacy)).stockQuantity,legacy.stockQuantity);
});
