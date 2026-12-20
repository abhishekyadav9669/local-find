const axios=require('axios');const {createHmac,timingSafeEqual}=require('node:crypto');const {fail}=require('../middleware/access');
function equal(a,b){return typeof a==='string'&&/^[a-f0-9]{64}$/i.test(a)&&timingSafeEqual(Buffer.from(a.toLowerCase(),'hex'),Buffer.from(b,'hex'));}
module.exports=function razorpay({http=axios,env=process.env}={}){
 const key=env.RAZORPAY_KEY_ID||'',secret=env.RAZORPAY_KEY_SECRET||'',webhook=env.RAZORPAY_WEBHOOK_SECRET||'';
 // Marketplace live settlement requires separate provider onboarding. Never silently accept live funds.
 const ready=key.startsWith('rzp_test_')&&Boolean(secret)&&Boolean(webhook);
 const request=async(method,path,data,headers={})=>{if(!ready)fail(503,'Online payment is not configured. Please choose cash or contact the shop.');try{return (await http.request({method,url:'https://api.razorpay.com/v1'+path,auth:{username:key,password:secret},data,headers:{'Content-Type':'application/json',...headers},timeout:15000,maxRedirects:0})).data;}catch(e){if(e.status)throw e;fail(503,'Payment provider could not be reached. Check payment status before retrying.');}};
 return {ready,mode:'test',keyId:ready?key:null,reason:ready?'Razorpay test mode — no real money is transferred.':key.startsWith('rzp_live_')?'Live payments are disabled until marketplace settlement onboarding is implemented.':'Add Razorpay test API keys and a webhook secret to enable online payments.',
  create:body=>request('POST','/orders',body),payments:id=>request('GET','/orders/'+encodeURIComponent(id)+'/payments'),payment:id=>request('GET','/payments/'+encodeURIComponent(id)),
  refund:(id,amount,reference)=>request('POST','/payments/'+encodeURIComponent(id)+'/refund',{amount,speed:'normal'},{'X-Refund-Idempotency':reference}),refundStatus:id=>request('GET','/refunds/'+encodeURIComponent(id)),
  verify:(order,payment,signature)=>equal(signature,createHmac('sha256',secret).update(order+'|'+payment).digest('hex')),
  verifyWebhook:(raw,signature)=>Boolean(webhook)&&equal(signature,createHmac('sha256',webhook).update(raw).digest('hex'))};
};
