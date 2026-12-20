const express=require('express');
const Hero=require('../models/HeroText');
const {wrap,fail}=require('../middleware/access');
const {text,id,errors}=require('../admin/validation');
const {audit}=require('../models/Platform');
module.exports=({auth,admin})=>{
  const router=express.Router();
  router.get('/',wrap(async(req,res)=>res.json(await Hero.find({isActive:true}).sort({createdAt:-1}))));
  router.get('/all',auth,admin,wrap(async(req,res)=>res.json(await Hero.find().sort({createdAt:-1}))));
  router.use(auth,admin);
  router.post('/',wrap(async(req,res)=>{const item=await Hero.create({text:text(req.body.text,280,true),isActive:req.body.isActive===true});await audit(req,'headline.create','content',item._id,'Homepage headline created');res.status(201).json(item);}));
  router.put('/:id',wrap(async(req,res)=>{const item=await Hero.findById(id(req.params.id));if(!item)fail(404,'Headline not found.');if(req.body.text!==undefined)item.text=text(req.body.text,280,true);if(req.body.isActive!==undefined){if(typeof req.body.isActive!=='boolean')fail(400,'Choose a valid visibility.');item.isActive=req.body.isActive;}await item.save();await audit(req,'headline.update','content',item._id,`Homepage headline ${item.isActive?'published':'saved as draft'}`);res.json(item);}));
  router.delete('/:id',wrap(async(req,res)=>{const item=await Hero.findByIdAndUpdate(id(req.params.id),{$set:{isActive:false}},{new:true});if(!item)fail(404,'Headline not found.');await audit(req,'headline.archive','content',item._id,'Homepage headline archived');res.json(item);}));router.use(errors);return router;
};
