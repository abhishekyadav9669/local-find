const {createHash,randomUUID}=require('node:crypto');const {Quote,Flow}=require('./models');const {rules,fee}=require('./rules');const {point}=require('../maps/geometry');const {verifiedLine,lineKey}=require('../variants/config');const {fail,shopAvailable}=require('../middleware/access');
const {record}=require('../admin/featureEvents');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const object=value=>value?.toObject?value.toObject():value;
module.exports=function commerce({Shop,Product,User,getOrder,inventory,road,gateway,notify=async()=>{},now=()=>new Date()}){
 const rawStatus=inventory.changeStatus;
 const paymentSummary=f=>{if(!f)return null;const payments=f.payments||[],paid=payments.some(p=>p.winner&&!p.refundIntent);return {method:f.method,status:f.method==='cash'?(f.cashReceivedAt?'Cash received':'Cash on delivery'):payments.some(p=>p.refundIntent&&p.refundStatus!=='processed')?(paid?'Paid · extra payment refund pending':'Refund pending'):payments.length&&payments.every(p=>p.refundStatus==='processed')?'Refunded':paid?'Paid':f.attempts?.at(-1)?.status==='failed'?'Failed':f.attempts?.at(-1)?.status==='pending'?'Verification pending':'Unpaid',paid,cashReceivedAt:f.cashReceivedAt,mode:'test'};};
 const publicFlow=f=>f?{phase:f.phase,method:f.method,confirmationDeadline:f.confirmationDeadline,paymentDeadline:f.paymentDeadline,etaStart:f.etaStart,etaEnd:f.etaEnd,reason:f.reason,acknowledgedAt:f.acknowledgedAt,payment:paymentSummary(f)}:null;
 async function decorate(orders){const flows=new Map((await Flow.find({_id:{$in:orders.map(o=>o._id)}}).lean()).map(f=>[String(f._id),f]));return orders.map(o=>({...object(o),fulfillment:publicFlow(flows.get(String(o._id)))}));}
 const configFingerprint=shop=>hash({rules:shop.deliveryRules||null,available:require('./deliveryWindow').acceptsDelivery(shop),location:shop.location});
 async function createQuote(customerId,input){
  if(!/^[a-f0-9]{24}$/i.test(input.shopId||''))fail(400,'Choose a valid shop.');
  const shop=await Shop.findById(input.shopId);if(!await shopAvailable(shop,User)||!require('../commerce/deliveryWindow').acceptsDelivery(shop))fail(422,'This store is not accepting delivery orders.','delivery_unavailable');
  if(!shop.deliveryRules)fail(422,'This shop must configure its delivery range and charges before accepting delivery orders.','setup_required');const config=rules(shop.deliveryRules);
  const address=input.address;if(!address||typeof address.text!=='string'||!address.text.trim()||address.text.length>500||!point(address.lat,address.lng)||address.confirmed!==true)fail(400,'Choose and confirm the exact delivery address pin.');
  const items=input.items;if(!Array.isArray(items)||!items.length||items.length>100||items.some(i=>!i||!/^[a-f0-9]{24}$/i.test(i.productId||'')||!Number.isInteger(i.qty)||i.qty<1||i.qty>99))fail(400,'Check your items and quantities.');
  const products=await inventory.withStock(await Product.find({_id:{$in:items.map(i=>i.productId)},shopId:shop._id}));const byId=new Map(products.map(p=>[String(p._id),p]));
  const verified=items.map(i=>{const p=byId.get(i.productId);if(!p||p.saleMode==='enquiry')fail(422,'A product is unavailable for ordering.');return verifiedLine(p,i);});
  if(new Set(verified.map(lineKey)).size!==verified.length)fail(400,'Combine identical selections before checkout.');
  const counts=new Map();for(const i of verified){const key=JSON.stringify([i.productId,i.variantId]),count=(counts.get(key)||0)+i.qty;counts.set(key,count);const p=byId.get(i.productId),v=p.variants.find(v=>v.id===i.variantId);if(!p.inStock||(v&&!v.inStock)||count>(v?.stockQuantity??p.stockQuantity))fail(409,'Available stock changed. Review your bag.','out_of_stock');}
  const subtotal=Math.round(verified.reduce((s,i)=>s+i.price*i.qty,0)*100)/100;
  const route=await road(shop,address),charge=fee(config,route.distanceMeters,subtotal),total=Math.round((subtotal+charge)*100)/100;
  const methods=[...(config.cash?['cash']:[]),...(config.online&&gateway.ready&&total>=1?['online']:[])];if(!methods.length)fail(422,'No payment method is available for this shop. Please contact the shop.','payment_unavailable');
  const cleanAddress={text:address.text.trim(),lat:Number(address.lat),lng:Number(address.lng),confirmed:true};
  const payload={shopId:String(shop._id),customerId:String(customerId),address:cleanAddress,items:verified,subtotal,delivery:{...route,charge,maximumKm:config.maxKm,freeDelivery:charge===0},total,methods,config,configFingerprint:configFingerprint(shop),productSignatures:products.map(p=>[p._id,p.configurationRevision]),gatewayMode:gateway.mode};
  if(await Quote.countDocuments({customerId:String(customerId),expiresAt:{$gt:now()}})>=30)fail(429,'Too many delivery checks. Wait a few minutes before retrying.');
  const quote=await Quote.create({customerId:String(customerId),shopId:String(shop._id),payload,signature:hash(payload),expiresAt:new Date(+now()+5*60000)});
  return {id:String(quote._id),expiresAt:quote.expiresAt,subtotal,delivery:payload.delivery,total,methods,address:cleanAddress,gatewayMode:gateway.mode};
 }
 async function place(customerId,input){
  if(typeof input.requestId!=='string'||!/^[a-zA-Z0-9-]{16,80}$/.test(input.requestId)||!/^[a-f0-9]{24}$/i.test(input.quoteId||''))fail(400,'Check delivery availability again before ordering.');
  if(typeof input.customerName!=='string'||!input.customerName.trim()||input.customerName.length>100||typeof input.customerPhone!=='string'||!/^\d{10}$/.test(input.customerPhone))fail(400,'Enter your name and ten-digit mobile number.');
  const quote=await Quote.findOne({_id:input.quoteId,customerId:String(customerId)});if(!quote)fail(404,'Delivery quote not found.');const q=quote.payload;
  const id=createHash('sha256').update(q.shopId+':'+input.requestId).digest('hex').slice(0,24);
  let flow=await Flow.findById(id);if(flow&&(flow.quoteId!==String(quote._id)||flow.customerId!==String(customerId)||flow.method!==input.paymentMethod))fail(409,'This checkout reference belongs to another request.');
  const old=await getOrder().findById(id);if(old){if(!flow)fail(409,'Checkout reference already used.');return {order:(await decorate([old]))[0],repeated:true};}
  if(+quote.expiresAt<+now())fail(409,'Your delivery quote expired. Check availability again.');
  const shop=await Shop.findById(q.shopId);if(!await shopAvailable(shop,User)||configFingerprint(shop)!==q.configFingerprint)fail(409,'Shop delivery settings changed. Check availability again.','delivery_unavailable');
  if(!q.methods.includes(input.paymentMethod)||(input.paymentMethod==='online'&&!gateway.ready))fail(422,'Choose an available payment method.');
  const products=await inventory.withStock(await Product.find({_id:{$in:q.items.map(i=>i.productId)},shopId:q.shopId}));const byId=new Map(products.map(p=>[String(p._id),p]));for(const item of q.items){const p=byId.get(item.productId);if(!p||p.saleMode==='enquiry')fail(409,'A product changed. Refresh your quote.');verifiedLine(p,item);}
  const payload={shopId:q.shopId,customerId:String(customerId),customerName:input.customerName.trim(),customerPhone:input.customerPhone,customerAddress:q.address.text,items:q.items,totalAmount:q.total,checkout:{version:1,quoteId:String(quote._id),address:q.address,subtotal:q.subtotal,delivery:q.delivery,paymentMethod:input.paymentMethod}};
  if(!flow){try{flow=await Flow.create({_id:id,quoteId:String(quote._id),shopId:q.shopId,customerId:String(customerId),method:input.paymentMethod,amountPaise:Math.round(q.total*100),confirmationDeadline:new Date(+now()+q.config.confirmationMinutes*60000),phase:'Creating'});}catch(e){if(e.code!==11000)throw e;flow=await Flow.findById(id);if(flow.quoteId!==String(quote._id)||flow.method!==input.paymentMethod)fail(409,'Checkout reference already used.');}}
  let result;try{result=await inventory.reserve(payload,products,input.requestId);}catch(error){await inventory.reconcile(q.shopId);const recovered=await getOrder().findById(id);if(recovered)result={order:recovered,repeated:true};else{await Flow.updateOne({_id:id,phase:'Creating'},{$set:{phase:'Abandoned'}});throw error;}}
  await Flow.updateOne({_id:id,phase:{$in:['Creating','Abandoned']}},{$set:{phase:'Pending'}});if(!result.repeated)notify(q.shopId,result.order).catch(()=>{});return {order:(await decorate([result.order]))[0],repeated:result.repeated};
 }
 async function locked(id,fn){
  const token=randomUUID(),date=now();const f=await Flow.findOneAndUpdate({_id:id,$or:[{lockUntil:{$lt:date}},{lockUntil:{$exists:false}}]},{$set:{lockToken:token,lockUntil:new Date(+date+90000)}},{new:true}).lean();if(!f)fail(409,'This order is being updated. Refresh its status shortly.');
  const save=async()=>{const {_id,__v,createdAt,updatedAt,lockToken,lockUntil,...data}=f;const result=await Flow.updateOne({_id:id,lockToken:token},{$set:data});if(!result.matchedCount)fail(409,'Order update expired. Refresh its status.');};
  try{await inventory.reconcile(f.shopId);const order=await getOrder().findById(id);if(!order)fail(404,'Order is still being recovered. Retry shortly.');if(f.phase!==order.status){f.phase=order.status;await save();}return await fn(f,order,save);}finally{await Flow.updateOne({_id:id,lockToken:token},{$unset:{lockToken:'',lockUntil:''}});}
 }
 async function captured(f,order,p,save){
  if(p.currency!=='INR'||p.amount!==f.amountPaise||!f.attempts.some(a=>a.gatewayId===p.order_id))fail(409,'Payment amount or order does not match.');
  if(!['captured','refunded'].includes(p.status))return;
  let row=f.payments.find(v=>v.id===p.id);if(!row){const winner=!f.payments.some(v=>v.winner)&&!['Cancelled','Creating'].includes(f.phase);row={id:p.id,amount:p.amount,winner,receivedAt:now(),...(winner?{}:{refundIntent:randomUUID(),refundStatus:'pending',refundReason:f.phase==='Cancelled'?'Late payment after cancellation':'Duplicate payment'})};f.payments.push(row);}
  if(p.status==='refunded'){row.refundStatus='processed';row.refundIntent ||=randomUUID();}
  if(f.phase==='Cancelled'&&!row.refundIntent){row.refundIntent=randomUUID();row.refundStatus='pending';row.refundReason='Order cancelled';}
  const a=f.attempts.find(a=>a.gatewayId===p.order_id);if(a)a.status='captured';await save();
 }
 async function refreshPayments(f,order,save){
  if(f.method!=='online')return;
  const responses=await Promise.all(f.attempts.filter(a=>a.gatewayId).map(async a=>({a,data:await gateway.payments(a.gatewayId)})));
  let newlyFailed=0;
  for(const {a,data}of responses){for(const p of data.items||[])await captured(f,order,p,save);if((data.items||[]).some(p=>p.status==='authorized'))a.status='pending';else if((data.items||[]).length&&!data.items.some(p=>['captured','refunded'].includes(p.status))){if(a.status!=='failed')newlyFailed+=1;a.status='failed';}}
  f.nextPaymentCheckAt=new Date(+now()+(+now()-+new Date(f.createdAt)>7*86400000?86400000:f.phase==='Cancelled'?300000:60000));await save();
  for(let index=0;index<newlyFailed;index++)await record('payment_provider','status','payment_failed',{orderId:f._id,shopId:f.shopId});
 }
 async function refunds(f,save){for(const p of f.payments.filter(p=>p.refundIntent&&p.refundStatus!=='processed')){try{const result=p.refundId?await gateway.refundStatus(p.refundId):await gateway.refund(p.id,p.amount,p.refundIntent);p.refundId=result.id;p.refundStatus=result.status==='processed'?'processed':'pending';p.refundError='';}catch{p.refundError='Refund awaiting provider confirmation. Support can retry safely.';}await save();}}
 async function changeStatus(order,status,options={}){
  if(!order.checkout?.version)return rawStatus(order,status,options);
  return locked(order._id,async(f,current,save)=>{
   const next={Pending:['Accepted','Cancelled'],Accepted:['Out for Delivery','Cancelled'],'Out for Delivery':['Delivered','Cancelled'],Delivered:[],Cancelled:[]};
   if(current.status!==status&&!next[current.status]?.includes(status))fail(409,'This order cannot move to that status. Refresh orders.');
   if(options.pendingOnly&&current.status!=='Pending')fail(409,'The shop has already accepted this order. Please call the shop.');
   if(f.method==='online'&&['Cancelled','Out for Delivery'].includes(status))await refreshPayments(f,current,save);
   if(status==='Accepted'){
    if(current.status!=='Pending'&&current.status!=='Accepted')fail(409,'This order can no longer be accepted.');if(+f.confirmationDeadline<+now()&&current.status==='Pending')fail(409,'The confirmation window expired. Refresh orders.');
    const start=new Date(options.etaStart),end=new Date(options.etaEnd);if(!Number.isFinite(+start)||!Number.isFinite(+end)||+start<+now()||+end<+start||+end>+now()+7*86400000)fail(400,'Choose a future delivery window, no more than seven days away.');f.etaStart=start;f.etaEnd=end;f.acknowledgedAt ||=now();const quote=await Quote.findById(f.quoteId);f.paymentDeadline ||=new Date(+now()+(quote?.payload?.config?.paymentMinutes||15)*60000);if(f.method==='online'&&+start<+f.paymentDeadline)fail(400,'Delivery must start after the customer payment deadline.');await save();
   }
   if(status==='Out for Delivery'&&f.method==='online'&&!paymentSummary(f).paid)fail(409,'Online payment must be verified before dispatch.');
   if(status==='Cancelled'){f.reason=String(options.reason||'Order cancelled').slice(0,300);for(const p of f.payments)if(!p.refundIntent){p.refundIntent=randomUUID();p.refundStatus='pending';p.refundReason=f.reason;}await save();}
   const updated=await rawStatus(current,status,options);f.phase=updated.status;await save();if(status==='Cancelled')await refunds(f,save);return (await decorate([updated]))[0];
  });
 }
 async function startPayment(id,customerId){return locked(id,async(f,order,save)=>{
  if(f.customerId!==String(customerId))fail(403,'This is not your order.');if(f.method!=='online'||f.phase!=='Accepted')fail(409,'The shop must accept your online order before payment.');
  await refreshPayments(f,order,save);if(paymentSummary(f).paid)return {paid:true,order:(await decorate([order]))[0]};if(+f.paymentDeadline<+now())fail(409,'The payment window expired. Refresh your orders.');
  if(f.attempts.some(a=>a.status==='pending'))fail(409,'A payment is awaiting verification. Check its status before retrying.');if(f.attempts.length>=10)fail(409,'Payment retry limit reached. Contact support.');
  const attempt={reference:randomUUID(),status:'creating',createdAt:now()};f.attempts.push(attempt);await save();
  const result=await gateway.create({amount:f.amountPaise,currency:'INR',receipt:attempt.reference,notes:{localfind_order:String(id)}});if(result.amount!==f.amountPaise||result.currency!=='INR'||!/^order_[a-zA-Z0-9]+$/.test(result.id))fail(503,'Payment provider returned an invalid order.');attempt.gatewayId=result.id;attempt.status='created';f.nextPaymentCheckAt=new Date(+now()+30000);await save();
  return {keyId:gateway.keyId,mode:gateway.mode,gatewayOrderId:result.id,amount:f.amountPaise,currency:'INR',orderId:String(id),customerName:order.customerName,customerPhone:order.customerPhone};
 });}
 async function verify(id,customerId,body){return locked(id,async(f,order,save)=>{if(f.customerId!==String(customerId))fail(403,'This is not your order.');if(!f.attempts.some(a=>a.gatewayId===body.razorpay_order_id)||!gateway.verify(body.razorpay_order_id,body.razorpay_payment_id,body.razorpay_signature))fail(400,'Payment signature could not be verified.');const p=await gateway.payment(body.razorpay_payment_id);await captured(f,order,p,save);await refunds(f,save);return (await decorate([order]))[0];});}
 async function check(id,customerId){return locked(id,async(f,order,save)=>{if(f.customerId!==String(customerId))fail(403,'This is not your order.');await refreshPayments(f,order,save);await refunds(f,save);return (await decorate([order]))[0];});}
 async function action(id,shopId,action){return locked(id,async(f,order,save)=>{if(f.shopId!==String(shopId))fail(403,'Order does not belong to your shop.');if(action==='acknowledge')f.acknowledgedAt ||=now();else if(action==='cash'){if(f.method!=='cash'||f.phase!=='Delivered')fail(409,'Cash can be marked received only for a delivered cash order.');f.cashReceivedAt ||=now();}else fail(400,'Invalid action.');await save();return (await decorate([order]))[0];});}
 async function webhook(raw,signature){
  if(!gateway.verifyWebhook(raw,signature))fail(400,'Invalid webhook signature.');let event;try{event=JSON.parse(raw.toString('utf8'));}catch{fail(400,'Invalid webhook body.');}
  // Refund events contain a refund entity, without a payment/order entity.
  const refund=event.payload?.refund?.entity;
  if(event.event?.startsWith('refund.')&&refund?.id&&refund.payment_id){
   const f=await Flow.findOne({'payments.id':refund.payment_id}).lean();if(!f)return;
   await locked(f._id,async(flow,order,save)=>{
    const row=flow.payments.find(p=>p.id===refund.payment_id);if(!row?.refundIntent)return;
    const actual=await gateway.refundStatus(refund.id);
    if(actual?.id!==refund.id||actual.payment_id!==row.id||actual.amount!==row.amount||actual.currency!=='INR'||(row.refundId&&row.refundId!==actual.id))fail(409,'Refund does not match this payment.');
    // Verify with the provider, so stale or out-of-order events cannot regress a completed refund.
    row.refundId=actual.id;row.refundStatus=actual.status==='processed'?'processed':'pending';row.refundError=actual.status==='failed'?'Refund awaiting provider confirmation. Support can retry safely.':'';await save();
   });return;
  }
  const p=event.payload?.payment?.entity;if(!p?.order_id)return;const f=await Flow.findOne({'attempts.gatewayId':p.order_id}).lean();if(!f)return;await locked(f._id,async(flow,order,save)=>{const actual=await gateway.payment(p.id);await captured(flow,order,actual,save);await refunds(flow,save);});
 }
 let working=false;
 async function sweep(){if(working)return;working=true;try{const flows=await Flow.find({$or:[{phase:{$in:['Creating','Pending']},confirmationDeadline:{$lt:now()}},{phase:'Accepted',method:'online',paymentDeadline:{$lt:now()},'payments.winner':{$ne:true}},{method:'online','attempts.status':{$in:['created','pending']},nextPaymentCheckAt:{$lte:now()}},{'payments.refundStatus':'pending'}]}).sort({nextPaymentCheckAt:1,updatedAt:1}).limit(100).lean();for(const f of flows){try{await locked(f._id,async(flow,order,save)=>{
    if(flow.method==='online'&&flow.nextPaymentCheckAt&&+flow.nextPaymentCheckAt<=+now())await refreshPayments(flow,order,save);
    const deadline=flow.phase==='Pending'?flow.confirmationDeadline:flow.phase==='Accepted'&&flow.method==='online'&&!paymentSummary(flow).paid?flow.paymentDeadline:null;
    if(deadline&&+deadline<+now()){await refreshPayments(flow,order,save);if(flow.phase==='Accepted'&&paymentSummary(flow).paid)return;flow.reason=flow.phase==='Pending'?'Shop confirmation window expired':'Payment window expired';for(const p of flow.payments)if(!p.refundIntent){p.refundIntent=randomUUID();p.refundStatus='pending';}await save();await rawStatus(order,'Cancelled',{actor:'system'});flow.phase='Cancelled';await save();}
    await refunds(flow,save);
   });}catch(e){if(e.status===404&&f.phase==='Creating')await Flow.updateOne({_id:f._id,phase:'Creating'},{$set:{phase:'Abandoned'}});else if(e.status!==409)await Flow.updateOne({_id:f._id},{$set:{lastError:'Order recovery will retry automatically.'}});}}
  }finally{working=false;}}
 inventory.changeStatus=changeStatus;inventory.decorateOrders=decorate;
 return {createQuote,place,decorate,changeStatus,startPayment,verify,check,action,webhook,sweep,gateway,publicFlow};
};
