const jwt=require('jsonwebtoken');
const fail=(status,message,featureCode)=>{const error=new Error(message);error.status=status;if(featureCode)error.featureCode=featureCode;throw error;};
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
function access({User,jwtSecret}){
  const auth=wrap(async(req,res,next)=>{
    const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if(!token)fail(401,'Please log in to continue.');
    let decoded;try{decoded=jwt.verify(token,jwtSecret);}catch{fail(401,'Your session expired. Please log in again.');}
    const user=await User.findById(decoded.id).select('_id name email role blocked');
    if(!user)fail(401,'Account not found.');
    if(user.blocked)fail(403,'Your account is blocked. Contact Local Find support.');
    req.account=user;req.user=user;next();
  });
  const admin=(req,res,next)=>req.account?.role==='admin'?next():res.status(403).json({message:'Admin access is required.'});
  return {auth,admin};
}
async function activeShopFilter(User){return {status:{$nin:['Pending','Suspended']},ownerId:{$nin:await User.find({blocked:true}).distinct('_id')}};}
async function shopAvailable(shop,User){return Boolean(shop&&!['Pending','Suspended'].includes(shop.status)&&!await User.exists({_id:shop.ownerId,blocked:true}));}
module.exports={access,fail,wrap,activeShopFilter,shopAvailable};
