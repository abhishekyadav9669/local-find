import {useFeedbackState} from '../../feedback/useFeedbackState';
import {useCallback,useEffect,useRef,useState} from 'react';
import ProductFacts from '../../website/ProductFacts';
import WorkspaceScreen from '../../workspace/WorkspaceScreen';
import WorkspaceModal from '../../workspace/WorkspaceModal';
import useUnsavedChanges from '../../workspace/useUnsavedChanges';
import {useWorkspace} from '../../workspace/context';
import {emptyProduct} from '../../variants/productDefaults';
import {shopApi} from './shopApi';
import PhotoStudio from './PhotoStudio';
import BarcodeField from '../../shopping/BarcodeField';
import VariantEditor from '../../variants/VariantEditor';
import {pendingStock,queueStock,savedProducts,savePendingStock,saveProducts,showPending} from './offlineStore';
const productBarcodes=product=>{const values=product.variants?.length?product.variants.map(variant=>variant.barcode):[product.barcode];return values.filter(code=>code?.trim()).map(code=>code.trim().padStart(14,'0'));};
const initialForm=()=>({...emptyProduct(),stockQuantity:'',stockRevision:0});
export default function ProductsTab({shopId,category}) {
  const [photoBusy,setPhotoBusy]=useState(false);
  const [galleryBusy,setGalleryBusy]=useState(false);
  const [variantsPending,setVariantsPending]=useState(false);
  const [syncError,setSyncError]=useState('');
  const [offline,setOffline]=useState(!navigator.onLine);
  const [pending,setPending]=useState([]);
  const [syncing,setSyncing]=useState(false);
  const syncRef=useRef(false);
  const [products,setProducts]=useState([]),[form,setForm]=useState(initialForm),[editingId,setEditingId]=useState(null),[showForm,setShowForm]=useState(false),[stockEdit,setStockEdit]=useState(null),[stockValue,setStockValue]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useFeedbackState('error',''),[notice,setNotice]=useFeedbackState('success',''),[query,setQuery]=useState(''),[loading,setLoading]=useState(true);
  const [savedForm,setSavedForm]=useState(()=>JSON.stringify(initialForm()));
  const {confirmLeave}=useWorkspace();
  const {markSaved}=useUnsavedChanges((showForm&&JSON.stringify(form)!==savedForm)||(stockEdit&&String(stockValue)!==String(stockEdit.stockQuantity??'')),busy||photoBusy||galleryBusy);
  const load=useCallback(async()=>{
    const items=await shopApi('/products/'+shopId);
    await saveProducts(shopId,items).catch(()=>{});
    const changes=await pendingStock(shopId).catch(()=>[]);
    setPending(changes);setProducts(showPending(items,changes));setOffline(false);
    return items;
  },[shopId]);
  const syncStock=useCallback(async()=>{
    if(syncRef.current||!navigator.onLine)return;
    syncRef.current=true;setSyncing(true);
    try{
      let changes=await pendingStock(shopId);
      if(!changes.some(change=>change.state==='queued'))return;
      const live=await shopApi('/products/'+shopId);
      for(const change of [...changes]){
        if(change.state!=='queued')continue;
        const current=live.find(product=>product._id===change.productId);
        if(!current||current.stockRevision!==change.baseRevision){
          changes=changes.map(item=>item.productId===change.productId?{...item,state:'conflict'}:item);
        }else{
          try{
            await shopApi('/products/'+change.productId+'/stock-quantity',{method:'PUT',body:{stockQuantity:change.quantity,stockRevision:change.baseRevision}});
            changes=changes.filter(item=>item.productId!==change.productId);
          }catch(error){
            if(error.status!==409)throw error;
            changes=changes.map(item=>item.productId===change.productId?{...item,state:'conflict'}:item);
          }
        }
        await savePendingStock(shopId,changes);
        setPending(changes);
      }
      await load();
      if(changes.some(change=>change.state==='conflict'))setSyncError('Some stock changed online while you were offline. Review those quantities before publishing.');
      else setNotice('Offline stock changes synced to your website.');
    }catch(error){setSyncError(error.message||'Stock sync failed. We will retry when you reconnect.');}
    finally{syncRef.current=false;setSyncing(false);}
  },[load,shopId,setNotice]);
  useEffect(()=>{
    let active=true;
    const refresh=async()=>{
      try{
        if(!navigator.onLine)throw new TypeError('Offline');
        await load();if(active){setSyncError('');await syncStock();}
      }catch(error){
        if(!active)return;
        if(error.status){setSyncError(error.message);return;}
        setOffline(true);
        const cached=await savedProducts(shopId).catch(()=>null);
        const changes=await pendingStock(shopId).catch(()=>[]);
        if(active){setPending(changes);setProducts(showPending(cached||[],changes));setSyncError(cached?null:'No saved inventory yet. Open products online once to prepare offline access.');}
      }finally{if(active)setLoading(false);}
    };
    refresh();const timer=setInterval(()=>{if(navigator.onLine)refresh();},10000);
    window.addEventListener('online',refresh);
    const onOffline=()=>{setOffline(true);refresh();};window.addEventListener('offline',onOffline);
    return()=>{active=false;clearInterval(timer);window.removeEventListener('online',refresh);window.removeEventListener('offline',onOffline);};
  },[shopId,load,syncStock]);
  const reset=()=>{const next=initialForm();setVariantsPending(false);setGalleryBusy(false);setForm(next);setSavedForm(JSON.stringify(next));setEditingId(null);setShowForm(false);};
  const closeEditor=()=>{if(confirmLeave())reset();};
  const edit=p=>{const next={...emptyProduct(),...p,stockQuantity:p.stockQuantity??'',mrp:p.mrp??''};setVariantsPending(false);setGalleryBusy(false);setForm(next);setSavedForm(JSON.stringify(next));setEditingId(p._id);setShowForm(true);setStockEdit(null);setNotice('');setError('');};
  const save=async e=>{
    e.preventDefault();if(busy||photoBusy||galleryBusy)return;if(offline){setError('Reconnect to add or edit products. Offline mode supports stock counts only.');return;}if(variantsPending){setError('Generate the option combinations before saving this product.');return;}
    const codes=new Set(productBarcodes(form));
    const conflict=products.find(product=>product._id!==editingId&&productBarcodes(product).some(code=>codes.has(code)));
    if(conflict){setError('This barcode is already used by '+conflict.name+' in your shop. Check the pack before saving.');return;}
    setBusy(true);setError('');setNotice('');
    try{
      await shopApi('/products'+(editingId?'/'+editingId:''),{method:editingId?'PUT':'POST',body:{...form,shopId,price:Number(form.price),stockQuantity:Number(form.stockQuantity),gallery:(form.gallery||[]).map(url=>url.trim()).filter(Boolean),variants:(form.variants||[]).map(v=>({...v,price:Number(v.price),mrp:v.mrp===''||v.mrp==null?null:Number(v.mrp),stockQuantity:Number(v.stockQuantity)}))}});
      setNotice(editingId?'Product updated.':'Product added to your website.');markSaved();reset();await load();
    }catch(err){setError(err.message);if(err.status===409)try{const latest=await shopApi('/products/'+shopId);setProducts(latest);const current=latest.find(p=>p._id===editingId);if(current)setForm(f=>({...f,stockQuantity:current.stockQuantity??'',stockRevision:current.stockRevision,variants:(f.variants||[]).map(v=>({...v,stockQuantity:current.variants?.find(row=>row.id===v.id)?.stockQuantity??v.stockQuantity}))}));}catch{/* Keep the conflict visible until a fresh read succeeds. */}}finally{setBusy(false);}
  };
  const updateStock=async e=>{
    e.preventDefault();if(busy)return;setBusy(true);setError('');setNotice('');
    try{
      const quantity=Number(stockValue);
      if(!navigator.onLine||offline){
        const changes=await queueStock(shopId,stockEdit,quantity);setPending(changes);setProducts(items=>showPending(items,changes));setStockEdit(null);setNotice('Stock saved on this device. It will sync when you reconnect and open the dashboard.');return;
      }
      await shopApi('/products/'+stockEdit._id+'/stock-quantity',{method:'PUT',body:{stockQuantity:quantity,stockRevision:stockEdit.stockRevision}});
      const changes=(await pendingStock(shopId)).filter(item=>item.productId!==stockEdit._id);await savePendingStock(shopId,changes);setPending(changes);
      setStockEdit(null);setNotice('Stock updated. Your website now shows the available quantity.');await load();
    }catch(err){
      if(!err.status){try{const changes=await queueStock(shopId,stockEdit,Number(stockValue));setPending(changes);setProducts(items=>showPending(items,changes));setOffline(true);setStockEdit(null);setNotice('Connection lost. Stock saved on this device for later sync.');}catch(storageError){setError(storageError.message);}return;}
      setError(err.message);if(err.status===409)await load().catch(()=>{});
    }finally{setBusy(false);}
  };
  const pause=async p=>{if(offline)return;setBusy(true);setError('');try{await shopApi('/products/'+p._id+'/stock',{method:'PUT',body:{stockRevision:p.stockRevision}});setNotice(p.stockPaused?'Product is available again.':'Product sales paused.');await load();}catch(e){setError(e.message);await load().catch(()=>{});}finally{setBusy(false);}};
  const remove=async p=>{if(offline)return;if(!window.confirm('Delete '+p.name+' from your catalogue?'))return;setBusy(true);setError('');try{await shopApi('/products/'+p._id,{method:'DELETE'});setNotice('Product deleted.');await load();}catch(e){setError(e.message);}finally{setBusy(false);}};
  const unset=products.filter(p=>p.stockQuantity===null).length;
  const low=products.filter(p=>p.stockQuantity>0&&p.stockQuantity<=5).length;
  const out=products.filter(p=>p.stockQuantity===0).length;
  const update=(key,value)=>setForm(f=>({...f,[key]:value}));
  const productEditor=showForm&&<div className="sd-form-shell"><form className="sd-form" onSubmit={save}><fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}><div className="sd-fields">
      <label className="sd-span-all">Product name<input autoFocus required maxLength={180} value={form.name} onChange={e=>update('name',e.target.value)} placeholder="e.g. Tata Salt 1 kg"/></label>
      <PhotoStudio key={editingId||'new-product'} shopId={shopId} productId={editingId} productName={form.name} productCategory={form.category||category} value={form} onChange={photo=>setForm(f=>({...f,...photo}))} onBusyChange={setPhotoBusy}/>
      <div className="sd-form-section"><h3>Price & stock</h3></div>
      <label>Price (₹)<input readOnly={form.variants?.length>0} type="number" required min="0" step="0.01" value={form.price} onChange={e=>update('price',e.target.value)}/></label>
      <label>Stock quantity<input type="number" aria-label="Stock quantity" readOnly={form.variants?.length>0} required min="0" max="999999" step="1" inputMode="numeric" value={form.stockQuantity} onChange={e=>update('stockQuantity',e.target.value)} placeholder="Enter available units"/><span className="sd-form-hint">{form.variants?.length?'Total across variants. Update each combination below.':'Zero marks this product out of stock. Count only units available to sell.'}</span></label>
      <label>Selling unit<input maxLength={80} value={form.unit} onChange={e=>update('unit',e.target.value)} placeholder="e.g. 500 g pack, pair, piece"/></label>
      {!form.variants?.length && <BarcodeField value={form.barcode} onChange={value=>update('barcode',value)}/>}
      <div className="sd-form-section"><h3>Product details</h3></div>
      <label className="sd-span-all">Description<textarea maxLength={5000} rows={3} value={form.description} onChange={e=>update('description',e.target.value)}/></label>
      <ProductFacts key={editingId||'new-product'} category={category} value={form} onChange={setForm} hideUnit onGalleryBusyChange={setGalleryBusy}/><VariantEditor key={editingId||'new'} category={category} value={form} onChange={setForm} onPendingChange={setVariantsPending}/>
    </div><div className="sd-form-actions"><button className="sd-secondary" type="button" onClick={closeEditor}>Cancel</button><button className="sd-primary" type="submit" disabled={photoBusy||galleryBusy||variantsPending}>{busy?'Saving…':galleryBusy?'Preparing photos…':editingId?'Save product changes':'Add product'}</button></div></fieldset></form></div>;
  if(showForm)return <WorkspaceScreen section="Products & stock" title={editingId?'Edit product':'Add product'} description="Enter product information, photos, pricing and stock." onBack={reset}>{error&&<p className="sd-notice error" role="alert">{error}</p>}{notice&&<p className="sd-notice" role="status">{notice}</p>}{productEditor}</WorkspaceScreen>;
  return <section><div className="sd-page-heading"><div><span className="sd-kicker">INVENTORY</span><h1>Products & stock</h1><p>Manage products, prices and available stock.</p></div><button className="sd-primary" disabled={busy||offline} onClick={()=>{if(showForm)reset();else{setForm(initialForm());setEditingId(null);setStockEdit(null);setShowForm(true);}setError('');setNotice('');}}>{showForm?'Close form':'+ Add product'}</button></div>
    <div className="sd-metrics">{[['Products',products.length,'In your catalogue'],['Low stock',low,'5 units or fewer'],['Out of stock',out,'Restock to accept orders'],['Count needed',unset,'Set an opening quantity']].map(([label,value,hint])=><div className="sd-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>)}</div>
    {pending.length>0&&<div className="sd-notice info" role="status"><strong>{pending.length} stock {pending.length===1?'change':'changes'} saved on this device</strong> · {syncing?'Syncing now…':offline?'Will sync after reconnect.':'Waiting to sync or review.'}{pending.some(change=>change.state==='conflict')&&<p>{pending.filter(change=>change.state==='conflict').map(change=>change.name).join(', ')}: online count changed. Tap Update stock to review it. <button type="button" className="sd-text-button" onClick={async()=>{const remaining=pending.filter(change=>change.state!=='conflict');await savePendingStock(shopId,remaining);setPending(remaining);await load().catch(()=>{});}}>Discard review changes</button></p>}</div>}
    {(error||syncError)&&<p className="sd-notice error" role="alert">{error||syncError}</p>}{notice&&<p className="sd-notice" role="status">{notice}</p>}{unset>0&&<p className="sd-notice info">Set stock quantities for {unset} existing {unset===1?'product':'products'}. Customers can order an item after you enter its available count.</p>}
    {stockEdit&&<WorkspaceModal title="Update stock" onClose={()=>setStockEdit(null)}><form className="sd-stock-form" aria-label={'Update stock for '+stockEdit.name} onSubmit={updateStock}><div><h3>{stockEdit.name}</h3><p>{stockEdit.offlineStock==='conflict'?`Website count: ${stockEdit.serverStockQuantity??'not set'}. Your saved offline count: ${stockEdit.stockQuantity}. Check the shelf before saving a final count.`:`Current available stock: ${stockEdit.stockQuantity??'Count not set'}. Enter the new available count after a sale or restock.`}</p></div><label>New available quantity<input type="number" autoFocus min="0" max="999999" step="1" required value={stockValue} disabled={busy} onChange={e=>setStockValue(e.target.value)}/></label><div className="dw-dialog-actions"><button type="button" className="sd-secondary" disabled={busy} onClick={()=>{if(confirmLeave())setStockEdit(null);}}>Cancel</button><button className="sd-primary" disabled={busy}>{busy?'Updating…':'Save stock'}</button></div></form></WorkspaceModal>}
    <div className="sd-panel"><div className="sd-toolbar"><input className="sd-search" aria-label="Search inventory" placeholder="Find a product or brand…" value={query} onChange={e=>setQuery(e.target.value)}/><span>{offline?'Saved inventory · changes are not yet public':'Available counts refresh every 10 seconds'}</span></div>
<div className="sd-table-wrap"><table className="sd-table"><thead><tr><th>Product</th><th>Price</th><th>Available stock</th><th>Status</th><th>Manage</th></tr></thead><tbody>{products.filter(p=>(p.name+' '+(p.brand||'')).toLowerCase().includes(query.toLowerCase())).map(p=><tr key={p._id}><td data-label="Product"><div className="sd-product-name">{p.imageUrl&&<img src={p.imageUrl} alt=""/>}<div><strong>{p.name}</strong><small>{p.unit || 'Piece'}{p.brand?' · '+p.brand:''}</small>{p.variants?.length>0&&<span className="pv-variant-meta">{p.variants.length} option combinations</span>}</div></div></td><td data-label="Price">₹{p.price}</td><td data-label="Available stock" className="sd-stock-number">{p.stockQuantity??'—'}<small>{p.stockQuantity===null?'Set quantity':p.unit || 'units'}</small></td><td data-label="Status"><span className={'sd-badge '+(p.offlineStock?'unset':p.stockQuantity===null?'unset':!p.inStock?'out':p.stockQuantity<=5?'low':'')}>{p.offlineStock==='conflict'?'Review offline count':p.offlineStock==='queued'?'Pending sync':p.stockQuantity===null?'Count needed':p.stockPaused?'Sales paused':p.stockQuantity===0?'Out of stock':p.stockQuantity<=5?'Low stock':'In stock'}</span></td><td data-label="Manage"><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="sd-text-button" disabled={busy} onClick={()=>{if(p.variants?.length){if(offline){setError('Variant stock needs an internet connection.');return;}edit(p);setNotice('Update the counted stock for each option combination, then save.');return;}setStockEdit(p);setStockValue(p.stockQuantity??'');reset();setNotice('');setError('');}} aria-label={'Update stock for '+p.name}>Update stock</button><button className="sd-text-button" disabled={busy||offline} onClick={()=>edit(p)} aria-label={'Edit '+p.name}>Edit</button><button className="sd-text-button" disabled={busy||offline||Boolean(p.offlineStock)||p.stockQuantity===null||p.stockQuantity===0} onClick={()=>pause(p)} aria-label={(p.stockPaused?'Resume':'Pause')+' sales for '+p.name}>{p.stockPaused?'Resume':'Pause'}</button><button className="sd-text-button sd-danger" disabled={busy||offline} onClick={()=>remove(p)} aria-label={'Delete '+p.name}>Delete</button></div></td></tr>)}</tbody></table></div>
      {loading&&<p role="status">Loading your inventory…</p>}{!loading&&products.filter(p=>(p.name+' '+(p.brand||'')).toLowerCase().includes(query.toLowerCase())).length===0&&<div className="sd-empty">{query?'No matching products.':'Add your first product to start your online collection.'}</div>}
    </div>
  </section>;
}
