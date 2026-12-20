import {useFeedbackState} from '../../feedback/useFeedbackState';
import {useEffect,useState} from 'react';
import {customerApi} from '../../auth/customerSession';
import {Load,useAction,Feedback} from './AdminKit';
import useUnsavedChanges from '../../workspace/useUnsavedChanges';
import cleanupPresets from '../../../../shared/photoCleanupPresets.json';
import '../ShopDashboard/photo-studio.css';
export default function AdminPhotoStudio(){
  const [data,setData]=useState(null),[error,setError]=useFeedbackState('error',''),[revision,setRevision]=useState(0);
  useEffect(()=>{const c=new AbortController();customerApi('/photo-studio/settings',{signal:c.signal}).then(setData).catch(e=>{if(e.name!=='AbortError')setError(e.message);});return()=>c.abort();},[revision,setError]);
  const reload=()=>{setError('');setRevision(v=>v+1);};
  return <section className="ad-panel"><h2>Product photo studio</h2><p className="ad-muted">Manage AI photo editing, background cleanup and the daily allowance for each shop.</p>{!data?<Load error={error} reload={reload}/>:<PhotoSettings key={JSON.stringify(data)} initial={data} refresh={reload}/>}</section>;
}
function PhotoSettings({initial,refresh}){
  const [form,setForm]=useState({...initial,aiEnabled:initial.aiEnabled??true}),[savedForm,setSavedForm]=useState(()=>JSON.stringify({...initial,aiEnabled:initial.aiEnabled??true})),action=useAction();
  const {markSaved}=useUnsavedChanges(savedForm!==JSON.stringify(form),action.busy);
  const ai=initial.ai;
  const providerLabel=ai?.providerLabel||'AI image service';
  return <form className="ad-form" onSubmit={async e=>{e.preventDefault();if(await action.run(()=>customerApi('/photo-studio/settings',{method:'PUT',body:form}),'Photo studio settings saved.')){setSavedForm(JSON.stringify(form));markSaved();}}}>
    <Feedback {...action}/>
    <div className="ad-photo-status">
      <div><strong>{providerLabel} · {ai?.configured?'Credentials configured':'Setup required'}</strong><p>{ai?.configured?`${ai.model} · The provider checks model access and quota when a shopkeeper creates a preview.`:ai?.configurationError||'Add an API key with image-model access in the backend settings.'}</p></div>
      <div><strong>Background cleanup · {initial.ready?'Ready':'Setup required'}</strong><p>{initial.ready?'Runs on this server. No external image service or API credits required.':'Run npm run setup-photos in the backend to install the local background-removal model.'}</p></div>
    </div>
    <details className="ad-photo-setup"><summary>Connect the AI image service</summary>
      <ol>
        <li>For <a href="https://developers.cloudflare.com/workers-ai/get-started/rest-api/" target="_blank" rel="noreferrer">Cloudflare Workers AI</a>, select the Workers Free plan and set <code>PHOTO_AI_PROVIDER=cloudflare</code>, <code>CLOUDFLARE_ACCOUNT_ID</code> and <code>CLOUDFLARE_AI_API_TOKEN</code> in <code>backend/.env</code>. FLUX.2 Klein 4B uses the account's daily Workers AI allocation.</li>
        <li>For <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer">Google Gemini</a>, set <code>PHOTO_AI_PROVIDER=gemini</code> and add your <code>GEMINI_API_KEY</code> in <code>backend/.env</code>. The Google AI project needs billing and access to the image model.</li>
        <li>For <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">OpenAI</a>, set <code>PHOTO_AI_PROVIDER=openai</code> and add your <code>OPENAI_API_KEY</code> in the same file. Keep API keys on the backend.</li>
        <li>Restart the backend, then <button type="button" className="ad-text-button" disabled={action.busy||savedForm!==JSON.stringify(form)} onClick={refresh}>refresh service status</button>.</li>
      </ol>
    </details>
    <fieldset disabled={action.busy}>
      <label>Photo studio availability<select value={String(form.enabled)} onChange={e=>setForm({...form,enabled:e.target.value==='true'})}><option value="true">Enabled for shopkeepers</option><option value="false">Turned off</option></select></label>
      <label>AI photo editing<select value={String(form.aiEnabled)} onChange={e=>setForm({...form,aiEnabled:e.target.value==='true'})}><option value="true">Allow AI presets and custom prompts</option><option value="false">Background cleanup only</option></select><small>AI previews count towards your provider's quota.</small></label>
      <label>Daily previews per shop<input type="number" required min="1" max="500" value={form.dailyLimit} onChange={e=>setForm({...form,dailyLimit:Number(e.target.value)})}/><small>Shared by AI editing and background cleanup. Resets at midnight, India time. Failed requests return the shop’s allowance; provider billing follows the provider’s rules.</small></label>
      <div><p>Background cleanup styles</p>{cleanupPresets.map(({id,name})=><label key={id} style={{display:'flex',alignItems:'center',gap:10,marginBottom:10}}><input type="checkbox" style={{width:18,height:18}} checked={form.styles.includes(id)} onChange={e=>setForm({...form,styles:e.target.checked?[...form.styles,id]:form.styles.filter(s=>s!==id)})}/>{name}</label>)}</div>
      <button className="ad-primary" disabled={!form.styles.length}>{action.busy?'Saving…':'Save photo settings'}</button>
    </fieldset>
  </form>;
}
