const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {startLocalAppFixture}=require('./localAppFixture');
const {normalizeHome,publicHome}=require('../admin/homeContent');
const defaults=require('../../shared/homeContent.json');
let f;
const auth=u=>({Authorization:'Bearer '+u.token});
before(async()=>{f=await startLocalAppFixture();});
after(async()=>{if(f)await f.stop();});
test('campaigns validate images, destinations, schedules, section references and counts',()=>{
  assert.equal(normalizeHome({}).campaigns.length,3);
  const input=()=>structuredClone(defaults);
  let x=input();x.campaigns[0].items[0].image='javascript:alert(1)';assert.throws(()=>normalizeHome(x),/image/);
  x=input();x.campaigns[0].items[0].image='data:image/svg+xml;base64,AAAA';assert.throws(()=>normalizeHome(x),/image/);
  x=input();x.campaigns[0].items[0].targetType='product';x.campaigns[0].items[0].targetId='https://bad.example';assert.throws(()=>normalizeHome(x),/reference/);
  x=input();x.campaigns[0].startAt='2030-01-01';x.campaigns[0].endAt='2029-01-01';assert.throws(()=>normalizeHome(x),/end/);
  x=input();x.sections[0].groupId='missing';assert.throws(()=>normalizeHome(x),/existing campaign/);
  x=input();x.sections.push(x.sections[0]);assert.throws(()=>normalizeHome(x),/unique/);
  x=input();x.campaigns[0].items[0].imageOnly=true;x.campaigns[0].items[0].image='';assert.throws(()=>normalizeHome(x),/Upload/);
  x=input();x.campaigns[0]=null;assert.throws(()=>normalizeHome(x),/data/);
});
test('published payload excludes hidden, expired, future and other-city campaigns',()=>{
  const x=structuredClone(defaults),base=x.campaigns[0];x.campaigns=[{...base,id:'global'},{...base,id:'hidden',enabled:false},{...base,id:'future',startAt:'2030-01-01T00:00:00Z'},{...base,id:'expired',endAt:'2020-01-01T00:00:00Z'},{...base,id:'city',city:'Ahmedabad'}];x.sections=x.campaigns.map(c=>({id:c.id,type:'campaign',groupId:c.id,enabled:true}));
  const now=Date.parse('2026-10-14T12:00:00Z');assert.deepEqual(publicHome(x,'',now).campaigns.map(c=>c.id),['global']);assert.deepEqual(publicHome(x,'ahmedabad',now).sections.map(c=>c.id),['global','city']);
});
test('campaign changes require admin, stay in draft and publish in the selected section order',async()=>{
  const body={brandName:'Local Find.',...structuredClone(defaults)};body.campaigns[0].items[0].title='Private new poster';body.sections.reverse();
  assert.equal((await f.request('/api/admin/content/draft',{method:'PUT',body})).status,401);
  assert.equal((await f.request('/api/admin/content/draft',{method:'PUT',headers:auth(f.owner),body})).status,403);
  assert.equal((await f.request('/api/admin/content/draft',{method:'PUT',headers:auth(f.admin),body})).status,200);
  assert.ok(!JSON.stringify((await f.request('/api/platform')).data).includes('Private new poster'));
  assert.equal((await f.request('/api/admin/content/publish',{method:'POST',headers:auth(f.admin)})).status,200);
  const current=(await f.request('/api/platform')).data;assert.equal(current.campaigns[0].items[0].title,'Private new poster');assert.equal(current.sections[0].id,'merchant');
});
test('shop creation changes the real role, refreshes JWT and blocks duplicate shops',async()=>{
  const account=(await f.request('/register',{method:'POST',body:{name:'New merchant',email:'merchant@example.test',password:f.password}})).data;
  const body={shopName:'Neighbourhood Hardware',ownerName:'New merchant',category:'Grocery',subdomain:'new-local-shop',address:'Market Road',city:'Ahmedabad',state:'Gujarat',pincode:380001,whatsapp:'9999999999',openTime:'09:00',closeTime:'21:00',latitude:23.02,longitude:72.57};
  assert.equal((await f.request('/create-shop',{method:'POST',body})).status,401);
  const invalid=await f.request('/create-shop',{method:'POST',headers:auth(account),body:{...body,subdomain:'invalid/name'}});assert.equal(invalid.status,400);
  assert.equal((await f.request('/api/session',{headers:auth(account)})).data.user.role,'user');
  const created=await f.request('/create-shop',{method:'POST',headers:auth(account),body});assert.equal(created.status,201);assert.equal(created.data.user.role,'shopkeeper');assert.ok(created.data.token);assert.equal(created.data.shop.status,'Pending');
  assert.equal((await f.request('/api/session',{headers:auth(created.data)})).data.user.role,'shopkeeper');
  assert.equal((await f.request('/create-shop',{method:'POST',headers:auth(created.data),body:{...body,subdomain:'duplicate-local-shop'}})).status,409);
  const adminShop=await f.request('/create-shop',{method:'POST',headers:auth(f.admin),body:{...body,subdomain:'admin-local-shop'}});assert.equal(adminShop.status,201);assert.equal(adminShop.data.user.role,'admin');
});
test('shop cards use only published branding and never disclose website drafts',async()=>{
  const saved=await f.request('/api/website/shops/'+f.shopId+'/draft',{method:'PUT',headers:auth(f.owner),body:{themeKey:'fresh-market',content:{brandName:'Published Pantry',banner:'https://example.com/pantry.jpg'}}});assert.equal(saved.status,200);
  assert.equal((await f.request('/api/website/shops/'+f.shopId+'/publish',{method:'POST',headers:auth(f.owner)})).status,200);
  await f.request('/api/website/shops/'+f.shopId+'/draft',{method:'PUT',headers:auth(f.owner),body:{themeKey:'fresh-market',content:{brandName:'Private pending name'}}});
  const shops=(await f.request('/api/shops')).data,shop=shops.find(s=>s._id===f.shopId);assert.equal(shop.storefrontBrand.name,'Published Pantry');assert.equal(shop.storefrontBrand.cover,'https://example.com/pantry.jpg');assert.equal(shop.website,undefined);assert.ok(!JSON.stringify(shops).includes('Private pending name'));
});
test('login returns customers and admins to the shopping action and rejects external redirects',async()=>{
  const {loginDestination}=await import('../../frontend/src/auth/loginDestination.mjs');
  assert.equal(loginDestination('user','/product/123'),'/product/123');assert.equal(loginDestination('admin','/search?q=coffee'),'/search?q=coffee');assert.equal(loginDestination('admin','/'),'/admin');assert.equal(loginDestination('user','//bad.example'),'/');
});
