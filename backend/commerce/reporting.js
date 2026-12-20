const {Flow}=require('./models');
const mongoose=require('mongoose');

const paise=value=>Math.round((Number(value)||0)*100);
const empty=()=>({orders:0,completedOrders:0,cancelledOrders:0,openOrders:0,completedProductPaise:0,completedDeliveryPaise:0,completedTotalPaise:0,completedCollectedPaise:0,awaitingCollectionPaise:0,onlineCapturedPaise:0,cashCollectedPaise:0,refundPendingPaise:0,refundedPaise:0});

function orderFigures(order,flow){
  const total=paise(order.totalAmount);
  const product=order.checkout?.subtotal==null?total:paise(order.checkout.subtotal);
  const delivery=Math.max(0,total-product);
  const method=flow?.method||order.checkout?.paymentMethod||'unknown';
  const payments=flow?.payments||[];
  const winner=payments.find(p=>p.winner);
  const onlineCaptured=payments.filter(p=>p.refundStatus!=='processed').reduce((sum,p)=>sum+(Number(p.amount)||0),0);
  const refunded=payments.filter(p=>p.refundStatus==='processed').reduce((sum,p)=>sum+(Number(p.amount)||0),0);
  const refundPending=payments.filter(p=>p.refundIntent&&p.refundStatus!=='processed').reduce((sum,p)=>sum+(Number(p.amount)||0),0);
  const cashCollected=method==='cash'&&flow?.cashReceivedAt?total:0;
  const verifiedOnline=method==='online'&&winner&&!winner.refundIntent&&winner.refundStatus!=='processed';
  const completed=order.status==='Delivered';
  const completedCollected=completed?(cashCollected||(verifiedOnline?Math.min(total,Number(winner.amount)||0):0)):0;
  return {total,product,delivery,method,onlineCaptured,cashCollected,refunded,refundPending,completedCollected,
    paymentStatus:method==='cash'?(flow?.cashReceivedAt?'Cash received':'Cash not recorded'):method==='online'?(refundPending?'Refund pending':winner?.refundStatus==='processed'?'Refunded':verifiedOnline?'Paid':'Unpaid'):'Not recorded'};
}

function add(summary,order,figures){
  summary.orders++;
  if(order.status==='Delivered'){
    summary.completedOrders++;
    summary.completedProductPaise+=figures.product;
    summary.completedDeliveryPaise+=figures.delivery;
    summary.completedTotalPaise+=figures.total;
    summary.completedCollectedPaise+=figures.completedCollected;
    summary.awaitingCollectionPaise+=Math.max(0,figures.total-figures.completedCollected);
  }else if(order.status==='Cancelled')summary.cancelledOrders++;
  else summary.openOrders++;
  summary.onlineCapturedPaise+=figures.onlineCaptured;
  summary.cashCollectedPaise+=figures.cashCollected;
  summary.refundPendingPaise+=figures.refundPending;
  summary.refundedPaise+=figures.refunded;
}

function dateFilter(query={}){
  const filter={};
  for(const [key,end]of [['from',false],['to',true]])if(query[key]){
    const input=String(query[key]);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(input))throw Object.assign(new Error('Choose a valid date.'),{status:400});
    const day=new Date(input+(end?'T23:59:59.999+05:30':'T00:00:00+05:30'));
    const calendarDay=new Date(input+'T00:00:00Z');
    if(!Number.isFinite(day.getTime())||!Number.isFinite(calendarDay.getTime())||calendarDay.toISOString().slice(0,10)!==input)throw Object.assign(new Error('Choose a valid date.'),{status:400});
    filter[end?'$lte':'$gte']=day;
  }
  if(filter.$gte&&filter.$lte&&filter.$gte>filter.$lte)throw Object.assign(new Error('The start date must be before the end date.'),{status:400});
  return Object.keys(filter).length?{createdAt:filter}:{};
}

async function financialReport(Order,query={}){
  const match={...dateFilter(query)};
  if(query.shopId){if(!/^[a-f0-9]{24}$/i.test(String(query.shopId)))throw Object.assign(new Error('Invalid shop.'),{status:400});match.shopId=new mongoose.Types.ObjectId(String(query.shopId));}
  const page=Number(query.page||1);
  if(!Number.isSafeInteger(page)||page<1||page>100000)throw Object.assign(new Error('Choose a valid page.'),{status:400});
  const limit=50,offset=(page-1)*limit;
  const summary=empty(),shops=new Map(),rows=[];
  const pipeline=[{$match:match},{$sort:{createdAt:-1,_id:-1}},{$project:{shopId:1,createdAt:1,status:1,totalAmount:1,'checkout.subtotal':1,'checkout.paymentMethod':1}},{$lookup:{from:Flow.collection.name,localField:'_id',foreignField:'_id',as:'flow'}},{$unwind:{path:'$flow',preserveNullAndEmptyArrays:true}}];
  for await(const order of Order.aggregate(pipeline).cursor({batchSize:100})){
    const figures=orderFigures(order,order.flow);
    const position=summary.orders;
    add(summary,order,figures);
    const key=String(order.shopId),shop=shops.get(key)||empty();add(shop,order,figures);shops.set(key,shop);
    if(position>=offset&&rows.length<limit)rows.push({id:String(order._id),shopId:key,createdAt:order.createdAt,status:order.status,...figures});
  }
  return {summary,shops:Object.fromEntries(shops),rows,pagination:{page,pages:Math.ceil(summary.orders/limit),total:summary.orders},period:{from:query.from||'',to:query.to||'',basis:'Order placed date (IST)'},mode:'test'};
}

module.exports={empty,orderFigures,add,dateFilter,financialReport};
