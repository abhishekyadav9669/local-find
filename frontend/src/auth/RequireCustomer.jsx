import {useEffect,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {requireCustomer} from './customerSession';
export default function RequireCustomer({children}){
  const location=useLocation(),navigate=useNavigate(),[state,setState]=useState({ready:false,error:''});
  useEffect(()=>{let active=true;setState({ready:false,error:''});requireCustomer(navigate,location.pathname+location.search).then(user=>{if(active&&user){localStorage.setItem('user',JSON.stringify({id:user.id||user._id,...user}));setState({ready:true,error:''});}}).catch(e=>{if(active)setState({ready:false,error:e.message});});return()=>{active=false;};},[location.pathname,location.search,navigate]);
  if(!state.ready)return <div style={{padding:48,fontFamily:'LF Interface, sans-serif',color:'#11212d'}} role={state.error?'alert':'status'}>{state.error||'Checking your account…'}{state.error&&<p><a href="/login">Open login</a></p>}</div>;
  return children;
}
