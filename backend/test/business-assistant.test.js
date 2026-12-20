const {test} = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const {startShoppingFixture} = require('./fixture');
const {evening, acceptsDelivery} = require('../commerce/deliveryWindow');

test('evening pause expires without enabling a manually disabled shop', () => {
  const pause = evening('2026-12-03'), shop = {deliveryAvailable:true,deliveryPause:pause};
  assert.equal(acceptsDelivery(shop, +pause.start-1), true);
  assert.equal(acceptsDelivery(shop, +pause.start), false);
  assert.equal(acceptsDelivery(shop, +pause.end), true);
  assert.equal(acceptsDelivery({...shop,deliveryAvailable:false}, +pause.end), false);
});
test('owner assistant uses private shop totals, confirmed updates and deduplicated local demand', async () => {
  const f = await startShoppingFixture();
  const post = (path, token, body, method='POST') => f.request('/api/'+path, {method,headers:{Authorization:'Bearer '+token},body});
  const ask = (message,token=f.owner.token) => post('business/message',token,{message,shopId:f.secondShopId});
  try {
    const db=mongoose.connection, users=db.collection('users');
    const tokens=[];
    for(let i=0;i<4;i++){
      const {insertedId} = await users.insertOne({name:'Test shopper '+i, role:'user'});
      tokens.push(jwt.sign({id:insertedId},'isolated-test-session-secret-only'));
    }
    assert.equal((await ask('pending',tokens[0])).status,403);
    assert.equal((await post('business/pause-evening',tokens[0],{})).status,403);
    for(const [shopId,status,totalAmount] of [[f.shopId,'Pending',21],[f.shopId,'Delivered',35],[f.secondShopId,'Delivered',700]]){
      await db.collection('orders').insertOne({shopId:new mongoose.Types.ObjectId(shopId),createdAt:new Date(),status,totalAmount});
    }
    assert.equal((await ask('आज के कितने ऑर्डर पेंडिंग हैं?')).data.rows[0].value,'1');
    assert.match((await ask('आज की कुल सेल कितनी हुई?')).data.rows[1].value,/35\.00/);
    const stock=(await ask('update coffee stock to 4')).data;
    assert.equal(stock.suggested,4);
    const update = {stockQuantity:4,stockRevision:stock.choices[0].revision};
    const path='products/'+stock.choices[0].id+'/stock-quantity';
    assert.equal((await post(path,f.other.token,update,'PUT')).status,403);
    assert.equal((await post(path,f.owner.token,update,'PUT')).status,200);
    assert.equal((await post(path,f.owner.token,update,'PUT')).status,409);
    assert.ok((await ask('कौन सा सामान खत्म होने वाला है?')).data.rows.some(row=>row.value==='4 left'));
    const preview=(await ask('आज शाम के लिए डिलीवरी बंद कर दो')).data;
    assert.ok(preview.day);
    assert.equal((await post('business/pause-evening',f.owner.token,{day:preview.day})).status,200);
    assert.match((await ask('pause delivery this evening')).data.text,/already scheduled/);
    const search=(token,lng=72.5714,name='Protein Oats')=>post('shopping/nearby',token,{items:[{name}],radiusKm:3,location:{lat:23.0225,lng}});
    for(const token of [tokens[0],tokens[0],tokens[1]]){const result = await search(token); assert.equal(result.status,200,JSON.stringify(result.data));}
    await search(tokens[3],73);
    assert.deepEqual((await ask('local demand')).data.rows,[]);
    await search(tokens[2]);
    const alert=await ask('local demand');
    assert.deepEqual(alert.data.rows,[{label:'protein oats',value:'3 shoppers'}]);
    for(const token of tokens)await search(token,72.5714,'coffee');
    assert.equal((await ask('local demand')).data.rows.length,1);
  } finally {await f.stop();}
});
