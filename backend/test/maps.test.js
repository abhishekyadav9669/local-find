const {test}=require('node:test'),assert=require('node:assert/strict'),express=require('express');
const {point,decodePolyline,normalizeRoute}=require('../maps/geometry');
const {startShoppingFixture}=require('./fixture');
test('coordinates reject blank/partial/out-of-range pins and polylines retain longitude-latitude order',()=>{
 assert.equal(point('',72),null);assert.equal(point(null,72),null);assert.equal(point(91,72),null);assert.equal(point(23,181),null);assert.deepEqual(point('0','0'),{lat:0,lng:0});
 assert.deepEqual(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@'),[[-120.2,38.5],[-120.95,40.7],[-126.453,43.252]]);
 assert.throws(()=>decodePolyline('abc'));
 assert.throws(()=>normalizeRoute({routes:[]}));
});
test('road route requires login, uses the saved shop pin and returns provider distances rather than a straight line',async()=>{
 const app=express();app.use(express.json());let upstream;
 const Shop={findById:()=>({select:()=>({lean:async()=>({location:{coordinates:[72.48785,22.99385]},status:'Approved'})})})};
 const auth=(req,res,next)=>req.get('authorization')==='Bearer test'?next():res.status(401).json({message:'Sign in'});
 const http={post:async(url,body,config)=>{upstream=config.params;return{data:{routes:[{overview_polyline:'_p~iF~ps|U_ulLnnqC_mqNvxq`@',legs:[{distance:598,duration:105,steps:[{instructions:'Head northeast',distance:330}]}]}]}};}};
 app.use('/api/map',require('../routes/mapRoutes')({Shop,auth,http,apiKey:'fixture'}));
 const server=app.listen(0);await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port+'/api/map';
 try{
  const send=(body,logged=true)=>fetch(url+'/directions',{method:'POST',headers:{'Content-Type':'application/json',...(logged?{Authorization:'Bearer test'}:{})},body:JSON.stringify(body)});
  const payload={shopId:'000000000000000000000001',origin:{lat:22.98995,lng:72.48672},destination:{lat:0,lng:0}};
  assert.equal((await send(payload,false)).status,401);
  assert.equal((await send({...payload,origin:{lat:'',lng:72}})).status,400);
  const r=await send(payload),data=await r.json();assert.equal(r.status,200);assert.equal(data.distanceMeters,598);assert.equal(data.durationSeconds,105);assert.equal(data.geometry.type,'LineString');assert.equal(upstream.destination,'22.99385,72.48785');assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal((await fetch(url+'/resource?path='+encodeURIComponent('/tiles/vector/v1/../../private'))).status,400);
 }finally{await new Promise(r=>server.close(r));}
});
test('only the owner can save a shop pin; public product details expose the updated GeoJSON point',async()=>{
 const f=await startShoppingFixture();
 try{
  const headers={Authorization:'Bearer '+f.owner.token},other={Authorization:'Bearer '+f.other.token},pin={latitude:22.99231,longitude:72.49042};
  assert.equal((await f.request('/api/shop/update/'+f.shopId,{method:'PUT',headers:other,body:pin})).status,403);
  assert.equal((await f.request('/api/shop/update/'+f.shopId,{method:'PUT',headers,body:{latitude:'',longitude:72}})).status,400);
  assert.equal((await f.request('/api/shop/update/'+f.shopId,{method:'PUT',headers,body:pin})).status,200);
  const p=(await f.request('/api/product/'+f.productId)).data;assert.deepEqual(p.shopId.location.coordinates,[pin.longitude,pin.latitude]);
 }finally{await f.stop();}
});
test('map style resources preserve sprite suffixes and tile placeholders without exposing the provider key',async()=>{
 const app=express(),http={get:async()=>({data:{version:8,sprite:'https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/sprite?api_key=secret',glyphs:'https://api.olamaps.io/tiles/vector/v1/fonts/{fontstack}/{range}.pbf',sources:{streets:{url:'https://api.olamaps.io/tiles/vector/v1/data/street.json'}}}})};
 app.use('/api/map',require('../routes/mapRoutes')({apiKey:'secret',Shop:{},auth:(r,s,n)=>n(),http}));
 const server=app.listen(0);await new Promise(r=>server.once('listening',r));
 try{const data=await(await fetch('http://127.0.0.1:'+server.address().port+'/api/map/style')).json();assert(data.sprite.endsWith('/api/map/tiles/styles/default-light-standard/sprite'));assert(data.glyphs.includes('{fontstack}/{range}'));assert(!JSON.stringify(data).includes('secret'));}finally{await new Promise(r=>server.close(r));}
});
