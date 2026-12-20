import {useFeedbackState} from '../feedback/useFeedbackState';
import {useRef,useState,useCallback} from 'react';
import {customerApi} from '../auth/customerSession';
import MapCanvas from './MapCanvas';
import LocationSearch from './LocationSearch';
import {addressFields,locate,validPoint} from './location';
export default function ShopLocationPicker({value,onChange}){
 const [busy,setBusy]=useState(false),[error,setError]=useFeedbackState('error','');const change=useRef(onChange),sequence=useRef(0);change.current=onChange;
 const pin=useCallback(async p=>{const version=++sequence.current;change.current(p);setError('');try{const d=await customerApi(`/map/reverse-geocode?lat=${p.lat}&lng=${p.lng}`);if(sequence.current===version&&d.results?.[0])change.current({...p,...addressFields(d.results[0])});}catch{if(sequence.current===version)setError('Pin selected. Enter the complete shop address below.');}},[]);
 const gps=async()=>{setBusy(true);setError('');try{await pin(await locate());}catch(e){setError(e.message);}finally{setBusy(false);}};
 return <section className="lf-location-picker"><div className="lf-map-heading"><div><span>YOUR SHOP ON THE MAP</span><h3>Pin your exact entrance.</h3><p>Search your address, then click the map or drag the pin to your shop.</p></div></div><LocationSearch label="Find your shop address" disabled={busy} onSelect={p=>{++sequence.current;change.current(p);setError('');}}/><button className="lf-map-button" type="button" onClick={gps} disabled={busy}>{busy?'Finding location…':'Use my current location'}</button><MapCanvas editable point={validPoint(value)?value:null} onPick={pin} label="Shop entrance"/>{validPoint(value)?<p className="lf-pin-confirmed">Pin selected · {Number(value.lat).toFixed(6)}, {Number(value.lng).toFixed(6)}<small>Customers will be guided to this exact point. Save your shop details to confirm it.</small></p>:<p className="lf-map-help">Select a pin before saving. The initial map view is not a selected location.</p>}{error&&<p className="lf-map-error" role="status">{error}</p>}</section>;
}
