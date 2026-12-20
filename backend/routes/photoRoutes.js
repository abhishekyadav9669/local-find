const express=require('express');
const mongoose=require('mongoose');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const {wrap,fail}=require('../middleware/access');
const {config,validate,cleanupOptions,imageBuffer}=require('../photos/config');
const {settings,Settings,audit}=require('../models/Platform');
const engine=require('../photos/jobs');
const ai=require('../photos/ai');
const {errorCode,observe,record}=require('../admin/featureEvents');
const presets=require('../../shared/photoStudioPresets.json');
const availablePresets=presets.filter(preset=>!preset.legacy);
const Usage=mongoose.model('PhotoUsage',new mongoose.Schema({_id:String,shopId:mongoose.Schema.Types.ObjectId,day:String,count:{type:Number,default:0},expiresAt:Date}));
Usage.schema.index({expiresAt:1},{expireAfterSeconds:0});
const day=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
const jobs=new Map(),pending=new Set();
const cleanup=setInterval(()=>{for(const [id,job]of jobs)if(Date.now()-job.created>10*60000)jobs.delete(id);},60000);cleanup.unref();
const ready=()=>fs.existsSync(path.join(__dirname,'../photos/models/u2net.onnx'));
module.exports=({Shop,Product,auth,admin,aiEngine=ai})=>{
  const router=express.Router();router.use(auth);
  router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
  const capabilities=value=>{
    const aiConfig=aiEngine.configuration();
    return {...value,ready:ready(),ai:{...aiConfig,ready:Boolean(value.enabled&&value.aiEnabled&&aiConfig.configured)},presets:availablePresets};
  };
  const owner=async(req,shopId)=>{if(!mongoose.isValidObjectId(shopId))fail(400,'Select a valid shop.');const shop=await Shop.findById(shopId);if(!shop||String(shop.ownerId)!==String(req.account._id))fail(403,'You can only edit photos for your own shop.');return shop;};
  router.get('/settings',admin,wrap(async(req,res)=>res.json(capabilities(config((await settings()).photoStudio)))));
  router.put('/settings',admin,wrap(async(req,res)=>{
    const value=validate(req.body);const before=config((await settings()).photoStudio);
    await Settings.findByIdAndUpdate('platform',{$set:{photoStudio:value}},{upsert:true});
    await audit(req,'photo.settings','platform','platform','Product photo studio settings updated','',before,value);
    res.json(capabilities(value));
  }));
  router.get('/options/:shopId',wrap(async(req,res)=>{
    await owner(req,req.params.shopId);const value=config((await settings()).photoStudio),usage=await Usage.findById(req.params.shopId+':'+day()).lean();
    res.json({...capabilities(value),used:usage?.count||0,remaining:Math.max(0,value.dailyLimit-(usage?.count||0))});
  }));
  router.get('/original/:id',wrap(async(req,res)=>{
    if(!mongoose.isValidObjectId(req.params.id))fail(400,'Invalid product.');const p=await Product.findById(req.params.id).select('+photoOriginalUrl');if(!p)fail(404,'Product not found.');await owner(req,p.shopId);res.json({imageUrl:p.photoOriginalUrl||p.imageUrl,style:p.photoStyle||'original'});
  }));
  router.post('/jobs',wrap(async(req,res)=>{
    const {shopId,mode='background',requestId}=req.body;await owner(req,shopId);
    if(!['ai','background'].includes(mode))fail(400,'Choose AI photo editing or background cleanup.');
    const feature=mode==='ai'?'studio_ai':'studio_cleanup';
    return observe(feature,'submit',async()=>{
      const value=config((await settings()).photoStudio);
      if(!value.enabled)fail(403,'Photo studio is currently turned off by the administrator.','disabled');
      const isAi=mode==='ai';
      let options;
      if(isAi){
        if(!value.aiEnabled)fail(403,'AI photo editing is currently turned off by the administrator.','disabled');
        const aiConfig=aiEngine.configuration();
        if(!aiConfig.configured)fail(503,aiConfig.configurationError||'AI photo editing needs an image service key. Ask the administrator to complete setup.','setup_required');
        options={...ai.requestOptions(req.body),accountId:String(req.account._id)};
      }else{
        if(!ready())fail(503,'Background cleanup needs setup. Please contact the administrator.','setup_required');
        options=cleanupOptions(req.body,value.styles);
      }
      if(requestId!==undefined&&(typeof requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(requestId)))fail(400,'Invalid photo request reference.');
      let buffer=imageBuffer(req.body.imageUrl);
      const inputHash=createHash('sha256').update(buffer).update(JSON.stringify({shopId,mode,options})).digest('hex');
      if(requestId){
        const previous=[...jobs.values()].find(job=>job.accountId===String(req.account._id)&&job.requestId===requestId);
        if(previous){
          if(previous.inputHash!==inputHash)fail(409,'This request reference belongs to a different photo. Please start a new request.');
          return res.status(202).json({id:previous.id,remaining:Math.max(0,value.dailyLimit-((await Usage.findById(shopId+':'+day()).lean())?.count||0))});
        }
      }
      if((isAi?aiEngine:engine).isBusy()||pending.has(shopId)||[...jobs.values()].some(job=>job.shopId===shopId&&job.status==='processing'))fail(429,'A photo is already processing. Check its result before creating another.');
      pending.add(shopId);const usageId=shopId+':'+day();let reserved=false;
      try{
        if(isAi)buffer=await ai.prepareImage(buffer);
        try{await Usage.updateOne({_id:usageId},{$setOnInsert:{shopId,day:day(),count:0,expiresAt:new Date(Date.now()+3*86400000)}},{upsert:true});}catch(e){if(e.code!==11000)throw e;}
        const used=await Usage.findOneAndUpdate({_id:usageId,count:{$lt:value.dailyLimit}},{$inc:{count:1}},{returnDocument:'after'});
        if(!used)fail(429,'Your shop has reached today’s photo limit. Try again tomorrow.','daily_limit');reserved=true;
        const id=randomUUID();const job={id,shopId,requestId,inputHash,accountId:String(req.account._id),created:Date.now(),status:'processing',phase:'Preparing your photo'};jobs.set(id,job);
        let work;try{work=isAi?aiEngine.editPhoto(buffer,options,phase=>{job.phase=phase;}):engine.run(buffer,options,phase=>{job.phase=phase;});}catch(e){jobs.delete(id);throw e;}
        work.then(async result=>{await record(feature,'preview','success',{shopId});job.status='done';job.result=result;}).catch(async error=>{
          await record(feature,'preview',errorCode(error),{shopId});job.status='failed';job.message=error.message;await Usage.updateOne({_id:usageId,count:{$gt:0}},{$inc:{count:-1}}).catch(()=>{});
        });
        res.status(202).json({id,remaining:value.dailyLimit-used.count});
      }catch(e){if(reserved)await Usage.updateOne({_id:usageId,count:{$gt:0}},{$inc:{count:-1}});throw e;}finally{pending.delete(shopId);}
    },{context:{shopId},outcome:()=>null});
  }));
  router.get('/jobs/:id',wrap(async(req,res)=>{const job=jobs.get(req.params.id);if(!job||job.accountId!==String(req.account._id))fail(404,'This photo preview expired. Please try again.');res.set('Cache-Control','no-store').json({status:job.status,phase:job.phase,...(job.status==='done'?job.result:{}),message:job.message});}));
  return router;
};
