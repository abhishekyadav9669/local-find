const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sharp=require('sharp');
const {startLocalAppFixture}=require('./localAppFixture');
let fixture,photo;
before(async()=>{fixture=await startLocalAppFixture();photo='data:image/jpeg;base64,'+fs.readFileSync(path.join(__dirname,'../../frontend/public/themes/footwear.jpg')).toString('base64');});
after(async()=>{await fixture?.stop();});
const auth=person=>({Authorization:'Bearer '+fixture[person].token});
const request=(route,person='owner',options={})=>fixture.request('/api/photo-studio'+route,{...options,headers:{...auth(person),...options.headers}});
async function completed(id){
  for(let i=0;i<100;i++){
    const result=await request('/jobs/'+id);assert.equal(result.status,200);
    if(result.data.status!=='processing')return result.data;
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  throw new Error('Photo job did not finish.');
}
test('photo studio protects shop access and admin controls',async()=>{
  assert.equal((await fixture.request('/api/photo-studio/options/'+fixture.shopId)).status,401);
  assert.equal((await request('/options/'+fixture.shopId,'other')).status,403);
  assert.equal((await request('/settings')).status,403);
  assert.equal((await request('/settings','admin')).data.ready,true);
  assert.equal((await request('/settings','admin',{method:'PUT',body:{enabled:true,dailyLimit:0,styles:['white']}})).status,400);
  assert.equal((await request('/settings','admin',{method:'PUT',body:{enabled:true,dailyLimit:2,styles:['white','studio','custom']}})).status,200);
});
test('real background removal, chosen image persistence and private original restoration',async()=>{
  const posted=await request('/jobs','owner',{method:'POST',body:{shopId:fixture.shopId,imageUrl:photo,style:'white'}});assert.equal(posted.status,202);
  assert.equal((await request('/jobs/'+posted.data.id,'other')).status,404);
  const result=await completed(posted.data.id);assert.equal(result.status,'done');assert.equal(result.width,1200);
  const output=Buffer.from(result.imageUrl.split(',')[1],'base64'),meta=await sharp(output).metadata();assert.equal(meta.width,1200);assert.equal(meta.height,1200);assert.equal(meta.exif,undefined);
  const corner=await sharp(output).extract({left:0,top:0,width:1,height:1}).raw().toBuffer();assert.ok([...corner].every(v=>v>250),'white background is really rendered');
  assert.notEqual(result.imageUrl,photo);
  const saved=await fixture.request('/api/products',{method:'POST',headers:auth('owner'),body:{shopId:fixture.shopId,name:'Photo test shoe',price:249,stockQuantity:4,imageUrl:result.imageUrl,photoOriginalUrl:photo,photoStyle:'white'}});
  assert.equal(saved.status,201);const id=saved.data.product._id;assert.equal(saved.data.product.photoOriginalUrl,undefined);
  assert.equal((await request('/original/'+id,'other')).status,403);
  assert.equal((await request('/original/'+id)).data.imageUrl,photo);
  const publicProduct=await fixture.request('/api/product/'+id);assert.equal(publicProduct.data.imageUrl,result.imageUrl);assert.equal(publicProduct.data.photoOriginalUrl,undefined);
  const revision=saved.data.product.stockRevision;
  const restored=await fixture.request('/api/products/'+id,{method:'PUT',headers:auth('owner'),body:{imageUrl:photo,photoStyle:'original',stockQuantity:4,stockRevision:revision}});assert.equal(restored.status,200);
  assert.equal((await request('/original/'+id)).data.imageUrl,photo);
  assert.equal((await fixture.request('/api/product/'+id)).data.imageUrl,photo);
});
test('AI photo selection is accepted by product storage and keeps the original private',async()=>{
  const saved=await fixture.request('/api/products',{method:'POST',headers:auth('owner'),body:{shopId:fixture.shopId,name:'AI image storage test',price:399,stockQuantity:2,imageUrl:photo,photoOriginalUrl:photo,photoStyle:'ai'}});
  assert.equal(saved.status,201);assert.equal(saved.data.product.photoStyle,'ai');assert.equal(saved.data.product.photoOriginalUrl,undefined);
  const publicProduct=await fixture.request('/api/product/'+saved.data.product._id);assert.equal(publicProduct.data.photoStyle,'ai');assert.equal(publicProduct.data.photoOriginalUrl,undefined);
  assert.equal((await request('/original/'+saved.data.product._id)).data.imageUrl,photo);
});

test('rejects invalid inputs, refunds failed jobs, enforces limits and admin switch',async()=>{
  const body={shopId:fixture.shopId,imageUrl:photo,style:'studio'};
  assert.equal((await request('/jobs','owner',{method:'POST',body:{...body,imageUrl:'http://127.0.0.1/private'}})).status,400);
  assert.equal((await request('/jobs','owner',{method:'POST',body:{...body,style:'invented'}})).status,400);
  assert.equal((await request('/jobs','owner',{method:'POST',body:{...body,color:'url(bad)'}})).status,400);
  const broken=await request('/jobs','owner',{method:'POST',body:{...body,imageUrl:'data:image/jpeg;base64,'+Buffer.alloc(64,1).toString('base64')}});assert.equal(broken.status,202);
  assert.equal((await completed(broken.data.id)).status,'failed');
  for(let i=0;i<20;i++){if((await request('/options/'+fixture.shopId)).data.remaining===1)break;await new Promise(r=>setTimeout(r,50));}
  assert.equal((await request('/options/'+fixture.shopId)).data.remaining,1);
  const last=await request('/jobs','owner',{method:'POST',body:{...body,style:'custom',color:'#dce5ee'}});assert.equal(last.status,202);assert.equal((await completed(last.data.id)).status,'done');
  assert.equal((await request('/jobs','owner',{method:'POST',body})).status,429);
  await request('/settings','admin',{method:'PUT',body:{enabled:false,dailyLimit:30,styles:['white']}});
  assert.equal((await request('/jobs','owner',{method:'POST',body})).status,403);
  await request('/settings','admin',{method:'PUT',body:{enabled:true,dailyLimit:30,styles:['white']}});
  assert.equal((await request('/jobs','owner',{method:'POST',body})).status,400);
});
