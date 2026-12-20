const express=require('express'),axios=require('axios');
const {point,normalizeRoute}=require('../maps/geometry');
module.exports=({apiKey,Shop,auth,http=axios})=>{
 const router=express.Router();
 const headers={Origin:'http://localhost:5173',Referer:'http://localhost:5173/'};
 const proxyPath=(value,req)=>{
  if(typeof value==='string'&&value.startsWith('https://api.olamaps.io/tiles/vector/v1/')){
   const path=value.split('https://api.olamaps.io')[1].split('?')[0];
   return `${req.protocol}://${req.get('host')}/api/map/tiles/${encodeURI(path.slice('/tiles/vector/v1/'.length)).replace(/%7B/gi,'{').replace(/%7D/gi,'}')}`;
  }
  if(Array.isArray(value))return value.map(v=>proxyPath(v,req));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,proxyPath(v,req)]));
  return value;
 };
 const failure=(res,error)=>res.status(503).json({message:[401,403].includes(error.response?.status)?'Ola Maps is not authorised. Please contact Local Find support.':'The map service is temporarily unavailable. Please retry.'});
 router.get('/style',async(req,res)=>{try{const r=await http.get('https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json',{params:{api_key:apiKey},headers,timeout:12000});res.set('Cache-Control','public, max-age=300').json(proxyPath(r.data,req));}catch(e){failure(res,e);}});
 const resource=async(req,res)=>{
  let path=req.params.resource?'/tiles/vector/v1/'+req.params.resource.join('/'):req.query.path;
  try{if(typeof path==='string'&&path.includes('%'))path=decodeURIComponent(path);}catch{return res.status(400).json({message:'Invalid map resource.'});}
  if(typeof path!=='string'||!path.startsWith('/tiles/vector/v1/')||path.length>500||/[?#\\]/.test(path)||path.includes('..'))return res.status(400).json({message:'Invalid map resource.'});
  try{const r=await http.get('https://api.olamaps.io'+path,{params:{api_key:apiKey},headers,timeout:12000,responseType:'arraybuffer',maxRedirects:0,maxContentLength:8000000});
   res.set('Cache-Control','public, max-age=3600');
   if(path.endsWith('.json'))res.json(proxyPath(JSON.parse(Buffer.from(r.data).toString('utf8')),req));
   else res.type(r.headers['content-type']||'application/octet-stream').send(Buffer.from(r.data));
  }catch(e){failure(res,e);}
 };
 router.get('/resource',resource);
 router.get('/tiles/*resource',resource);
 router.post('/directions',auth,async(req,res)=>{
  const origin=point(req.body?.origin?.lat,req.body?.origin?.lng);
  if(!origin||!/^[a-f0-9]{24}$/i.test(req.body?.shopId||''))return res.status(400).json({message:'Choose a valid starting point and shop.'});
  res.set('Cache-Control','no-store');
  try{
   const shop=await Shop.findById(req.body.shopId).select('location status').lean();
   if(!shop||['Pending','Suspended'].includes(shop.status))return res.status(404).json({message:'This shop is not available.'});
   const coordinates=shop.location?.coordinates,destination=point(coordinates?.[1],coordinates?.[0]);
   if(!destination)return res.status(422).json({message:'The shop has not set a valid map pin yet. Please call the shop.'});
   const r=await http.post('https://api.olamaps.io/routing/v1/directions',null,{params:{origin:`${origin.lat},${origin.lng}`,destination:`${destination.lat},${destination.lng}`,mode:'driving',overview:'full',steps:true,api_key:apiKey},headers,timeout:18000});
   let route;try{route=normalizeRoute(r.data);}catch(e){return res.status(422).json({message:e.message});}
   res.json({...route,origin,destination});
  }catch(e){failure(res,e);}
 });
 return router;
};
