// Isolated UI regression check. All /api requests use in-memory fixtures.
// No production backend, database, Razorpay account or customer data is used.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,mkdtemp,access} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const reportDir=process.argv[2]||path.join(os.tmpdir(),'localfind-dashboard-report');
await mkdir(reportDir,{recursive:true});
await access(path.join(root,'dist/index.html'));
const sid='000000000000000000000001',pid='000000000000000000000002',uid='000000000000000000000003';
const user={id:uid,name:'UI Test Owner',email:'ui-test@example.invalid',role:'shopkeeper'};
const design={layout:'market',family:'electronics',variant:'signature',primary:'#253745',background:'#f7f8fa',text:'#11212d',font:'sans',radius:'rounded',columns:3,sections:['hero','products','about','contact'].map(type=>({type,enabled:true}))};
let theme={key:'ui-test-theme',name:'UI Test Theme',description:'Browser regression fixture',categories:['Electronics'],isActive:true,version:1,design,defaultContent:{}};
const website={themeKey:theme.key,themeVersion:1,design,content:{brandName:'UI Test Shop'}};
let shop={_id:sid,ownerId:uid,ownerName:user.name,shopName:'UI Test Shop',category:'Electronics',city:'Ahmedabad',state:'Gujarat',address:'Test address',pincode:380015,subdomain:'ui-test-shop',whatsapp:'9000000000',openTime:'09:00',closeTime:'21:00',deliveryAvailable:true,status:'Active',location:{type:'Point',coordinates:[72.48672,22.98995]},website:{draft:website,published:website}};
let products=[{_id:pid,shopId:sid,name:'UI Test Product',category:'Electronics',price:100,stockQuantity:10,stockRevision:0,inStock:true,unit:'Piece',brand:'',gallery:[],attributes:[],options:[],variants:[],customizations:[],imageUrl:'',saleMode:'purchase'}];
let order={_id:'000000000000000000000004',customerName:'UI Test Customer',customerPhone:'9000000001',customerAddress:'Test delivery address',status:'Pending',createdAt:new Date().toISOString(),totalAmount:100,items:[{productId:pid,name:products[0].name,qty:1,price:100}],statusHistory:[],shopId:{_id:sid,shopName:shop.shopName}};
let categories=[{_id:'cat1',name:'Electronics',family:'electronics',icon:'E',isActive:true,shopCount:1,description:'Electronics shops',productFields:['Model'],departments:['Accessories'],themeKeys:[]}];
let rules={mode:'local',maxKm:5,slabs:[{toKm:5,charge:0}],minimumOrder:0,freeAbove:null,cash:true,online:false,confirmationMinutes:30,paymentMinutes:15};
const home=JSON.parse(await readFile(path.join(root,'../shared/homeContent.json'),'utf8'));
let settings={requireShopApproval:true,draft:{...home,brandName:'Local Find.',tagline:'Local market',announcement:'',logo:'',banner:'',supportEmail:'',supportPhone:'',featuredShopIds:[],featuredCategoryIds:[],featuredProductIds:[]},updatedAt:'initial'};
let headlines=[{_id:'headline1',text:'Test headline',isActive:true}];
let photoSettings={enabled:true,ready:true,dailyLimit:20,styles:['white','studio']};
let studioOptions={enabled:true,aiEnabled:true,ready:true,dailyLimit:20,remaining:20,styles:['white','studio','custom'],ai:{configured:true,ready:true,timeoutMs:30000,maxPromptLength:1200}};
const photoFixture='data:image/jpeg;base64,'+(await readFile(path.join(root,'public/themes/footwear.jpg'))).toString('base64');
const studioJobs=new Map();
let writes=[];
const finance={summary:{orders:0,completedOrders:0,completedTotalPaise:0,completedCollectedPaise:0,awaitingCollectionPaise:0,completedProductPaise:0,completedDeliveryPaise:0,onlineCapturedPaise:0,cashCollectedPaise:0,refundPendingPaise:0,refundedPaise:0,cancelledOrders:0,openOrders:0},rows:[],pagination:{page:1,pages:1,total:0}};
const catalogue=()=>({categories,shops:[shop],products,themes:[theme]});
function api(url,method,body){
  const p=url.pathname;
  if(method!=='GET')writes.push({path:p,method,body});
  if(p==='/api/session')return {user};
  if(p==='/api/categories'||p==='/api/admin/categories')return categories;
  if(p==='/api/admin/catalogue')return catalogue();
  if(p==='/api/admin/themes'||p==='/api/website/admin/themes')return [theme];
  if(p==='/api/admin/settings')return settings;
  if(p==='/api/admin/headlines')return headlines;
  if(p==='/api/admin/shops')return {items:[{...shop,ownerId:{name:user.name,email:user.email}}],total:1,pages:1};
  if(p==='/api/admin/shops/'+sid)return {shop:{...shop,ownerId:{name:user.name,email:user.email}},products,productCount:products.length};
  if(p==='/api/admin/users')return {items:[{...user,_id:uid,shops:[shop]}],total:1,pages:1};
  if(p==='/api/admin/orders')return {items:[order],total:1,pages:1};
  if(p==='/api/admin/tickets')return {items:[],total:0,pages:1};
  if(p==='/api/admin/activity')return {items:[],total:0,pages:1};
  if(p==='/api/admin/finance'||p.endsWith('/finance'))return finance;
  if(p==='/api/admin/overview')return {shops:1,activeShops:1,pending:0,tickets:0,customers:1,shopkeepers:1,orders:1,deliveredValue:0,suspended:0,trend:[],recentShops:[],recentActivity:[]};
  if(p==='/api/shop/'+uid)return shop;
  if(p==='/api/products/'+sid)return products;
  if(p==='/api/products'&&method==='POST'){const item={...body,_id:'000000000000000000000005',inStock:true,stockRevision:0};products.push(item);return item;}
  if(p==='/api/products/'+pid+'/stock-quantity'){products[0]={...products[0],stockQuantity:body.stockQuantity,stockRevision:1};return products[0];}
  if(p==='/api/orders/'+sid)return [order];
  if(p==='/api/commerce/shops/'+sid+'/delivery'){if(method==='PUT')rules=body.rules;return {rules,revision:1,gateway:{ready:true,mode:'test',reason:'UI fixture gateway'}};}
  if(p==='/api/commerce/shops/'+sid+'/alerts')return {pending:[],publicKey:''};
  if(p==='/api/website/shops/'+sid)return {shop,themes:[theme],products};
  if(p==='/api/website/shops/'+sid+'/draft'){shop.website.draft=body;return {draft:body};}
  if(p.startsWith('/api/website/admin/themes/'))return {...body,key:theme.key};
  if(p==='/api/website/admin/themes/drafts')return {...body,key:'new-ui-theme'};
  if(p==='/api/photo-studio/settings'){if(method==='PUT')photoSettings=body;return photoSettings;}
  if(p==='/api/photo-studio/options/'+sid)return studioOptions;
  if(p==='/api/photo-studio/jobs'&&method==='POST'){
    const existing=[...studioJobs.entries()].find(([,job])=>job.requestId===body.requestId);if(existing)return {id:existing[0],remaining:studioOptions.remaining};
    const id='ui-photo-'+(studioJobs.size+1);studioJobs.set(id,{...body,failPoll:body.prompt.includes('connection retry')});
    studioOptions.remaining--;return {id,remaining:studioOptions.remaining};
  }
  if(p.startsWith('/api/photo-studio/jobs/')){
    const job=studioJobs.get(p.split('/').pop());
    return job?.prompt.includes('simulate photo failure')?{status:'failed',message:'Simulated image provider failure. Original photo retained.'}:{status:'done',imageUrl:photoFixture,width:1024,height:1024,warning:'Mock image provider result for isolated UI checks.'};
  }
  if(p==='/api/photo-studio/original/'+pid)return {imageUrl:''};
  if(p==='/api/admin/content/draft'){settings={...settings,draft:body,updatedAt:String(Date.now())};return settings;}
  if(p.startsWith('/api/hero-texts/'))return {message:'Updated'};
  if(p==='/api/hero-texts'){const item={_id:'new-headline',...body};headlines.push(item);return item;}
  if(p==='/api/map/style')return {version:8,sources:{},layers:[]};
  return {message:'UI fixture response'};
}
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://fixture');
    if(url.pathname.startsWith('/api/')){
      if(url.pathname.endsWith('/events')){res.writeHead(200,{'Content-Type':'text/event-stream'});res.write(': test stream\n\n');return;}
      let payload='';for await(const chunk of req)payload+=chunk;
      const photoJob=studioJobs.get(url.pathname.split('/').pop());
      if(url.pathname.startsWith('/api/photo-studio/jobs/')&&photoJob?.failPoll){photoJob.failPoll=false;res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'Simulated connection interruption. Check result to resume.'}));return;}
      if(url.pathname==='/api/products'&&req.method==='POST'&&JSON.parse(payload||'{}').name==='Fail UI Product'){res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'Simulated save failure. Please retry.'}));return;}
      const value=api(url,req.method,payload?JSON.parse(payload):{});
      if(url.pathname==='/api/photo-studio/jobs'&&JSON.parse(payload||'{}').prompt?.includes('post retry')){const accepted=studioJobs.get(value.id);if(!accepted.lostResponse){accepted.lostResponse=true;res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'Simulated proxy failure after the request was accepted.'}));return;}}
      res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(value));return;
    }
    const requested=path.resolve(root,'dist','.'+decodeURIComponent(url.pathname));
    if(!requested.startsWith(path.join(root,'dist')+path.sep)&&requested!==path.join(root,'dist')){res.writeHead(403);res.end();return;}
    let file=path.extname(url.pathname)?requested:path.join(root,'dist/index.html');
    let content;try{content=await readFile(file);}catch{res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(content);
  }catch(error){res.writeHead(500);res.end(error.message);}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const chromePath=process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile=await mkdtemp(path.join(os.tmpdir(),'localfind-workspace-chrome-'));
const browser=spawn(chromePath,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-sync','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1440,1000','about:blank'],{windowsHide:true,stdio:'ignore'});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let debuggerPort;
for(let i=0;i<80;i++){try{debuggerPort=Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{await pause(150);}}
if(!debuggerPort)throw Error('Headless Chrome did not start');
const clients=[],runtimeErrors=[],results=[];
async function page(role){
  const target=await (await fetch('http://127.0.0.1:'+debuggerPort+'/json/new?about:blank',{method:'PUT'})).json();
  const socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let sequence=0;const pending=new Map();const client={socket,acceptDialog:false,dialogs:0};
  client.send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(Error('Browser command timed out: '+method));},15000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});socket.send(JSON.stringify({id,method,params}));});
  socket.onmessage=event=>{const message=JSON.parse(event.data);if(message.id){const request=pending.get(message.id);if(request){pending.delete(message.id);message.error?request.reject(Error(message.error.message)):request.resolve(message.result);}}else if(message.method==='Runtime.exceptionThrown')runtimeErrors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);else if(message.method==='Page.javascriptDialogOpening'){client.dialogs++;client.send('Page.handleJavaScriptDialog',{accept:client.acceptDialog}).catch(()=>{});}};
  await client.send('Page.enable');await client.send('Runtime.enable');
  await client.send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('token','isolated-ui-fixture');localStorage.setItem('user',${JSON.stringify(JSON.stringify({...user,role}))});`});
  client.eval=async(fn,...args)=>{const result=await client.send('Runtime.evaluate',{expression:'('+fn.toString()+')('+args.map(value=>JSON.stringify(value)).join(',')+')',awaitPromise:true,returnByValue:true,userGesture:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
  client.wait=async fn=>{for(let i=0;i<60;i++){if(await client.eval(fn))return;await pause(100);}throw Error('Timed out: '+fn.toString());};
  client.go=async url=>{await client.send('Page.navigate',{url:origin+url});await pause(100);};
  client.click=async(text,scope='document')=>{await client.eval((text,scope)=>{const container=scope==='document'?document:document.querySelector(scope);const node=[...container.querySelectorAll('button')].find(item=>item.getClientRects().length&&!item.disabled&&item.textContent.trim()===text);if(!node)throw Error('Button not found: '+text);node.click();},text,scope);await pause(100);};
  client.input=async(selector,value)=>{await client.eval((selector,value)=>{const node=document.querySelector(selector);if(!node)throw Error('Input not found: '+selector);const prototype=node.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:node.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value').set.call(node,value);node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));},selector,value);await pause(80);};
  client.openPhotoInstructions=()=>client.eval(()=>{document.querySelector('.ps-customize').open=true;});
  client.shot=async name=>{await client.send('Page.bringToFront');const image=await client.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(path.join(reportDir,name+'.png'),Buffer.from(image.data,'base64'));};
  client.upload=async()=>{const doc=await client.send('DOM.getDocument');const found=await client.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'.ps-upload-label input[type=file]'});await client.send('DOM.setFileInputFiles',{nodeId:found.nodeId,files:[path.join(root,'public/themes/footwear.jpg')]});await client.wait(()=>document.querySelector('.ps-comparison img')?.src.startsWith('data:image/jpeg'));};
  clients.push(client);return client;
}
async function check(name,fn){await fn();results.push(name);console.log('PASS '+name);}
let shopPage,adminPage;
try{
  shopPage=await page('shopkeeper');
  await shopPage.go('/dashboard?tab=products');await shopPage.wait(()=>Boolean(document.querySelector('.sd-table tbody tr')));
  await check('Product editor replaces list, metrics and alert panel',async()=>{await shopPage.click('+ Add product');await shopPage.wait(()=>document.querySelector('.dw-heading h1')?.textContent==='Add product');assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.sd-table,.sd-metrics'))),false);assert.equal(await shopPage.eval(()=>document.querySelector('[aria-label="Shop order alerts"]').parentElement.hidden),true);});
  await shopPage.input('input[placeholder="e.g. Tata Salt 1 kg"]','Unsaved product');
  await check('Cancel keeps dirty product when discard is declined',async()=>{shopPage.acceptDialog=false;await shopPage.click('Cancel','.sd-form');assert.equal(await shopPage.eval(()=>document.querySelector('input[placeholder="e.g. Tata Salt 1 kg"]')?.value),'Unsaved product');});
  await check('Clicking active sidebar section protects the current edit',async()=>{await shopPage.click('▦Products & stock','.sd-sidebar');assert.equal(await shopPage.eval(()=>document.querySelector('input[placeholder="e.g. Tata Salt 1 kg"]')?.value),'Unsaved product');});
  await check('Declining sign out preserves session and form',async()=>{await shopPage.click('Sign out →','.sd-sidebar');assert.equal(await shopPage.eval(()=>localStorage.getItem('token')),'isolated-ui-fixture');assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.sd-form'))),true);});
  await check('Sidebar navigation protects unsaved product',async()=>{await shopPage.click('▤Orders','.sd-sidebar');assert.equal(await shopPage.eval(()=>location.search),'?tab=products');assert.equal(await shopPage.eval(()=>document.querySelector('input[placeholder="e.g. Tata Salt 1 kg"]')?.value),'Unsaved product');});
  await check('Accepted discard switches section and removes editor',async()=>{shopPage.acceptDialog=true;await shopPage.click('▤Orders','.sd-sidebar');await shopPage.wait(()=>Boolean(document.querySelector('.dw-order-summary')));assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.sd-form'))),false);});
  await check('Order detail is separate from order list',async()=>{await shopPage.click('View order →');assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.dw-order-summary'))),false);assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.sd-order-card'))),true);await shopPage.click('← Back to orders');});
  await shopPage.click('▦Products & stock','.sd-sidebar');await shopPage.wait(()=>Boolean(document.querySelector('.sd-table tbody tr')));
  await check('Stock update uses a compact dialog and preserves input on declined close',async()=>{await shopPage.click('Update stock');await shopPage.wait(()=>Boolean(document.querySelector('.dw-modal')));await shopPage.input('.dw-modal input[type=number]','14');shopPage.acceptDialog=false;await shopPage.click('Cancel','.dw-modal');assert.equal(await shopPage.eval(()=>document.querySelector('.dw-modal input').value),'14');shopPage.acceptDialog=true;await shopPage.click('Cancel','.dw-modal');assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.dw-modal'))),false);});
  await check('Failed product save retains the complete editor',async()=>{await shopPage.click('+ Add product');await shopPage.input('input[placeholder="e.g. Tata Salt 1 kg"]','Fail UI Product');await shopPage.input('.sd-form input[type=number]','125');await shopPage.input('input[aria-label="Stock quantity"]','6');await shopPage.click('Add product','.sd-form');await shopPage.wait(()=>document.querySelector('.dw-screen .sd-notice.error')?.textContent.includes('Simulated save failure'));assert.equal(await shopPage.eval(()=>document.querySelector('input[placeholder="e.g. Tata Salt 1 kg"]').value),'Fail UI Product');assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.sd-table'))),false);});
  await check('Saving product returns to catalogue with new record',async()=>{await shopPage.input('input[placeholder="e.g. Tata Salt 1 kg"]','Saved UI Product');await shopPage.click('Add product','.sd-form');await shopPage.wait(()=>document.querySelector('.sd-table')?.textContent.includes('Saved UI Product'));assert.ok(writes.some(write=>write.path==='/api/products'&&write.body.name==='Saved UI Product'));});
  await check('Browser Back protects an unsaved editor',async()=>{await shopPage.click('+ Add product');await shopPage.input('input[placeholder="e.g. Tata Salt 1 kg"]','History check');shopPage.acceptDialog=false;await shopPage.eval(()=>history.back());await pause(200);assert.equal(await shopPage.eval(()=>document.querySelector('input[placeholder="e.g. Tata Salt 1 kg"]')?.value),'History check');shopPage.acceptDialog=true;await shopPage.eval(()=>history.back());await shopPage.wait(()=>Boolean(document.querySelector('.dw-order-summary')));});
  await shopPage.click('↗Delivery & payments','.sd-sidebar');
  await check('Delivery hub separates finance from configuration',async()=>{await shopPage.wait(()=>Boolean(document.querySelector('.dw-hub')));assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.sd-finance,.co-rule-slabs'))),false);await shopPage.click('Manage delivery settings →');await shopPage.wait(()=>Boolean(document.querySelector('.co-rule-slabs')));assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.sd-finance'))),false);await shopPage.input('.co-rules-grid input','7');shopPage.acceptDialog=true;await shopPage.click('Cancel');await shopPage.click('Manage delivery settings →');assert.equal(await shopPage.eval(()=>document.querySelector('.co-rules-grid input').value),'5');await shopPage.click('← Back to delivery & payments');await shopPage.click('View sales & payments →');await shopPage.wait(()=>Boolean(document.querySelector('.sd-finance-metrics')));assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.co-rule-slabs'))),false);});
  await shopPage.click('◇Website studio','.sd-sidebar');
  await check('Website editing sections and preview are isolated',async()=>{await shopPage.wait(()=>Boolean(document.querySelector('.dw-hub')));await shopPage.click('Edit website →');await shopPage.wait(()=>Boolean(document.querySelector('.we-fields')));await shopPage.click('Logo & banners');assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.we-fields input[type=file]'))),true);assert.equal(await shopPage.eval(()=>[...document.querySelectorAll('.we-controls h2')].some(node=>node.textContent==='Store content')),false);await shopPage.click('Preview');await shopPage.wait(()=>Boolean(document.querySelector('.sf-root')));assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.we-controls'))),false);await shopPage.click('← Back to website studio');});
  await shopPage.click('▦Products & stock','.sd-sidebar');await shopPage.wait(()=>Boolean(document.querySelector('.sd-table')));await shopPage.click('+ Add product');
  await check('AI photo studio displays six visual references and editable prompt examples',async()=>{
    assert.equal(await shopPage.eval(()=>document.querySelectorAll('.ps-preset').length),6);
    await shopPage.wait(()=>[...document.querySelectorAll('.ps-reference')].every(photo=>photo.complete&&photo.naturalWidth>0));
    assert.equal(await shopPage.eval(()=>new Set([...document.querySelectorAll('.ps-reference')].map(photo=>photo.src)).size),6);
    await shopPage.click('Show 6 more templates');
    await shopPage.wait(()=>document.querySelectorAll('.ps-reference').length===12&&[...document.querySelectorAll('.ps-reference')].every(photo=>photo.complete&&photo.naturalWidth>0));
    await shopPage.click('Dark rim light +','.ps-prompt-ideas');
    assert.match(await shopPage.eval(()=>document.querySelector('[name=photoPrompt]').value),/charcoal set/);
    await shopPage.click('Show fewer templates');
    await shopPage.openPhotoInstructions();
    await shopPage.click('Hindi example +','.ps-prompt-ideas');assert.match(await shopPage.eval(()=>document.querySelector('[name=photoPrompt]').value),/asli colour/);
    await shopPage.upload();await shopPage.eval(()=>document.querySelectorAll('.ps-preset')[4].click());
    await shopPage.input('[name=photoPrompt]','Soft side lighting. Preserve the actual label and product colour.');
    await shopPage.eval(()=>document.querySelector('.ps-mode-tabs').scrollIntoView({block:'start'}));await shopPage.shot('photo-studio-desktop');
  });
  await check('AI generation sends uploaded source and custom prompt and waits for explicit selection',async()=>{
    const original=await shopPage.eval(()=>document.querySelector('.ps-comparison img').src);
    await shopPage.click('Create AI photo ↗');await shopPage.wait(()=>Boolean([...document.querySelectorAll('.ps-choices button')].find(node=>node.textContent==='Use this photo')));
    const submitted=writes.filter(write=>write.path==='/api/photo-studio/jobs').at(-1).body;
    assert.equal(submitted.mode,'ai');assert.equal(submitted.preset,'flat-lay');assert.equal(submitted.imageUrl,original);assert.equal(submitted.productCategory,'Electronics');assert.match(submitted.prompt,/Soft side lighting/);
    assert.equal(await shopPage.eval(()=>document.querySelector('.ps-choices button').disabled),false);
    await shopPage.click('Use this photo');assert.equal(await shopPage.eval(()=>document.querySelector('.ps-choices button').disabled),true);
    await shopPage.click('Keep original');assert.equal(await shopPage.eval(()=>document.querySelector('.ps-choices button').disabled),false);
    await shopPage.click('Use this photo');
    await shopPage.input('input[placeholder="e.g. Tata Salt 1 kg"]','AI photo UI product');await shopPage.input('.sd-form input[type=number]','150');await shopPage.input('input[aria-label="Stock quantity"]','3');
    await shopPage.click('Add product','.sd-form');await shopPage.wait(()=>document.querySelector('.sd-table')?.textContent.includes('AI photo UI product'));
    const saved=writes.filter(write=>write.path==='/api/products'&&write.body.name==='AI photo UI product').at(-1).body;
    assert.equal(saved.photoStyle,'ai');assert.equal(saved.imageUrl,photoFixture);assert.equal(saved.photoOriginalUrl,original);
  });
  await check('Interrupted photo polling resumes the same job without another generation',async()=>{
    await shopPage.click('+ Add product');await shopPage.upload();await shopPage.input('[name=photoPrompt]','connection retry');
    const count=studioJobs.size;await shopPage.click('Create AI photo ↗');await shopPage.wait(()=>Boolean(document.querySelector('.ps-error')));
    assert.equal(studioJobs.size,count+1);assert.equal(await shopPage.eval(()=>document.querySelector('[name=photoPrompt]').disabled),true);
    await shopPage.click('Check result ↗');await shopPage.wait(()=>Boolean(document.querySelector('.ps-comparison img[alt="Professional product photo preview"]')));assert.equal(studioJobs.size,count+1);
    shopPage.acceptDialog=true;await shopPage.click('Cancel','.sd-form');
  });
  await check('An interrupted submission reconnects idempotently even after its allowance reaches zero',async()=>{
    studioOptions.remaining=1;await shopPage.click('+ Add product');await shopPage.upload();await shopPage.input('[name=photoPrompt]','post retry');
    const count=studioJobs.size;await shopPage.click('Create AI photo ↗');await shopPage.wait(()=>Boolean(document.querySelector('.ps-error')));
    assert.equal(studioJobs.size,count+1);assert.equal(studioOptions.remaining,0);assert.equal(await shopPage.eval(()=>document.querySelector('.ps-actions button').disabled),false);
    await shopPage.click('Reconnect request ↗');await shopPage.wait(()=>Boolean(document.querySelector('.ps-comparison img[alt="Professional product photo preview"]')));assert.equal(studioJobs.size,count+1);
    await shopPage.click('Cancel','.sd-form');studioOptions.remaining=20;
  });
  await check('Failed AI generation preserves source and restores original-photo controls',async()=>{
    await shopPage.click('+ Add product');await shopPage.upload();await shopPage.input('[name=photoPrompt]','simulate photo failure');await shopPage.click('Create AI photo ↗');
    await shopPage.wait(()=>document.querySelector('.ps-error')?.textContent.includes('Original photo retained'));
    assert.equal(await shopPage.eval(()=>document.querySelector('[name=photoPrompt]').disabled),false);
    assert.equal(await shopPage.eval(()=>Boolean(document.querySelector('.ps-comparison img[alt="Professional product photo preview"]'))),false);
    await shopPage.click('Keep original');await shopPage.click('Cancel','.sd-form');
  });
  await check('Missing API key keeps background cleanup usable and setup can be refreshed without re-uploading',async()=>{
    studioOptions.ai={...studioOptions.ai,configured:false,ready:false};await shopPage.click('+ Add product');await shopPage.upload();
    assert.equal(await shopPage.eval(()=>document.querySelector('.ps-actions button').disabled),true);
    assert.match(await shopPage.eval(()=>document.querySelector('.ps-root').textContent),/not set up yet/);
    const count=studioJobs.size;await shopPage.eval(()=>document.querySelectorAll('.ps-mode-tabs button')[1].click());await shopPage.click('Clean up background ↗');
    await shopPage.wait(()=>Boolean(document.querySelector('.ps-comparison img[alt="Professional product photo preview"]')));
    assert.equal(studioJobs.size,count+1);assert.equal(writes.filter(write=>write.path==='/api/photo-studio/jobs').at(-1).body.mode,'background');
    await shopPage.eval(()=>document.querySelectorAll('.ps-mode-tabs button')[0].click());
    const original=await shopPage.eval(()=>document.querySelector('img[alt="Original product photograph"]').src);
    studioOptions.ai={...studioOptions.ai,configured:true,ready:true};
    await shopPage.click('Check setup again');
    await shopPage.wait(()=>!document.querySelector('.ps-actions button').disabled);
    assert.equal(await shopPage.eval(()=>document.querySelector('img[alt="Original product photograph"]').src),original);
    assert.equal(studioJobs.size,count+1);
    await shopPage.click('Cancel','.sd-form');
  });
  adminPage=await page('admin');await adminPage.go('/admin?tab=categories');await adminPage.wait(()=>Boolean(document.querySelector('.ad-category-card')));
  await check('Category editor replaces directory and guards cancel',async()=>{await adminPage.click('+ Add category');assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.ad-category-card'))),false);await adminPage.input('.ad-form input','New category');adminPage.acceptDialog=false;await adminPage.click('Cancel');assert.equal(await adminPage.eval(()=>document.querySelector('.ad-form input').value),'New category');adminPage.acceptDialog=true;await adminPage.click('Cancel');await adminPage.wait(()=>Boolean(document.querySelector('.ad-category-card')));});
  await adminPage.click('◇Website themesSTUDIO','.ad-sidebar');
  await check('Theme editor replaces library and shows one settings section',async()=>{await adminPage.wait(()=>Boolean(document.querySelector('.ad-theme-item')));await adminPage.click('+ Create theme');assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.ad-theme-item'))),false);await adminPage.input('.we-controls input','Browser theme');await adminPage.click('Design','.dw-theme-editor');assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('input[maxlength="80"]'))),false);adminPage.acceptDialog=true;await adminPage.click('Cancel');await adminPage.wait(()=>Boolean(document.querySelector('.ad-theme-item')));});
  await adminPage.click('▧Home content','.ad-sidebar');
  await check('Homepage editor separates branding, campaigns, layout and headlines',async()=>{await adminPage.wait(()=>Boolean(document.querySelector('.dw-hub')));assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.ad-headlines'))),false);await adminPage.click('Edit homepage →');await adminPage.wait(()=>Boolean(document.querySelector('.dw-home-editor')));assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.hb-campaign'))),false);await adminPage.click('Posters & campaigns');await adminPage.wait(()=>Boolean(document.querySelector('.hb-campaign')));await adminPage.click('Edit campaign');await adminPage.wait(()=>Boolean(document.querySelector('.dw-editing-campaign')));assert.equal(await adminPage.eval(()=>[...document.querySelectorAll('.hb-campaign')].filter(node=>node.getClientRects().length).length),1);await adminPage.click('Page layout');assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.hb-campaign'))),false);assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.hb-section-list'))),true);await adminPage.eval(()=>document.querySelector('.hb-visible input').click());await adminPage.click('Save draft');await pause(200);assert.equal(await adminPage.eval(()=>[...document.querySelectorAll('.dw-home-editor [role=tab]')].find(node=>node.getAttribute('aria-selected')==='true')?.textContent),'Page layout');const dialogs=adminPage.dialogs;await adminPage.click('← Back to home content');assert.equal(adminPage.dialogs,dialogs);await adminPage.click('Manage headlines →');await adminPage.wait(()=>Boolean(document.querySelector('.ad-headlines')));assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.ad-inline-form'))),false);await adminPage.click('+ Add headline');assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.dw-modal textarea'))),true);await adminPage.click('Cancel','.dw-modal');});
  await adminPage.click('⚙Settings','.ad-sidebar');
  await check('Platform settings open in separate views',async()=>{await adminPage.wait(()=>document.querySelectorAll('.dw-tile').length===3);assert.equal(await adminPage.eval(()=>Boolean(document.querySelector('.ad-reason'))),false);await adminPage.click('Manage settings →','.dw-tile:last-child');await adminPage.wait(()=>Boolean(document.querySelector('.ad-form input[type=number]')));await adminPage.input('.ad-form input[type=number]','25');await adminPage.click('Save photo settings');await pause(150);assert.ok(writes.some(write=>write.path==='/api/photo-studio/settings'&&write.body.dailyLimit===25));});
  await adminPage.click('▦Shops','.ad-sidebar');
  await check('Admin review replaces visible list and restores it on Back',async()=>{await adminPage.wait(()=>Boolean(document.querySelector('.ad-table')));await adminPage.click('Review shop');await adminPage.wait(()=>Boolean(document.querySelector('.dw-record-detail')));assert.equal(await adminPage.eval(()=>document.querySelector('.ad-table').getClientRects().length),0);await adminPage.click('← Back to shops');assert.ok(await adminPage.eval(()=>document.querySelector('.ad-table').getClientRects().length));});
  await adminPage.shot('admin-shop-directory');
  await shopPage.click('▦Products & stock','.sd-sidebar');await shopPage.wait(()=>Boolean(document.querySelector('.sd-table')));await shopPage.shot('shop-products');
  await check('Mobile product form and stock dialog fit the viewport',async()=>{await shopPage.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await shopPage.click('+ Add product');assert.ok(await shopPage.eval(()=>document.documentElement.scrollWidth<=innerWidth+1));await shopPage.shot('mobile-product-form');await shopPage.click('← Back to products & stock');await shopPage.click('Update stock');assert.ok(await shopPage.eval(()=>document.querySelector('.dw-modal').getBoundingClientRect().width<=innerWidth));await shopPage.shot('mobile-stock-dialog');await shopPage.click('Cancel','.dw-modal');});
  await check('Mobile photo styles and prompt fit the viewport with two reference columns',async()=>{
    await shopPage.click('+ Add product');await shopPage.eval(()=>document.querySelector('.ps-section-heading').scrollIntoView({block:'start'}));
    assert.equal(await shopPage.eval(()=>{const cards=[...document.querySelectorAll('.ps-preset')].map(node=>node.getBoundingClientRect());return Math.abs(cards[0].top-cards[1].top)<1&&cards[2].top>cards[0].bottom;}),true);
    assert.ok(await shopPage.eval(()=>document.documentElement.scrollWidth<=innerWidth+1));await shopPage.shot('mobile-photo-styles');
    await shopPage.input('[name=photoPrompt]','Soft natural light, original label unchanged.');await shopPage.eval(()=>document.querySelector('.ps-prompt-box').scrollIntoView({block:'start'}));await shopPage.shot('mobile-photo-prompt');
    await shopPage.click('← Back to products & stock');
  });
  await check('Mobile admin category form fits the viewport',async()=>{await adminPage.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await adminPage.click('◈Categories','.ad-sidebar');await adminPage.wait(()=>Boolean(document.querySelector('.ad-category-card')));await adminPage.click('+ Add category');assert.ok(await adminPage.eval(()=>document.documentElement.scrollWidth<=innerWidth+1));await adminPage.shot('mobile-category-form');});
  assert.deepEqual(runtimeErrors,[],'Unexpected browser runtime errors');
  await writeFile(path.join(reportDir,'report.json'),JSON.stringify({passed:results.length,checks:results,writes:writes.map(write=>({path:write.path,method:write.method})),runtimeErrors},null,2));
  console.log('COMPLETE '+results.length+' browser checks; report: '+reportDir);
}catch(error){
  await Promise.allSettled(clients.map((client,index)=>client.shot('failure-'+index)));
  await writeFile(path.join(reportDir,'failure.json'),JSON.stringify({error:error.stack,passed:results,runtimeErrors},null,2));
  console.error(error.stack);process.exitCode=1;
}finally{
  if(clients[0])await clients[0].send('Browser.close').catch(()=>{});
  for(const client of clients)client.socket.close();
  browser.kill();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
