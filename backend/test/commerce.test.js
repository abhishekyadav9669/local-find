const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),m=require('mongoose'),express=require('express'),{createHmac,randomUUID}=require('node:crypto');
const {seedFixture,testSecret}=require('./fixture');const {rules,fee}=require('../commerce/rules');
let f,server,service,clock=new Date(),Shop,Product,Order,Flow,Quote,owner,buyer,base,provider,notifier,roadCalls=0;
const amounts=new Map(),payments=new Map(),refunds=new Map();let serial=0,refundCalls=0,apiFailure=false;
const env={RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:'test-secret',RAZORPAY_WEBHOOK_SECRET:'webhook-secret'};
const schema=fields=>new m.Schema(fields,{strict:false});
before(async()=>{
 f=await seedFixture();owner={Authorization:'Bearer '+f.owner.token};buyer={Authorization:'Bearer '+f.other.token};
 Shop=m.model('Shop',schema({ownerId:m.Schema.Types.ObjectId,location:m.Schema.Types.Mixed,deliveryRules:m.Schema.Types.Mixed,deliveryRulesRevision:Number,deliveryAvailable:Boolean,status:String}));
 Product=m.model('Product',schema({shopId:{type:m.Schema.Types.ObjectId,ref:'Shop'},name:String,price:Number,stockQuantity:Number,inStock:Boolean,variants:[m.Schema.Types.Mixed],options:[m.Schema.Types.Mixed],customizations:[m.Schema.Types.Mixed],saleMode:String}));
 Order=m.model('Order',schema({shopId:{type:m.Schema.Types.ObjectId,ref:'Shop'},customerId:m.Schema.Types.ObjectId,checkout:m.Schema.Types.Mixed,status:String,items:[m.Schema.Types.Mixed],stockTracked:Boolean,stockRevision:Number,stockFingerprint:String,statusHistory:[m.Schema.Types.Mixed],createdAt:Date,totalAmount:Number}));
 const User=m.model('User',schema({name:String,email:String,role:String,blocked:Boolean}));
 const inventory=require('../website/inventory')({Product,getOrder:()=>Order});({Flow,Quote}=require('../commerce/models'));
 provider=require('../commerce/razorpay')({env,http:{request:async({method,url,data,headers})=>{if(apiFailure)throw Error('Unavailable');const path=new URL(url).pathname;if(method==='POST')assert.equal(headers['Content-Type'],'application/json','Razorpay write requests need an explicit JSON content type');
  if(method==='POST'&&path==='/v1/orders'){const id='order_test'+(++serial);amounts.set(id,data.amount);return {data:{id,amount:data.amount,currency:'INR'}};}
  if(method==='GET'&&/\/orders\/.+\/payments$/.test(path)){const id=path.split('/')[3];return {data:{items:[...payments.values()].filter(p=>p.order_id===id)}};}
  if(method==='GET'&&path.startsWith('/v1/payments/'))return {data:payments.get(path.split('/')[3])};
  if(method==='POST'&&path.endsWith('/refund')){refundCalls++;const key=headers['X-Refund-Idempotency'];if(!refunds.has(key))refunds.set(key,{id:'rfnd_test'+(++serial),payment_id:path.split('/')[3],amount:data.amount,currency:'INR',status:'pending'});return {data:refunds.get(key)};}
  if(method==='GET'&&path.startsWith('/v1/refunds/'))return {data:[...refunds.values()].find(r=>r.id===path.split('/')[3])};throw Error('Unexpected gateway call '+method+' '+path);
 }}});
 notifier=require('../commerce/alerts')({Shop,User});
 service=require('../commerce/service')({Shop,Product,User,getOrder:()=>Order,inventory,gateway:provider,notify:notifier.notify,road:async(shop,address)=>{roadCalls++;assert.ok(shop.location.coordinates);if(address.lat===24)throw Object.assign(Error('No route'),{status:503});return {provider:'Ola Maps',distanceMeters:address.lat===23.99?9000:3200,durationSeconds:600,origin:{lat:23.0225,lng:72.5714},destination:{lat:address.lat,lng:address.lng}};},now:()=>clock});
 const access=require('../middleware/access').access({User,jwtSecret:testSecret});const app=express();app.use(express.json());app.use('/api/commerce',require('../routes/commerceRoutes')({Shop,User,getOrder:()=>Order,getCommerce:()=>service,getAlerts:()=>notifier,...access}));app.use('/api',require('../routes/inventoryRoutes')({Product,Shop,User,getOrder:()=>Order,jwtSecret:testSecret,inventory,getCommerce:()=>service}));
 app.use('/api/admin',require('../routes/adminRoutes')({Shop,Product,User,getOrder:()=>Order,getInventory:()=>inventory,...access}));
 server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));base='http://127.0.0.1:'+server.address().port;
 await Shop.updateOne({_id:f.shopId},{$set:{deliveryRules:rules({maxKm:5,slabs:[{toKm:1,charge:0},{toKm:3,charge:20},{toKm:5,charge:40}],freeAbove:1000,minimumOrder:100,cash:true,online:true,confirmationMinutes:30,paymentMinutes:15}),deliveryRulesRevision:0}});
});
after(async()=>{await new Promise(resolve=>server?.close(resolve));await f?.stop();});
async function request(path,{headers=buyer,body,method=body?'POST':'GET'}={}){const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
const address=(lat=23.02)=>({text:'House 10, selected address, Ahmedabad 380001',lat,lng:72.57,confirmed:true});
async function quote({lat=23.02,qty=1,shopId=f.shopId,productId=f.productId}={}){const p=await Product.findById(productId);return request('/commerce/quote',{body:{shopId,address:address(lat),items:[{productId,price:p.price,qty}]}});}
async function place(method='cash'){const q=await quote();assert.equal(q.status,201,JSON.stringify(q.data));const payload={quoteId:q.data.id,customerName:'Test Buyer',customerPhone:'9000000000',paymentMethod:method,requestId:randomUUID()};const result=await request('/orders',{body:payload});assert.equal(result.status,201,JSON.stringify(result.data));return {order:result.data.order,payload,q:q.data};}
const eta=()=>({etaStart:new Date(+clock+3600000).toISOString(),etaEnd:new Date(+clock+5400000).toISOString()});
const adminHeaders=()=>({Authorization:'Bearer '+f.admin.token});
const update=(id,status,extra={})=>request('/orders/'+id+'/status',{headers:owner,method:'PUT',body:{status,...extra}});
function capture(gatewayId,{amount=amounts.get(gatewayId),status='captured'}={}){const id='pay_test'+(++serial),p={id,order_id:gatewayId,amount,currency:'INR',status};payments.set(id,p);return {...p,signature:createHmac('sha256',env.RAZORPAY_KEY_SECRET).update(gatewayId+'|'+id).digest('hex')};}
test('distance rules cover boundaries, free thresholds and reject invalid or overlapping slabs',()=>{const config=rules({maxKm:5,slabs:[{toKm:1,charge:0},{toKm:5,charge:40}],cash:true,online:false,freeAbove:500});assert.equal(fee(config,1000,200),0);assert.equal(fee(config,1001,200),40);assert.equal(fee(config,5000,500),0);assert.throws(()=>fee(config,5001,1000));assert.throws(()=>rules({...config,slabs:[{toKm:3,charge:0},{toKm:2,charge:20}]}));assert.throws(()=>rules({...config,slabs:[{toKm:3,charge:0}]}));});
test('exact confirmed coordinates determine serviceability, independent of identical address text/PIN',async()=>{assert.equal((await quote()).status,201);const outside=await quote({lat:23.99});assert.equal(outside.status,422);assert.match(outside.data.message,/does not deliver/);assert.equal((await quote({lat:24})).status,503);const invalid=await request('/commerce/quote',{body:{shopId:f.shopId,address:{...address(),lat:''},items:[{productId:f.productId,price:249,qty:1}]}});assert.equal(invalid.status,400);assert.ok(roadCalls>=3);});
test('delivery settings require ownership and revisions; direct unquoted checkout cannot bypass them',async()=>{const get=await request('/commerce/shops/'+f.shopId+'/delivery',{headers:owner});assert.equal(get.status,200);assert.equal((await request('/commerce/shops/'+f.shopId+'/delivery')).status,403);assert.equal((await request('/commerce/shops/'+f.shopId+'/delivery',{headers:owner,method:'PUT',body:{revision:99,rules:get.data.rules}})).status,409);assert.equal((await request('/orders',{body:{shopId:f.shopId,customerName:'Test',customerPhone:'9000000000',customerAddress:'Manual',items:[{productId:f.productId,qty:1,price:249}]}})).status,400);});
test('quote binds owner, settings, actual price and expiry; cash order charges are immutable and retries reserve once',async()=>{const {order,payload}=await place();assert.equal(order.totalAmount,289);assert.equal(order.checkout.delivery.charge,40);assert.equal(order.checkout.delivery.distanceMeters,3200);assert.equal(order.fulfillment.payment.status,'Cash on delivery');const retried=await request('/orders',{body:payload});assert.equal(retried.status,200);assert.equal(retried.data.order._id,order._id);const malicious=await request('/orders',{headers:owner,body:{...payload,requestId:randomUUID()}});assert.equal(malicious.status,404);const q=await quote();await Shop.updateOne({_id:f.shopId},{$set:{'deliveryRules.minimumOrder':101}});assert.equal((await request('/orders',{body:{...payload,quoteId:q.data.id,requestId:randomUUID()}})).status,409);await Shop.updateOne({_id:f.shopId},{$set:{'deliveryRules.minimumOrder':100}});assert.equal((await request('/my/orders')).data.find(o=>o._id===order._id).totalAmount,289);const expired=await quote();await Quote.updateOne({_id:expired.data.id},{$set:{expiresAt:new Date(+clock-1)}});assert.equal((await request('/orders',{body:{...payload,quoteId:expired.data.id,requestId:randomUUID()}})).status,409);});
test('shop confirmation requires an ETA; cash receipt follows delivery; completed orders cannot be cancelled',async()=>{const {order}=await place();assert.equal((await update(order._id,'Accepted')).status,400);assert.equal((await update(order._id,'Accepted',eta())).status,200);assert.equal((await request('/commerce/shops/'+f.shopId+'/orders/'+order._id+'/cash',{headers:owner,body:{}})).status,409);assert.equal((await update(order._id,'Out for Delivery')).status,200);assert.equal((await update(order._id,'Delivered')).status,200);const received=await request('/commerce/shops/'+f.shopId+'/orders/'+order._id+'/cash',{headers:owner,body:{}});assert.equal(received.data.order.fulfillment.payment.status,'Cash received');assert.equal((await update(order._id,'Cancelled')).status,409);});
test('online payment requires acceptance, correct signed payment and exact amount before dispatch',async()=>{const {order}=await place('online');assert.equal((await request('/commerce/orders/'+order._id+'/payment',{body:{}})).status,409);assert.equal((await update(order._id,'Accepted',eta())).status,200);assert.equal((await update(order._id,'Out for Delivery')).status,409);const start=await request('/commerce/orders/'+order._id+'/payment',{body:{}});assert.equal(start.data.amount,28900);const bad=capture(start.data.gatewayOrderId,{amount:1});assert.equal((await request('/commerce/orders/'+order._id+'/verify',{body:{razorpay_order_id:bad.order_id,razorpay_payment_id:bad.id,razorpay_signature:bad.signature}})).status,409);payments.delete(bad.id);const p=capture(start.data.gatewayOrderId);const payload={razorpay_order_id:p.order_id,razorpay_payment_id:p.id,razorpay_signature:p.signature};assert.equal((await request('/commerce/orders/'+order._id+'/verify',{body:{...payload,razorpay_signature:'invalid'}})).status,400);const paid=await request('/commerce/orders/'+order._id+'/verify',{body:payload});assert.equal(paid.data.order.fulfillment.payment.paid,true);assert.equal((await request('/commerce/orders/'+order._id+'/verify',{body:payload})).status,200);assert.equal((await Flow.findById(order._id)).payments.length,1);assert.equal((await request('/commerce/orders/'+order._id+'/check',{headers:owner,body:{}})).status,403);assert.equal((await update(order._id,'Out for Delivery')).status,200);});
test('signed webhooks recover browser-close payments, cancellation refunds once and never claims pending refunds completed',async()=>{const {order}=await place('online');await update(order._id,'Accepted',eta());const start=await request('/commerce/orders/'+order._id+'/payment',{body:{}}),p=capture(start.data.gatewayOrderId);const raw=Buffer.from(JSON.stringify({event:'payment.captured',payload:{payment:{entity:p}}})),signature=createHmac('sha256',env.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');await assert.rejects(service.webhook(raw,'bad'));await service.webhook(raw,signature);await service.webhook(raw,signature);const cancelled=await update(order._id,'Cancelled');assert.equal(cancelled.data.order.fulfillment.payment.status,'Refund pending');let flow=await Flow.findById(order._id);const reference=flow.payments[0].refundIntent;const calls=refundCalls;await service.sweep();assert.equal(refundCalls,calls);refunds.get(reference).status='processed';const checked=await request('/commerce/orders/'+order._id+'/check',{body:{}});assert.equal(checked.data.order.fulfillment.payment.status,'Refunded');assert.equal((await Flow.findById(order._id)).payments.length,1);});
test('confirmation/payment expiry releases stock and late captured payments are refunded without reopening the order',async()=>{const one=await place(),two=await place('online');await update(two.order._id,'Accepted',eta());const start=await request('/commerce/orders/'+two.order._id+'/payment',{body:{}});await Flow.updateOne({_id:one.order._id},{$set:{confirmationDeadline:new Date(+clock-1000)}});await Flow.updateOne({_id:two.order._id},{$set:{paymentDeadline:new Date(+clock-1000)}});await service.sweep();assert.equal((await Order.findById(one.order._id)).status,'Cancelled');assert.equal((await Order.findById(two.order._id)).status,'Cancelled');const p=capture(start.data.gatewayOrderId);const late=await request('/commerce/orders/'+two.order._id+'/verify',{body:{razorpay_order_id:p.order_id,razorpay_payment_id:p.id,razorpay_signature:p.signature}});assert.equal(late.data.order.status,'Cancelled');assert.equal(late.data.order.fulfillment.payment.status,'Refund pending');});
test('provider outage holds uncertain payment expiry; cash still works and unavailable gateway is explicit',async()=>{const {order}=await place('online');await update(order._id,'Accepted',eta());await request('/commerce/orders/'+order._id+'/payment',{body:{}});await Flow.updateOne({_id:order._id},{$set:{paymentDeadline:new Date(+clock-1000)}});apiFailure=true;await service.sweep();assert.equal((await Order.findById(order._id)).status,'Accepted');apiFailure=false;assert.equal(require('../commerce/razorpay')({env:{}}).ready,false);assert.equal(require('../commerce/razorpay')({env:{...env,RAZORPAY_KEY_ID:'rzp_live_example'}}).ready,false);});
test('multiple shops create independent order cards, bills, payment methods and cancellation',async()=>{const shop=await Shop.findById(f.shopId);await Shop.updateOne({_id:f.secondShopId},{$set:{deliveryRules:{...shop.deliveryRules,slabs:[{fromKm:0,toKm:5,charge:0}],online:false}}});const second=await Product.create({shopId:f.secondShopId,name:'Second shop product',price:350,inStock:true,stockQuantity:5,options:[],variants:[],customizations:[]});const a=await place(),q=await quote({shopId:f.secondShopId,productId:String(second._id)});assert.deepEqual(q.data.methods,['cash']);const b=await request('/orders',{body:{quoteId:q.data.id,customerName:'Test Buyer',customerPhone:'9000000000',paymentMethod:'cash',requestId:randomUUID()}});assert.equal(b.status,201);assert.equal(b.data.order.totalAmount,350);assert.notEqual(a.order._id,b.data.order._id);await update(a.order._id,'Cancelled');assert.equal((await Order.findById(b.data.order._id)).status,'Pending');const history=(await request('/my/orders')).data;assert.ok(history.some(o=>o.shopId?._id===f.shopId));assert.ok(history.some(o=>o.shopId?._id===f.secondShopId));});

test('authenticated live order stream stays connected and emits a new order event; other owners cannot subscribe',async()=>{
 assert.equal((await request('/commerce/shops/'+f.shopId+'/events')).status,403);
 const controller=new AbortController();const response=await fetch(base+'/api/commerce/shops/'+f.shopId+'/events',{headers:owner,signal:controller.signal});assert.equal(response.status,200);const reader=response.body.getReader();const decoder=new TextDecoder();const ready=await reader.read();assert.match(decoder.decode(ready.value),/event: ready/);
 try{await place();const result=await Promise.race([reader.read(),new Promise((_,reject)=>setTimeout(()=>reject(Error('No live order event')),2000))]);assert.match(decoder.decode(result.value),/event: order/);}finally{controller.abort();await reader.cancel().catch(()=>{});}
});
test('different successful attempts keep one paid order and refund extra captured funds',async()=>{
 const {order}=await place('online');await update(order._id,'Accepted',eta());const one=await request('/commerce/orders/'+order._id+'/payment',{body:{}}),two=await request('/commerce/orders/'+order._id+'/payment',{body:{}});assert.notEqual(one.data.gatewayOrderId,two.data.gatewayOrderId);capture(one.data.gatewayOrderId);capture(two.data.gatewayOrderId);
 const result=await request('/commerce/orders/'+order._id+'/check',{body:{}});assert.equal(result.data.order.fulfillment.payment.paid,true);assert.match(result.data.order.fulfillment.payment.status,/extra payment refund pending/);const flow=await Flow.findById(order._id);assert.equal(flow.payments.filter(p=>p.winner).length,1);assert.equal(flow.payments.filter(p=>p.refundIntent).length,1);assert.equal((await Order.findById(order._id)).status,'Accepted');
});
test('push subscriptions reject untrusted endpoints and unowned shops',async()=>{
 const body={subscription:{endpoint:'https://127.0.0.1/private',keys:{auth:'abcdefghijklmnop',p256dh:'abcdefghijklmnop'}}};assert.equal((await request('/commerce/shops/'+f.shopId+'/push',{headers:owner,body})).status,400);assert.equal((await request('/commerce/shops/'+f.shopId+'/push',{body})).status,403);
});

test('scheduled recovery finds captured and late payments even when browser callbacks and webhooks are missing',async()=>{
 const first=await place('online');await update(first.order._id,'Accepted',eta());const start=await request('/commerce/orders/'+first.order._id+'/payment',{body:{}});capture(start.data.gatewayOrderId);await Flow.updateOne({_id:first.order._id},{$set:{nextPaymentCheckAt:new Date(+clock-1)}});await service.sweep();assert.equal((await service.decorate([await Order.findById(first.order._id)]))[0].fulfillment.payment.paid,true);
 const second=await place('online');await update(second.order._id,'Accepted',eta());const another=await request('/commerce/orders/'+second.order._id+'/payment',{body:{}});await update(second.order._id,'Cancelled');capture(another.data.gatewayOrderId);await Flow.updateOne({_id:second.order._id},{$set:{nextPaymentCheckAt:new Date(+clock-1)}});await service.sweep();const result=(await service.decorate([await Order.findById(second.order._id)]))[0];assert.equal(result.status,'Cancelled');assert.equal(result.fulfillment.payment.status,'Refund pending');
});

test('refund-only webhooks verify provider ownership and amount, recover missing refund IDs and tolerate stale duplicate events',async()=>{
 const {order}=await place('online');await update(order._id,'Accepted',eta());const start=await request('/commerce/orders/'+order._id+'/payment',{body:{}});capture(start.data.gatewayOrderId);await request('/commerce/orders/'+order._id+'/check',{body:{}});await update(order._id,'Cancelled');
 const flow=await Flow.findById(order._id),row=flow.payments[0],actual=refunds.get(row.refundIntent),calls=refundCalls;
 const send=async(entity,signature)=>{const raw=Buffer.from(JSON.stringify({event:'refund.processed',payload:{refund:{entity}}}));return service.webhook(raw,signature||createHmac('sha256',env.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex'));};
 await assert.rejects(send(actual,'invalid'),/signature/);
 const originalAmount=actual.amount;actual.amount=1;await assert.rejects(send(actual),/does not match/);actual.amount=originalAmount;
 const originalPayment=actual.payment_id;actual.payment_id='pay_unrelated';await assert.rejects(send({...actual,payment_id:originalPayment}),/does not match/);actual.payment_id=originalPayment;
 // A signed payload claiming success cannot override the provider's pending result.
 await send({...actual,status:'processed'});assert.equal((await Flow.findById(order._id)).payments[0].refundStatus,'pending');
 // Simulate the refund API succeeding but its response being lost before the ID was saved.
 await Flow.updateOne({_id:order._id},{$unset:{'payments.0.refundId':''}});actual.status='processed';await send(actual);await send({...actual,status:'pending'});
 const updated=await Flow.findById(order._id);assert.equal(updated.payments[0].refundId,actual.id);assert.equal(updated.payments[0].refundStatus,'processed');assert.equal(refundCalls,calls);assert.equal((await service.decorate([await Order.findById(order._id)]))[0].fulfillment.payment.status,'Refunded');
});

test('shop and admin finance reports follow delivery and cash receipt, with shop isolation',async()=>{
 const {order}=await place('cash');
 await update(order._id,'Accepted',eta());await update(order._id,'Out for Delivery');await update(order._id,'Delivered');
 const path='/commerce/shops/'+f.shopId+'/finance';
 assert.equal((await request(path)).status,403);
 assert.equal((await request('/commerce/shops/'+f.secondShopId+'/finance',{headers:owner})).status,403);
 const before=await request(path,{headers:owner});assert.equal(before.status,200,JSON.stringify(before.data));
 const line=before.data.rows.find(row=>row.id===order._id);assert.equal(line.total,28900);assert.equal(line.completedCollected,0);
 assert.ok(before.data.summary.awaitingCollectionPaise>=28900);
 await request('/commerce/shops/'+f.shopId+'/orders/'+order._id+'/cash',{headers:owner,body:{}});
 const after=await request(path,{headers:owner});assert.equal(after.status,200);
 assert.equal(after.data.rows.find(row=>row.id===order._id).completedCollected,28900);
 assert.equal(after.data.shops[f.secondShopId],undefined);
 const nextPage=await request(path+'?page=2',{headers:owner});assert.equal(nextPage.status,200);assert.equal(nextPage.data.summary.orders,after.data.summary.orders);assert.equal(nextPage.data.rows.length,0);
 assert.equal((await request(path+'?from=2026-02-30',{headers:owner})).status,400);
 const adminReport=await request('/admin/finance',{headers:{Authorization:'Bearer '+f.admin.token}});
 assert.equal(adminReport.status,200,JSON.stringify(adminReport.data));
 assert.ok(adminReport.data.shops.some(shop=>shop.id===f.shopId&&shop.completedCollectedPaise>=28900));
 assert.ok(adminReport.data.shops.some(shop=>shop.id===f.secondShopId));
 assert.equal((await request('/admin/finance',{headers:owner})).status,403);
});


test('admin feature policy persists, rejects stale updates and applies access controls',async()=>{
 const headers=adminHeaders();
 assert.equal((await request('/admin/features/settings',{headers:owner})).status,403);
 const initial=await request('/admin/features/settings',{headers});
 assert.equal(initial.status,200);
 assert.equal(initial.data.policy.photo_search.enabled,true);
 const policy={...initial.data.policy,photo_search:{enabled:false,dailyLimit:5}};
 const updated=await request('/admin/features/settings',{headers,method:'PUT',body:{policy,revision:initial.data.revision}});
 assert.equal(updated.status,200);
 assert.equal(updated.data.policy.photo_search.enabled,false);
 await assert.rejects(require('../admin/featureControl').admit('photo_search',{_id:f.productId},true),{status:403});
 assert.equal((await request('/admin/features/settings',{headers,method:'PUT',body:{policy,revision:initial.data.revision}})).status,409);
 assert.equal((await request('/admin/features/settings',{headers,method:'PUT',body:{policy:initial.data.policy,revision:updated.data.revision}})).status,200);
 const activity=await request('/admin/activity',{headers});
 assert.ok(activity.data.items.some(row=>row.action==='search_ai.settings'));
});

test('admin reviews barcode listings and sees delivery and Photo Studio event reports',async()=>{
 const headers=adminHeaders();
 const route='/admin/features/barcodes';
 await Product.updateOne({_id:f.productId},{$set:{barcode:'04006381333931'}});
 const lookup=await request(route+'/lookup?barcode=4006381333931',{headers});
 assert.equal(lookup.status,200);
 assert.equal(lookup.data.items[0].productId,f.productId);
 const flagged=await request(route+'/flags',{headers,body:{barcode:'4006381333931',productId:f.productId,reason:'Review test packaging'}});
 assert.equal(flagged.status,201);
 const resolved=await request(route+'/flags/'+flagged.data._id+'/resolve',{headers,method:'PUT',body:{resolution:'Checked test packaging'}});
 assert.equal(resolved.data.status,'Resolved');
 const checkout=await request('/admin/features/reports/checkout?days=7&shopId='+f.shopId,{headers});
 assert.equal(checkout.status,200);
 assert.ok(checkout.data.totals.some(row=>row.feature==='delivery_quote'&&row.code==='success'));
 assert.ok(checkout.data.totals.some(row=>row.feature==='order_placement'&&row.code==='success'));
 const {record}=require('../admin/featureEvents');
 await record('studio_ai','preview','success',{shopId:f.shopId});
 const photos=await request('/admin/features/reports/photo_studio?days=7&shopId='+f.shopId,{headers});
 assert.equal(photos.status,200);
 assert.ok(photos.data.totals.some(row=>row.feature==='studio_ai'&&row.code==='success'));
 assert.equal((await request('/admin/features/reports/checkout',{headers:owner})).status,403);
});
