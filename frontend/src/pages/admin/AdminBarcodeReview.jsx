import {useState} from 'react';
import {adminApi,Badge,date,Drawer,Feedback,Load,Pages,useAction,useAdminData} from './AdminKit';
import useUnsavedChanges from '../../workspace/useUnsavedChanges';

const base='/features/barcodes';
const pack=row=>[row.options,row.unit].filter(Boolean).join(' · ');

function ReviewNote({selected,close,refresh}) {
  const [note,setNote]=useState('');
  const action=useAction();
  const {markSaved}=useUnsavedChanges(Boolean(note.trim()),action.busy);
  const resolving=Boolean(selected.flag);
  return <Drawer section="Barcode review" title={resolving?'Resolve review':'Flag barcode mapping'} close={close}>
    <h3>{selected.productName||selected.name}</h3>
    <p>{[selected.barcode,selected.pack||pack(selected)].filter(Boolean).join(' · ')}</p>
    <Feedback {...action}/>
    <form className="ad-form" onSubmit={async event=>{
      event.preventDefault();
      const saved=await action.run(()=>resolving
        ? adminApi(base+'/flags/'+selected.flag+'/resolve',{method:'PUT',body:{resolution:note.trim()},feedback:false})
        : adminApi(base+'/flags',{method:'POST',body:{
          barcode:selected.barcode,productId:selected.productId,variantId:selected.variantId,reason:note.trim(),
        },feedback:false}),'');
      if(saved){markSaved();close();refresh();}
    }}>
      <label>{resolving?'Resolution':'Reason for review'}<textarea required value={note} maxLength={300} rows={4}
        onChange={event=>setNote(event.target.value)} disabled={action.busy}/></label>
      <button className="ad-primary" disabled={action.busy||!note.trim()}>{resolving?'Resolve review':'Flag mapping'}</button>
    </form>
  </Drawer>;
}

export default function AdminBarcodeReview() {
  const [input,setInput]=useState('');
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState('Open');
  const [page,setPage]=useState(1);
  const [flagPage,setFlagPage]=useState(1);
  const [selected,setSelected]=useState(null);
  const [notice,setNotice]=useState('');
  const lookup=useAdminData(query?base+'/lookup?'+new URLSearchParams({barcode:query,page}):null);
  const reviews=useAdminData(base+'/flags?'+new URLSearchParams({status,page:flagPage}));
  return <>
    <section className="ad-panel">
      <form className="ad-form" onSubmit={event=>{event.preventDefault();setPage(1);setQuery(input.trim());lookup.reload();}}>
        <div className="ad-filters"><label>Barcode<input required inputMode="numeric" maxLength={14} pattern="([0-9]{8}|[0-9]{12,14})"
          value={input} placeholder="Enter the GTIN on the pack" onChange={event=>setInput(event.target.value.replace(/\D/g,''))}/></label>
          <button className="ad-primary">Find listings</button></div>
      </form>
      <Feedback notice={notice}/>
      {query&&(!lookup.data?<Load error={lookup.error} reload={lookup.reload}/>:
        <>
          {!lookup.data.items.length&&<p className="ad-empty">No listings match this barcode.</p>}
          {lookup.data.items.map(row=><div className="ad-list-row" key={row.productId+':'+row.variantId}>
            <div><strong>{row.name}</strong><small>{[row.brand,pack(row),row.shop?.shopName,row.shop?.city].filter(Boolean).join(' · ')}</small></div>
            {row.flagged?<Badge value="Open"/>:<button type="button" className="ad-secondary"
              onClick={()=>setSelected({...row,barcode:lookup.data.barcode})}>Flag mapping</button>}
          </div>)}
          {lookup.data.pages>1&&<Pages data={lookup.data} page={page} setPage={setPage}/>}
        </>)}
    </section>
    <section className="ad-panel">
      <div className="ad-panel-heading"><h2>Mapping reviews</h2><button type="button" className="ad-secondary" onClick={reviews.reload}>Refresh</button></div>
      <div className="ad-filters"><label>Status<select value={status} onChange={event=>{setStatus(event.target.value);setFlagPage(1);}}>
        <option>Open</option><option>Resolved</option>
      </select></label></div>
      {!reviews.data?<Load error={reviews.error} reload={reviews.reload}/>:<>
        {!reviews.data.items.length&&<p className="ad-empty">No reviews in this view.</p>}
        {reviews.data.items.map(flag=><div className="ad-list-row" key={flag._id}>
          <div><strong>{flag.productName}</strong><small>{[flag.shopId?.shopName,flag.barcode,flag.pack,date(flag.createdAt)].filter(Boolean).join(' · ')}</small>
            <p>{flag.reason}</p>{flag.resolution&&<p>{flag.resolution}</p>}</div>
          {flag.status==='Open'?<button className="ad-secondary" type="button" onClick={()=>setSelected({...flag,flag:flag._id})}>Resolve</button>:<Badge value="Resolved"/>}
        </div>)}
        {reviews.data.pages>1&&<Pages data={reviews.data} page={flagPage} setPage={setFlagPage}/>}
      </>}
    </section>
    {selected&&<ReviewNote selected={selected} close={()=>setSelected(null)} refresh={()=>{
      setNotice(selected.flag?'Barcode review resolved.':'Barcode mapping flagged.');
      lookup.reload();reviews.reload();
    }}/>}
  </>;
}

