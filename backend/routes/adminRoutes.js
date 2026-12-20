const express=require('express');
const {wrap,fail}=require('../middleware/access');
const {text,id,list,escaped,paging,errors}=require('../admin/validation');
const {Audit,Settings,Ticket,defaults,settings,audit}=require('../models/Platform');
const Category=require('../models/Category');
const WebsiteTheme=require('../models/WebsiteTheme');
const {mergeThemes,normalizeContent}=require('../website/themeConfig');
module.exports=({User,Shop,Product,getOrder,auth,admin,getInventory})=>{
  const router=express.Router();router.use(auth,admin);
  router.use('/features',require('./adminFeatureRoutes')({Product}));
  router.get('/headlines',wrap(async(req,res)=>res.json(await require('../models/HeroText').find().sort({createdAt:-1}))));
  router.get('/themes',wrap(async(req,res)=>{const usage=await Shop.aggregate([{$group:{_id:'$website.published.themeKey',count:{$sum:1}}}]);res.json(mergeThemes(await WebsiteTheme.find().lean()).map(t=>({...t,version:t.version??1,usageCount:usage.find(x=>x._id===t.key)?.count||0})));}));
  router.use('/categories',require('./categoryRoutes')({Shop,Product,auth,admin,privateList:true}));
  router.get('/overview',wrap(async(req,res)=>{
    const Order=getOrder();
    const [users,shopkeepers,blocked,shops,pending,suspended,products,orders,orderGroups,value,tickets,recentShops,recentActivity,trend]=await Promise.all([
      User.countDocuments(),User.countDocuments({role:'shopkeeper'}),User.countDocuments({blocked:true}),Shop.countDocuments(),Shop.countDocuments({status:'Pending'}),Shop.countDocuments({status:'Suspended'}),Product.countDocuments(),Order.countDocuments(),Order.aggregate([{$group:{_id:'$status',count:{$sum:1}}}]),Order.aggregate([{$match:{status:'Delivered'}},{$group:{_id:null,total:{$sum:{$ifNull:['$checkout.subtotal','$totalAmount']}}}}]),Ticket.countDocuments({status:{$ne:'Resolved'}}),Shop.find().select('shopName category city status createdAt').sort({_id:-1}).limit(5).lean(),Audit.find().sort({createdAt:-1}).limit(5).lean(),Order.aggregate([{$match:{createdAt:{$gte:new Date(Date.now()-7*86400000)}}},{$group:{_id:{$dateToString:{format:'%Y-%m-%d',date:'$createdAt',timezone:'Asia/Kolkata'}},count:{$sum:1}}},{$sort:{_id:1}}])]);
    res.json({users,shopkeepers,customers:await User.countDocuments({role:'user'}),blocked,shops,pending,suspended,activeShops:shops-pending-suspended,products,orders,orderGroups,deliveredValue:value[0]?.total||0,tickets,recentShops,recentActivity,trend});
  }));
  router.get('/finance',wrap(async(req,res)=>{
    const report=await require('../commerce/reporting').financialReport(getOrder(),req.query);
    const shops=await Shop.find().select('shopName subdomain city').lean();
    const grouped=report.shops,known=new Set(shops.map(shop=>String(shop._id)));
    report.shops=[...shops.map(shop=>({id:String(shop._id),shopName:shop.shopName,subdomain:shop.subdomain,city:shop.city,...(grouped[String(shop._id)]||require('../commerce/reporting').empty())})),...Object.entries(grouped).filter(([shopId])=>!known.has(shopId)).map(([shopId,values])=>({id:shopId,shopName:'Deleted shop',subdomain:'',city:'',...values}))].sort((a,b)=>b.completedTotalPaise-a.completedTotalPaise);
    res.json(report);
  }));
  router.get('/shops',wrap(async(req,res)=>{
    const p=paging(req.query),filter={};const q=escaped(req.query.q);
    if(q)filter.$or=['shopName','subdomain','city','ownerName'].map(k=>({[k]:{$regex:q,$options:'i'}}));
    if(req.query.category)filter.category=String(req.query.category).slice(0,80);
    if(req.query.city)filter.city={$regex:escaped(req.query.city),$options:'i'};
    if(req.query.status==='Active')filter.status={$nin:['Pending','Suspended']};else if(['Pending','Suspended'].includes(req.query.status))filter.status=req.query.status;
    const [items,total]=await Promise.all([Shop.find(filter).select('-website -location').populate('ownerId','name email blocked').sort({_id:-1}).skip(p.skip).limit(p.limit).lean(),Shop.countDocuments(filter)]);
    res.json({items,total,page:p.page,pages:Math.ceil(total/p.limit)});
  }));
  router.get('/shops/:id',wrap(async(req,res)=>{
    const shop=await Shop.findById(id(req.params.id)).populate('ownerId','name email phone blocked').lean();if(!shop)fail(404,'Shop not found.');
    const [products,orders,count]=await Promise.all([Product.find({shopId:shop._id}).limit(50).lean(),getOrder().find({shopId:shop._id}).sort({createdAt:-1}).limit(10).lean(),Product.countDocuments({shopId:shop._id})]);
    res.json({shop,products:await getInventory().withStock(products),orders,productCount:count});
  }));
  router.put('/shops/:id/status',wrap(async(req,res)=>{
    const status=req.body.status;if(!['Active','Pending','Suspended'].includes(status))fail(400,'Select a valid shop status.');const reason=text(req.body.reason,500,true);
    const shop=await Shop.findById(id(req.params.id));if(!shop)fail(404,'Shop not found.');const previous=shop.status||'Active';
    shop.status=status;shop.moderationReason=reason;shop.moderatedAt=new Date();await shop.save();
    await audit(req,'shop.status','shop',shop._id,`${shop.shopName}: ${previous} → ${status}`,reason,{status:previous},{status});res.json(shop);
  }));
  router.get('/users',wrap(async(req,res)=>{
    const p=paging(req.query),filter={};const q=escaped(req.query.q);if(q)filter.$or=['name','email','phone'].map(k=>({[k]:{$regex:q,$options:'i'}}));
    if(['user','shopkeeper','admin'].includes(req.query.role))filter.role=req.query.role;
    if(req.query.status==='Blocked')filter.blocked=true;if(req.query.status==='Active')filter.blocked={$ne:true};
    const [items,total]=await Promise.all([User.find(filter).select('_id name email phone role blocked blockReason createdAt').sort({_id:-1}).skip(p.skip).limit(p.limit).lean(),User.countDocuments(filter)]);
    const shops=await Shop.find({ownerId:{$in:items.map(i=>i._id)}}).select('ownerId shopName subdomain').lean();
    res.json({items:items.map(u=>({...u,shops:shops.filter(s=>String(s.ownerId)===String(u._id))})),total,page:p.page,pages:Math.ceil(total/p.limit)});
  }));
  router.put('/users/:id/access',wrap(async(req,res)=>{
    if(typeof req.body.blocked!=='boolean')fail(400,'Select blocked or active.');const reason=text(req.body.reason,500,true);
    const user=await User.findById(id(req.params.id));if(!user)fail(404,'Account not found.');
    if(user.role==='admin'||String(user._id)===String(req.account._id))fail(409,'Admin accounts are protected. Account blocking applies to customers and shopkeepers.');
    const before=Boolean(user.blocked);user.blocked=req.body.blocked;user.blockReason=reason;await user.save();
    await audit(req,'account.access','user',user._id,`${user.name||user.email}: ${user.blocked?'blocked':'reactivated'}`,reason,{blocked:before},{blocked:user.blocked});res.json({message:'Account access updated.'});
  }));
  router.get('/orders',wrap(async(req,res)=>{
    const p=paging(req.query),filter={};const q=escaped(req.query.q);
    if(q){filter.$or=['customerName','customerPhone'].map(k=>({[k]:{$regex:q,$options:'i'}}));if(/^[a-f0-9]{6,24}$/i.test(req.query.q))filter.$or.push({$expr:{$regexMatch:{input:{$toString:'$_id'},regex:q+'$',options:'i'}}});}
    if(['Pending','Accepted','Out for Delivery','Delivered','Cancelled'].includes(req.query.status))filter.status=req.query.status;
    if(req.query.shopId)filter.shopId=id(req.query.shopId);
    if(req.query.from||req.query.to){filter.createdAt={};for(const [key,operator,end]of [['from','$gte',false],['to','$lte',true]])if(req.query[key]){const date=new Date(String(req.query[key])+(end?'T23:59:59.999+05:30':'T00:00:00+05:30'));if(!Number.isFinite(date.getTime()))fail(400,'Choose a valid date.');filter.createdAt[operator]=date;}}
    const [items,total]=await Promise.all([getOrder().find(filter).populate('shopId','shopName subdomain whatsapp').sort({createdAt:-1}).skip(p.skip).limit(p.limit).lean(),getOrder().countDocuments(filter)]);res.json({items:getInventory().decorateOrders?await getInventory().decorateOrders(items):items,total,page:p.page,pages:Math.ceil(total/p.limit)});
  }));
  router.put('/orders/:id/status',wrap(async(req,res)=>{
    const reason=text(req.body.reason,500,true),order=await getOrder().findById(id(req.params.id));if(!order)fail(404,'Order not found.');
    const before=order.status;const result=await getInventory().changeStatus(order,req.body.status,{actor:'admin',reason,etaStart:req.body.etaStart,etaEnd:req.body.etaEnd});
    await audit(req,'order.intervention','order',order._id,`Order #${String(order._id).slice(-6)}: ${before} → ${result.status}`,reason,{status:before},{status:result.status});res.json({order:result});
  }));
  router.get('/tickets',wrap(async(req,res)=>{
    const p=paging(req.query),filter={};if(['Open','In progress','Resolved'].includes(req.query.status))filter.status=req.query.status;
    const q=escaped(req.query.q);if(q)filter.$or=[{subject:{$regex:q,$options:'i'}},{message:{$regex:q,$options:'i'}}];
    const [items,total]=await Promise.all([Ticket.find(filter).populate('customerId','name email').populate('shopId','shopName').sort({createdAt:-1}).skip(p.skip).limit(p.limit).lean(),Ticket.countDocuments(filter)]);res.json({items,total,page:p.page,pages:Math.ceil(total/p.limit)});
  }));
  router.put('/tickets/:id',wrap(async(req,res)=>{
    if(!['Open','In progress','Resolved'].includes(req.body.status))fail(400,'Choose a valid ticket status.');
    const response=text(req.body.response||'',3000,req.body.status==='Resolved'),internalNote=text(req.body.internalNote||'',3000),ticket=await Ticket.findById(id(req.params.id));if(!ticket)fail(404,'Ticket not found.');const before=ticket.status;
    ticket.set({status:req.body.status,response,internalNote,updatedBy:req.account._id});await ticket.save();
    await audit(req,'support.update','ticket',ticket._id,`${ticket.subject}: ${ticket.status}`,'',{status:before},{status:ticket.status});res.json(ticket);
  }));
  router.get('/activity',wrap(async(req,res)=>{
    const p=paging(req.query),filter={};if(req.query.type)filter.entityType=text(req.query.type,40);const q=escaped(req.query.q);if(q)filter.$or=['summary','actorName','reason'].map(k=>({[k]:{$regex:q,$options:'i'}}));
    const [items,total]=await Promise.all([Audit.find(filter).sort({createdAt:-1}).skip(p.skip).limit(p.limit).lean(),Audit.countDocuments(filter)]);res.json({items,total,page:p.page,pages:Math.ceil(total/p.limit)});
  }));
  router.get('/settings',wrap(async(req,res)=>res.json(await settings())));
  router.put('/settings',wrap(async(req,res)=>{
    if(typeof req.body.requireShopApproval!=='boolean')fail(400,'Select a shop approval setting.');
    const reason=text(req.body.reason,500,true);
    const before=await settings();await Settings.findByIdAndUpdate('platform',{$set:{requireShopApproval:req.body.requireShopApproval}},{upsert:true,new:true});
    await audit(req,'platform.settings','platform','platform','Shop registration policy updated',reason,{requireShopApproval:before.requireShopApproval},{requireShopApproval:req.body.requireShopApproval});res.json(await settings());
  }));
  router.put('/content/draft',wrap(async(req,res)=>{
    const input=req.body,known=normalizeContent({logo:input.logo||'',banner:input.banner||''});
    const content={brandName:text(input.brandName,80,true),tagline:text(input.tagline||'',180),announcement:text(input.announcement||'',250),logo:known.logo,banner:known.banner,supportEmail:text(input.supportEmail||'',150),supportPhone:text(input.supportPhone||'',15),featuredShopIds:list(input.featuredShopIds||[],12),featuredCategoryIds:list(input.featuredCategoryIds||[],12),featuredProductIds:list(input.featuredProductIds||[],20),...require('../admin/homeContent').normalizeHome(input)};
    if(content.supportEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.supportEmail))fail(400,'Enter a valid support email.');if(content.supportPhone&&!/^[+0-9 -]{7,15}$/.test(content.supportPhone))fail(400,'Enter a valid support phone.');
    for(const value of [...content.featuredShopIds,...content.featuredCategoryIds,...content.featuredProductIds])id(value);
    if(await Shop.countDocuments({_id:{$in:content.featuredShopIds},status:{$nin:['Pending','Suspended']}})!==content.featuredShopIds.length)fail(400,'Choose existing active shops to feature.');
    if(await Category.countDocuments({_id:{$in:content.featuredCategoryIds},isActive:true})!==content.featuredCategoryIds.length)fail(400,'Choose active categories to feature.');
    if(await Product.countDocuments({_id:{$in:content.featuredProductIds}})!==content.featuredProductIds.length)fail(400,'Choose existing products to feature.');
    await Settings.findByIdAndUpdate('platform',{$set:{draft:content}},{upsert:true,new:true});await audit(req,'content.draft','content','homepage','Homepage draft saved');res.json(content);
  }));
  router.post('/content/publish',wrap(async(req,res)=>{
    const current=await settings();if(!current.draft?.brandName)fail(400,'Save a homepage draft first.');
    const value=await Settings.findByIdAndUpdate('platform',{$set:{published:current.draft,publishedAt:new Date()}},{new:true});
    await audit(req,'content.publish','content','homepage','Homepage content published');res.json(value);
  }));
  router.get('/catalogue',wrap(async(req,res)=>res.json({categories:await Category.find().lean(),shops:await Shop.find().select('_id shopName subdomain city status').sort({shopName:1}).limit(1000).lean(),products:await Product.find().select('_id name shopId').sort({name:1}).limit(2000).lean(),themes:mergeThemes(await WebsiteTheme.find().lean()).map(t=>({key:t.key,name:t.name,categories:t.categories,family:t.design.family,isActive:t.isActive}))})));
  router.use(errors);return router;
};
