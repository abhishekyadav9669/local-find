const test=require('node:test');const assert=require('node:assert/strict');const {startLocalAppFixture}=require('./localAppFixture');const {baseDesign,normalizeContent}=require('../website/themeConfig');
test('campaign content is validated, saved privately, then published with the shop snapshot',async()=>{
 const f=await startLocalAppFixture();try{
  const content={brandName:'The independent store',headline:'Our real headline',promotionLabel:'THE STORE EDIT',promotionTitle:'A collection worth exploring',promotionText:'Learn about our products before you visit.',banner:'/themes/premium-v2/grocery.webp',promotionBanner:'/themes/premium-v2/books.webp',showPromotions:false};
  const body={themeKey:'fresh-market',design:baseDesign,content};const headers={Authorization:'Bearer '+f.owner.token};
  assert.equal((await f.request('/api/website/shops/'+f.shopId+'/draft',{method:'PUT',headers,body})).status,200);
  const privateView=(await f.request('/api/website/public/preview-pantry')).data;
  assert.notEqual(privateView.website.content.promotionTitle,content.promotionTitle);
  assert.equal((await f.request('/api/website/shops/'+f.shopId+'/publish',{method:'POST',headers})).status,200);
  const published=(await f.request('/api/website/public/preview-pantry')).data.website.content;
  for(const [key,value]of Object.entries(content))assert.deepEqual(published[key],value,key);
  for(const bad of ['javascript:alert(1)','/themes/../secrets.webp','data:text/html;base64,AAAA'])assert.throws(()=>normalizeContent({promotionBanner:bad}));
  assert.throws(()=>normalizeContent({promotionLabel:'x'.repeat(61)}));
  assert.equal(normalizeContent({}).showPromotions,true);
 }finally{await f.stop();}
});

