import {useFeedbackState} from '../feedback/useFeedbackState';
import {useEffect,useRef,useState} from 'react';
import {customerApi} from '../auth/customerSession';
import {validPoint} from './location';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import './maps.css';
export default function MapCanvas({point,origin,geometry,onPick,editable=false,label='Shop location'}){
 const container=useRef(),instance=useRef(),markers=useRef([]),pick=useRef(onPick),[ready,setReady]=useState(0),[attempt,setAttempt]=useState(0),[error,setError]=useFeedbackState('error','');
 pick.current=onPick;
 useEffect(()=>{
  let disposed=false,map,observer;const controller=new AbortController();setError('');setReady(0);
  Promise.all([import('maplibre-gl'),customerApi('/map/style',{signal:controller.signal,cache:'no-store'})]).then(([module,style])=>{
   if(disposed)return;const gl=module.default||module;gl.setWorkerUrl(workerUrl);
   // The optional Ola 3D model layer is not used by the 2D shop route map.
   const mapStyle={...style,layers:style.layers.filter(layer=>layer['source-layer']!=='3d_model')};
   map=new gl.Map({container:container.current,style:mapStyle,center:validPoint(point)?[Number(point.lng),Number(point.lat)]:[72.5714,23.0225],zoom:validPoint(point)?15:11,attributionControl:true});
   instance.current={map,gl};map.addControl(new gl.NavigationControl({showCompass:false}),'top-right');
   map.on('load',()=>{if(!disposed){map.addSource('shop-route',{type:'geojson',data:{type:'FeatureCollection',features:[]}});map.addLayer({id:'route-outline',type:'line',source:'shop-route',paint:{'line-color':'#fff','line-width':9},layout:{'line-cap':'round','line-join':'round'}});map.addLayer({id:'route-line',type:'line',source:'shop-route',paint:{'line-color':'#1f69d5','line-width':5},layout:{'line-cap':'round','line-join':'round'}});setReady(n=>n+1);}});
   map.on('click',e=>pick.current?.({lat:e.lngLat.lat,lng:e.lngLat.lng}));
   map.on('error',e=>{if(!disposed){console.warn('Local Find map:',e.error?.message||'Map resource failed');setError('Some map details could not load. Retry the map.');}});
   observer=new ResizeObserver(()=>map.resize());observer.observe(container.current);
  }).catch(e=>{if(!disposed&&e.name!=='AbortError')setError(e.status?e.message:'The map could not load. Please retry.');});
  return()=>{disposed=true;controller.abort();observer?.disconnect();markers.current=[];instance.current=null;map?.remove();};
 // The live point and callback are applied below without rebuilding the map.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[attempt]);
 useEffect(()=>{
  const current=instance.current;if(!ready||!current)return;const {map,gl}=current;
  markers.current.forEach(m=>m.remove());markers.current=[];
  if(validPoint(point)){const marker=new gl.Marker({color:'#102b3d',draggable:editable&&Boolean(onPick)}).setLngLat([Number(point.lng),Number(point.lat)]).setPopup(new gl.Popup({offset:25}).setText(label)).addTo(map);marker.getElement().setAttribute('aria-label',editable?label+' pin — drag to adjust':label);marker.on('dragend',()=>{const p=marker.getLngLat();pick.current?.({lat:p.lat,lng:p.lng});});markers.current.push(marker);}
  if(validPoint(origin))markers.current.push(new gl.Marker({color:'#1f69d5'}).setLngLat([Number(origin.lng),Number(origin.lat)]).setPopup(new gl.Popup({offset:25}).setText('Your starting point')).addTo(map));
  map.getSource('shop-route')?.setData({type:'FeatureCollection',features:geometry?[{type:'Feature',properties:{},geometry}]:[]});
  const coords=[...(geometry?.coordinates||[]),...(validPoint(point)?[[Number(point.lng),Number(point.lat)]]:[]),...(validPoint(origin)?[[Number(origin.lng),Number(origin.lat)]]:[])];
  if(coords.length>1){const bounds=new gl.LngLatBounds(coords[0],coords[0]);coords.forEach(c=>bounds.extend(c));map.fitBounds(bounds,{padding:55,maxZoom:17,duration:400});}else if(coords.length)map.easeTo({center:coords[0],zoom:15,duration:350});
 },[ready,point?.lat,point?.lng,origin?.lat,origin?.lng,geometry,onPick,editable,label]);
 return <div className="lf-map-frame"><div className="lf-map-canvas" ref={container} role="region" aria-label={onPick?'Interactive map — click to select a location':label+' and road route'}/>{!ready&&!error&&<div className="lf-map-status" role="status">Opening map…</div>}{error&&<div className="lf-map-status" role="alert">{error}<button type="button" onClick={()=>setAttempt(n=>n+1)}>Retry map</button></div>}<a className="lf-map-credit" href="https://maps.olakrutrim.com/" target="_blank" rel="noreferrer">© Ola Maps</a></div>;
}
