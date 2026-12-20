import {useFeedbackState} from '../feedback/useFeedbackState';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import Storefront from '../website/Storefront';
import { websiteApi } from '../website/api';
import RequireCustomer from '../auth/RequireCustomer';

export default function PublicShop({ hostnameSubdomain }) {
  const params=useParams();
  const subdomain=hostnameSubdomain||params.subdomain;
  return <PublicShopContent key={subdomain} subdomain={subdomain} hostnameSubdomain={hostnameSubdomain}/>;
}
function PublicShopContent({subdomain,hostnameSubdomain}) {
  const params = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useFeedbackState('error','');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    websiteApi(`/public/${encodeURIComponent(subdomain)}`, { signal: controller.signal }).then(result=>{setData(result);setError('');}).catch(err => { if (err.name !== 'AbortError') setError(err.message); });
    const timer=setInterval(()=>websiteApi(`/public/${encodeURIComponent(subdomain)}`,{signal:controller.signal}).then(result=>{setData(result);setError('');}).catch(()=>{}),10000);
    return () => {controller.abort();clearInterval(timer);};
  }, [subdomain, retry]);
  const base = hostnameSubdomain ? '' : `/shop/${subdomain}`;
  const refreshStock=()=>websiteApi(`/public/${encodeURIComponent(subdomain)}`).then(setData).catch(()=>{/* The periodic refresh can recover without changing a successful order result. */});
  if (error) return <div style={{ padding: '15vh 24px', textAlign: 'center', fontFamily: 'system-ui' }}><h1>We could not open this store</h1><p>{error}</p><button onClick={() => setRetry(n => n + 1)}>Try again</button></div>;
  if (!data) return <div role="status" style={{ padding: '20vh 24px', textAlign: 'center', fontFamily: 'system-ui' }}>Opening the store…</div>;
  const view=<Storefront key={subdomain} {...data} checkoutOpen={new URLSearchParams(location.search).get('checkout')==='1'} onLogin={()=>{const returnTo=location.pathname+'?checkout=1';navigate('/login?returnTo='+encodeURIComponent(returnTo),{state:{returnTo}});}} onOrders={()=>navigate('/orders',{state:{storeReturn:base+'/'}})} onOrderPlaced={refreshStock} page={params['*'] || ''} onNavigate={page => { navigate(`${base}/${page}`); window.scrollTo({ top: 0, behavior: 'instant' }); }} />;
  return (params['*']||'').startsWith('products/')?<RequireCustomer>{view}</RequireCustomer>:view;
}
