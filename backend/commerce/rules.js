const {fail}=require('../middleware/access');
const money=(value,label)=>{if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>1000000||Math.abs(value*100-Math.round(value*100))>0.00001)fail(400,'Enter a valid '+label+'.');return value;};
function rules(value){
 if(!value||!Array.isArray(value.slabs)||value.slabs.length<1||value.slabs.length>12)fail(400,'Add between 1 and 12 delivery distance slabs.');
 const maxKm=Number(value.maxKm);if(!Number.isFinite(maxKm)||maxKm<=0||maxKm>100)fail(400,'Local delivery range must be above 0 and at most 100 km.');
 let start=0;const slabs=value.slabs.map(s=>{const toKm=Number(s.toKm);if(!Number.isFinite(toKm)||toKm<=start||toKm>maxKm)fail(400,'Distance slabs must increase without gaps or overlaps, ending at the maximum range.');const row={fromKm:start,toKm,charge:money(s.charge,'delivery charge')};start=toKm;return row;});
 if(start!==maxKm)fail(400,'The final slab must end at the maximum delivery range.');
 const freeAbove=value.freeAbove===''||value.freeAbove==null?null:money(value.freeAbove,'free delivery threshold');
 const confirmationMinutes=Number(value.confirmationMinutes??30),paymentMinutes=Number(value.paymentMinutes??15);
 if(!Number.isInteger(confirmationMinutes)||confirmationMinutes<5||confirmationMinutes>120||!Number.isInteger(paymentMinutes)||paymentMinutes<5||paymentMinutes>60)fail(400,'Use a confirmation window of 5–120 minutes and a payment window of 5–60 minutes.');
 if(typeof value.cash!=='boolean'||typeof value.online!=='boolean'||(!value.cash&&!value.online))fail(400,'Enable at least one payment method.');
 return {mode:'local',maxKm,slabs,freeAbove,minimumOrder:money(value.minimumOrder??0,'minimum order'),cash:value.cash,online:value.online,confirmationMinutes,paymentMinutes};
}
function fee(config,meters,subtotal){if(!Number.isFinite(meters)||meters<0)fail(503,'A valid road distance could not be calculated.');if(meters>config.maxKm*1000)fail(422,'This shop does not deliver to this address. Choose another address or visit the store.');if(subtotal<config.minimumOrder)fail(422,'This shop requires a product total of at least ₹'+config.minimumOrder+'.');const slab=config.slabs.find(s=>meters<=s.toKm*1000);if(!slab)fail(422,'Delivery is unavailable for this address.');return config.freeAbove!==null&&subtotal>=config.freeAbove?0:slab.charge;}
module.exports={rules,fee};
