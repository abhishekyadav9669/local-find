const mongoose = require('mongoose');
const { randomUUID, createHash } = require('node:crypto');
const {stockPath}=require('../variants/config');
const configuration=p=>{const d=p.toObject?p.toObject():p;return {options:d.options||[],variants:d.variants||[],customizations:d.customizations||[]};};
const variantStock=c=>Object.fromEntries(c.variants.map(v=>[v.id,{quantity:v.stockQuantity,paused:v.enabled===false,revision:0}]));

// A shop's quantities and active order receipts share ONE MongoDB document.
// Conditional writes reserve/return every line atomically, even on standalone MongoDB.
// Orders is a recoverable projection; receipts remain until that projection is durable.
const Inventory = mongoose.model('Inventory', new mongoose.Schema({
    _id: mongoose.Schema.Types.ObjectId,
    stock: { type: mongoose.Schema.Types.Mixed, default: {} },
    receipts: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { minimize: false }));
const fail = (status,message) => { const e = new Error(message); e.status = status; throw e; };
const quantity = value => {
    if (!Number.isSafeInteger(value) || value < 0 || value > 999999) fail(400,'Stock quantity must be a whole number from 0 to 999999.');
    return value;
};
const transitions = {Pending:['Accepted','Cancelled'],Accepted:['Out for Delivery','Cancelled'],'Out for Delivery':['Delivered','Cancelled'],Delivered:[],Cancelled:[]};

module.exports = function inventoryService({Product,getOrder}) {
    async function ensure(products) {
        const groups = new Map();
        for (const p of products) {
            const sid = String(p.shopId?._id || p.shopId);
            if(!mongoose.isValidObjectId(sid))continue;
            if (!groups.has(sid)) groups.set(sid,[]);
            groups.get(sid).push(p);
        }
        for (const [sid,list] of groups) {
            try { await Inventory.updateOne({_id:sid},{$setOnInsert:{stock:{},receipts:{}}},{upsert:true}); }
            catch(e) { if(e.code !== 11000) throw e; }
            const current=await Inventory.findById(sid).lean();
            for(const p of list){
                const path=`stock.${p._id}`,c=configuration(p);
                if(!current.stock?.[String(p._id)])await Inventory.updateOne({_id:sid,[path]:{$exists:false}},{$set:{[path]:{quantity:Number.isInteger(p.stockQuantity)?p.stockQuantity:null,paused:p.inStock===false,revision:0,configuration:c,configurationRevision:0,variants:variantStock(c)}}});
                else if(!current.stock[String(p._id)].configuration)await Inventory.updateOne({_id:sid,[path+'.configuration']:{$exists:false}},{$set:{[path+'.configuration']:c,[path+'.configurationRevision']:0,[path+'.variants']:variantStock(c)}});
            }
        }
        return Inventory.find({_id:{$in:[...groups.keys()]}}).lean();
    }
    async function withStock(products) {
        const data = products.map(p=>{const {photoOriginalUrl,...visible}=p.toObject ? p.toObject() : p;return visible;});
        const inventories = new Map((await ensure(data)).map(i=>[String(i._id),i]));
        return data.map(p=>{
            const s = inventories.get(String(p.shopId?._id || p.shopId))?.stock?.[String(p._id)];
            const config=s?.configuration||configuration(p);
            const variants=config.variants.map(v=>{const row=s?.variants?.[v.id];return {...v,stockQuantity:row?.quantity??0,enabled:!row?.paused,inStock:!s?.paused&&!row?.paused&&(row?.quantity||0)>0};});
            const qty=variants.length?variants.reduce((n,v)=>n+v.stockQuantity,0):s?.quantity??null;
            const prices=variants.map(v=>v.price),cheapest=variants.length?variants.reduce((a,b)=>a.price<=b.price?a:b):null;
            return {...p,...(p.shopId?.shopName && {shopId:{...p.shopId,deliveryAvailable:require('../commerce/deliveryWindow').acceptsDelivery(p.shopId)}}),...config,variants,price:cheapest?cheapest.price:p.price,mrp:cheapest?cheapest.mrp:p.mrp,...(variants.length?{priceRange:{min:Math.min(...prices),max:Math.max(...prices)}}:{}),stockQuantity:qty,stockRevision:s?.revision??0,configurationRevision:s?.configurationRevision??0,stockPaused:Boolean(s?.paused),inStock:!s?.paused&&(variants.length?variants.some(v=>v.inStock):Number.isInteger(qty)&&qty>0)};
        });
    }
    async function setQuantity(product,value,revision) {
        quantity(value); await ensure([product]);
        if((await withStock([product]))[0].variants.length)fail(400,'Choose the variant whose stock you want to update.');
        if(!Number.isInteger(revision) || revision < 0) fail(400,'Refresh this product before changing its stock.');
        const path = `stock.${product._id}`;
        const changed = await Inventory.findOneAndUpdate({_id:product.shopId,[`${path}.revision`]:revision},{$set:{[`${path}.quantity`]:value,[`${path}.paused`]:false},$inc:{[`${path}.revision`]:1}},{new:true});
        if(!changed) fail(409,'Stock changed while you were editing. Refresh and enter the updated quantity.');
        return (await withStock([product]))[0];
    }
    async function toggle(product,revision) {
        await ensure([product]); const path=`stock.${product._id}`;
        if(!Number.isInteger(revision)) fail(400,'Refresh this product before changing availability.');
        const current=(await withStock([product]))[0];
        const updated=await Inventory.findOneAndUpdate({_id:product.shopId,[`${path}.revision`]:revision},{$set:{[`${path}.paused`]:!current.stockPaused},$inc:{[`${path}.revision`]:1}},{new:true});
        if(!updated) fail(409,'Stock changed. Refresh the inventory and try again.');
        return (await withStock([product]))[0];
    }
    async function configure(product,config,revision,baseQuantity){
        await ensure([product]);if(!Number.isInteger(revision)||revision<0)fail(400,'Refresh this product before editing options.');
        const sid=product.shopId,path=`stock.${product._id}`,current=await Inventory.findById(sid).lean(),entry=current.stock[String(product._id)];
        const oldIds=new Set((entry.configuration?.variants||[]).map(v=>v.id)),newIds=new Set(config.variants.map(v=>v.id));
        const changingMode=Boolean(oldIds.size)!==Boolean(newIds.size);
        const active=Object.values(current.receipts||{}).filter(r=>!['Delivered','Cancelled'].includes(r.status));
        if(active.some(r=>r.items.some(i=>String(i.productId)===String(product._id)&&(changingMode||(i.variantId&&!newIds.has(i.variantId))))))fail(409,'Complete or cancel pending orders for the affected options before changing or removing them.');
        const set={[path+'.configuration']:config};
        for(const v of config.variants){set[path+'.variants.'+v.id+'.quantity']=v.stockQuantity;set[path+'.variants.'+v.id+'.paused']=!v.enabled;}
        if(!config.variants.length&&baseQuantity!==undefined){quantity(baseQuantity);set[path+'.quantity']=baseQuantity;if(entry.quantity!==baseQuantity)set[path+'.paused']=false;}
        const updated=await Inventory.findOneAndUpdate({_id:sid,[path+'.revision']:revision},{$set:set,$inc:{[path+'.revision']:1,[path+'.configurationRevision']:1}},{new:true});
        if(!updated)fail(409,'Stock or options changed while you were editing. Refresh and review the current counts.');
        return (await withStock([product]))[0];
    }
    async function setVariantQuantity(product,variantId,value,revision){
        quantity(value);const current=(await withStock([product]))[0];
        if(!current.variants.some(v=>v.id===variantId))fail(404,'Variant not found.');
        if(!Number.isInteger(revision)||revision<0)fail(400,'Refresh this product before changing stock.');
        const root=`stock.${product._id}`,path=root+'.variants.'+variantId;
        const updated=await Inventory.findOneAndUpdate({_id:product.shopId,[root+'.revision']:revision},{$set:{[path+'.quantity']:value,[path+'.paused']:false},$inc:{[root+'.revision']:1,[path+'.revision']:1}},{new:true});
        if(!updated)fail(409,'Stock changed while you were editing. Refresh the product.');
        return (await withStock([product]))[0];
    }
    async function mirror(sid,id,receipt) {
        const Order=getOrder(); const {fingerprint,revision,...order}=receipt;
        try {
            await Order.updateOne({_id:id,$or:[{stockRevision:{$lte:revision}},{stockRevision:{$exists:false}}]},{$set:{...order,stockFingerprint:fingerprint,stockRevision:revision,stockTracked:true}},{upsert:true,runValidators:true});
        } catch(e) { if(e.code !== 11000) throw e; }
        if(['Delivered','Cancelled'].includes(receipt.status)) await Inventory.updateOne({_id:sid,[`receipts.${id}.revision`]:revision,[`receipts.${id}.status`]:receipt.status},{$unset:{[`receipts.${id}`]:''}});
        return Order.findById(id);
    }
    async function reserve(payload,products,requestId) {
        await ensure(products);
        if(requestId !== undefined && (typeof requestId !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(requestId))) fail(400,'Invalid checkout reference. Refresh and try again.');
        const id=createHash('sha256').update(`${payload.shopId}:${requestId || randomUUID()}`).digest('hex').slice(0,24);
        const fingerprint=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
        const existing=await getOrder().findById(id);
        if(existing) { if(existing.stockFingerprint!==fingerprint)fail(409,'This checkout reference was already used. Refresh before placing a different order.');return {order:existing,repeated:true}; }
        const receipt={...payload,status:'Pending',createdAt:new Date(),statusHistory:[{status:'Pending',at:new Date(),actor:'customer'}],fingerprint,revision:0};
        const filter={_id:payload.shopId,[`receipts.${id}`]:{$exists:false},$expr:{$lt:[{$size:{$objectToArray:{$ifNull:['$receipts',{}]}}},100]}};
        const inc={};
        const pools=new Map(),byId=new Map(products.map(p=>[String(p._id),p]));
        for(const item of payload.items){const path=stockPath(item);pools.set(path,(pools.get(path)||0)+item.qty);filter[`stock.${item.productId}.paused`]=false;filter[`stock.${item.productId}.configurationRevision`]=byId.get(item.productId).configurationRevision;inc[`stock.${item.productId}.revision`]=(inc[`stock.${item.productId}.revision`]||0)+1;}
        for(const [path,qty]of pools){filter[path+'.quantity']={$gte:qty};filter[path+'.paused']=false;inc[path+'.quantity']=-qty;}
        const saved=await Inventory.findOneAndUpdate(filter,{$inc:inc,$set:{[`receipts.${id}`]:receipt}},{new:true}).lean();
        if(!saved) {
            const pending=await Inventory.findById(payload.shopId).lean();
            const previous=pending?.receipts?.[id];
            if(previous && previous.fingerprint === fingerprint) return {order:await mirror(payload.shopId,id,previous),repeated:true};
            fail(409,'Available stock changed, or the store has too many pending orders. Refresh your bag and try again.');
        }
        return {order:await mirror(payload.shopId,id,saved.receipts[id]),repeated:false};
    }
    async function changeStatus(order,status,{pendingOnly=false,actor='shop'}={}) {
        if(!Object.hasOwn(transitions,status)) fail(400,'Invalid order status.');
        if(order.status === status) return order;
        if(!transitions[order.status]?.includes(status)) fail(409,'This order cannot move to that status. Refresh the orders list.');
        if(pendingOnly && order.status!=='Pending')fail(409,'The shop has already accepted this order. Please call the shop.');
        if(!order.stockTracked) {
            const changed=await getOrder().findOneAndUpdate({_id:order._id,status:order.status},{$set:{status},$push:{statusHistory:{status,at:new Date(),actor}}},{new:true});
            if(!changed) fail(409,'Order status changed. Refresh and try again.');
            return changed; // Historical orders never deducted quantity, so never return it.
        }
        const id=String(order._id),path=`receipts.${id}`;
        const current=await Inventory.findById(order.shopId).lean();
        const receipt=current?.receipts?.[id];
        if(!receipt) {
            const latest=await getOrder().findById(id);
            if(latest.status === status) return latest;
            fail(409,'This order has already been completed or cancelled. Refresh orders.');
        }
        if(receipt.status === status) return mirror(order.shopId,id,receipt);
        if(pendingOnly && receipt.status!=='Pending')fail(409,'The shop has already accepted this order. Please call the shop.');
        if(!transitions[receipt.status]?.includes(status)) fail(409,'Order status changed. Refresh orders.');
        const inc={[`${path}.revision`]:1};
        if(status === 'Cancelled')for(const item of receipt.items){const pool=stockPath(item)+'.quantity';inc[pool]=(inc[pool]||0)+item.qty;const revision=`stock.${item.productId}.revision`;inc[revision]=(inc[revision]||0)+1;}
        const history=[...(receipt.statusHistory||[{status:'Pending',at:receipt.createdAt,actor:'customer'}]),{status,at:new Date(),actor}];
        const updated=await Inventory.findOneAndUpdate({_id:order.shopId,[`${path}.status`]:receipt.status,[`${path}.revision`]:receipt.revision},{$set:{[`${path}.status`]:status,[`${path}.statusHistory`]:history},$inc:inc},{new:true}).lean();
        if(!updated) {
            const latest=await getOrder().findById(id);
            if(latest?.status === status) return latest;
            fail(409,'Order was updated by another request. Refresh orders.');
        }
        return mirror(order.shopId,id,updated.receipts[id]);
    }
    async function reconcile(sid) {
        const entries=await Inventory.find({...(sid?{_id:sid}:{}),receipts:{$ne:{}}}).lean();
        for(const inventory of entries) for(const [id,receipt] of Object.entries(inventory.receipts || {})) await mirror(inventory._id,id,receipt);
    }
    async function customerShops(customerId){
        const docs=await Inventory.find({$expr:{$in:[customerId,{$map:{input:{$objectToArray:{$ifNull:['$receipts',{}]}},as:'entry',in:'$$entry.v.customerId'}}]}}).select('_id').lean();
        return docs.map(d=>String(d._id));
    }
    return {withStock,setQuantity,setVariantQuantity,configure,toggle,reserve,changeStatus,reconcile,quantity,customerShops};
};
