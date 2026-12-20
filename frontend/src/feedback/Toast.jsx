import {useEffect,useRef,useState} from 'react';
import {feedbackEvent} from './notify';
import './toast.css';

export function ToastViewport(){
  const [items,setItems]=useState([]);
  const timers=useRef(new Map());
  useEffect(()=>{
    const activeTimers=timers.current;
    const add=event=>{
      const item=event.detail;
      setItems(current=>[...current,item].slice(-3));
      activeTimers.set(item.id,setTimeout(()=>{
        setItems(current=>current.filter(row=>row.id!==item.id));
        activeTimers.delete(item.id);
      },2000));
    };
    window.addEventListener(feedbackEvent,add);
    return()=>{window.removeEventListener(feedbackEvent,add);activeTimers.forEach(clearTimeout);activeTimers.clear();};
  },[]);
  return <div className="lf-toast-stack" aria-label="Notifications">{items.map(item=><div className={'lf-toast lf-toast-'+item.type} key={item.id} role={item.type==='error'?'alert':'status'}>
    <span className="lf-toast-icon" aria-hidden="true">{item.type==='error'?'!':item.type==='info'?'i':'✓'}</span>
    <div className="lf-toast-copy"><strong>{item.type==='error'?'Action failed':item.type==='info'?'Notice':'Success'}</strong><p>{item.message}</p></div>
    <button type="button" aria-label="Dismiss notification" onClick={()=>{clearTimeout(timers.current.get(item.id));timers.current.delete(item.id);setItems(current=>current.filter(row=>row.id!==item.id));}}>×</button>
    <span className="lf-toast-progress" aria-hidden="true"/>
  </div>)}</div>;
}
