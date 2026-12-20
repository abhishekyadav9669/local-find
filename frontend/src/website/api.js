import {apiFeedback} from '../feedback/apiFeedback';
import {readApiResponse} from '../auth/readApiResponse.mjs';
import {API_BASE as API} from '../apiBase';
export async function websiteApi(path, options = {}) {
  const token = localStorage.getItem('token');
  try{
   const response = await fetch(`${API}/api/website${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
   const data = await readApiResponse(response);
   apiFeedback('/website'+path,options.method);
   return data;
  }catch(error){if(error.name!=='AbortError')apiFeedback('/website'+path,options.method,error);throw error;}
}
export async function placeStoreOrder(payload) {
  const token = localStorage.getItem('token');
  try{
   const response = await fetch(`${API}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(payload) });
   const data = await readApiResponse(response);
   apiFeedback('/orders','POST');return data;
  }catch(error){apiFeedback('/orders','POST',error);throw error;}
}
export function hostnameShop() {
  const hostname = window.location.hostname.toLowerCase();
  const domain = (import.meta.env.VITE_STOREFRONT_DOMAIN || 'localfind.in').toLowerCase();
  for (const suffix of ['.localhost', `.${domain}`]) {
    if (hostname.endsWith(suffix)) {
      const name = hostname.slice(0, -suffix.length);
      if (/^[a-z0-9-]+$/.test(name) && !['www', 'admin', 'api', 'app'].includes(name)) return name;
    }
  }
  return null;
}
export function shopUrl(subdomain) {
  const domain = import.meta.env.VITE_STOREFRONT_DOMAIN;
  return domain && !['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? `${window.location.protocol}//${subdomain}.${domain}`
    : `${window.location.origin}/shop/${subdomain}`;
}
