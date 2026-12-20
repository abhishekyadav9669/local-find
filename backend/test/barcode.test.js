const {test} = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const {startShoppingFixture} = require('./fixture');
const {normalizeBarcode} = require('../shopping/barcode');

const code = '5901234123457';
const differentPack = '4006381333931';

test('GTIN validation preserves zeros, normalizes UPC and rejects mistyped digits', () => {
  assert.equal(normalizeBarcode('036000291452'), '00036000291452');
  assert.equal(normalizeBarcode('0036000291452'), '00036000291452');
  assert.equal(normalizeBarcode('96385074'), '00000096385074');
  assert.throws(() => normalizeBarcode('5901234123458'), {status: 400});
  assert.throws(() => normalizeBarcode(5901234123457), {status: 400});
});

test('barcode lookup compares the same pack with authorized, live inventory at nearby shops', async () => {
  const f = await startShoppingFixture();
  const point = {lat: 23.0225, lng: 72.5714};
  const {db} = mongoose.connection;
  const oid = id => new mongoose.Types.ObjectId(id);
  const auth = token => ({Authorization: 'Bearer ' + token});
  const write = (route, method, body, token = f.owner.token) => f.request(route, {method, body, headers: auth(token)});
  const item = {name: 'Demo Salt', unit: '1 kg', stockQuantity: 8, barcode: code, price: 25};
  const variants = [
    {id:'one-kg', selections:[{name:'Pack',value:'1 kg'}], unit:'1 kg', price:20, stockQuantity:7, barcode:code},
    {id:'half-kg', selections:[{name:'Pack',value:'500 g'}], unit:'500 g', price:16, stockQuantity:9, barcode:differentPack},
  ];
  const query = (extra = {}) => write('/api/shopping/barcode', 'POST', {
    barcode: code, location: point, radiusKm: 3, ...extra,
  });
  try {
    await db.collection('shops').updateOne({_id:oid(f.secondShopId)}, {$set:{location:{type:'Point',coordinates:[72.584,23.0225]}}});
    const first = await write('/api/products', 'POST', {...item, shopId:f.shopId});
    const second = await write('/api/products', 'POST', {
      ...item, shopId:f.secondShopId, barcode:'', options:[{name:'Pack',values:['1 kg','500 g']}], variants,
    }, f.other.token);
    assert.equal(first.status,201,JSON.stringify(first.data));
    assert.equal(second.status,201,JSON.stringify(second.data));
    assert.equal(first.data.product.barcode,'0'+code);
    assert.equal(second.data.product.variants[0].barcode,'0'+code);
    assert.equal((await query()).data.offers[0].shop.id, f.shopId);
    const price = (await query({sort:'price'})).data;
    assert.equal(price.status,'matched');
    assert.deepEqual(price.offers.map(o=>[o.variantId,o.price,o.stockQuantity]), [['one-kg',20,7],['',25,8]]);
    assert.equal((await query({barcode:differentPack})).data.offers[0].variantId,'half-kg');
    assert.equal((await query({radiusKm:0.5})).data.offers.length,1);
    assert.equal((await query({barcode:'5901234123458'})).status,400);
    assert.equal((await f.request('/api/shopping/barcode',{method:'POST'})).status,401);

    const changed = await write('/api/products/'+second.data.product._id+'/variants/one-kg/stock','PUT',
      {stockQuantity:0,stockRevision:second.data.product.stockRevision},f.other.token);
    assert.equal(changed.status,200);
    assert.equal((await query({location:{lat:23.0225,lng:72.584},radiusKm:.5})).data.status,'out_of_stock');
    const edited = await write('/api/products/'+second.data.product._id, 'PUT', {
      variants: variants.map((variant,index) => ({...variant, barcode:index===0?'':variant.barcode})),
      stockRevision: changed.data.product.stockRevision,
    }, f.other.token);
    assert.equal(edited.status,200,JSON.stringify(edited.data));
    assert.equal((await query({location:{lat:23.0225,lng:72.584},radiusKm:.5})).data.status,'no_match');
    await db.collection('shops').updateOne({_id:oid(f.shopId)},{$set:{status:'Suspended'}});
    assert.deepEqual((await query()).data,{status:'no_match',offers:[]});
  } finally {await f.stop();}
});
