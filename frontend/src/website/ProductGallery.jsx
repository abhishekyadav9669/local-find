import {useEffect,useRef,useState} from 'react';
import {useFeedbackState} from '../feedback/useFeedbackState';
import './product-gallery.css';

const limit=6;
async function preparePhoto(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose JPEG, PNG or WebP photos.');
  if(file.size>12*1024*1024)throw new Error('Each photo must be 12 MB or smaller.');
  const source=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=source;await image.decode();
    if(image.width*image.height>24000000)throw new Error('Choose photos up to 24 megapixels.');
    const scale=Math.min(1,1200/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const context=canvas.getContext('2d');
    if(!context)throw new Error('This photo could not be prepared. Try another photo.');
    context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.88,.76,.64,.5]){
      const data=canvas.toDataURL('image/jpeg',quality);
      if(data.length<450000)return data;
    }
    throw new Error('This photo is too detailed. Choose a smaller photo.');
  }finally{URL.revokeObjectURL(source);}
}

export default function ProductGallery({photos=[],onChange,onBusyChange}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useFeedbackState('error','');
  const uploading=useRef(false),operation=useRef(0);
  useEffect(()=>()=>{operation.current+=1;},[]);
  const upload=async event=>{
    const files=Array.from(event.target.files||[]);event.target.value='';
    if(!files.length||uploading.current)return;
    setError('');
    if(photos.length+files.length>limit){setError(`You can add up to ${limit} extra photos. Choose ${limit-photos.length} or fewer.`);return;}
    const revision=++operation.current;
    uploading.current=true;setBusy(true);onBusyChange?.(true);
    try{
      const images=[];
      for(const file of files){
        if(operation.current!==revision)return;
        try{images.push(await preparePhoto(file));}
        catch(error){throw new Error(`${file.name}: ${error.message||'This photo could not be opened. Try another JPEG, PNG or WebP photo.'}`,{cause:error});}
      }
      if(operation.current===revision)onChange([...photos,...images]);
    }catch(error){if(operation.current===revision)setError(error.message);}
    finally{if(operation.current===revision){uploading.current=false;setBusy(false);onBusyChange?.(false);}}
  };
  return <section className="pg-gallery" aria-label="More product photos" aria-busy={busy}>
    <div className="pg-heading"><div><h4>More product photos <span>Optional</span></h4><p>Add different angles or close-ups. Your main photo is enough if you prefer.</p></div><span className="pg-count">{photos.length} / {limit}</span></div>
    <label className={'pg-upload '+(busy||photos.length>=limit?'pg-disabled':'')}>
      <span className="pg-upload-icon" aria-hidden="true">+</span>
      <span><strong>{busy?'Preparing your photos…':photos.length>=limit?'All six photos added':'Upload more photos'}</strong><small>Choose multiple photos · JPEG, PNG or WebP · Up to 12 MB each</small></span>
      <input type="file" aria-label="Upload more product photos (optional)" accept="image/jpeg,image/png,image/webp" multiple disabled={busy||photos.length>=limit} onChange={upload}/>
    </label>
    {error&&<p className="pg-error" role="alert">{error}</p>}
    {photos.length>0&&<ul className="pg-previews">{photos.map((photo,index)=><li key={index}><img src={photo} alt={`Extra product photo ${index+1}`}/><div><span>Photo {index+1}</span><button type="button" disabled={busy} onClick={()=>{setError('');onChange(photos.filter((_,i)=>i!==index));}} aria-label={`Remove extra product photo ${index+1}`}>Remove</button></div></li>)}</ul>}
    <p className="pg-hint" role="status">{busy?'Please wait before saving the product.':photos.length?'These photos will appear with your main photo after you save the product.':'You can leave this empty and add photos later.'}</p>
  </section>;
}
