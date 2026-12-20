const routerFactory=require('express').Router;
const {wrap,fail}=require('../middleware/access');
const {text,id,errors}=require('../admin/validation');
const {Ticket}=require('../models/Platform');
module.exports=({Shop,getOrder,auth})=>{
  const router=routerFactory();router.use(auth);
  router.get('/',wrap(async(req,res)=>res.json(await Ticket.find({customerId:req.account._id}).select('-internalNote -updatedBy').sort({createdAt:-1}).limit(100).lean())));
  router.post('/',wrap(async(req,res)=>{
    const subject=text(req.body.subject,140,true),message=text(req.body.message,3000,true);let shopId;
    if(req.body.orderId){const order=await getOrder().findOne({_id:id(req.body.orderId),customerId:req.account._id});if(!order)fail(404,'Order not found.');shopId=order.shopId;}
    else if(req.body.shopId){const shop=await Shop.findById(id(req.body.shopId));if(!shop)fail(404,'Shop not found.');shopId=shop._id;}
    if(await Ticket.countDocuments({customerId:req.account._id,status:{$ne:'Resolved'}})>=10)fail(409,'You already have 10 open requests. Please follow up on an existing request.');
    const ticket=await Ticket.create({customerId:req.account._id,subject,message,shopId,orderId:req.body.orderId||undefined});res.status(201).json({id:ticket._id,message:'Your request has reached Local Find support.'});
  }));router.use(errors);return router;
};
