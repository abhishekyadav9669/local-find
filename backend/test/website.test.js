const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startLocalAppFixture } = require('./localAppFixture');
const { normalizeDesign, normalizeContent, baseDesign } = require('../website/themeConfig');
let f;
const profiles = require('../../shared/storefrontProfiles.json');
const {randomUUID}=require('node:crypto');
const mongoose=require('mongoose');
const auth = user => ({ Authorization: `Bearer ${user.token}` });
before(async () => { f = await startLocalAppFixture(); });
after(async () => { if (f) await f.stop(); });

test('ordering and history require a real account, including expired or deleted sessions',async()=>{
    assert.equal((await f.request('/api/orders',{method:'POST',body:{}})).status,401);
    assert.equal((await f.request('/api/orders',{method:'POST',headers:{Authorization:'Bearer invalid'},body:{}})).status,401);
    const jwt=require('jsonwebtoken');
    const missing=jwt.sign({id:String(new mongoose.Types.ObjectId())},'isolated-test-session-secret-only');
    const expired=jwt.sign({id:f.owner.user.id},'isolated-test-session-secret-only',{expiresIn:-1});
    for(const token of [missing,expired])assert.equal((await f.request('/api/session',{headers:{Authorization:'Bearer '+token}})).status,401);
    assert.equal((await f.request('/api/my/orders')).status,401);
    assert.equal((await f.request('/api/user-orders/'+f.other.user.id,{headers:auth(f.owner)})).status,403);
});

test('category catalogue offers universal and matching themes only', async () => {
    const { data, status } = await f.request('/api/website/themes?category=Grocery');
    assert.equal(status, 200);
    assert.ok(data.some(t => t.key === 'fresh-market'));
    assert.ok(data.some(t => t.key === 'atelier'));
    assert.ok(!data.some(t => t.key === 'circuit'));
});
test('all 13 industries offer two category experiences, including historical category aliases', async () => {
    for (const [family,p] of Object.entries(profiles)) {
        for (const category of [p.label, ...p.aliases]) {
            const {status,data} = await f.request('/api/website/themes?category=' + encodeURIComponent(category));
            assert.equal(status,200);
            const dedicated = data.filter(t => t.design.family === family);
            assert.equal(dedicated.length,2, category);
            assert.deepEqual(new Set(dedicated.map(t => t.design.variant)),new Set(['signature','directory']));
            assert.ok(data.every(t => t.categories.includes('All') || t.design.family === family));
        }
    }
    assert.throws(() => normalizeDesign({family:'<script>'}));
    assert.throws(() => normalizeDesign({variant:'unregistered'}));
});
test('merchant specifications persist, unsafe gallery data is rejected, enquiry products cannot be ordered', async () => {
    const body = {shopId:f.shopId,name:'Test specification item',price:200,brand:'Test brand',catalogCategory:'Staples',unit:'500 g',mrp:250,saleMode:'enquiry',attributes:[{label:'Pack size',value:'500 g'}],gallery:['https://example.com/photo.jpg']};
    const created = await f.request('/api/products',{method:'POST',body,headers:auth(f.owner)});
    assert.equal(created.status,201);
    const id = created.data.product._id;
    const fetched = await f.request('/api/product/'+id);
    assert.equal(fetched.data.attributes[0].value,'500 g');
    assert.equal(fetched.data.catalogCategory,'Staples');
    const order = await f.request('/api/orders',{method:'POST',headers:auth(f.owner),body:{shopId:f.shopId,customerName:'Test',customerPhone:'9999999999',customerAddress:'Test',items:[{productId:id,price:200,qty:1}]}});
    assert.equal(order.status,409);
    assert.equal((await f.request('/api/products/'+id,{method:'PUT',body:{...body,gallery:['javascript:alert(1)']},headers:auth(f.owner)})).status,400);
});
test('theme administration requires server-verified admin identity', async () => {
    assert.equal((await f.request('/api/website/admin/themes')).status, 401);
    assert.equal((await f.request('/api/website/admin/themes', { headers: auth(f.owner) })).status, 403);
    assert.equal((await f.request('/api/website/admin/themes', { headers: auth(f.admin) })).status, 200);
    assert.equal((await f.request('/google-login', { method: 'POST', body: { email: 'admin@example.test', name: 'Impersonation' } })).status, 401);
});
test('owners cannot read or alter another shop website', async () => {
    assert.equal((await f.request(`/api/website/shops/${f.shopId}`, { headers: auth(f.other) })).status, 403);
    assert.equal((await f.request(`/api/website/shops/${f.shopId}/draft`, { method: 'PUT', headers: auth(f.other), body: {} })).status, 403);
});
test('new admin theme appears dynamically, draft stays private, publish persists a snapshot', async () => {
    const definition = { name: 'Test Pantry Design', description: 'Created in admin', categories: ['Grocery'], design: { ...baseDesign, layout: 'studio', family: 'grocery', variant: 'directory' }, isActive: true };
    const created = await f.request('/api/website/admin/themes', { method: 'POST', headers: auth(f.admin), body: definition });
    assert.equal(created.status, 201);
    const key = created.data.key;
    assert.ok((await f.request('/api/website/themes?category=Grocery')).data.some(t => t.key === key));
    const draft = { themeKey: key, design: definition.design, content: { headline: 'Private draft headline', brandName: 'Pantry by Abhishek' } };
    const saved = await f.request(`/api/website/shops/${f.shopId}/draft`, { method: 'PUT', headers: auth(f.owner), body: draft });
    assert.equal(saved.status, 200);
    assert.equal((await f.request(`/api/website/shops/${f.shopId}`, { headers: auth(f.owner) })).data.shop.website.draft.content.headline, draft.content.headline);
    assert.ok(!JSON.stringify((await f.request('/api/website/public/preview-pantry')).data).includes('Private draft headline'));
    for (const route of ['/api/shops', '/api/products', `/api/shop/${f.owner.user.id}`, '/api/public/shop/preview-pantry', `/api/product/${f.productId}`]) assert.ok(!JSON.stringify((await f.request(route)).data).includes('Private draft headline'));
    assert.equal((await f.request(`/api/website/shops/${f.shopId}/publish`, { method: 'POST', headers: auth(f.owner) })).status, 200);
    assert.equal((await f.request('/api/website/public/preview-pantry')).data.website.content.brandName, 'Pantry by Abhishek');
    assert.equal((await f.request('/api/website/public/preview-pantry')).data.website.design.family, 'grocery');
    assert.equal((await f.request('/api/website/public/preview-pantry')).data.website.design.variant, 'directory');
    await f.request('/api/website/admin/themes/' + key, { method: 'PUT', headers: auth(f.admin), body: { ...definition, isActive: false, design: { ...definition.design, primary: '#112233' } } });
    assert.ok(!(await f.request('/api/website/themes?category=Grocery')).data.some(t => t.key === key));
    assert.equal((await f.request('/api/website/public/preview-pantry')).data.website.design.primary, definition.design.primary);
    assert.equal((await f.request(`/api/website/shops/${f.shopId}/publish`, { method: 'POST', headers: auth(f.owner) })).status, 400);
});
test('invalid theme/category and executable image URLs are rejected', async () => {
    const response = await f.request(`/api/website/shops/${f.shopId}/draft`, { method: 'PUT', headers: auth(f.owner), body: { themeKey: 'circuit', design: baseDesign, content: {} } });
    assert.equal(response.status, 400);
    assert.throws(() => normalizeContent({ logo: 'javascript:alert(1)' }));
    assert.throws(() => normalizeContent({ banner: 'data:image/svg+xml,<svg onload="alert(1)" />' }));
    assert.throws(() => normalizeDesign({ sections: [{ type: 'products', enabled: true }] }));
    assert.throws(() => normalizeDesign({ primary: 'red; display:none' }));
    assert.throws(() => normalizeDesign({ sections: baseDesign.sections.map(s => ({ ...s, enabled: false })) }));
});
test('store checkout uses database prices and rejects stock, ownership, quantity violations', async () => {
    const payload = { shopId: f.shopId, customerName: 'Preview buyer', customerPhone: '9999999999', customerAddress: 'Test address', items: [{ productId: f.productId, price: 249, name: 'Forged name', qty: 2 }], totalAmount: 1 };
    const order = await f.request('/api/orders', { method: 'POST',headers:auth(f.owner), headers: auth(f.owner), body: payload });
    assert.equal(order.status, 201);
    assert.equal(order.data.order.totalAmount, 498);
    assert.equal(order.data.order.items[0].name, 'Everyday coffee blend');
    assert.equal(order.data.order.customerId, f.owner.user.id);
    assert.equal((await f.request('/api/orders', { method: 'POST', headers:auth(f.owner),body: { ...payload, items: [{ ...payload.items[0], price: 1 }] } })).status, 409);
    assert.equal((await f.request('/api/orders', { method: 'POST', headers:auth(f.owner),body: { ...payload, items: [{ ...payload.items[0], productId: f.outId }] } })).status, 409);
    assert.equal((await f.request('/api/orders', { method: 'POST', headers:auth(f.owner),body: { ...payload, shopId: f.secondShopId } })).status, 409);
    assert.equal((await f.request('/api/orders', { method: 'POST', headers:auth(f.owner),body: { ...payload, items: [{ ...payload.items[0], qty: 1.5 }] } })).status, 400);
    await f.request(`/api/shop/update-delivery/${f.shopId}`, { method: 'PUT', body: { deliveryAvailable: false },headers:auth(f.owner) });
    assert.equal((await f.request('/api/orders', { method: 'POST', headers:auth(f.owner),body: payload })).status, 400);
});

async function stockProduct(stockQuantity,name='Stock test item') {
    await f.request('/api/shop/update-delivery/'+f.shopId,{method:'PUT',headers:auth(f.owner),body:{deliveryAvailable:true}});
    const result=await f.request('/api/products',{method:'POST',headers:auth(f.owner),body:{shopId:f.shopId,name,price:100,stockQuantity}});
    assert.equal(result.status,201,JSON.stringify(result.data));return result.data.product;
}
const buyer=(p,qty=1,requestId=randomUUID())=>({shopId:f.shopId,customerName:'Stock test buyer',customerPhone:'9999999999',customerAddress:'Test address',items:[{productId:p._id,price:p.price,qty}],requestId});
const currentStock=async p=>(await f.request('/api/product/'+p._id)).data;

test('stock editing validates counts, ownership and stale edit revisions',async()=>{
    const p=await stockProduct(5);
    for(const value of [-1,1.5,'5',null,1000000])assert.equal((await f.request('/api/products/'+p._id+'/stock-quantity',{method:'PUT',headers:auth(f.owner),body:{stockQuantity:value,stockRevision:0}})).status,400);
    assert.equal((await f.request('/api/products/'+p._id+'/stock-quantity',{method:'PUT',body:{stockQuantity:6,stockRevision:0}})).status,401);
    assert.equal((await f.request('/api/products/'+p._id+'/stock-quantity',{method:'PUT',headers:auth(f.other),body:{stockQuantity:6,stockRevision:0}})).status,403);
    assert.equal((await f.request('/api/orders',{method:'POST',headers:auth(f.owner),body:buyer(p,2)})).status,201);
    assert.equal((await f.request('/api/products/'+p._id+'/stock-quantity',{method:'PUT',headers:auth(f.owner),body:{stockQuantity:99,stockRevision:0}})).status,409);
    assert.equal((await currentStock(p)).stockQuantity,3);
    const q=await currentStock(p);
    assert.equal((await f.request('/api/products/'+p._id+'/stock-quantity',{method:'PUT',headers:auth(f.owner),body:{stockQuantity:0,stockRevision:q.stockRevision}})).status,200);
    assert.equal((await currentStock(p)).inStock,false);
    const zero=await currentStock(p);
    await f.request('/api/products/'+p._id+'/stock-quantity',{method:'PUT',headers:auth(f.owner),body:{stockQuantity:8,stockRevision:zero.stockRevision}});
    assert.equal((await currentStock(p)).inStock,true);
});

test('multi-item checkout never deducts any line if another line has insufficient quantity',async()=>{
    const a=await stockProduct(4),b=await stockProduct(1);
    const payload=buyer(a,2);payload.items.push({productId:b._id,price:b.price,qty:2});
    assert.equal((await f.request('/api/orders',{method:'POST',headers:auth(f.owner),body:payload})).status,409);
    assert.equal((await currentStock(a)).stockQuantity,4);assert.equal((await currentStock(b)).stockQuantity,1);
});

test('ten simultaneous buyers cannot oversell three available units',async()=>{
    const p=await stockProduct(3);
    const results=await Promise.all(Array.from({length:10},()=>f.request('/api/orders',{method:'POST',headers:auth(f.owner),body:buyer(p)})));
    assert.equal(results.filter(r=>r.status===201).length,3,JSON.stringify(results.map(r=>r.status)));
    assert.equal(results.filter(r=>r.status===409).length,7);
    const latest=await currentStock(p);assert.equal(latest.stockQuantity,0);assert.equal(latest.inStock,false);
});

test('checkout retries deduct once and repeated concurrent cancellation restores once',async()=>{
    const p=await stockProduct(4),payload=buyer(p,2);
    const placed=await Promise.all(Array.from({length:5},()=>f.request('/api/orders',{method:'POST',headers:auth(f.owner),body:payload})));
    assert.ok(placed.every(r=>[200,201].includes(r.status)),JSON.stringify(placed));
    assert.equal(new Set(placed.map(r=>r.data.order._id)).size,1);assert.equal((await currentStock(p)).stockQuantity,2);
    const id=placed[0].data.order._id;
    assert.equal((await f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.other),body:{status:'Cancelled'}})).status,403);
    const cancelled=await Promise.all(Array.from({length:5},()=>f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.owner),body:{status:'Cancelled'}})));
    assert.ok(cancelled.every(r=>[200,409].includes(r.status)),JSON.stringify(cancelled));
    assert.equal((await currentStock(p)).stockQuantity,4);
    assert.equal((await f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.owner),body:{status:'Cancelled'}})).status,200);
    assert.equal((await currentStock(p)).stockQuantity,4);
    assert.equal((await f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.owner),body:{status:'Accepted'}})).status,409);
});

test('delivery consumes the reservation once and completed orders cannot restore stock',async()=>{
    const p=await stockProduct(5),placed=await f.request('/api/orders',{method:'POST',headers:auth(f.owner),body:buyer(p,2)}),id=placed.data.order._id;
    for(const status of ['Accepted','Out for Delivery','Delivered'])assert.equal((await f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.owner),body:{status}})).status,200);
    assert.equal((await currentStock(p)).stockQuantity,3);
    assert.equal((await f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.owner),body:{status:'Cancelled'}})).status,409);
    assert.equal((await currentStock(p)).stockQuantity,3);
});

test('durable receipts recover a missing order projection without deducting stock again',async()=>{
    const p=await stockProduct(5),placed=await f.request('/api/orders',{method:'POST',headers:auth(f.owner),body:buyer(p,2)}),id=placed.data.order._id;
    assert.ok(mongoose.connection.name.startsWith('local-find-theme-test-'));
    await mongoose.connection.collection('orders').deleteOne({_id:new mongoose.Types.ObjectId(id)});
    const recovered=await f.request('/api/orders/'+f.shopId,{headers:auth(f.owner)});
    assert.equal(recovered.status,200);assert.ok(recovered.data.some(o=>o._id===id));assert.equal((await currentStock(p)).stockQuantity,3);
    assert.equal((await f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.owner),body:{status:'Cancelled'}})).status,200);
    assert.equal((await currentStock(p)).stockQuantity,5);
});

test('historical orders and products with unknown quantities are handled without invented stock',async()=>{
    const p=await stockProduct(5),id=new mongoose.Types.ObjectId();
    await mongoose.connection.collection('orders').insertOne({_id:id,shopId:new mongoose.Types.ObjectId(f.shopId),customerName:'Historical',customerPhone:'9999999999',customerAddress:'Test',items:[{productId:p._id,name:p.name,price:100,qty:2}],totalAmount:200,status:'Pending',createdAt:new Date()});
    assert.equal((await f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.owner),body:{status:'Cancelled'}})).status,200);
    assert.equal((await currentStock(p)).stockQuantity,5);
    const oldId=new mongoose.Types.ObjectId();await mongoose.connection.collection('products').insertOne({_id:oldId,shopId:new mongoose.Types.ObjectId(f.shopId),name:'Legacy stock count unknown',category:'Grocery',price:100,inStock:true});
    const legacy=(await f.request('/api/product/'+oldId)).data;
    assert.equal(legacy.stockQuantity,null);assert.equal(legacy.inStock,false);
    assert.equal((await f.request('/api/orders',{method:'POST',headers:auth(f.owner),body:buyer(legacy)})).status,409);
});

test('customers see only their orders and cancelling a pending request restores stock once',async()=>{
    const p=await stockProduct(4),payload={...buyer(p,2),customerId:f.owner.user.id};
    const placed=await f.request('/api/orders',{method:'POST',headers:auth(f.other),body:payload});
    assert.equal(placed.status,201);const id=placed.data.order._id;
    assert.equal(placed.data.order.customerId,f.other.user.id);
    assert.equal((await f.request('/api/my/orders',{headers:auth(f.other)})).data.some(o=>o._id===id),true);
    assert.equal((await f.request('/api/user-orders/'+f.owner.user.id+'?phone=9999999999',{headers:auth(f.owner)})).data.some(o=>o._id===id),false);
    assert.equal((await f.request('/api/my/orders/'+id+'/cancel',{method:'POST',headers:auth(f.owner)})).status,404);
    const cancelled=await Promise.all(Array.from({length:4},()=>f.request('/api/my/orders/'+id+'/cancel',{method:'POST',headers:auth(f.other)})));
    assert.ok(cancelled.every(r=>[200,409].includes(r.status)));
    assert.equal((await currentStock(p)).stockQuantity,4);
    const history=(await f.request('/api/my/orders',{headers:auth(f.other)})).data.find(o=>o._id===id);
    assert.deepEqual(history.statusHistory.map(h=>h.status),['Pending','Cancelled']);
});

test('a stale order projection cannot let a customer cancel an accepted receipt',async()=>{
    const p=await stockProduct(5),placed=await f.request('/api/orders',{method:'POST',headers:auth(f.other),body:buyer(p,2)}),id=placed.data.order._id;
    assert.equal((await f.request('/api/orders/'+id+'/status',{method:'PUT',headers:auth(f.owner),body:{status:'Accepted'}})).status,200);
    await mongoose.connection.collection('orders').updateOne({_id:new mongoose.Types.ObjectId(id)},{$set:{status:'Pending'}});
    assert.equal((await f.request('/api/my/orders/'+id+'/cancel',{method:'POST',headers:auth(f.other)})).status,409);
    assert.equal((await currentStock(p)).stockQuantity,3);
    const recovered=(await f.request('/api/my/orders',{headers:auth(f.other)})).data.find(o=>o._id===id);
    assert.equal(recovered.status,'Accepted');
    assert.deepEqual(recovered.statusHistory.map(h=>h.status),['Pending','Accepted']);
});

test('every admin area and old content mutations require a verified admin account',async()=>{
    for(const path of ['overview','shops','users','orders','tickets','settings','activity','categories','themes','catalogue','headlines']){
        assert.equal((await f.request('/api/admin/'+path)).status,401,path);
        assert.equal((await f.request('/api/admin/'+path,{headers:auth(f.owner)})).status,403,path);
        const result=await f.request('/api/admin/'+path,{headers:auth(f.admin)});assert.equal(result.status,200,JSON.stringify(result));
    }
    for(const path of ['/api/categories','/api/hero-texts'])assert.equal((await f.request(path,{method:'POST',body:{name:'Forbidden',text:'Forbidden'}})).status,401);
    const users=(await f.request('/api/admin/users',{headers:auth(f.admin)})).data;
    assert.ok(!JSON.stringify(users).includes('password'));assert.ok(!JSON.stringify(users).includes('resetOtp'));
});

test('shop moderation hides discovery and rejects orders without destroying catalogue or existing orders',async()=>{
    const suspend=await f.request('/api/admin/shops/'+f.shopId+'/status',{method:'PUT',headers:auth(f.admin),body:{status:'Suspended',reason:'Isolated moderation check'}});assert.equal(suspend.status,200);
    assert.equal((await f.request('/api/website/public/preview-pantry')).status,403);
    assert.equal((await f.request('/api/public/shop/preview-pantry')).status,403);
    assert.equal((await f.request('/api/shops')).data.some(s=>s._id===f.shopId),false);
    assert.equal((await f.request('/api/products')).data.some(p=>p.shopId?._id===f.shopId),false);
    assert.equal((await f.request('/api/products/'+f.shopId,{headers:auth(f.owner)})).status,200);
    assert.equal((await f.request('/api/website/shops/'+f.shopId,{headers:auth(f.owner)})).status,200);
    assert.equal((await f.request('/api/orders',{method:'POST',headers:auth(f.other),body:{shopId:f.shopId,customerName:'Test',customerPhone:'9999999999',customerAddress:'Test',items:[]}})).status,400);
    await f.request('/api/admin/shops/'+f.shopId+'/status',{method:'PUT',headers:auth(f.admin),body:{status:'Active',reason:'Moderation check complete'}});
    assert.equal((await f.request('/api/website/public/preview-pantry')).status,200);
});

test('blocked accounts lose old sessions and sign-in; admin accounts remain protected',async()=>{
    assert.equal((await f.request('/api/admin/users/'+f.admin.user.id+'/access',{method:'PUT',headers:auth(f.admin),body:{blocked:true,reason:'Must reject'}})).status,409);
    assert.equal((await f.request('/api/admin/users/'+f.other.user.id+'/access',{method:'PUT',headers:auth(f.admin),body:{blocked:true,reason:'Isolated access check'}})).status,200);
    assert.equal((await f.request('/api/session',{headers:auth(f.other)})).status,403);
    assert.equal((await f.request('/api/website/shops/'+f.secondShopId,{headers:auth(f.other)})).status,403);
    assert.equal((await f.request('/api/website/public/preview-second')).status,403);
    assert.equal((await f.request('/login',{method:'POST',body:{email:'other@example.test',password:f.password}})).status,403);
    await f.request('/api/admin/users/'+f.other.user.id+'/access',{method:'PUT',headers:auth(f.admin),body:{blocked:false,reason:'Check complete'}});
    assert.equal((await f.request('/api/session',{headers:auth(f.other)})).status,200);
});

test('category configuration controls theme selection and preserves names used by shops',async()=>{
    const result=await f.request('/api/admin/categories',{method:'POST',headers:auth(f.admin),body:{name:'Specialist Gadgets',icon:'◈',family:'electronics',description:'Test configuration',productFields:['Warranty','Compatibility'],departments:['Chargers'],themeKeys:['circuit'],isActive:true}});
    assert.equal(result.status,201,JSON.stringify(result));const category=result.data;
    assert.deepEqual((await f.request('/api/website/themes?category=Specialist%20Gadgets')).data.map(t=>t.key),['circuit']);
    assert.equal((await f.request('/api/admin/categories',{method:'POST',headers:auth(f.admin),body:{...category,name:'specialist gadgets',_id:undefined}})).status,409);
    const config=(await f.request('/api/categories')).data.find(c=>c._id===category._id);assert.deepEqual(config.productFields,['Warranty','Compatibility']);
    const grocery=(await f.request('/api/admin/categories',{headers:auth(f.admin)})).data.find(c=>c.name==='Grocery');
    assert.equal((await f.request('/api/admin/categories/'+grocery._id,{method:'PUT',headers:auth(f.admin),body:{name:'Renamed occupied category'}})).status,409);
    assert.equal((await f.request('/api/admin/categories/'+category._id,{method:'DELETE',headers:auth(f.admin)})).status,200);
    assert.equal((await f.request('/api/categories')).data.some(c=>c._id===category._id),false);
});

test('theme drafts stay private, publish versions, count usage, and never overwrite shop snapshots',async()=>{
    const created=await f.request('/api/website/admin/themes/drafts',{method:'POST',headers:auth(f.admin),body:{name:'Private Studio Draft',description:'Version test',categories:['Grocery'],design:baseDesign,defaultContent:{headline:'Default welcome'},isActive:true}});
    assert.equal(created.status,201,JSON.stringify(created));const key=created.data.key;
    assert.equal((await f.request('/api/website/themes')).data.some(t=>t.key===key),false);
    const published=await f.request('/api/website/admin/themes/'+key+'/publish',{method:'POST',headers:auth(f.admin)});assert.equal(published.status,200,JSON.stringify(published));assert.equal(published.data.version,1);
    const save=await f.request('/api/website/shops/'+f.shopId+'/draft',{method:'PUT',headers:auth(f.owner),body:{themeKey:key,themeVersion:1,design:baseDesign,content:{headline:'Owner original'}}});assert.equal(save.status,200);
    await f.request('/api/website/shops/'+f.shopId+'/publish',{method:'POST',headers:auth(f.owner)});
    await f.request('/api/website/admin/themes/'+key+'/draft',{method:'PUT',headers:auth(f.admin),body:{...published.data,name:'Private Unpublished Revision',design:{...baseDesign,primary:'#123456'}}});
    assert.ok(!JSON.stringify((await f.request('/api/website/themes')).data).includes('Private Unpublished Revision'));
    const next=await f.request('/api/website/admin/themes/'+key+'/publish',{method:'POST',headers:auth(f.admin)});assert.equal(next.data.version,2);
    const shop=(await f.request('/api/website/public/preview-pantry')).data;assert.equal(shop.website.design.primary,baseDesign.primary);assert.equal(shop.website.themeVersion,1);assert.equal(shop.website.content.headline,'Owner original');
    const adminThemes=(await f.request('/api/admin/themes',{headers:auth(f.admin)})).data;assert.equal(adminThemes.find(t=>t.key===key).usageCount,1);
    for(const isActive of [false,true]){const toggled=await f.request('/api/website/admin/themes/fresh-market/availability',{method:'PUT',headers:auth(f.admin),body:{isActive}});assert.equal(toggled.status,200,JSON.stringify(toggled));}
});

test('homepage draft is private until publication and settings reject unreviewed changes',async()=>{
    const headers=auth(f.admin),before=(await f.request('/api/platform')).data;
    const draft={brandName:'Preview Local Market',tagline:'A temporary draft',announcement:'Test published announcement',supportEmail:'support@example.test',supportPhone:'9999999999',logo:'',featuredShopIds:[f.shopId],featuredCategoryIds:[]};
    assert.equal((await f.request('/api/admin/content/draft',{method:'PUT',headers,body:draft})).status,200);
    assert.deepEqual((await f.request('/api/platform')).data,before);
    assert.equal((await f.request('/api/admin/content/publish',{method:'POST',headers})).status,200);
    assert.equal((await f.request('/api/platform')).data.brandName,draft.brandName);
    const current=(await f.request('/api/admin/settings',{headers})).data.requireShopApproval;
    assert.equal((await f.request('/api/admin/settings',{method:'PUT',headers,body:{requireShopApproval:!current}})).status,400);
    assert.equal((await f.request('/api/admin/settings',{headers})).data.requireShopApproval,current);
    assert.equal((await f.request('/api/admin/content/draft',{method:'PUT',headers,body:{...draft,logo:'javascript:alert(1)'}})).status,400);
});

test('support requests verify ownership; admin interventions record reasons and restore inventory',async()=>{
    const p=await stockProduct(5),placed=await f.request('/api/orders',{method:'POST',headers:auth(f.other),body:buyer(p,2)}),orderId=placed.data.order._id;
    assert.equal((await f.request('/api/support',{method:'POST',headers:auth(f.owner),body:{subject:'Wrong owner',message:'Must reject',orderId}})).status,404);
    const ticket=await f.request('/api/support',{method:'POST',headers:auth(f.other),body:{subject:'Please investigate',message:'Isolated support test',orderId}});assert.equal(ticket.status,201);
    assert.equal((await f.request('/api/admin/tickets/'+ticket.data.id,{method:'PUT',headers:auth(f.admin),body:{status:'Resolved',response:'',internalNote:'Private admin note'}})).status,400);
    assert.equal((await f.request('/api/admin/tickets/'+ticket.data.id,{method:'PUT',headers:auth(f.admin),body:{status:'Resolved',response:'Your request was reviewed.',internalNote:'Private admin note'}})).status,200);
    assert.ok(!JSON.stringify((await f.request('/api/support',{headers:auth(f.other)})).data).includes('Private admin note'));
    assert.equal((await f.request('/api/support',{headers:auth(f.owner)})).data.some(t=>t._id===ticket.data.id),false);
    assert.equal((await f.request('/api/admin/orders/'+orderId+'/status',{method:'PUT',headers:auth(f.admin),body:{status:'Cancelled'}})).status,400);
    assert.equal((await currentStock(p)).stockQuantity,3);
    assert.equal((await f.request('/api/admin/orders/'+orderId+'/status',{method:'PUT',headers:auth(f.admin),body:{status:'Cancelled',reason:'Customer support request reviewed'}})).status,200);
    assert.equal((await currentStock(p)).stockQuantity,5);
    const events=(await f.request('/api/admin/activity?type=order',{headers:auth(f.admin)})).data.items;assert.ok(events.some(e=>e.entityId===orderId&&e.reason==='Customer support request reviewed'));
});

test('new shop registrations use the authenticated owner and approval policy',async()=>{
    const registered=await f.request('/register',{method:'POST',body:{name:'New local owner',email:'new-owner@example.test',password:f.password}});assert.equal(registered.status,201);
    const source=(await f.request('/api/website/public/preview-pantry')).data.shop;
    const body={...source,ownerId:f.admin.user.id,subdomain:'pending-new-store',shopName:'New pending store',latitude:23.02,longitude:72.57,whatsapp:'9999999999'};
    const created=await f.request('/create-shop',{method:'POST',headers:auth(registered.data),body});assert.equal(created.status,201,JSON.stringify(created));assert.equal(created.data.shop.status,'Pending');assert.equal(created.data.shop.ownerId,registered.data.user.id);
    assert.equal((await f.request('/api/website/public/pending-new-store')).status,403);
    await f.request('/api/admin/shops/'+created.data.shop._id+'/status',{method:'PUT',headers:auth(f.admin),body:{status:'Active',reason:'Reviewed isolated registration'}});
    assert.equal((await f.request('/api/website/public/pending-new-store')).status,200);
});

test('legacy categories keep their business family and unversioned themes can be revised',async()=>{
    const headers=auth(f.admin),categories=(await f.request('/api/admin/categories',{headers})).data;
    const electronic=categories.find(c=>c.name==='Electronics');
    const hidden=await f.request('/api/admin/categories/'+electronic._id,{method:'PUT',headers,body:{isActive:false}});assert.equal(hidden.status,200);assert.equal(hidden.data.family,'electronics');
    await f.request('/api/admin/categories/'+electronic._id,{method:'PUT',headers,body:{isActive:true}});
    const themes=(await f.request('/api/website/themes?category=Electronics')).data;assert.ok(themes.some(t=>t.key==='circuit'));assert.ok(!themes.some(t=>t.key==='fresh-market'));
    const created=(await f.request('/api/website/admin/themes',{method:'POST',headers,body:{name:'Legacy theme revision',categories:['All'],design:baseDesign,isActive:true}})).data;
    await mongoose.connection.collection('websitethemes').updateOne({key:created.key},{$unset:{version:''}});
    assert.equal((await f.request('/api/website/admin/themes/'+created.key+'/draft',{method:'PUT',headers,body:{...created,name:'Legacy theme revised'}})).status,200);
    const published=await f.request('/api/website/admin/themes/'+created.key+'/publish',{method:'POST',headers});assert.equal(published.status,200,JSON.stringify(published));assert.equal(published.data.version,2);
});
