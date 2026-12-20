const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {test}=require('node:test');
const sharp=require('sharp');
const {cleanupOptions,config,validate,PHOTO_STYLES}=require('../photos/config');
const {MODEL,processPhoto}=require('../photos/processor');

test('cleanup expands the original full preset list and preserves explicit selections',()=>{
  const oldSettings={enabled:true,aiEnabled:true,styles:['white','studio','custom'],dailyLimit:30};
  assert.equal(config(oldSettings).styles.length,8);
  assert.deepEqual(config({...oldSettings,styles:['white']}).styles,['white']);
  assert.deepEqual(config(validate(oldSettings)).styles,oldSettings.styles);
  assert.ok(PHOTO_STYLES.includes('transparent'));
  assert.throws(()=>cleanupOptions({style:'gradient',framing:'__proto__'},['gradient']),/product framing/);
  assert.throws(()=>cleanupOptions({style:'gradient',shadow:'invalid'},['gradient']),/shadow/);
  assert.throws(()=>cleanupOptions({style:'gradient',edge:'invalid'},['gradient']),/edge finish/);
  assert.throws(()=>cleanupOptions({style:'gradient'},['white']),/available photo style/);
  assert.equal(cleanupOptions({style:'transparent',shadow:'defined'},['transparent']).shadow,'none');
});

test('cleanup renders genuine transparency, framing, gradient and a contact shadow',{
  skip:!fs.existsSync(MODEL)&&'Local background model is not installed',timeout:60000,
},async()=>{
  const source=fs.readFileSync(path.join(__dirname,'../../frontend/public/photo-studio/catalogue.webp'));
  const photo=async options=>{
    const preview=await processPhoto(source,options);
    return sharp(Buffer.from(preview.imageUrl.split(',')[1],'base64'));
  };
  const roomy=await photo({style:'transparent',framing:'roomy',shadow:'defined'});
  const close=await photo({style:'transparent',framing:'close'});
  const metadata=await close.metadata();
  assert.equal(metadata.format,'png');
  assert.equal(metadata.width,1200);
  assert.equal(metadata.height,1200);
  assert.equal(metadata.hasAlpha,true);
  const alpha=async image=>image.clone().extractChannel('alpha').raw().toBuffer();
  const roomyAlpha=await alpha(roomy),closeAlpha=await alpha(close);
  assert.equal(closeAlpha[0],0);
  assert.ok(closeAlpha.reduce((count,value)=>count+(value>128),0)>roomyAlpha.reduce((count,value)=>count+(value>128),0));
  const crisp=await alpha(await photo({style:'transparent',framing:'close',edge:'clean'}));
  assert.ok(crisp.reduce((count,value)=>count+(value===0),0)>closeAlpha.reduce((count,value)=>count+(value===0),0));
  assert.ok(crisp.reduce((count,value)=>count+(value>128),0)>10000);

  const gradient=await photo({style:'gradient',shadow:'defined'});
  const withoutShadow=await photo({style:'gradient',shadow:'none'});
  assert.equal((await gradient.metadata()).format,'jpeg');
  const sample=(image,left,top)=>image.clone().extract({left,top,width:1,height:1}).raw().toBuffer();
  const upper=await sample(gradient,10,10),lower=await sample(gradient,1190,1190);
  assert.ok(upper[0]>lower[0]+30);
  const shadow=await gradient.raw().toBuffer(),baseline=await withoutShadow.raw().toBuffer();
  assert.ok(shadow.some((value,index)=>value+15<baseline[index]));
});
