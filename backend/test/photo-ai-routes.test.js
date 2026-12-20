// Real routes/auth/quota storage, isolated database, mocked paid image provider.
const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
const ai = require('../photos/ai');
const {access} = require('../middleware/access');
const {Settings} = require('../models/Platform');

const database='local-find-photo-ai-test-'+randomUUID(),secret='isolated-photo-route-session';
const User=mongoose.model('PhotoRouteUser',new mongoose.Schema({name:String,email:String,role:String,blocked:Boolean}));
const Shop=mongoose.model('PhotoRouteShop',new mongoose.Schema({ownerId:mongoose.Schema.Types.ObjectId}));
let server,base,owner,other,admin,shop,source,generated,configured=true,behavior='success',providerCalls=[];
const token=user=>jwt.sign({id:String(user._id)},secret);
const read=async(route,user=owner,body,method=body?'POST':'GET')=>{
  const response=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+token(user)}:{})},body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:await response.json()};
};
const post=(prompt='',extra={})=>read('/jobs',owner,{shopId:String(shop._id),mode:'ai',preset:'brand',prompt,color:'#badaee',imageUrl:source,requestId:randomUUID(),...extra});
async function complete(id){for(let i=0;i<60;i++){const result=await read('/jobs/'+id);if(result.data.status!=='processing')return result;await new Promise(resolve=>setTimeout(resolve,30));}throw Error('Job did not complete');}

before(async()=>{
  await mongoose.connect('mongodb://127.0.0.1:27017/'+database,{serverSelectionTimeoutMS:5000});
  [owner,other,admin]=await User.create([{name:'Photo Owner',email:'photo-owner@example.test',role:'shopkeeper'},{name:'Other Owner',role:'shopkeeper'},{name:'Photo Admin',role:'admin'}]);
  shop=await Shop.create({ownerId:owner._id});
  source='data:image/jpeg;base64,'+(await sharp({create:{width:640,height:480,channels:3,background:'#b4c8c7'}}).jpeg().toBuffer()).toString('base64');
  generated=(await sharp({create:{width:1024,height:1024,channels:3,background:'#dae6e1'}}).jpeg().toBuffer()).toString('base64');
  const app=express();app.use(express.json({limit:'4mb'}));
  const env={GEMINI_API_KEY:'isolated-fixture-key'};
  const aiEngine={configuration:()=>ai.configuration(configured?env:{}),isBusy:ai.isBusy,
    editPhoto:(buffer,options,progress)=>ai.editPhoto(buffer,options,progress,{env,fetchImpl:async(url,request)=>{
      providerCalls.push(JSON.parse(request.body));await new Promise(resolve=>setTimeout(resolve,80));
      return behavior==='failure'?Response.json({error:{status:'RESOURCE_EXHAUSTED'}},{status:429}):Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'image/jpeg',data:generated}}]}}]});
    }})};
  app.use(require('../routes/photoRoutes')({Shop,Product:{},...access({User,jwtSecret:secret}),aiEngine}));
  app.use((error,req,res,next)=>res.status(error.status||500).json({message:error.message}));
  server=await new Promise(resolve=>{const listener=app.listen(0,'127.0.0.1',()=>resolve(listener));});
  base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{
  if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  if(mongoose.connection.name!==database||!database.startsWith('local-find-photo-ai-test-'))throw Error('Refusing to remove an unexpected database');
  await mongoose.connection.dropDatabase();await mongoose.disconnect();
});

test('real authentication, owner access and setup responses protect the AI studio',async()=>{
  assert.equal((await read('/options/'+shop._id,null)).status,401);
  assert.equal((await read('/options/'+shop._id,other)).status,403);
  assert.equal((await read('/settings',owner)).status,403);
 const status=await read('/settings',admin);assert.equal(status.data.presets.length,12);assert.equal(status.data.ai.provider,'gemini');
  assert.equal(JSON.stringify(status.data).includes('isolated-fixture-key'),false);
  configured=false;
  assert.equal((await post()).status,503);
  assert.equal((await read('/options/'+shop._id)).data.used,0);
  assert.equal(providerCalls.length,0);configured=true;
});

test('AI requests are idempotent, owner scoped and counted once',async()=>{
  const requestId=randomUUID(),body={shopId:String(shop._id),mode:'ai',preset:'brand',prompt:'Soft light. Product ka label mat badalna.',color:'#badaee',imageUrl:source,requestId};
  const accepted=await read('/jobs',owner,body);assert.equal(accepted.status,202);
  const duplicate=await read('/jobs',owner,body);assert.equal(duplicate.status,202);assert.equal(duplicate.data.id,accepted.data.id);
  assert.equal((await read('/jobs',owner,{...body,prompt:'Different instructions'})).status,409);
  assert.equal((await read('/jobs/'+accepted.data.id,other)).status,404);
  const result=await complete(accepted.data.id);assert.equal(result.data.status,'done');assert.equal(result.data.style,'ai');assert.equal(result.data.provider,'gemini');assert.equal(result.data.width,1024);
  assert.equal(providerCalls.length,1);
  const [{text:prompt}]=providerCalls[0].contents[0].parts;
  assert.ok(prompt.includes(body.prompt));assert.ok(prompt.includes(body.color));
  assert.equal((await read('/options/'+shop._id)).data.used,1);
  const events=mongoose.model('PlatformFeatureEvent');
  assert.equal(await events.countDocuments({feature:'studio_ai',operation:'preview',code:'success',shopId:shop._id}),1);
});

test('invalid input is not billed; failed provider jobs return the shop allowance',async()=>{
  assert.equal((await post('x'.repeat(1201))).status,400);
  assert.equal((await post('',{imageUrl:'https://private.invalid/image'})).status,400);
  assert.equal((await post('',{imageUrl:'data:image/jpeg;base64,'+Buffer.alloc(64,1).toString('base64')})).status,400);
  assert.equal(providerCalls.length,1);
  behavior='failure';const accepted=await post('Please use warm lighting');assert.equal(accepted.status,202);
  const result=await complete(accepted.data.id);assert.equal(result.data.status,'failed');assert.match(result.data.message,/Gemini image quota/);
  for(let i=0;i<30;i++){if((await read('/options/'+shop._id)).data.used===1)break;await new Promise(resolve=>setTimeout(resolve,20));}
  assert.equal((await read('/options/'+shop._id)).data.used,1);behavior='success';
  const events=mongoose.model('PlatformFeatureEvent');
  assert.equal(await events.countDocuments({feature:'studio_ai',operation:'preview',code:{$ne:'success'},shopId:shop._id}),1);
});

test('admin AI switch and shared daily quota are enforced on the server',async()=>{
  await Settings.findByIdAndUpdate('platform',{$set:{photoStudio:{enabled:true,aiEnabled:false,dailyLimit:1,styles:['white']}}},{upsert:true});
  assert.equal((await post()).status,403);
  await Settings.findByIdAndUpdate('platform',{$set:{'photoStudio.aiEnabled':true}});
  assert.equal((await post()).status,429);
  assert.equal(providerCalls.length,2);
});
