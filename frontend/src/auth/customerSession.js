import {apiFeedback} from '../feedback/apiFeedback';
import {readApiResponse} from './readApiResponse.mjs';
import {API_BASE as API} from '../apiBase';
export async function customerApi(path,{feedback=true,...options}={}){
  const token=localStorage.getItem('token');
  try{
    const response=await fetch(`${API}/api${path}`,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`} :{}),...options.headers},body:options.body===undefined?undefined:JSON.stringify(options.body)});
    const data=await readApiResponse(response);
    if(feedback) apiFeedback(path,options.method);
    return data;
  }catch(error){if(feedback && error.name!=='AbortError')apiFeedback(path,options.method,error);throw error;}
}
export function loginForCheckout(navigate,returnTo){
  localStorage.removeItem('token');localStorage.removeItem('user');
  navigate('/login?returnTo='+encodeURIComponent(returnTo),{state:{returnTo},replace:true});
}
export async function requireCustomer(navigate,returnTo){
  try{return (await customerApi('/session')).user;}
  catch(error){if(error.status===401){loginForCheckout(navigate,returnTo);return null;}throw error;}
}
