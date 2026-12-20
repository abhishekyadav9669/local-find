const express=require('express');
const Category=require('../models/Category');
const {wrap,fail}=require('../middleware/access');
const {text,id,list,errors}=require('../admin/validation');
const {audit}=require('../models/Platform');
const {mergeThemes}=require('../website/themeConfig');
const Theme=require('../models/WebsiteTheme');
const profiles=require('../../shared/storefrontProfiles.json');
const inferFamily=name=>Object.keys(profiles).find(key=>profiles[key].aliases.some(alias=>alias.toLowerCase()===String(name).trim().toLowerCase()))||'grocery';
module.exports=({Shop,Product,auth,admin,privateList=false})=>{
  const router=express.Router();if(privateList)router.use(auth,admin);
  router.get('/',wrap(async(req,res)=>{
    const data=await Category.find(privateList?{}:{isActive:true}).sort({createdAt:-1}).lean();
    if(!privateList)return res.json(data);
    const counts=await Shop.aggregate([{$group:{_id:'$category',count:{$sum:1}}}]);res.json(data.map(c=>({...c,shopCount:counts.find(x=>x._id===c.name)?.count||0})));
  }));
  router.use(auth,admin);
  const normalize=async body=>{
    if(body.isActive!==undefined&&typeof body.isActive!=='boolean')fail(400,'Select active or hidden.');
    const value={name:text(body.name,80,true),icon:text(body.icon||'◈',20,true),description:text(body.description||'',500),family:body.family||inferFamily(body.name),productFields:list(body.productFields||[],30),departments:list(body.departments||[],30),themeKeys:list(body.themeKeys||[],40),isActive:body.isActive!==false};
    if(!profiles[value.family])fail(400,'Select a supported category family.');const themes=mergeThemes(await Theme.find().lean());if(value.themeKeys.some(k=>!themes.some(t=>t.key===k)))fail(400,'Select existing themes.');
    if(await Category.exists({name:{$regex:'^'+value.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$',$options:'i'},...(body._id?{_id:{$ne:body._id}}:{})}))fail(409,'A category with this name already exists.');return value;
  };
  router.post('/',wrap(async(req,res)=>{const category=await Category.create(await normalize(req.body));await audit(req,'category.create','category',category._id,`Category created: ${category.name}`);res.status(201).json(category);}));
  router.put('/:id',wrap(async(req,res)=>{
    const category=await Category.findById(id(req.params.id));if(!category)fail(404,'Category not found.');
    const input={...category.toObject(),...req.body,_id:category._id};if(input.name!==category.name&&await Shop.exists({category:category.name}))fail(409,'This category is used by shops. Keep its name or reassign those shops first.');
    category.set(await normalize(input));await category.save();await audit(req,'category.update','category',category._id,`Category updated: ${category.name}`);res.json(category);
  }));
  router.delete('/:id',wrap(async(req,res)=>{const category=await Category.findByIdAndUpdate(id(req.params.id),{$set:{isActive:false}},{new:true});if(!category)fail(404,'Category not found.');await audit(req,'category.archive','category',category._id,`Category archived: ${category.name}`);res.json(category);}));
  router.use(errors);return router;
};
