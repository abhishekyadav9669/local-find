const {test}=require('node:test');
const assert=require('node:assert/strict');
const {startLocalAppFixture}=require('./localAppFixture');

test('delivery OFF blocks fresh and stale checkouts without reserving stock; ON permits ordering',async()=>{
  const f=await startLocalAppFixture();
  try{
    const headers={Authorization:`Bearer ${f.owner.token}`};
    const buyerHeaders={Authorization:`Bearer ${f.other.token}`};
    const initial=await f.request('/api/product/'+f.productId);
    const payload={shopId:f.shopId,customerName:'Delivery test customer',customerPhone:'9000000000',customerAddress:'Local test address',items:[{productId:f.productId,price:initial.data.price,qty:1}]};
    assert.equal((await f.request('/api/shop/update-delivery/'+f.shopId,{method:'PUT',headers:buyerHeaders,body:{deliveryAvailable:false}})).status,403);
    assert.equal((await f.request('/api/shop/update-delivery/'+f.shopId,{method:'PUT',headers,body:{deliveryAvailable:false}})).status,200);
    const disabled=await f.request('/api/product/'+f.productId);
    assert.equal(disabled.data.shopId.deliveryAvailable,false);
    const rejected=await f.request('/api/orders',{method:'POST',headers:buyerHeaders,body:payload});
    assert.equal(rejected.status,400);assert.match(rejected.data.message,/not accepting delivery/i);
    assert.equal((await f.request('/api/product/'+f.productId)).data.stockQuantity,initial.data.stockQuantity);
    assert.equal((await f.request('/api/orders/'+f.shopId,{headers})).data.length,0);
    assert.equal((await f.request('/api/shop/update-delivery/'+f.shopId,{method:'PUT',headers,body:{deliveryAvailable:true}})).status,200);
    const accepted=await f.request('/api/orders',{method:'POST',headers:buyerHeaders,body:payload});
    assert.equal(accepted.status,201);
    assert.equal((await f.request('/api/product/'+f.productId)).data.stockQuantity,initial.data.stockQuantity-1);
    await f.request('/api/shop/update-delivery/'+f.shopId,{method:'PUT',headers,body:{deliveryAvailable:false}});
    assert.equal((await f.request('/api/orders',{method:'POST',headers:buyerHeaders,body:payload})).status,400);
    assert.equal((await f.request('/api/product/'+f.productId)).data.stockQuantity,initial.data.stockQuantity-1);
  }finally{await f.stop();}
});
