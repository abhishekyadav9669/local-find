const express=require('express');
const mongoose=require('mongoose');
const jwt=require('jsonwebtoken');
const {PHOTO_STYLES,imageBuffer}=require('../photos/config');
const {normalizeProductDetails}=require('../website/productDetails');
const {normalizeConfiguration,verifiedLine,lineKey,safeId}=require('../variants/config');
const {normalizeBarcode}=require('../shopping/barcode');
const diagnostics=require('../commerce/diagnostics');
module.exports=function({Product,Shop,User,getOrder,jwtSecret,inventory,getCommerce}) {
    const router=express.Router();
    const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
    const fail=(status,message)=>{const e=new Error(message);e.status=status;throw e;};
    const id=value=>{if(!mongoose.isValidObjectId(value))fail(400,'Invalid record reference.');return value;};
    const {auth}=require('../middleware/access').access({User,jwtSecret});
    const {activeShopFilter,shopAvailable}=require('../middleware/access');
    const owner=async(req,shopId)=>{const shop=await Shop.findById(id(shopId));if(!shop)fail(404,'Shop not found.');if(String(shop.ownerId)!==String(req.account._id))fail(403,'You can only manage your own shop.');return shop;};
    const productOwner=async req=>{const p=await Product.findById(id(req.params.id));if(!p)fail(404,'Product not found.');await owner(req,p.shopId);return p;};
    const productData=body=>{
        const data=normalizeProductDetails(body);
        if(body.barcode!==undefined)data.barcode=normalizeBarcode(body.barcode,true);
        if(body.name!==undefined){if(typeof body.name!=='string'||!body.name.trim()||body.name.length>180)fail(400,'Enter a product name (up to 180 characters).');data.name=body.name.trim();}
        if(body.price!==undefined){if(!Number.isFinite(body.price)||body.price<0)fail(400,'Enter a valid product price.');data.price=body.price;}
        if(body.description!==undefined){if(typeof body.description!=='string'||body.description.length>5000)fail(400,'Product description is too long.');data.description=body.description;}
        if(body.imageUrl!==undefined)data.imageUrl=body.imageUrl;
        if(body.photoOriginalUrl!==undefined){
            if(body.photoOriginalUrl!=='')imageBuffer(body.photoOriginalUrl);
            data.photoOriginalUrl=body.photoOriginalUrl;
        }
        if(body.photoStyle!==undefined){if(!PHOTO_STYLES.includes(body.photoStyle))fail(400,'Invalid photo style.');data.photoStyle=body.photoStyle;}
        return data;
    };
    router.get('/products',wrap(async(req,res)=>{const shops=await Shop.find(await activeShopFilter(User)).distinct('_id');res.json(await inventory.withStock(await Product.find({shopId:{$in:shops}}).populate({path:'shopId',select:'-website -moderationReason'})));}));
    router.get('/market/products',wrap(require('./marketProducts')({Product,Shop,User,inventory})));
    router.get('/products/:shopId',wrap(async(req,res,next)=>{const shop=await Shop.findById(id(req.params.shopId));if(!shop)fail(404,'Shop not found.');if(!await shopAvailable(shop,User))return auth(req,res,error=>{if(error)return next(error);return Promise.resolve(owner(req,shop._id)).then(async()=>res.json(await inventory.withStock(await Product.find({shopId:shop._id})))).catch(next);});res.json(await inventory.withStock(await Product.find({shopId:shop._id})));}));
    router.get('/product/:id',wrap(async(req,res)=>{const p=await Product.findById(id(req.params.id)).populate({path:'shopId',select:'-website -moderationReason'});if(!p)fail(404,'Product not found.');if(!await shopAvailable(p.shopId,User))fail(403,'This store is temporarily unavailable.');res.json((await inventory.withStock([p]))[0]);}));
    router.post('/products',auth,wrap(async(req,res)=>{
        const shop=await owner(req,req.body.shopId),config=normalizeConfiguration(req.body);
        const qty=config.variants.length?config.variants.reduce((n,v)=>n+v.stockQuantity,0):inventory.quantity(req.body.stockQuantity??0);
        const data=productData(req.body);if(config.variants.length){data.price=Math.min(...config.variants.map(v=>v.price));data.barcode='';}
        const p=new Product({...data,...config,shopId:shop._id,category:shop.category,stockQuantity:qty,inStock:true});
        await p.save();res.status(201).json({message:'Product added.',product:(await inventory.withStock([p]))[0]});
    }));
    router.put('/products/:id/variants/:variantId/stock',auth,wrap(async(req,res)=>{
        const p=await productOwner(req);if(!safeId(req.params.variantId))fail(400,'Invalid variant reference.');
        res.json({message:'Variant stock updated.',product:await inventory.setVariantQuantity(p,req.params.variantId,req.body.stockQuantity,req.body.stockRevision)});
    }));
    router.put('/products/:id/stock-quantity',auth,wrap(async(req,res)=>{
        const p=await productOwner(req);res.json({message:'Stock updated.',product:await inventory.setQuantity(p,req.body.stockQuantity,req.body.stockRevision)});
    }));
    router.put('/products/:id/stock',auth,wrap(async(req,res)=>{
        const p=await productOwner(req);res.json({message:'Availability updated.',product:await inventory.toggle(p,req.body.stockRevision)});
    }));
    router.put('/products/:id',auth,wrap(async(req,res)=>{
        const p=await productOwner(req),current=(await inventory.withStock([p]))[0],data=productData(req.body);
        const configEdit=['options','variants','customizations'].some(k=>req.body[k]!==undefined)||current.variants.length>0||current.customizations.length>0;
        const config=configEdit?normalizeConfiguration(req.body,current):null;
        if(req.body.stockQuantity!==undefined&&!config?.variants.length)inventory.quantity(req.body.stockQuantity);
        if(config){Object.assign(data,config);if(config.variants.length){data.price=Math.min(...config.variants.map(v=>v.price));data.stockQuantity=config.variants.reduce((n,v)=>n+v.stockQuantity,0);data.barcode='';}}
        p.set(data);await p.validate();
        if(config)await inventory.configure(p,config,req.body.stockRevision,req.body.stockQuantity);
        else if(req.body.stockQuantity!==undefined&&current.stockQuantity!==req.body.stockQuantity)await inventory.setQuantity(p,req.body.stockQuantity,req.body.stockRevision);
        await p.save();res.json({message:'Product updated.',product:(await inventory.withStock([p]))[0]});
    }));
    router.delete('/products/:id',auth,wrap(async(req,res)=>{const p=await productOwner(req);await p.deleteOne();res.json({message:'Product deleted.'});}));
    router.use(['/shop/update-delivery/:shopId','/shop/update/:shopId'],auth,wrap(async(req,res,next)=>{await owner(req,req.params.shopId);next();}));
    router.put('/shop/update/:id',auth,wrap(async(req,res)=>{
        const shop=await owner(req,req.params.id),fields=['shopName','ownerName','category','description','whatsapp','openTime','closeTime','address','city','state','pincode','gstNumber','fssaiNumber'];
        const update=Object.fromEntries(fields.filter(k=>req.body[k]!==undefined).map(k=>[k,req.body[k]]));
        if(req.body.latitude!==undefined||req.body.longitude!==undefined){
            const pin=require('../maps/geometry').point(req.body.latitude,req.body.longitude);
            if(!pin)fail(400,'Choose a valid shop map pin.');
            update.location={type:'Point',coordinates:[pin.lng,pin.lat]};
        }
        if(update.category&&update.category!==shop.category&&!await require('../models/Category').exists({name:update.category,isActive:true}))fail(400,'Select an active category.');
        if(update.whatsapp!==undefined&&!/^[0-9]{10}$/.test(String(update.whatsapp)))fail(400,'Enter a ten digit mobile number.');
        shop.set(update);await shop.save();res.json(shop);
    }));
    router.get('/session',auth,(req,res)=>res.json({user:{id:String(req.account._id),name:req.account.name,email:req.account.email,role:req.account.role}}));
    const customerOrders=async(req,res)=>{
        if(req.params.userId && req.params.userId!==String(req.account._id))fail(403,'You can only view your own orders.');
        // Recover only shops with this customer's durable receipts before listing projections.
        const shops=await inventory.customerShops(String(req.account._id));
        for(const sid of shops)await inventory.reconcile(sid);
        res.json(await getCommerce().decorate(await getOrder().find({customerId:req.account._id}).populate('shopId','shopName subdomain city whatsapp').sort({createdAt:-1}))); 
    };
    router.get('/my/orders',auth,wrap(customerOrders));
    router.get('/user-orders/:userId',auth,wrap(customerOrders));
    router.post('/my/orders/:orderId/cancel',auth,wrap(async(req,res)=>{
        const order=await getOrder().findOne({_id:id(req.params.orderId),customerId:req.account._id});
        if(!order)fail(404,'Order not found.');
        if(!['Pending','Cancelled'].includes(order.status))fail(409,'The shop has already accepted this order. Please call the shop about cancellation.');
        res.json({order:await inventory.changeStatus(order,'Cancelled',{pendingOnly:true,actor:'customer'})});
    }));
    router.post('/orders',auth,wrap(async(req,res)=>{
        if(req.body.quoteId){const result=await diagnostics.placement(req,()=>getCommerce().place(req.account._id,req.body));return res.status(result.repeated?200:201).json(result);}
        if(!(process.env.NODE_ENV==='test'&&process.env.ALLOW_LEGACY_TEST_CHECKOUT==='true'))fail(400,'Choose a delivery address pin and check delivery charges before ordering.');
        const {shopId,items,customerName,customerPhone,customerAddress}=req.body;
        if(typeof customerName!=='string'||!customerName.trim()||customerName.length>100||typeof customerPhone!=='string'||!/^[0-9]{10}$/.test(customerPhone)||typeof customerAddress!=='string'||!customerAddress.trim()||customerAddress.length>500)fail(400,'Please check your name, phone and delivery address.');
        const shop=await Shop.findById(id(shopId));if(!await shopAvailable(shop,User)||!require('../commerce/deliveryWindow').acceptsDelivery(shop))fail(400,'This store is not accepting delivery orders.');
        if(!Array.isArray(items)||!items.length||items.length>100||items.some(i=>!i||!mongoose.isValidObjectId(i.productId)||!Number.isInteger(i.qty)||i.qty<1||i.qty>99))fail(400,'Please check the items and quantities.');

        const products=await inventory.withStock(await Product.find({_id:{$in:items.map(i=>i.productId)},shopId}));
        const byId=new Map(products.map(p=>[String(p._id),p]));
        if(items.some(i=>!byId.get(i.productId)))fail(409,'A product is no longer available from this shop.');
        if(items.some(i=>byId.get(i.productId).saleMode==='enquiry'))fail(409,'Contact the store about enquiry-only products.');
        const customerId=String(req.account._id);
        const verified=items.map(i=>verifiedLine(byId.get(i.productId),i));
        if(new Set(verified.map(lineKey)).size!==verified.length)fail(400,'Combine identical product options before ordering.');
        const payload={shopId:String(shop._id),customerId,customerName:customerName.trim(),customerPhone,customerAddress:customerAddress.trim(),items:verified,totalAmount:Math.round(verified.reduce((s,i)=>s+i.price*i.qty,0)*100)/100};
        const result=await inventory.reserve(payload,products,req.body.requestId);
        res.status(result.repeated?200:201).json({message:'Order received. The store will confirm delivery.',order:result.order});
    }));
    router.get('/orders/:shopId',auth,wrap(async(req,res)=>{await owner(req,req.params.shopId);await inventory.reconcile(req.params.shopId);res.json(await getCommerce().decorate(await getOrder().find({shopId:req.params.shopId}).sort({createdAt:-1})));}));
    router.put('/orders/:orderId/status',auth,wrap(async(req,res)=>{const o=await getOrder().findById(id(req.params.orderId));if(!o)fail(404,'Order not found.');await owner(req,o.shopId);res.json({message:'Order updated.',order:await inventory.changeStatus(o,req.body.status,{etaStart:req.body.etaStart,etaEnd:req.body.etaEnd,reason:req.body.reason})});}));
    router.use((e,req,res,next)=>{if(res.headersSent)return next(e);res.status(e.status|| (e.name==='ValidationError'?400:500)).json({message:e.status?e.message:e.name==='ValidationError'?'Please check the product or order details.':'The change could not be completed. Please refresh and try again.'});});
    return router;
};
