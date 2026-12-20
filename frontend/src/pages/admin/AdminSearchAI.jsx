import {useState} from 'react';
import {adminApi,date,Feedback,Load,useAction,useAdminData} from './AdminKit';
import useUnsavedChanges from '../../workspace/useUnsavedChanges';
import AdminFeatureReport from './AdminFeatureReport';
import {featureLabels,resultLabels} from './featureLabels';

const features={
  photo_search:'Image recognition and image-based nearby lookups count toward the limit.',
  shopping_assistant:'Each chat message counts toward the limit.',
  business_assistant:'Shop chat messages and direct demand requests count toward the limit.',
};

function Policy({initial,reload}) {
  const [policy,setPolicy]=useState(initial.policy);
  const [saved,setSaved]=useState(initial);
  const action=useAction();
  const dirty=JSON.stringify(policy)!==JSON.stringify(saved.policy);
  const {markSaved}=useUnsavedChanges(dirty,action.busy);
  const change=(feature,next)=>setPolicy(current=>({...current,[feature]:{...current[feature],...next}}));
  return <section className="ad-panel"><h2>Feature controls</h2>
    <p className="ad-muted">Limits apply per account and reset at midnight IST.</p>
    <form className="ad-form" onSubmit={event=>{
      event.preventDefault();
      action.run(async()=>{
        const next=await adminApi('/features/settings',{method:'PUT',body:{policy,revision:saved.revision},feedback:false});
        setSaved(next);
        setPolicy(next.policy);
        markSaved();
      },'Search and AI settings saved.');
    }}>
      <Feedback {...action}/>
      <fieldset disabled={action.busy}>{Object.entries(features).map(([id,hint])=><div key={id} className="ad-feature-row">
        <div><h3>{featureLabels[id]}</h3><p className="ad-muted">{hint}</p></div>
        <label>Availability<select aria-label={featureLabels[id]+' availability'} value={String(policy[id].enabled)}
          onChange={event=>change(id,{enabled:event.target.value==='true'})}>
          <option value="true">Enabled</option><option value="false">Off</option>
        </select></label>
        <label>Daily limit<input aria-label={featureLabels[id]+' daily limit'} type="number" required min="1" max="1000"
          value={policy[id].dailyLimit} onChange={event=>change(id,{dailyLimit:event.target.valueAsNumber||''})}/></label>
      </div>)}
      <div className="ad-actions"><button className="ad-primary" disabled={!dirty}>Save controls</button>
        <button type="button" className="ad-secondary" onClick={()=>{if(!dirty||window.confirm('Discard your changes and reload current settings?')){markSaved();reload();}}}>Reload settings</button></div>
      </fieldset>
    </form>
  </section>;
}

function readPhoto(file) {
  if (!file||file.size>4*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP file up to 4 MB.');
  }
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('This photo could not be opened.'));
    reader.readAsDataURL(file);
  });
}

function ProviderChecks({initial}) {
  const [feature,setFeature]=useState('photo_search');
  const [tests,setTests]=useState(initial.tests);
  const [file,setFile]=useState(null);
  const action=useAction();
  const test=kind=>action.run(async()=>{
    const result=await adminApi('/features/test',{method:'POST',feedback:false,body:{
      kind,feature:kind==='photo'?'photo_search':feature,...(kind==='photo'&&{image:await readPhoto(file)}),
    }});
    setTests(previous=>({...previous,[result.operation]:result}));
  },'');
  return <section className="ad-panel"><h2>Gemini checks</h2>
    <div className="ad-table-scroll"><table className="ad-table">
      <thead><tr><th>Feature</th><th>Backend setup</th><th>Last connection test</th></tr></thead>
      <tbody>{Object.entries(initial.health).map(([id,config])=><tr key={id}>
        <td data-label="Feature">{featureLabels[id]}</td><td data-label="Backend setup">{config.configured?'Configured':'Setup required'} <small>{config.model}</small></td>
        <td data-label="Last connection test">{tests[id]?<>{resultLabels[tests[id].code]} <small>{date(tests[id].at)}</small></>:'Pending test'}</td>
      </tr>)}</tbody>
    </table></div>
    <Feedback {...action}/>
    <div className="ad-filters"><label>Feature<select value={feature} onChange={event=>setFeature(event.target.value)}>
      {Object.keys(features).map(id=><option key={id} value={id}>{featureLabels[id]}</option>)}
    </select></label><button type="button" className="ad-secondary" disabled={action.busy} onClick={()=>test('connection')}>Test Gemini connection</button></div>
    <div className="ad-filters"><label>Sample product photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>setFile(event.target.files[0]||null)}/></label>
      <button type="button" className="ad-secondary" disabled={action.busy||!file} onClick={()=>test('photo')}>Test photo recognition</button></div>
    {tests.photo_recognition&&<p role="status">{resultLabels[tests.photo_recognition.code]} · {date(tests.photo_recognition.at)}
      {tests.photo_recognition.item&&' · '+tests.photo_recognition.item.name}</p>}
  </section>;
}

export default function AdminSearchAI() {
  const {data,error,reload}=useAdminData('/features/settings');
  const [generation,setGeneration]=useState(0);
  const refresh=()=>{reload();setGeneration(value=>value+1);};
  if (!data) return <Load error={error} reload={refresh}/>;
  return <>
    <Policy key={data.revision+':'+generation} initial={data} reload={refresh}/>
    <ProviderChecks initial={data}/>
    <AdminFeatureReport group="search" title="Search and assistant activity"/>
  </>;
}

