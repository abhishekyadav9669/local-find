// Disposable browser QA environment. Never connects to the user's application database.
const {startFixture}=require('./fixture');
async function main(){
  const f=await startFixture(5003);let closing=false;
  const close=async()=>{if(closing)return;closing=true;await f.stop();process.exit(0);};
  process.on('SIGINT',close);process.on('SIGTERM',close);process.stdin.setEncoding('utf8');process.stdin.on('data',input=>{if(input.trim()==='stop')close();});
  const auth=u=>({Authorization:'Bearer '+u.token});
  try{
    const order=await f.request('/api/orders',{method:'POST',headers:auth(f.other),body:{shopId:f.shopId,customerName:'Preview Customer',customerPhone:'9999999999',customerAddress:'Test address, Ahmedabad',items:[{productId:f.productId,price:249,qty:2}]}});if(order.status!==201)throw new Error('Could not prepare preview order.');
    await f.request('/api/support',{method:'POST',headers:auth(f.other),body:{subject:'Please confirm delivery timing',message:'I would like help confirming the delivery time with the store.',orderId:order.data.order._id}});
    const theme=(await f.request('/api/website/themes?category=Grocery')).data.find(t=>t.key==='fresh-market');
    await f.request('/api/website/shops/'+f.shopId+'/draft',{method:'PUT',headers:auth(f.owner),body:{themeKey:theme.key,themeVersion:1,design:theme.design,content:{brandName:'The Neighbourhood Pantry'}}});
    await f.request('/api/website/shops/'+f.shopId+'/publish',{method:'POST',headers:auth(f.owner)});
    const registered=(await f.request('/register',{method:'POST',body:{name:'Preview New Owner',email:'pending@example.test',password:f.password}})).data;
    await f.request('/create-shop',{method:'POST',headers:auth(registered),body:{shopName:'Sunrise Grocers',ownerName:'Preview New Owner',category:'Grocery',subdomain:'preview-sunrise',address:'Test market road',city:'Ahmedabad',state:'Gujarat',pincode:380001,whatsapp:'9999999999',openTime:'09:00',closeTime:'21:00',latitude:23.02,longitude:72.57}});
    await f.request('/api/admin/categories',{method:'POST',headers:auth(f.admin),body:{name:'Books',icon:'▤',description:'Independent bookshops and local readers.',family:'books',productFields:['Author','Language','Binding'],departments:['Fiction','Study & reference'],isActive:true}});
    await f.request('/api/hero-texts',{method:'POST',headers:auth(f.admin),body:{text:'Find it nearby. Make it local.',isActive:true}});
    console.log('Admin browser QA ready on port 5003. Temporary database: '+f.dbName);
    console.log('Use the fixture admin/customer accounts. Type stop to remove this environment.');
  }catch(e){await f.stop();throw e;}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
