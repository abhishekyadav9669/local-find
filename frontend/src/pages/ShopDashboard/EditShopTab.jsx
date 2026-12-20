import {useFeedbackState} from '../../feedback/useFeedbackState';
import {useEffect,useState} from 'react';
import {shopApi} from './shopApi';
import ShopLocationPicker from '../../maps/ShopLocationPicker';
import {shopPoint} from '../../maps/location';
import WorkspaceScreen from '../../workspace/WorkspaceScreen';
import useUnsavedChanges from '../../workspace/useUnsavedChanges';
import {useWorkspace} from '../../workspace/context';
const groups=[
  {title:'Your store identity',hint:'Your shop name, owner and business category.',fields:[['shopName','Shop name','text',true],['ownerName','Owner name','text',true]]},
  {title:'Contact & store hours',hint:'Help customers reach you at the right time.',fields:[['whatsapp','WhatsApp / mobile number','tel',true],['openTime','Opening time','time',true],['closeTime','Closing time','time',true]]},
  {title:'Visit your store',hint:'Your complete address helps customers plan a visit.',fields:[['address','Street address','text',true],['city','City','text',true],['state','State','text',true],['pincode','PIN code','text',true]]},
  {title:'Business information',hint:'Add applicable registration details.',fields:[['gstNumber','GST number (optional)','text',false],['fssaiNumber','FSSAI number (optional)','text',false]]}
];
export default function EditShopTab({shop,onShopUpdated,onBack}) {
  const [form,setForm]=useState(()=>({...Object.fromEntries(['shopName','ownerName','category','description','whatsapp','openTime','closeTime','address','city','state','pincode','gstNumber','fssaiNumber'].map(key=>[key,shop[key]??''])),latitude:shopPoint(shop)?.lat??'',longitude:shopPoint(shop)?.lng??''}));
  const [savedForm,setSavedForm]=useState(()=>JSON.stringify(form));
  const {confirmLeave}=useWorkspace();
  const [categories,setCategories]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useFeedbackState('error',''),[notice,setNotice]=useFeedbackState('success','');
  const {markSaved}=useUnsavedChanges(savedForm!==JSON.stringify(form),busy);
  useEffect(()=>{const c=new AbortController();shopApi('/categories',{signal:c.signal}).then(data=>setCategories(data.map(c=>c.name))).catch(()=>{});return()=>c.abort();},[]);
  const save=async e=>{e.preventDefault();setBusy(true);setError('');setNotice('');try{const result=await shopApi('/shop/update/'+shop._id,{method:'PUT',body:form});onShopUpdated(result);setSavedForm(JSON.stringify(form));markSaved();setNotice('Shop details saved.');}catch(e){setError(e.message);}finally{setBusy(false);}};
  return <WorkspaceScreen section="Shop overview" title="Shop profile" description="Manage your business information, contact details and shop location." onBack={onBack}>{error&&<p className="sd-notice error" role="alert">{error}</p>}{notice&&<p className="sd-notice" role="status">{notice}</p>}<div className="sd-form-shell"><aside className="sd-form-intro"><span className="sd-kicker">SHOP DETAILS</span><h2>Business information</h2><p>Your store information appears on your website. Customers use it to call, visit and plan their purchase.</p><p>Your website address: {shop.subdomain}.localfind.in</p></aside><form className="sd-form" onSubmit={save}><fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}><div className="sd-fields">{groups.map((g,index)=><div key={g.title} className="sd-profile-group"><div className="sd-form-section"><span>0{index+1} / STORE DETAILS</span><h3>{g.title}</h3><p>{g.hint}</p></div><div className="sd-fields">{g.fields.map(([key,label,type,required])=><label key={key}>{label}<input name={key} type={type} required={required} value={form[key]} maxLength={key==='whatsapp'?10:key==='pincode'?6:180} pattern={key==='whatsapp'?'[0-9]{10}':key==='pincode'?'[0-9]{6}':undefined} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}/></label>)}{index===0&&<><label>Shop category<select value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))}>{[...new Set([form.category,...categories])].filter(Boolean).map(c=><option key={c}>{c}</option>)}</select></label><label className="sd-span-all">About your store<textarea rows={4} maxLength={3000} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))}/></label></>}</div></div>)}</div><ShopLocationPicker value={{lat:form.latitude,lng:form.longitude}} onChange={p=>setForm(f=>({...f,latitude:p.lat,longitude:p.lng,...Object.fromEntries(["address","city","state","pincode"].filter(k=>p[k]).map(k=>[k,p[k]]))}))}/><div className="sd-form-actions"><button type="button" className="sd-secondary" disabled={busy} onClick={()=>{if(confirmLeave()){markSaved();onBack();}}}>Cancel</button><button className="sd-primary" type="submit">{busy?'Saving…':'Save shop details'}</button></div></fieldset></form></div></WorkspaceScreen>;
}
