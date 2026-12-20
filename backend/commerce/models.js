const m=require('mongoose');
const Quote=m.model('DeliveryQuote',new m.Schema({customerId:String,shopId:String,signature:String,payload:m.Schema.Types.Mixed,expiresAt:Date},{timestamps:true}));
Quote.schema.index({expiresAt:1},{expireAfterSeconds:86400});
const Flow=m.model('OrderFlow',new m.Schema({_id:m.Schema.Types.ObjectId,shopId:String,customerId:String,quoteId:String,phase:{type:String,default:'Creating'},method:String,amountPaise:Number,confirmationDeadline:Date,paymentDeadline:Date,nextPaymentCheckAt:Date,etaStart:Date,etaEnd:Date,reason:String,cashReceivedAt:Date,acknowledgedAt:Date,attempts:{type:[m.Schema.Types.Mixed],default:[]},payments:{type:[m.Schema.Types.Mixed],default:[]},lockToken:String,lockUntil:Date,lastError:String},{timestamps:true,minimize:false}));
Flow.schema.index({shopId:1,phase:1});Flow.schema.index({customerId:1});Flow.schema.index({nextPaymentCheckAt:1});
const Subscription=m.model('OrderPushSubscription',new m.Schema({shopId:String,userId:String,endpoint:{type:String,unique:true},subscription:m.Schema.Types.Mixed},{timestamps:true}));
module.exports={Quote,Flow,Subscription};
