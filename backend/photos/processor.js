const sharp=require('sharp');
const ort=require('onnxruntime-node');
const path=require('node:path');
const fs=require('node:fs');
const cleanupPresets=require('../../shared/photoCleanupPresets.json');
const cleanupControls=require('../../shared/photoCleanupControls.json');
const MODEL=path.join(__dirname,'models','u2net.onnx');
const FRAME=1200;
let session;
async function getSession(){
  if(!session)session=ort.InferenceSession.create(MODEL,{executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1}).catch(e=>{session=null;throw e;});
  return session;
}
async function processPhoto(buffer,{style='white',color='#edf1f2',framing='balanced',shadow='auto',edge='soft'}={},progress=()=>{}){
  if(!fs.existsSync(MODEL))throw new Error('Photo studio needs setup. Ask the administrator to install the photo model.');
  const preset=cleanupPresets.find(item=>item.id===style);
  const framingOption=cleanupControls.framing.find(item=>item.id===framing);
  if(!preset||!framingOption)throw new Error('Choose an available background and framing.');
  progress('Preparing your photo');
  let meta;try{meta=await sharp(buffer,{limitInputPixels:24000000,animated:false}).metadata();}catch{throw new Error('This photo could not be opened. Try another JPEG, PNG or WebP.');}
  if(!['jpeg','png','webp'].includes(meta.format)||(meta.pages||1)>1)throw new Error('Choose a still JPEG, PNG or WebP photograph.');
  if(Math.min(meta.width,meta.height)<160)throw new Error('This photo is too small. Take a clearer photo, at least 160 pixels on each side.');
  const {data:rgb,info}=await sharp(buffer,{limitInputPixels:24000000}).rotate().flatten({background:'#fff'}).resize(1600,1600,{fit:'inside',withoutEnlargement:true}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const pixels=await sharp(rgb,{raw:info}).resize(320,320,{fit:'fill'}).raw().toBuffer();
  const input=new Float32Array(3*320*320),mean=[.485,.456,.406],std=[.229,.224,.225];
  let maximum=1;for(const p of pixels)maximum=Math.max(maximum,p);
  for(let i=0;i<320*320;i++)for(let c=0;c<3;c++)input[c*320*320+i]=(pixels[i*3+c]/maximum-mean[c])/std[c];
  progress('Separating the product from its background');
  const model=await getSession();
  const outputs=await model.run({[model.inputNames[0]]:new ort.Tensor('float32',input,[1,3,320,320])});
  const mask=outputs[model.outputNames[0]].data;
  let lo=Infinity,hi=-Infinity;for(const p of mask){lo=Math.min(lo,p);hi=Math.max(hi,p);}
  if(!Number.isFinite(hi)||hi-lo<.001)throw new Error('The product is hard to separate. Try a clear photo with one product against a plain background.');
  const alphaSmall=Buffer.from(mask.map(v=>Math.round(Math.max(0,Math.min(1,(v-lo)/(hi-lo)))*255)));
  const alpha=await sharp(alphaSmall,{raw:{width:320,height:320,channels:1}}).resize(info.width,info.height,{fit:'fill'}).toColourspace('b-w').raw().toBuffer();
  if(edge==='clean'){
    for(let index=0;index<alpha.length;index++){
      // Suppress low-confidence background while retaining a graduated edge.
      const opacity=Math.max(0,Math.min(1,(alpha[index]-118)/112));
      alpha[index]=Math.round(255*opacity*opacity*(3-2*opacity));
    }
  }
  let left=info.width,top=info.height,right=-1,bottom=-1,count=0;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(alpha[y*info.width+x]>100){count++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  if(count<info.width*info.height*.005||right<=left||bottom<=top)throw new Error('No clear product was found. Try a closer photo with a simpler background.');
  const margin=8;left=Math.max(0,left-margin);top=Math.max(0,top-margin);right=Math.min(info.width-1,right+margin);bottom=Math.min(info.height-1,bottom+margin);
  progress('Framing your product');
  // Keep source product pixels; only the alpha mask and framing are changed.
  const rgba=Buffer.alloc(info.width*info.height*4);
  for(let i=0;i<alpha.length;i++){rgba[i*4]=rgb[i*3];rgba[i*4+1]=rgb[i*3+1];rgba[i*4+2]=rgb[i*3+2];rgba[i*4+3]=alpha[i];}
  const cutout=await sharp(rgba,{raw:{width:info.width,height:info.height,channels:4}})
    .extract({left,top,width:right-left+1,height:bottom-top+1})
    .resize(framingOption.size,framingOption.size,{fit:'inside'}).png().toBuffer();
  const cutMeta=await sharp(cutout).metadata();
  const transparent=style==='transparent';
  const origin={left:Math.round((FRAME-cutMeta.width)/2),top:Math.round((FRAME-cutMeta.height)/2)};
  const background=transparent ? {r:0,g:0,b:0,alpha:0} : style==='custom' ? color : preset.background;
  const layers=[];
  if(preset.gradientEnd){
    const gradient=Buffer.from(`<svg width="${FRAME}" height="${FRAME}"><defs><linearGradient id="g" x2="100%" y2="100%"><stop stop-color="${preset.background}"/><stop offset="100%" stop-color="${preset.gradientEnd}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
    layers.push({input:gradient});
  }
  const shadowKind=shadow==='auto'?preset.shadow:shadow;
  if(!transparent&&shadowKind!=='none'){
    const contact=origin.top+cutMeta.height-5;
    const defined=shadowKind==='defined';
    const opacity=defined ? .36 : .22;
    const ellipse=Buffer.from(`<svg width="${FRAME}" height="${FRAME}"><defs><radialGradient id="s"><stop stop-color="#101d2b" stop-opacity="${opacity}"/><stop offset="1" stop-color="#101d2b" stop-opacity="0"/></radialGradient></defs><ellipse cx="${FRAME/2}" cy="${contact}" rx="${Math.round(cutMeta.width*.46)}" ry="${defined?23:35}" fill="url(#s)"/></svg>`);
    layers.push({input:ellipse});
  }
  const canvas=sharp({create:{width:FRAME,height:FRAME,channels:transparent?4:3,background}}).composite([...layers,{input:cutout,...origin}]);
  const output=await (transparent?canvas.png({compressionLevel:9}):canvas.jpeg({quality:90,mozjpeg:true})).toBuffer();
  return {imageUrl:`data:image/${transparent?'png':'jpeg'};base64,${output.toString('base64')}`,width:FRAME,height:FRAME,warning:count>info.width*info.height*.95?'Check the edges carefully. A plain background will give a cleaner result.':''};
}
module.exports={processPhoto,MODEL};
