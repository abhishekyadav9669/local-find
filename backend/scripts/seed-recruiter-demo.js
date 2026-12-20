// Local-only recruiter fixtures. Never reads the application's private .env.
const mongoose=require('mongoose');
const bcrypt=require('bcryptjs');
const {createHash}=require('node:crypto');
const {rules}=require('../commerce/rules');
const {BUILTIN_THEMES}=require('../website/themeConfig');
const {makeCatalog}=require('./lj-shopping-catalog');

const database='localfind_recruiter_demo';
const uri=process.env.DEMO_MONGODB_URI||`mongodb://127.0.0.1:27017/${database}`;
const password=process.env.DEMO_PASSWORD||'LocalFindDemo!2026';
const id=key=>new mongoose.Types.ObjectId(createHash('sha256').update('recruiter-demo-v1:'+key).digest().subarray(0,12));
const campus={lat:22.982675,lng:72.484471}; // Public campus area; not a person's home.
async function main(){
  const parsed=new URL(uri);
  if(!['127.0.0.1','localhost','[::1]'].includes(parsed.hostname)||parsed.pathname!=='/'+database)throw Error(`Refusing to seed: use a LOCAL MongoDB database named ${database}.`);
  await mongoose.connect(uri,{serverSelectionTimeoutMS:5000});
  const db=mongoose.connection.db;
  // Reset only this explicitly named disposable demo database's fixture collections.
  for(const name of ['users','shops','products','inventories','orders','orderflows','deliveryquotes','platformsettings','categories','herotexts','auditevents','featureevents','featuredailyusages'])await db.collection(name).deleteMany({});
  const hash=await bcrypt.hash(password,10),now=new Date();
  const accounts=[['customer','Demo Customer','customer@localfind.test','user'],['owner','Demo Shopkeeper','shopkeeper@localfind.test','shopkeeper'],['owner2','Demo Shopkeeper Two','shopkeeper2@localfind.test','shopkeeper'],['owner3','Demo Store Owner','store@localfind.test','shopkeeper'],['admin','Demo Administrator','admin@localfind.test','admin']];
  await db.collection('users').insertMany(accounts.map(([key,name,email,role])=>({_id:id(key),name,email,role,password:hash,phone:'',address:'',createdAt:now,updatedAt:now})));
  const delivery=rules({maxKm:5,slabs:[{toKm:2,charge:0},{toKm:5,charge:20}],minimumOrder:0,freeAbove:300,cash:true,online:false,confirmationMinutes:30,paymentMinutes:15});
  const shops=[
    ['near','owner','Campus Corner Grocery','campus-corner-demo',0.002,0.000,true],
    ['value','owner2','Value Basket Grocery','value-basket-demo',0.008,0.003,true],
    ['store','owner3','Neighbourhood Store','neighbourhood-store-demo',0.012,0.006,false],
  ].map(([key,owner,name,subdomain,lat,lng,available])=>({_id:id(key),ownerId:id(owner),ownerName:'Demo Shopkeeper',shopName:name,subdomain,category:'Grocery',description:'Fictional neighbourhood shop for the recruiter walkthrough.',city:'Ahmedabad',state:'Gujarat',address:'Fictional demo shop near a public campus',pincode:380054,whatsapp:0,openTime:'00:00',closeTime:'23:59',status:'Active',deliveryAvailable:available,deliveryRules:available?delivery:null,deliveryRulesRevision:0,location:{type:'Point',coordinates:[campus.lng+lng,campus.lat+lat]},createdAt:now,updatedAt:now}));
  const theme=BUILTIN_THEMES.find(t=>t.categories.includes('Grocery'))||BUILTIN_THEMES[0];
  for(const shop of shops){const website={themeKey:theme.key,themeVersion:1,design:theme.design,content:{brandName:shop.shopName,headline:'Everyday essentials, close to you.',intro:'Browse the catalogue, compare local prices and check what is in stock.',banner:'/themes/premium-v2/grocery.webp',announcement:'Recruiter demo · Fictional catalogue',email:'hello@localfind.test'}};shop.website={draft:website,published:website,publishedAt:now};}
  await db.collection('shops').insertMany(shops);await db.collection('shops').createIndex({location:'2dsphere'});
  const catalog=makeCatalog()[0].products;
  const products=[];
  for(const [index,shop] of shops.entries()){
    const sugarPrice=[52,46,49][index];
    products.push({_id:id('sugar-'+index),shopId:shop._id,name:'White Granulated Sugar (Chini)',description:'The same fictional 1 kg sugar pack listed by independent demo shops. Compare the listed price and distance before choosing.',brand:'Neighbourhood Essentials',category:'Grocery',catalogCategory:'Cooking essentials',unit:'1 kg',price:sugarPrice,mrp:60,imageUrl:'/demo-products/lj-shopping/sugar.webp',barcode:'8901234567890',stockQuantity:[8,18,10][index],inStock:true,saleMode:'purchase',attributes:[{label:'Pack size',value:'1 kg'}],options:[],variants:[],customizations:[],createdAt:now,updatedAt:now});
    for(const product of catalog.filter(p=>!p.name.toLowerCase().includes('sugar')).slice(0,8))products.push({_id:id(shop.subdomain+product.key),shopId:shop._id,name:product.name,description:'Fictional demo catalogue item. Images illustrate the product type.',brand:'Neighbourhood Essentials',category:'Grocery',catalogCategory:product.catalogCategory||'Everyday essentials',unit:product.unit,price:product.price+index*3,mrp:product.price+15,imageUrl:product.imageUrl,stockQuantity:product.key==='milk'?3:15,inStock:true,saleMode:'purchase',attributes:[],options:[],variants:[],customizations:[],createdAt:now,updatedAt:now});
  }
  await db.collection('products').insertMany(products);
  await db.collection('categories').insertMany([{name:'Grocery',family:'grocery',icon:'🛒',description:'Daily essentials from local shops',isActive:true,themeKeys:[],productFields:['Pack size'],departments:['Cooking essentials','Fresh produce','Dairy & bakery']},{name:'Electronics',family:'electronics',icon:'💻',description:'Technology and accessories',isActive:true},{name:'Books',family:'books',icon:'📚',isActive:true}]);
  const home=require('../../shared/homeContent.json');
  const content={...home,brandName:'Local Find.',tagline:'Your neighbourhood market',supportEmail:'hello@localfind.test',supportPhone:'',announcement:'Recruiter demo · Fictional shops and catalogue',featuredShopIds:shops.map(s=>String(s._id)),featuredProductIds:products.slice(0,4).map(p=>String(p._id))};
  await db.collection('platformsettings').insertOne({_id:'platform',requireShopApproval:true,draft:content,published:content,createdAt:now,updatedAt:now});
  await db.collection('herotexts').insertMany([{text:'Discover stores near you',isActive:true},{text:'Compare local prices before you step out',isActive:true}]);
  const item={productId:id('sugar-0'),name:'White Granulated Sugar (Chini)',price:52,qty:1,unit:'1 kg',imageUrl:'/demo-products/lj-shopping/sugar.webp',selections:[],customizations:[]};
  for(const [index,status] of ['Pending','Delivered'].entries()){
    const orderId=id('order-'+index),createdAt=new Date(now-((index+1)*3600000));
    await db.collection('orders').insertOne({_id:orderId,customerId:id('customer'),shopId:id('near'),customerName:'Demo Customer',customerPhone:'',customerAddress:'Fictional demo destination · Ahmedabad',items:[item],totalAmount:52,status,stockTracked:false,statusHistory:[{status:'Pending',actor:'demo fixture',at:createdAt},...(status==='Delivered'?[{status:'Delivered',actor:'demo fixture',at:now}]:[])],createdAt,updatedAt:now});
  }
  await db.collection('auditevents').insertOne({actorId:id('admin'),actorName:'Demo Administrator',action:'demo.seed',entityType:'demo',entityId:'recruiter',summary:'Fictional recruiter dataset prepared',reason:'Local demonstration only',createdAt:now,updatedAt:now});
  console.log(`Recruiter demo ready: ${database}; ${shops.length} shops; ${products.length} products; 2 sample orders.`);
  console.log('Accounts: customer@localfind.test, shopkeeper@localfind.test, admin@localfind.test');
  console.log('Use the demo password documented in docs/SETUP.md. These are local-only fixtures, not live accounts.');
  await mongoose.disconnect();
}
main().catch(async error=>{console.error(error.message);await mongoose.disconnect();process.exitCode=1;});
