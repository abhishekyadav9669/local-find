import {useFeedbackState} from '../../feedback/useFeedbackState';
import {useEffect,useRef,useState} from 'react';
import {customerApi} from '../../auth/customerSession';
import WorkspaceScreen from '../../workspace/WorkspaceScreen';
import useUnsavedChanges from '../../workspace/useUnsavedChanges';
export const adminApi=(path,options)=>customerApi('/admin'+path,options);
export const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(value||0);
export const date=value=>value?new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}):'Existing record';
export function useAdminData(path){
  const [value,setValue]=useState({path:null,data:null,error:''}),[revision,setRevision]=useState(0);
  useEffect(()=>{if(!path)return;const controller=new AbortController();adminApi(path,{signal:controller.signal}).then(data=>setValue({path,data,error:''})).catch(e=>{if(e.name!=='AbortError')setValue({path,data:null,error:e.message});});return()=>controller.abort();},[path,revision]);
  return {data:value.path===path?value.data:null,error:value.path===path?value.error:'',reload:()=>setRevision(v=>v+1)};
}
export function useAction(){
  const lock=useRef(false),[busy,setBusy]=useState(false),[error,setError]=useFeedbackState('error',''),[notice,setNotice]=useFeedbackState('success','');
  const run=async(fn,message='Changes saved.')=>{if(lock.current)return false;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn();setNotice(message);return true;}catch(e){setError(e.message);return false;}finally{lock.current=false;setBusy(false);}};
  return {busy,error,notice,run};
}
export function Feedback({error,notice}){return <>{error&&<p role="alert" className="ad-notice error">{error}</p>}{notice&&<p role="status" className="ad-notice">{notice}</p>}</>;}
export function Heading({eyebrow='PLATFORM WORKSPACE',title,children,action}){return <div className="ad-heading"><div><span className="ad-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{children}</p></div>{action}</div>;}
export function Badge({value}){return <span className={'ad-badge '+(['Suspended','Blocked','Cancelled','Hidden'].includes(value)?'bad':['Pending','Open','Draft'].includes(value)?'waiting':'')}>{value}</span>;}
export function Load({error,reload}){return <div className="ad-empty" role={error?'alert':'status'}>{error?<><p>{error}</p><button className="ad-secondary" onClick={reload}>Try again</button></>:'Loading current records…'}</div>;}
export function Pages({data,page,setPage}){return <div className="ad-pagination"><span>{data.total} records · Page {page} of {Math.max(1,data.pages)}</span><div><button className="ad-secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>← Previous</button><button className="ad-secondary" disabled={page>=data.pages} onClick={()=>setPage(page+1)}>Next →</button></div></div>;}
export function Drawer({title,section='Records',close,children}){
  return <div className="dw-detail-host"><WorkspaceScreen section={section} title={title} onBack={close}><div className="ad-panel dw-record-detail">{children}</div></WorkspaceScreen></div>;
}
export function ReasonForm({title,description,choices,initial,submit,busy,label='Apply change'}){
  const [status,setStatus]=useState(initial),[reason,setReason]=useState(''),[savedStatus,setSavedStatus]=useState(initial);
  const {markSaved}=useUnsavedChanges(Boolean(reason)||status!==savedStatus,busy);
  return <form className="ad-form ad-reason" onSubmit={async e=>{e.preventDefault();if(await submit(status,reason)){setReason('');setSavedStatus(status);markSaved();}}}><h3>{title}</h3><p>{description}</p><fieldset disabled={busy}>{choices&&<label>New status<select value={status} onChange={e=>setStatus(e.target.value)}>{choices.map(s=><option key={s}>{s}</option>)}</select></label>}<label>Reason for this change<textarea required maxLength={500} rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Explain the action for the activity record…"/></label><button className="ad-primary">{busy?'Applying…':label}</button></fieldset></form>;
}
