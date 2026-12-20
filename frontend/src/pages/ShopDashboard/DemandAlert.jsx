import {useEffect,useState} from 'react';
import {shopApi} from './shopApi';
export default function DemandAlert({onOpen}) {
  const [alert,setAlert] = useState(null);
  useEffect(()=>{
    const controller = new AbortController();
    shopApi('/business/demand',{signal:controller.signal}).then(data=>setAlert(data.rows?.[0])).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  if (!alert) return null;
  return <aside className="sd-notice info"><strong>Local demand · {alert.label}</strong>
    <p>{alert.value} within 3 km searched for this product in the last 7 days and found no stock.</p>
    <button className="sd-secondary" onClick={onOpen}>Open business assistant</button></aside>;
}
