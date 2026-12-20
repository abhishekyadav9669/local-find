import {useFeedbackState} from '../../feedback/useFeedbackState';
import {toast} from '../../feedback/notify';
import { useEffect, useState } from 'react';
import {useLocation,useNavigate,useSearchParams} from 'react-router-dom';
import WorkspaceProvider from '../../workspace/WorkspaceProvider';
import WorkspaceModal from '../../workspace/WorkspaceModal';
import {useWorkspace} from '../../workspace/context';
import DemandAlert from './DemandAlert';
import BusinessAssistant from './BusinessAssistant';
import OverviewTab from './OverviewTab';
import ProductsTab from './ProductsTab';
import AppearanceTab from './AppearanceTab';
import EditShopTab from './EditShopTab';
import OrdersTab from './OrdersTab';
import DeliveryTab from './DeliveryTab';
import OrderAlerts from '../../commerce/OrderAlerts';
import { shopApi } from './shopApi';
import { shopUrl } from '../../website/api';
import {savedShop,saveShop} from './offlineStore';
import {promptPwaInstall,subscribePwaInstall} from '../../pwaInstall';
import './dashboard.css';
const tabs=[['overview','Overview','◫'],['assistant','Business assistant','✦'],['products','Products & stock','▦'],['orders','Orders','▤'],['delivery','Delivery & payments','↗'],['appearance','Website studio','◇'],['editProfile','Shop profile','⚙']];
function sessionUser(){try{return JSON.parse(localStorage.getItem('user'));}catch{return null;}}
function ShopDashboardContent() {
  const navigate=useNavigate(),location=useLocation();
  const [params]=useSearchParams();
  const initial=params.get('tab');
  const [forcedOffline,setForcedOffline]=useState(false);
  const activeTab=forcedOffline?'products':initial==='website'?'appearance':tabs.some(t=>t[0]===initial)?initial:'overview';
  const {screenActive,confirmLeave,clearGuards}=useWorkspace();
  const [shop,setShop]=useState(null);
  const [user]=useState(sessionUser);
  const [error,setError]=useFeedbackState('error','');
  const [loading,setLoading]=useState(true);
  const [retry,setRetry]=useState(0);
  const [deliveryBusy,setDeliveryBusy]=useState(false);
  const [offline,setOffline]=useState(!navigator.onLine);
  const [installPromptAvailable,setInstallPromptAvailable]=useState(false);
  const [showInstallHelp,setShowInstallHelp]=useState(false);
  const [appInstalled,setAppInstalled]=useState(()=>window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true);
  useEffect(()=>{
    if('serviceWorker' in navigator)navigator.serviceWorker.register('/order-notifications.js').then(registration=>{registration.active?.postMessage({type:'CACHE_DASHBOARD'});}).catch(()=>{});
    const onInstalled=()=>{setAppInstalled(true);setInstallPromptAvailable(false);setShowInstallHelp(false);};
    const onOnline=()=>{setOffline(false);setForcedOffline(false);setRetry(n=>n+1);};
    const onOffline=()=>{setOffline(true);setForcedOffline(true);};
    const unsubscribeInstall=subscribePwaInstall(setInstallPromptAvailable);
    window.addEventListener('appinstalled',onInstalled);
    window.addEventListener('online',onOnline);
    window.addEventListener('offline',onOffline);
    return()=>{unsubscribeInstall();window.removeEventListener('appinstalled',onInstalled);window.removeEventListener('online',onOnline);window.removeEventListener('offline',onOffline);};
  },[]);
  useEffect(()=>{
    const account=user;
    if(!account){navigate('/login',{state:{returnTo:'/dashboard'},replace:true});return;}
    if(!['shopkeeper','admin'].includes(account.role)){navigate('/',{replace:true});return;}
    const controller=new AbortController();
    const open=async()=>{
      try{
        if(!navigator.onLine)throw new TypeError('Offline');
        const current=await shopApi('/shop/'+account.id,{signal:controller.signal});
        if(controller.signal.aborted)return;
        setShop(current);setOffline(false);setError('');
        await saveShop(account.id,current).catch(()=>{});
      }catch(e){
        if(controller.signal.aborted||e.name==='AbortError')return;
        if(e.status){setError(e.message);return;}
        const cached=await savedShop(account.id).catch(()=>null);
        if(cached){setShop(cached);setOffline(true);setForcedOffline(true);}
        else setError('Internet unavailable. Open the dashboard online once to save an offline copy.');
      }finally{if(!controller.signal.aborted)setLoading(false);}
    };open();
    return()=>controller.abort();
  },[navigate,retry,user,setError]);
  const toggleDelivery=async()=>{
    if(offline){setError('Reconnect to change delivery settings.');return;}
    if(deliveryBusy)return;
    setDeliveryBusy(true);setError('');
    try{const updated=await shopApi('/shop/update-delivery/'+shop._id,{method:'PUT',body:{deliveryAvailable:!shop.deliveryAvailable}});setShop(updated);saveShop(user.id,updated).catch(()=>{});toast.success(shop.deliveryAvailable?'Home delivery paused.':'Home delivery enabled.');}
    catch(e){setError(e.message);}finally{setDeliveryBusy(false);}
  };
  const changeTab=key=>{if(offline&&key!=='products'){setError('Offline mein saved inventory dekh sakte hain. Baaki dashboard ke liye internet chahiye.');return;}navigate('/dashboard?tab='+(key==='appearance'?'website':key),{replace:key===activeTab});};
  if(loading||!shop)return <div className="sd-loading"><div><h1>Local Find.</h1><p role={error?'alert':'status'}>{error || 'Opening your shop dashboard…'}</p>{error&&<><button className="sd-primary" onClick={()=>{setLoading(true);setError('');setRetry(n=>n+1);}}>Try again</button> <a className="sd-secondary" href="/create-shop">Create your shop</a></>}</div></div>;
  return <div className="lf-dashboard">
    <aside className="sd-sidebar lf-nav-surface"><div className="sd-shop-label"><a className="sd-wordmark" href="/"><span>Local</span><span>Find.</span></a><strong>{shop.shopName}</strong><p>{shop.category} · {shop.city}</p></div>
      <nav aria-label="Shop dashboard">{tabs.filter(([key])=>key!=='assistant'||user.role==='shopkeeper').map(([key,label,icon])=><button key={key} className={'lf-nav-action'+(activeTab===key?' active':'')} aria-current={activeTab===key?'page':undefined} onClick={()=>changeTab(key)}><span className="sd-nav-icon" aria-hidden="true">{icon}</span>{label}</button>)}</nav>
      <div className="sd-delivery"><div><strong>Home delivery {shop.deliveryAvailable?'ON':'OFF'}</strong><button className="sd-switch" role="switch" aria-label="Home delivery" aria-checked={shop.deliveryAvailable} disabled={deliveryBusy||offline} onClick={toggleDelivery}><span/></button></div><p>{shop.deliveryAvailable && Date.parse(shop.deliveryPause?.end)>Date.now()?'Evening delivery pause scheduled for 6 PM to midnight IST.':shop.deliveryAvailable?'Customers can send delivery requests.':'Your website is open for browsing and store visits.'}</p></div>
      {!appInstalled&&<button className="sd-install lf-nav-action" onClick={async()=>{if(!installPromptAvailable){setShowInstallHelp(true);return;}try{const outcome=await promptPwaInstall();if(outcome==='accepted')setAppInstalled(true);else if(!outcome)setShowInstallHelp(true);}catch{setShowInstallHelp(true);}}}>Install app ↓</button>}
      <button className="sd-logout lf-nav-action" onClick={()=>{if(!confirmLeave())return;clearGuards();localStorage.removeItem('token');localStorage.removeItem('user');navigate('/login');}}>Sign out →</button>
    </aside>
    <main className="sd-main"><header className="sd-topbar lf-nav-surface"><span>SHOP MANAGEMENT</span><div><a className="lf-nav-action" href={shopUrl(shop.subdomain)} target="_blank" rel="noreferrer">Visit website ↗</a><span className="sd-avatar" aria-hidden="true">{user?.name?.charAt(0) || 'S'}</span></div></header>
      {showInstallHelp&&<WorkspaceModal guardClose={false} title="Install Local Find" onClose={()=>setShowInstallHelp(false)}><p><strong>Android · Chrome</strong><br/>Open Chrome’s ⋮ menu, then choose <b>Install app</b> or <b>Add to Home screen</b>.</p><p><strong>iPhone · Safari</strong><br/>Tap Share, choose <b>Add to Home Screen</b>, then tap <b>Add</b>.</p></WorkspaceModal>}
      {offline&&<p className="sd-notice info" role="status">Offline mode · Saved products are available. Stock changes stay on this device until you reconnect and open the dashboard. Customers will see the old count until sync finishes.</p>}
      {error&&<p className="sd-notice error" role="alert">{error}</p>}
      {['Pending','Suspended'].includes(shop.status)&&<p className="sd-notice info" role="status">{shop.status==='Pending'?'Your shop is awaiting admin approval. You can prepare products and your website; public access starts after approval.':'Your shop is suspended. New orders and public access are paused.'}{shop.moderationReason?' Review note: '+shop.moderationReason:''}</p>}
      {shop.deliveryAvailable&&!shop.deliveryRules&&<p className="sd-notice info">Set your delivery range and charges before accepting new delivery orders. <button className="sd-text-button" onClick={()=>changeTab('delivery')}>Open delivery settings →</button></p>}
      {!offline&&<div hidden={screenActive}><OrderAlerts shopId={shop._id} onView={()=>changeTab('orders')}/></div>}
      <div className="sd-tab-content" key={location.key}>
      {activeTab==='assistant'&&user.role==='shopkeeper'&&<BusinessAssistant shop={shop} onPause={day=>setShop(current=>({...current,deliveryPause:{end:new Date(Date.parse(day+'T18:00:00+05:30')+21600000).toISOString()}}))}/>}
      {activeTab==='delivery'&&<DeliveryTab shop={shop}/>}
      {activeTab==='overview'&&user.role==='shopkeeper'&&!offline&&<DemandAlert onOpen={()=>changeTab('assistant')}/>}
      {activeTab==='overview'&&<OverviewTab shop={shop} onNavigate={changeTab} onToggleDelivery={toggleDelivery} deliveryBusy={deliveryBusy}/>}
      {activeTab==='products'&&<ProductsTab shopId={shop._id} category={shop.category}/>}
      {activeTab==='orders'&&<OrdersTab shopId={shop._id}/>}
      {activeTab==='appearance'&&<AppearanceTab shop={shop}/>}
      {activeTab==='editProfile'&&<EditShopTab shop={shop} onShopUpdated={setShop} onBack={()=>changeTab('overview')}/>}
      </div>
    </main>
  </div>;
}

export default function ShopDashboard(){return <WorkspaceProvider><ShopDashboardContent/></WorkspaceProvider>;}
