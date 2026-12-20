import {API_BASE} from '../apiBase';
import { profiles, familyFor } from './categoryProfiles';
import {useEffect,useState} from 'react';
import ProductGallery from './ProductGallery';
export default function ProductFacts({ category, value, onChange, hideUnit = false, onGalleryBusyChange }) {
  const [configuration,setConfiguration]=useState(null);
  useEffect(()=>{const c=new AbortController();fetch(`${API_BASE}/api/categories`,{signal:c.signal}).then(r=>r.json()).then(data=>{if(Array.isArray(data))setConfiguration(data.find(x=>x.name===category)||null);}).catch(()=>{});return()=>c.abort();},[category]);
  const base=profiles[familyFor(category,configuration?.family)];
  const profile={...base,fields:configuration?.productFields?.length?configuration.productFields:base.fields,departments:configuration?.departments?.length?configuration.departments:base.departments};
  const update = (key,next) => onChange({...value,[key]:next});
  const fieldStyle = {display:'grid',gap:6,fontSize:13};
  const inputStyle = {padding:10,border:'1px solid #ced4da',borderRadius:6,width:'100%',font:'inherit'};
  const labels = [...new Set([...profile.fields,...(value.attributes || []).map(a => a.label)])].filter(label=>label.toLowerCase()!=='brand');
  const attribute = (label,text) => update('attributes',[...(value.attributes || []).filter(a => a.label !== label),...(text ? [{label,value:text}] : [])]);
  return <div style={{gridColumn:'1/-1',display:'grid',gap:16}}><div><h4 style={{margin:'12px 0 6px'}}>Details for your {profile.label.toLowerCase()} website</h4><p style={{fontSize:12,color:'#667',margin:0}}>Add only confirmed product information. These details appear on your website and in shop search.</p></div><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:15}}>
    <label style={fieldStyle}>Department<select style={inputStyle} value={value.catalogCategory || ''} onChange={e => update('catalogCategory',e.target.value)}><option value="">Choose a department</option>{[...new Set([...profile.departments,value.catalogCategory].filter(Boolean))].map(d => <option key={d}>{d}</option>)}</select></label>
    <label style={fieldStyle}>Brand<input style={inputStyle} maxLength={100} value={value.brand || value.attributes?.find(a=>a.label.toLowerCase()==='brand')?.value || ''} onChange={e => onChange({...value,brand:e.target.value,attributes:(value.attributes||[]).filter(a=>a.label.toLowerCase()!=='brand')})}/></label>
    {!hideUnit&&<label style={fieldStyle}>Selling unit / pack<input style={inputStyle} maxLength={80} value={value.unit || ''} placeholder="e.g. 500 g, pair, copy" onChange={e => update('unit',e.target.value)}/></label>}
    <label style={fieldStyle}>MRP (optional)<input style={inputStyle} type="number" min="0" value={value.mrp ?? ''} onChange={e => update('mrp',e.target.value)}/></label>
    <label style={fieldStyle}>How customers buy<select style={inputStyle} value={value.saleMode || 'purchase'} onChange={e => update('saleMode',e.target.value)}><option value="purchase">Order request or visit store</option><option value="enquiry">Enquiry / quotation only</option></select></label>
    {labels.map(label => <label key={label} style={fieldStyle}>{label}<input style={inputStyle} maxLength={500} value={value.attributes?.find(a => a.label === label)?.value || ''} onChange={e => attribute(label,e.target.value)}/></label>)}
  </div><ProductGallery photos={value.gallery||[]} onChange={gallery=>onChange(current=>({...current,gallery}))} onBusyChange={onGalleryBusyChange}/>{familyFor(category) === 'pharmacy' && <p style={{fontSize:12}}>Mark prescription medicines as “Enquiry / quotation only” so customers contact your pharmacy.</p>}</div>;
}
