import {useFeedbackState} from '../feedback/useFeedbackState';
import {useEffect,useState} from 'react';
import {customerApi} from '../auth/customerSession';
import {addressFields,validPoint} from './location';
export default function LocationSearch({onSelect,label='Search an address',disabled=false}){
 const [query,setQuery]=useState(''),[items,setItems]=useState([]),[error,setError]=useFeedbackState('error',''),[busy,setBusy]=useState(false);
 useEffect(()=>{if(query.trim().length<3){setItems([]);return;}const controller=new AbortController();const timer=setTimeout(()=>customerApi('/map/autocomplete?input='+encodeURIComponent(query),{signal:controller.signal}).then(d=>{setItems(d.predictions||[]);setError('');}).catch(e=>{if(e.name!=='AbortError')setError('Address search is unavailable. You can choose a point on the map.');}),350);return()=>{clearTimeout(timer);controller.abort();};},[query]);
 const choose=async p=>{setBusy(true);setItems([]);setError('');try{const d=await customerApi('/map/details?place_id='+encodeURIComponent(p.place_id)),result=d.result||d,point=result.geometry?.location;if(!validPoint(point))throw Error('This address has no map point. Please choose another result.');onSelect({...addressFields(result),lat:Number(point.lat),lng:Number(point.lng),label:p.description});setQuery('');}catch(e){setError(e.message);}finally{setBusy(false);}};
 return <div className="lf-place-search"><label>{label}<input type="search" autoComplete="off" value={query} disabled={disabled||busy} placeholder="Search area, landmark or full address" onChange={e=>setQuery(e.target.value)}/></label>{items.length>0&&<div className="lf-place-results" role="listbox" aria-label="Address suggestions">{items.map(p=><button type="button" role="option" aria-selected="false" key={p.place_id} onClick={()=>choose(p)}>{p.description}</button>)}</div>}{busy&&<small role="status">Opening this address…</small>}{error&&<p className="lf-map-error" role="alert">{error}</p>}</div>;
}
