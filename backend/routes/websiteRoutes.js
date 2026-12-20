const express=require('express');
const {randomUUID}=require('node:crypto');
const WebsiteTheme=require('../models/WebsiteTheme');
const Category=require('../models/Category');
const {normalizeTheme,normalizeDesign,normalizeContent,matchesCategory,mergeThemes,publicShop}=require('../website/themeConfig');
const {audit}=require('../models/Platform');
const {access,wrap,fail,shopAvailable}=require('../middleware/access');
const {id,errors}=require('../admin/validation');
const profiles=require('../../shared/storefrontProfiles.json');
module.exports=({User,Shop,Product,jwtSecret,ThemeModel=WebsiteTheme,withStock=async p=>p})=>{
  const router=express.Router(),{auth,admin}=access({User,jwtSecret});
  const catalogue=async(privateView=false)=>(mergeThemes(await ThemeModel.find().lean())).map(t=>{if(privateView)return {...t,version:t.version??1};const {draft,...value}=t;return {...value,version:t.version??1};});
  const available=async category=>{
    const config=await Category.findOne({name:category}).lean();
    return (await catalogue()).filter(t=>t.isActive&&(!category||(config?.themeKeys?.length?config.themeKeys.includes(t.key):matchesCategory(t,category)||Boolean(config?.family&&matchesCategory(t,profiles[config.family]?.label)))));
  };
  const owner=wrap(async(req,res,next)=>{req.shop=await Shop.findById(id(req.params.shopId)).lean();if(!req.shop)fail(404,'Shop not found.');if(String(req.shop.ownerId)!==String(req.account._id))fail(403,'You can only edit your own website.');next();});
  router.get('/themes',wrap(async(req,res)=>res.json(await available(req.query.category))));
  router.get('/public/:subdomain',wrap(async(req,res)=>{
    const shop=await Shop.findOne({subdomain:req.params.subdomain.toLowerCase()}).lean();if(!shop)fail(404,'This store could not be found.');if(!await shopAvailable(shop,User))fail(403,'This store is temporarily unavailable. Please check back later.');
    const products=await withStock(await Product.find({shopId:shop._id}).lean()),fallback=(await available(shop.category))[0];
    const config=await Category.findOne({name:shop.category}).lean();
    res.json({shop:{...publicShop(shop),deliveryAvailable:require('../commerce/deliveryWindow').acceptsDelivery(shop),categoryFamily:config?.family},products,website:shop.website?.published||{themeKey:fallback?.key||'neighbourhood',themeVersion:fallback?.version||1,design:fallback?.design||normalizeDesign(),content:fallback?.defaultContent||{}}});
  }));
  router.get('/admin/themes',auth,admin,wrap(async(req,res)=>{
    const usage=await Shop.aggregate([{$group:{_id:'$website.published.themeKey',count:{$sum:1}}}]);res.json((await catalogue(true)).map(t=>({...t,usageCount:usage.find(u=>u._id===t.key)?.count||0})));
  }));
  router.post('/admin/themes/drafts',auth,admin,wrap(async(req,res)=>{
    const draft=normalizeTheme(req.body),theme=await ThemeModel.create({key:'theme-'+randomUUID(),...draft,isActive:false,version:0,draft});await audit(req,'theme.draft','theme',theme.key,`Theme draft created: ${theme.name}`);res.status(201).json(theme);
  }));
  router.put('/admin/themes/:key/draft',auth,admin,wrap(async(req,res)=>{
    const existing=(await catalogue(true)).find(t=>t.key===req.params.key);if(!existing)fail(404,'Theme not found.');
    const draft=normalizeTheme(req.body),theme=await ThemeModel.findOneAndUpdate({key:existing.key},{$set:{draft},$setOnInsert:{...normalizeTheme(existing),version:existing.version||1}},{upsert:true,new:true,runValidators:true});
    await audit(req,'theme.draft','theme',theme.key,`Theme draft saved: ${draft.name}`);res.json(theme);
  }));
  router.post('/admin/themes/:key/publish',auth,admin,wrap(async(req,res)=>{
    const theme=await ThemeModel.findOne({key:req.params.key});if(!theme?.draft)fail(400,'Save a theme draft first.');const current=theme.version;
    const filter={key:theme.key,...(current===1?{$or:[{version:1},{version:{$exists:false}}]}:{version:current})};
    const value=await ThemeModel.findOneAndUpdate(filter,{$set:{...normalizeTheme(theme.draft),version:current+1},$unset:{draft:''}},{new:true,runValidators:true});if(!value)fail(409,'This theme changed. Refresh before publishing.');
    await audit(req,'theme.publish','theme',value.key,`Theme published: ${value.name} · v${value.version}`);res.json(value);
  }));
  router.put('/admin/themes/:key/availability',auth,admin,wrap(async(req,res)=>{
    if(typeof req.body.isActive!=='boolean')fail(400,'Choose active or hidden.');const existing=(await catalogue(true)).find(t=>t.key===req.params.key);if(!existing)fail(404,'Theme not found.');if(existing.version===0&&req.body.isActive)fail(400,'Publish this draft before making it available.');
    const {isActive,...definition}=normalizeTheme(existing);
    const value=await ThemeModel.findOneAndUpdate({key:existing.key},{$set:{isActive:req.body.isActive},$setOnInsert:{...definition,version:existing.version||1}},{upsert:true,new:true});
    await audit(req,'theme.availability','theme',value.key,`Theme ${value.isActive?'activated':'hidden'}: ${value.name}`);res.json(value);
  }));
  // Compatible publication endpoints for existing integrations; the admin UI uses draft/preview/publish.
  router.post('/admin/themes',auth,admin,wrap(async(req,res)=>{const theme=await ThemeModel.create({key:'theme-'+randomUUID(),...normalizeTheme(req.body)});await audit(req,'theme.publish','theme',theme.key,`Theme created: ${theme.name}`);res.status(201).json(theme);}));
  router.put('/admin/themes/:key',auth,admin,wrap(async(req,res)=>{
    const existing=(await catalogue()).find(t=>t.key===req.params.key);if(!existing)fail(404,'Theme not found.');
    const theme=await ThemeModel.findOneAndUpdate({key:req.params.key},{$set:{...normalizeTheme(req.body),version:(existing.version||1)+1}},{upsert:true,new:true,runValidators:true});await audit(req,'theme.update','theme',theme.key,`Theme updated: ${theme.name}`);res.json(theme);
  }));
  router.get('/shops/:shopId',auth,owner,wrap(async(req,res)=>{const config=await Category.findOne({name:req.shop.category}).lean();res.json({shop:{...req.shop,categoryFamily:config?.family},themes:await available(req.shop.category),products:await withStock(await Product.find({shopId:req.shop._id}).lean())});}));
  router.put('/shops/:shopId/draft',auth,owner,wrap(async(req,res)=>{
    const selected=(await available(req.shop.category)).find(t=>t.key===req.body.themeKey);if(!selected)fail(400,'Choose an active theme available for your shop category.');
    const themeVersion=Math.max(1,Math.min(selected.version||1,Number.isInteger(req.body.themeVersion)?req.body.themeVersion:1));
    const draft={themeKey:selected.key,themeVersion,themeName:selected.name,design:normalizeDesign(req.body.design),content:normalizeContent(req.body.content)};
    const shop=await Shop.findByIdAndUpdate(req.shop._id,{$set:{'website.draft':draft,'website.updatedAt':new Date()}},{new:true});res.json({draft:shop.website.draft,updatedAt:shop.website.updatedAt});
  }));
  router.post('/shops/:shopId/publish',auth,owner,wrap(async(req,res)=>{
    const draft=req.shop.website?.draft;if(!draft)fail(400,'Save a draft before publishing.');const selected=(await available(req.shop.category)).find(t=>t.key===draft.themeKey);if(!selected)fail(400,'This theme is no longer available. Choose an active theme and save again.');
    const published={themeKey:draft.themeKey,themeVersion:draft.themeVersion||1,themeName:selected.name,design:normalizeDesign(draft.design),content:normalizeContent(draft.content)},publishedAt=new Date();
    await Shop.findByIdAndUpdate(req.shop._id,{$set:{'website.published':published,'website.publishedAt':publishedAt,theme:draft.themeKey}});res.json({published,publishedAt});
  }));router.use(errors);return router;
};
