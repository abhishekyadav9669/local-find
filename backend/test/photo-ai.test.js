const {test} = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const ai = require('../photos/ai');
const {validate} = require('../photos/config');

const env = {OPENAI_API_KEY: 'isolated-test-key'};
const cloudflareEnv = {PHOTO_AI_PROVIDER:'cloudflare',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_AI_API_TOKEN:'isolated-cloudflare-token'};
const source = () => sharp({create:{width:640,height:480,channels:3,background:'#ddc5a4'}}).jpeg().toBuffer();
const output = () => sharp({create:{width:1024,height:1024,channels:3,background:'#c7d7ca'}}).jpeg().toBuffer();
const options = {...ai.requestOptions({preset:'brand',color:'#badace',prompt:'Soft window light. Label aur colour mat badalna.'}),accountId:'isolated-owner'};

test('AI setup never exposes credentials and old platform settings remain compatible',()=>{
  assert.equal(ai.configuration({}).configured,false);
  assert.equal(ai.configuration(env).configured,true);
  assert.equal(JSON.stringify(ai.configuration(env)).includes(env.OPENAI_API_KEY),false);
  assert.equal(ai.configuration({...env,PHOTO_AI_TIMEOUT_MS:'9999999'}).timeoutMs,300000);
  assert.equal(validate({enabled:true,dailyLimit:30,styles:['white']}).aiEnabled,true);
  assert.throws(()=>validate({enabled:true,aiEnabled:'yes',dailyLimit:30,styles:['white']}),/AI photo editing/);
});

test('Gemini setup defaults to an image model and keeps provider selection and keys private',()=>{
  assert.equal(ai.configuration({}).provider,'gemini');
  assert.equal(ai.configuration(env).provider,'openai');
  const config=ai.configuration({...env,GEMINI_API_KEY:'  ',GOOGLE_API_KEY:'isolated-google-key',PHOTO_AI_MODEL:'gpt-image-2.5-sunburst'});
  assert.equal(config.provider,'gemini');
  assert.equal(config.configured,true);
  assert.equal(config.model,'gemini-nano-banana-2.1');
  assert.equal(JSON.stringify(config).includes('isolated-google-key'),false);
  assert.equal(ai.configuration({...env,PHOTO_AI_PROVIDER:'gemini',GEMINI_API_KEY:'replace-me'}).configured,false);
  assert.equal(ai.configuration({GEMINI_API_KEY:'isolated-google-key',GEMINI_IMAGE_MODEL:'gemini-3.1-flash-lite'}).configured,false);
});

test('validates custom instructions and keeps product-preservation rules in every preset request',()=>{
  assert.throws(()=>ai.requestOptions({prompt:'x'.repeat(1201)}),/1200/);
  assert.throws(()=>ai.requestOptions({prompt:{instruction:'not text'}}),/using text/);
  assert.throws(()=>ai.requestOptions({preset:'unknown'}),/available photo style/);
  assert.throws(()=>ai.requestOptions({color:'url(private)'}),/background colour/);
  const prompt=ai.buildPrompt(options);
  assert.ok(prompt.includes(options.prompt));assert.ok(prompt.includes('#badace'));
  assert.match(prompt,/uploaded image is the source of truth/);
  assert.match(prompt,/Keep all visible product text exactly as in the source/);
});

test('marketplace photo styles compose different shots and keep the product identity',()=>{
  const catalogue=ai.buildPrompt(ai.requestOptions({preset:'catalogue'}));
  const hero=ai.buildPrompt(ai.requestOptions({preset:'warm-studio'}),true);
  const detail=ai.buildPrompt(ai.requestOptions({preset:'detail'}));
  const lifestyle=ai.buildPrompt(ai.requestOptions({preset:'daylight',productCategory:'Electronics'}));
  assert.match(catalogue,/80% of the square without clipping/);
  assert.match(hero,/Image 1 is an empty reference set/);
  assert.match(hero,/low sandstone pedestal/);
  assert.match(detail,/Crop in on one real, clearly visible detail/);
  assert.match(lifestyle,/Product category for context: "Electronics"/);
  assert.match(lifestyle,/product’s actual shape/);
  assert.equal(ai.requestOptions({preset:'dark-luxe'}).preset,'dark-luxe');
});

test('rejects corrupt, too-small and unsupported uploads before calling a paid service',async()=>{
  await assert.rejects(ai.prepareImage(Buffer.from('not an image')),/could not be opened/);
  await assert.rejects(ai.prepareImage(await sharp({create:{width:80,height:80,channels:3,background:'white'}}).png().toBuffer()),/160 pixels/);
  const prepared=await ai.prepareImage(await source());
  const metadata=await sharp(prepared).metadata();assert.equal(metadata.format,'jpeg');assert.equal(metadata.exif,undefined);
});

test('image edit contract transmits the real source, selected preset and custom prompt, then decodes a valid image',async()=>{
  const original=await source(),resultBytes=await output();
  let calls=0,request;
  const result=await ai.editPhoto(original,options,()=>{},{env,fetchImpl:async(url,init)=>{
    calls++;request=JSON.parse(init.body);
    assert.equal(url,'https://api.openai.com/v1/images/edits');assert.equal(init.method,'POST');
    assert.equal(init.headers.Authorization,'Bearer '+env.OPENAI_API_KEY);
    return Response.json({data:[{b64_json:resultBytes.toString('base64')}]});
  }});
  assert.equal(calls,1);assert.equal(request.n,1);assert.equal(request.quality,'high');
  assert.equal(request.images[0].image_url,'data:image/jpeg;base64,'+original.toString('base64'));
  assert.ok(request.prompt.includes(options.prompt));assert.equal(request.safety_identifier.length,64);
  assert.equal(request.safety_identifier.includes(options.accountId),false);
  assert.equal(result.style,'ai');assert.equal(result.width,1024);assert.equal(result.height,1024);
  assert.equal((await sharp(Buffer.from(result.imageUrl.split(',')[1],'base64')).metadata()).width,1024);
});

test('Gemini image editing requests a square image and previews the final output instead of a thinking image',async()=>{
  const original=await source(),encoded=(await output()).toString('base64');
  const result=await ai.editPhoto(original,options,()=>{},{env:{GEMINI_API_KEY:'isolated-google-key'},fetchImpl:async(url,init)=>{
    assert.equal(url,'https://generativelanguage.googleapis.com/v1/models/gemini-nano-banana-2.1:generateContent');
    assert.equal(init.method,'POST');
    assert.equal(init.headers['x-goog-api-key'],'isolated-google-key');
    const request=JSON.parse(init.body);
    assert.deepEqual(request.generationConfig,{responseModalities:['IMAGE'],imageConfig:{aspectRatio:'1:1',imageSize:'1K'}});
    const [instructions,photo]=request.contents[0].parts;
    assert.ok(instructions.text.includes(options.prompt));
    assert.deepEqual(photo.inlineData,{mimeType:'image/jpeg',data:original.toString('base64')});
    return Response.json({candidates:[{content:{parts:[
      {thought:true,inlineData:{mimeType:'image/jpeg',data:original.toString('base64')}},
      {inlineData:{mimeType:'image/jpeg',data:encoded}},
    ]}}]});
  }});
  assert.equal(result.provider,'gemini');
  assert.equal(result.width,1024);
  assert.equal(result.height,1024);
  assert.match(result.imageUrl,/^data:image\/jpeg;base64,/);
});

test('Cloudflare selects FLUX.2 Klein and sends the reference and instructions as multipart',async()=>{
  const config=ai.configuration(cloudflareEnv);
  assert.equal(config.configured,true);
  assert.equal(config.model,'@cf/black-forest-labs/flux-2-klein-4b');
  assert.equal(JSON.stringify(config).includes(cloudflareEnv.CLOUDFLARE_AI_API_TOKEN),false);
  assert.equal(JSON.stringify(config).includes(cloudflareEnv.CLOUDFLARE_ACCOUNT_ID),false);
  assert.equal(ai.configuration({...cloudflareEnv,CLOUDFLARE_ACCOUNT_ID:''}).configured,false);
  const missingToken=ai.configuration({...cloudflareEnv,CLOUDFLARE_AI_API_TOKEN:'',GEMINI_API_KEY:'existing-google-key'});
  assert.equal(missingToken.provider,'cloudflare');
  assert.equal(missingToken.configured,false);

  const original=await source(),encoded=(await output()).toString('base64');
  const result=await ai.editPhoto(original,options,()=>{},{env:cloudflareEnv,fetchImpl:async(url,init)=>{
    assert.equal(url,`https://api.cloudflare.com/client/v4/accounts/${cloudflareEnv.CLOUDFLARE_ACCOUNT_ID}/ai/run/${config.model}`);
    assert.equal(init.method,'POST');
    assert.equal(init.headers.Authorization,`Bearer ${cloudflareEnv.CLOUDFLARE_AI_API_TOKEN}`);
    const request=new Request(url,init);
    assert.match(request.headers.get('content-type'),/^multipart\/form-data; boundary=/);
    const fields=await request.formData();
    assert.equal(fields.get('width'),'1024');
    assert.equal(fields.get('height'),'1024');
    assert.ok(fields.get('prompt').includes(options.prompt));
    assert.ok(fields.get('prompt').includes(options.color));
    const photo=fields.get('input_image_0');
    assert.equal(photo.type,'image/jpeg');
    const reference=await sharp(Buffer.from(await photo.arrayBuffer())).metadata();
    assert.equal(reference.width,504);
    assert.equal(reference.height,378);
    const stage=fields.get('input_image_1');
    assert.equal(stage.type,'image/jpeg');
    const stageImage=await sharp(Buffer.from(await stage.arrayBuffer())).metadata();
    assert.ok(stageImage.width<512&&stageImage.height<512);
    assert.match(fields.get('prompt'),/Image 0 is the merchant’s actual product/);
    return Response.json({success:true,result:{image:encoded}});
  }});
  assert.equal(result.provider,'cloudflare');
  assert.equal(result.width,1024);
  assert.equal(result.height,1024);
  assert.match(result.imageUrl,/^data:image\/jpeg;base64,/);
});

test('Cloudflare distinguishes daily free quota from temporary capacity and hides raw errors',async()=>{
  const original=await source();
  for (const [code,message] of [[3036,/daily free allocation/],[3040,/busy/]]) {
    await assert.rejects(ai.editPhoto(original,options,()=>{},{env:cloudflareEnv,fetchImpl:async()=>Response.json({success:false,errors:[{code,message:'PRIVATE DETAIL'}]},{status:429})}),error=>message.test(error.message)&&!error.message.includes('PRIVATE DETAIL'));
  }
});

test('missing key, billing errors and provider timeouts do not fabricate output or automatically retry',async()=>{
  let calls=0;
  await assert.rejects(ai.editPhoto(await source(),options,()=>{},{env:{},fetchImpl:()=>{calls++;}}),/image service key/);
  assert.equal(calls,0);
  await assert.rejects(ai.editPhoto(await source(),options,()=>{},{env,fetchImpl:async()=>{calls++;return Response.json({error:{code:'insufficient_quota',message:'PRIVATE PROVIDER DETAIL'}},{status:429});}}),/credits are unavailable/);
  assert.equal(calls,1);
  await assert.rejects(ai.editPhoto(await source(),options,()=>{},{env,fetchImpl:async()=>{calls++;throw new DOMException('Provider timeout','TimeoutError');}}),/not be retried automatically/);
  assert.equal(calls,2);
  await assert.rejects(ai.editPhoto(await source(),options,()=>{},{env,fetchImpl:async()=>Response.json({error:{message:'PRIVATE PROVIDER DETAIL'}},{status:401})}),error=>/key could not be verified/.test(error.message)&&!error.message.includes('PRIVATE'));
});

test('rejects invalid provider image output and releases capacity after errors',async()=>{
  await assert.rejects(ai.editPhoto(await source(),options,()=>{},{env,fetchImpl:async()=>Response.json({data:[{b64_json:'not-real-base64'}]})}),/valid photo/);
  const nonsquare=await source();
  await assert.rejects(ai.editPhoto(await source(),options,()=>{},{env,fetchImpl:async()=>Response.json({data:[{b64_json:nonsquare.toString('base64')}]})}),/unexpected photo size/);
  assert.equal(ai.isBusy(),false);
});

test('limits simultaneous paid generations and releases slots on completion',async()=>{
  const original=await source(),encoded=(await output()).toString('base64');
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const dependencies={env,fetchImpl:async()=>{await gate;return Response.json({data:[{b64_json:encoded}]});}};
  const first=ai.editPhoto(original,options,()=>{},dependencies),second=ai.editPhoto(original,options,()=>{},dependencies);
  try{assert.equal(ai.isBusy(),true);await assert.rejects(ai.editPhoto(original,options,()=>{},dependencies),error=>error.status===429);}
  finally{release();await Promise.all([first,second]);}
  assert.equal(ai.isBusy(),false);
});
