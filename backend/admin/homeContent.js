const {text,id}=require('./validation');
const {fail}=require('../middleware/access');
const builtIn=require('../../shared/homeContent.json');
const image=value=>{
  const v=text(value||'',1400000);
  if(v&&!/^https?:\/\/[^\s]+$/i.test(v)&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)&&!/^\/themes\/[a-z]+\.jpg$/.test(v)&&!/^\/campaigns\/premium-v1\/(welcome-[12]|edit-(tech|style)|bake|read|fix)\.webp$/.test(v))fail(400,'Use a PNG, JPEG or WebP upload, or a valid image URL.');
  return v;
};
function normalizeHome(input){
  const campaigns=input.campaigns===undefined?builtIn.campaigns:input.campaigns;
  const sections=input.sections===undefined?builtIn.sections:input.sections;
  if(!Array.isArray(campaigns)||campaigns.length>16||!Array.isArray(sections)||sections.length>24)fail(400,'Use up to 16 campaigns and 24 Home sections.');
  const unique=(list)=>{const ids=list.map(x=>{if(!x||typeof x!=='object'||Array.isArray(x))fail(400,'Check the campaign or section data.');return text(x.id,80,true);});if(new Set(ids).size!==ids.length)fail(400,'Every item needs a unique identifier.');};
  unique(campaigns);unique(sections);
  const date=v=>{if(!v)return '';if(typeof v!=='string'||!Number.isFinite(Date.parse(v)))fail(400,'Choose a valid campaign date.');return new Date(v).toISOString();};
  const result=campaigns.map(c=>{
    if(!['wide','split','triple','tiles','strip'].includes(c.layout))fail(400,'Choose a supported poster layout.');
    if(typeof c.enabled!=='boolean')fail(400,'Choose campaign visibility.');
    const startAt=date(c.startAt),endAt=date(c.endAt);if(startAt&&endAt&&endAt<=startAt)fail(400,'Campaign end must be after its start.');
    if(!Array.isArray(c.items)||!c.items.length||c.items.length>8)fail(400,'Add between 1 and 8 posters per campaign.');unique(c.items);
    const items=c.items.map(p=>{
      if(!['search','category','shop','product','create-shop'].includes(p.targetType))fail(400,'Choose a valid poster destination.');
      const targetId=text(p.targetId||'',140);if(['product','shop'].includes(p.targetType))id(targetId);
      if(p.targetType==='category'&&!targetId)fail(400,'Choose a category destination.');
      if(!['sage','sand','blue','ink'].includes(p.tone))fail(400,'Choose a poster colour.');
      if(p.imageOnly!==undefined&&typeof p.imageOnly!=='boolean')fail(400,'Choose a valid poster artwork setting.');
      if(p.imageOnly&&!p.image)fail(400,'Upload an image for a complete poster artwork.');
      return {id:p.id,title:text(p.title,110,true),eyebrow:text(p.eyebrow||'',90),subtitle:text(p.subtitle||'',240),button:text(p.button||'Explore',45),image:image(p.image),mobileImage:image(p.mobileImage),imageOnly:p.imageOnly===true,tone:p.tone,targetType:p.targetType,targetId};
    });
    return {id:c.id,title:text(c.title||'',100),layout:c.layout,enabled:c.enabled,city:text(c.city||'',100),startAt,endAt,items};
  });
  const normalized=sections.map(s=>{
    if(!['campaign','products','shops','collections','offers','merchant'].includes(s.type)||typeof s.enabled!=='boolean')fail(400,'Choose a supported Home section and visibility.');
    if(s.type==='campaign'&&!result.some(c=>c.id===s.groupId))fail(400,'Select an existing campaign for this section.');
    return {id:s.id,type:s.type,title:text(s.title||'',110),groupId:s.type==='campaign'?s.groupId:'',enabled:s.enabled};
  });
  if(Buffer.byteLength(JSON.stringify({campaigns:result,sections:normalized}))>4500000)fail(400,'Home images are too large together. Use smaller uploads or image URLs (4.5 MB total).');
  return {campaigns:result,sections:normalized};
}
function publicHome(content,city='',now=Date.now()){
  const value={...content,sections:content.sections??builtIn.sections,campaigns:content.campaigns??builtIn.campaigns};
  const currentCity=String(city).trim().toLowerCase();
  value.campaigns=value.campaigns.filter(c=>c.enabled&&(!c.startAt||Date.parse(c.startAt)<=now)&&(!c.endAt||Date.parse(c.endAt)>now)&&(!c.city||c.city.toLowerCase()===currentCity));
  value.sections=value.sections.filter(s=>s.enabled&&(s.type!=='campaign'||value.campaigns.some(c=>c.id===s.groupId)));
  return value;
}
module.exports={normalizeHome,publicHome};
