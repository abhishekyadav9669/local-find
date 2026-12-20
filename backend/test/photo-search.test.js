const {test} = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const mongoose = require('mongoose');
const {identifyPhoto, nearbyPhoto} = require('../shopping/photoSearch');
const {startShoppingFixture} = require('./fixture');

const item = {name:'Black running shoe',type:'running shoe',brand:'',model:'',pack:'',aliases:['sneakers'],features:['black']};
const env = {GEMINI_API_KEY:'fixture'};
const geminiReply = value => Response.json({candidates:[{content:{parts:[{text:JSON.stringify(value)}]}}]});
async function sample(background = '#111') {
  return 'data:image/png;base64,'+(await sharp({create:{width:160,height:160,channels:3,background}}).png().toBuffer()).toString('base64');
}

test('photo identification sends actual image bytes and handles unrecognizable photos', async () => {
  const image = await sample();
  const identified = await identifyPhoto({image},{env,fetchImpl:async(url,request)=>{
    assert.match(url,/generateContent$/);
    const body = JSON.parse(request.body);
    assert.equal(request.headers['x-goog-api-key'],'fixture');
    assert.deepEqual(Object.keys(body.contents[0].parts[0]),['inlineData']);
    const part = body.contents[0].parts[0].inlineData;
    assert.equal(part.mimeType,'image/jpeg');
    assert.equal((await sharp(Buffer.from(part.data,'base64')).metadata()).format,'jpeg');
    return geminiReply(item);
  }});
  assert.deepEqual(identified,{item});
  assert.deepEqual(await identifyPhoto({image},{env,fetchImpl:async()=>geminiReply({})}),{item:null});
  await assert.rejects(identifyPhoto({image:'https://example.invalid/photo.jpg'},{env}),{status:400});
  await assert.rejects(identifyPhoto({image},{env:{}}),{status:503});
});

test('nearby photo results use live stock and the shop radius, independently of Gemini', async () => {
  const f = await startShoppingFixture();
  const image = await sample();
  const auth = {Authorization:'Bearer '+f.owner.token};
  const db = mongoose.connection.db;
  const shopId = new mongoose.Types.ObjectId(f.shopId);
  const away = new mongoose.Types.ObjectId(f.secondShopId);
  const body = {item, location:{lat:23.0225,lng:72.5714},radiusKm:1};
  try {
    await db.collection('shops').updateOne({_id:away},{$set:{'location.coordinates':[72.63,23.0225]}});
    const shoe = {shopId,name:'Black running shoes',price:520,stockQuantity:4,inStock:true,imageUrl:image};
    await db.collection('products').insertMany([shoe,{...shoe,name:'Red sneakers',price:480},
      {...shoe,shopId:away,name:'Far away running shoes'},{...shoe,name:'Blue running shoes',stockQuantity:0},
      {...shoe,name:'Black office chair'}]);
    const api = await f.request('/api/shopping/photo/nearby',{method:'POST',body,headers:auth});
    assert.equal(api.status,200,JSON.stringify(api.data));
    assert.deepEqual(api.data.offers.map(offer=>[offer.name,offer.match,offer.stockQuantity]),
      [['Black running shoes','related',4],['Red sneakers','related',4]]);
    assert.equal((await f.request('/api/shopping/photo/identify',{method:'POST',body:{image}})).status,401);
    assert.equal((await f.request('/api/shopping/photo/identify',{method:'POST',body:{image:'bad'},headers:auth})).status,400);

    let compared = false;
    const red = {...shoe,name:'Red sneakers',imageUrl:await sample('#c43')};
    const ranked = await nearbyPhoto({...body,image},{
      Shop:{init:async()=>{},aggregate:async()=>[{_id:shopId,shopName:'Pantry',subdomain:'pantry',distanceMeters:10}]},
      Product:{find:()=>({select(){return this;},limit(){return this;},lean:async()=>[shoe,red]})},
      User:{find:()=>({distinct:async()=>[]})},
      inventory:{withStock:async products=>products.map((p,index)=>({...p,_id:String(index),variants:[]}))},
    },{env,fetchImpl:async(_url,request)=>{
      compared=true;
      const parts=JSON.parse(request.body).contents[0].parts;
      assert.equal(parts.filter(part=>part.inlineData).length,3);
      return geminiReply({ratings:[{id:0,similarity:3},{id:1,similarity:0},{id:99,similarity:3}]});
    }});
    assert.equal(compared,true);
    assert.deepEqual(ranked.offers.map(offer=>[offer.name,offer.match]),[['Black running shoes','visual']]);
  } finally {await f.stop();}
});
