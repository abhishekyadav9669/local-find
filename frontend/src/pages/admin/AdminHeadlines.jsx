import {useState} from 'react';
import {customerApi} from '../../auth/customerSession';
import {useAdminData,useAction,Load,Feedback,Badge} from './AdminKit';
import WorkspaceModal from '../../workspace/WorkspaceModal';
import useUnsavedChanges from '../../workspace/useUnsavedChanges';
import {useWorkspace} from '../../workspace/context';
export default function Headlines(){
  const {data,error,reload}=useAdminData('/headlines');
  const [editing,setEditing]=useState(null),action=useAction();
  const {confirmLeave}=useWorkspace();
  const {markSaved}=useUnsavedChanges(Boolean(editing&&editing.text!==editing.original),action.busy);
  const update=(id,body,message)=>action.run(async()=>{await customerApi('/hero-texts/'+id,{method:'PUT',body});reload();},message);
  const save=async event=>{
    event.preventDefault();
    const success=await action.run(()=>customerApi('/hero-texts'+(editing.id?'/'+editing.id:''),{method:editing.id?'PUT':'POST',body:editing.id?{text:editing.text}:{text:editing.text,isActive:false}}),editing.id?'Headline updated.':'Headline draft saved.');
    if(success){markSaved();setEditing(null);reload();}
  };
  return <section className="ad-panel ad-headlines"><div className="ad-panel-heading"><div><h2>Rotating headlines</h2><p className="ad-muted">Manage the messages displayed in the homepage updates bar.</p></div><button className="ad-primary" disabled={action.busy} onClick={()=>setEditing({text:'',original:''})}>+ Add headline</button></div><Feedback {...action}/>{!data?<Load error={error} reload={reload}/>:<>{data.map(item=><div className="ad-list-row" key={item._id}><div><strong>{item.text}</strong><small>{item.isActive?'Published on Home':'Saved draft'}</small></div><Badge value={item.isActive?'Active':'Draft'}/><div className="ad-actions"><button className="ad-secondary" disabled={action.busy} onClick={()=>setEditing({id:item._id,text:item.text,original:item.text})}>Edit</button><button className="ad-text" disabled={action.busy} onClick={()=>update(item._id,{isActive:!item.isActive},item.isActive?'Headline returned to draft.':'Headline published.')}>{item.isActive?'Unpublish':'Publish'}</button></div></div>)}{!data.length&&<p className="ad-empty">No headlines yet. Add your first message.</p>}</>}{editing&&<WorkspaceModal title={editing.id?'Edit headline':'Add headline'} onClose={()=>setEditing(null)}><form className="ad-form" onSubmit={save}><fieldset disabled={action.busy}><label>Headline text<textarea autoFocus required rows={4} maxLength={280} value={editing.text} onChange={event=>setEditing({...editing,text:event.target.value})}/><small>Up to 280 characters. New messages are saved as drafts.</small></label><div className="ad-form-actions"><button type="button" className="ad-secondary" onClick={()=>{if(confirmLeave())setEditing(null);}}>Cancel</button><button className="ad-primary">{action.busy?'Saving…':editing.id?'Save changes':'Save draft'}</button></div></fieldset></form></WorkspaceModal>}</section>;
}
