import {useFeedbackState} from '../feedback/useFeedbackState';
import {toast} from '../feedback/notify';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Link,useLocation,useNavigate,useSearchParams} from 'react-router-dom';
import {customerApi,requireCustomer} from '../auth/customerSession';
import {categoryPhoto,familyFor} from '../website/categoryProfiles';
import homeDefaults from '../../../shared/homeContent.json';
import {distance,distanceLabel,matchKey,money,openState,stored} from '../market/marketUtils';
import {Dialog,Icon} from '../market/MarketUI';
import LocationDialog from '../market/LocationDialog';
import Campaigns from '../market/Campaigns';
import CategoryNav from '../market/CategoryNav';
import MarketHeader from '../market/MarketHeader';
import {marketArea,savedRadius} from '../market/searchSuggestions';
import {homeProducts} from '../market/homeProducts.mjs';
import './home.css';
import '../market/campaigns.css';
import '../shopping/shopping-entry.css';
const rank=(ids,id)=>{const n=(ids||[]).indexOf(String(id));return n<0?9999:n;};
function ProductPhoto({src,name}){const [failed,setFailed]=useState(false);return src&&!failed?<img src={src} alt={name} loading="lazy" onError={()=>setFailed(true)}/>:<span className="mk-placeholder"><Icon name="bag" size={34}/><small>Photo coming soon</small></span>;}
export default function Home(){
  const navigate=useNavigate(),route=useLocation(),[params]=useSearchParams(),searchRef=useRef();
  const [query,setQuery]=useState(params.get('q')||''),[location,setLocation]=useState(()=>stored('lf-market-location')),[locationOpen,setLocationOpen]=useState(false);
  const [data,setData]=useState({shops:[],categories:[]}),[loading,setLoading]=useState(true),[error,setError]=useFeedbackState('error',''),[revision,setRevision]=useState(0),[platform,setPlatform]=useState(homeDefaults),[contentError,setContentError]=useFeedbackState('error','');
  const [user,setUser]=useState(null),[notice,setNotice]=useFeedbackState('success',''),[likes,setLikes]=useState([]),[compare,setCompare]=useState(null);
  const [headlines,setHeadlines]=useState([]);
  const [listing,setListing]=useState({items:[],total:0,key:''});
  const [marketWarnings,setMarketWarnings]=useState([]);
  const preview=params.get('preview')==='homepage',isSearch=route.pathname==='/search',q=params.get('q')||'',category=params.get('category')||'',offerOnly=params.get('offers')==='1',view=params.get('view')||'products',sort=['price-low','price-high'].includes(params.get('sort'))?params.get('sort'):'relevance';
  const stockOnly=params.get('stock')==='1';
  const page=Math.max(1,Math.min(1000,Number.parseInt(params.get('page'),10)||1));
  const area=marketArea(location);
  const listingKey=new URLSearchParams({...area,...(isSearch?{q,category,sort,stock:stockOnly?'1':'',offers:offerOnly?'1':'',page:view==='shops'?1:page}:{mode:'home'})}).toString();
  useEffect(()=>{setQuery(q);},[q]);
  useEffect(()=>{if(params.get('search')==='1')searchRef.current?.focus();},[params]);
  useEffect(()=>{let active=true;if(!localStorage.getItem('token')){return;}customerApi('/session').then(({user})=>{if(active){const current={...user,id:user.id||user._id};setUser(current);localStorage.setItem('user',JSON.stringify(current));}}).catch(e=>{if(e.status===401){localStorage.removeItem('token');localStorage.removeItem('user');}else if(active)setNotice(e.message);});return()=>{active=false;};},[]);
  useEffect(()=>{
    const controller=new AbortController();
    const resources=[['shops','/shops','Shop list'],['categories','/categories?activeOnly=true','Categories']];
    Promise.allSettled(resources.map(([,path])=>customerApi(path,{signal:controller.signal}))).then(results=>{
      if(controller.signal.aborted)return;
      const warnings=[];
      const updates={};
      results.forEach((result,index)=>{
        const [key,,label]=resources[index];
        if(result.status==='fulfilled') updates[key]=result.value;
        else warnings.push(label);
      });
      setData(current=>({...current,...updates}));
      setMarketWarnings(warnings);
    });
    return()=>controller.abort();
  },[revision]);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');
    customerApi('/market/products?'+listingKey,{signal:controller.signal}).then(result=>{
      if(!controller.signal.aborted)setListing({...result,key:listingKey});
    }).catch(failure=>{if(failure.name!=='AbortError')setError(failure.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[listingKey,revision,setError]);
  useEffect(()=>{const controller=new AbortController();setContentError('');customerApi(preview?'/admin/settings':'/platform?city='+encodeURIComponent(location?.city||''),{signal:controller.signal}).then(value=>setPlatform({...homeDefaults,...(preview?value.draft:value)})).catch(e=>{if(e.name!=='AbortError')setContentError(preview?e.message:'Campaigns could not be refreshed.');});return()=>controller.abort();},[preview,location?.city,revision]);
  useEffect(()=>{if(user)customerApi('/wishlist').then(data=>setLikes(data.wishlist||[])).catch(()=>{});},[user]);
  useEffect(()=>{customerApi('/hero-texts').then(setHeadlines).catch(()=>{});},[]);
  const go=async path=>{setNotice('');if(/^\/(?:$|\?|login(?:\?|$)|search(?:\?|$)|product\/|shop\/|cart(?:\?|$))/.test(path)){navigate(path);return;}try{const account=await requireCustomer(navigate,path);if(account){setUser({...account,id:account.id||account._id});navigate(path);}}catch(e){setNotice(e.message);}};
  const saveLocation=value=>{setLocation(value);if(value)localStorage.setItem('lf-market-location',JSON.stringify(value));else localStorage.removeItem('lf-market-location');toast.success(value?'Shopping location updated.':'Shopping location cleared.');};
  const categories=useMemo(()=>[...data.categories].sort((a,b)=>rank(platform.featuredCategoryIds,a._id)-rank(platform.featuredCategoryIds,b._id)),[data.categories,platform.featuredCategoryIds]);
  const inArea=shop=>{if(!location)return true;if(location.lat!=null){const d=distance(location,shop);return d!=null&&d<=savedRadius(location);}return (shop.city||'').toLowerCase()===(location.city||'').toLowerCase();};
  const nearbyShops=data.shops.filter(inArea).sort((a,b)=>rank(platform.featuredShopIds,a._id)-rank(platform.featuredShopIds,b._id));
  const nearbyProducts=(listing.key===listingKey?listing.items:[]).filter(p=>p.shopId).sort((a,b)=>rank(platform.featuredProductIds,a._id)-rank(platform.featuredProductIds,b._id));
  const categoryMatches=(value,selected)=>!selected||value?.toLowerCase()===selected.toLowerCase();
  const products=listing.key===listingKey?listing.items:[];
  const shops=nearbyShops.filter(s=>categoryMatches(s.category,category)&&(!q||[s.shopName,s.category,s.address,s.city].join(' ').toLowerCase().includes(q.toLowerCase())));
  const recordMissing = isSearch && page===1 && view === 'products' && !category && !offerOnly && !preview && !loading && !error &&
    user && !['shopkeeper','admin'].includes(user.role) && q.trim().length >= 2 && q.length <= 64 && location?.lat != null &&
    listing.key===listingKey && !shops.length && !products.some(product => product.inStock);
  useEffect(() => {
    if (!recordMissing) return;
    const controller = new AbortController();
    customerApi('/shopping/search-misses', {method:'POST', signal:controller.signal, body:{
      location:{lat:location.lat,lng:location.lng},radiusKm:savedRadius(location),items:[{name:q.trim()}]
    }}).catch(()=>{});
    return () => controller.abort();
  }, [Boolean(recordMissing),q,location?.lat,location?.lng,location?.radius]);
  const exploreCategory=name=>go('/search?category='+encodeURIComponent(name));
  const openPoster=p=>{if(p.targetType==='create-shop'){go(user?.role==='shopkeeper'?'/dashboard':'/create-shop');return;}if(p.targetType==='product'){go('/product/'+p.targetId);return;}if(p.targetType==='shop'){const shop=data.shops.find(s=>s._id===p.targetId);if(shop)go('/shop/'+shop.subdomain);else setNotice('This shop is not currently available.');return;}if(p.targetType==='category'){const exact=categories.find(c=>c.name===p.targetId),alias=categories.find(c=>familyFor(c.name,c.family)===familyFor(p.targetId));exploreCategory(exact?.name||alias?.name||p.targetId);return;}go('/search'+(p.targetId?'?q='+encodeURIComponent(p.targetId):''));};
  const toggleLike=async p=>{try{const account=await requireCustomer(navigate,'/product/'+p._id);if(!account)return;const data=await customerApi('/wishlist/toggle',{method:'POST',body:{userId:account.id||account._id,productId:p._id}});setLikes(data.wishlist);}catch(e){setNotice(e.message);}};
  const goCompare=async product=>{try{
    const key=matchKey(product);
    const result=await customerApi('/market/products?'+new URLSearchParams({...area,q:product.name,category:product.category||''}));
    const offers=result.items.filter(item=>item.shopId?._id!==product.shopId._id&&matchKey(item)===key);
    if(!offers.length){setNotice('No comparable listing found in this area.');return;}
    setCompare([product,...offers].sort((a,b)=>a.price-b.price));
  }catch(error){setNotice(error.message);}};
  const sectionHeading=(title,sub,action)=><div className="mk-section-heading"><div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{action}</div>;
  const productCard=p=>{const canCompare=Boolean(matchKey(p)),liked=likes.includes(p._id);return <article className="mk-product" key={p._id}><div className="mk-product-image"><button className="mk-photo-button" aria-label={'View '+p.name} onClick={()=>go('/product/'+p._id)}><ProductPhoto key={p.imageUrl||"missing"} src={p.imageUrl} name={p.name}/></button>{p.mrp>p.price&&<span className="mk-discount">{Math.round((1-p.price/p.mrp)*100)}% off</span>}<button className={'mk-wish '+(liked?'is-liked':'')} aria-label={(liked?'Remove from':'Add to')+' wishlist: '+p.name} onClick={()=>toggleLike(p)}><Icon name="heart" size={18}/></button></div><div className="mk-product-info"><span className="mk-product-brand">{p.brand||p.category}</span><button className="mk-product-name" onClick={()=>go('/product/'+p._id)}>{p.name}</button><p className="mk-product-unit">{p.unit||'Piece'}</p><span className={'mk-stock '+(!p.inStock?'is-out':'')}>{p.inStock?'In stock':p.stockQuantity==null?'Availability unconfirmed':'Out of stock'}</span><p className="mk-product-seller">{p.shopId.shopName}{distance(location,p.shopId)!=null&&<span> · {distanceLabel(distance(location,p.shopId))}</span>}</p>{canCompare&&<button className="mk-product-compare" onClick={()=>goCompare(p)}>Compare prices<Icon name="arrow" size={13}/></button>}{!p.shopId.deliveryAvailable&&<p className="mk-delivery-note">Online delivery unavailable</p>}<div className="mk-product-footer"><div className="mk-product-price"><strong>{p.priceRange?.max>p.priceRange?.min&&<small>From </small>}{money(p.price)}</strong>{p.mrp>p.price&&<del>{money(p.mrp)}</del>}</div><button className="mk-product-action" onClick={()=>go(p.shopId.deliveryAvailable?'/product/'+p._id:'/shop/'+p.shopId.subdomain)} aria-label={p.shopId.deliveryAvailable?'View '+p.name:'Visit '+p.shopId.shopName}>{p.shopId.deliveryAvailable?'View':'Visit store'}<Icon name="arrow" size={15}/></button></div></div></article>;};
  const shopCard=s=>{const open=openState(s),d=distance(location,s);return <article className="mk-shop" key={s._id}><button className="mk-shop-photo" data-category-photo={s.storefrontBrand?.cover?undefined:true} onClick={()=>go('/shop/'+s.subdomain)}><img src={s.storefrontBrand?.cover||categoryPhoto(familyFor(s.category))} alt="" loading="lazy"/><span>{s.category}</span></button><div className="mk-shop-copy"><div className="mk-shop-state">{open!=null?<span className={open?'is-open':''}>{open?'Open now':'Closed now'}</span>:<span>View opening hours</span>}{d!=null&&<small>{distanceLabel(d)} away</small>}</div><h3>{s.storefrontBrand?.logo&&<img className="mk-shop-logo" src={s.storefrontBrand.logo} alt=""/>}{s.storefrontBrand?.name||s.shopName}</h3><p><Icon name="pin" size={15}/>{s.city||s.address}</p><small>{s.deliveryAvailable?'Home delivery available':'Call or visit the store'}</small><button className="mk-shop-link" onClick={()=>go('/shop/'+s.subdomain)}>Visit website <Icon name="arrow" size={17}/></button></div></article>;};
  const row=(items,kind='products')=><div className={kind==='shops'?'mk-shop-grid':'mk-product-row'}>{items.map(kind==='shops'?shopCard:productCard)}</div>;
  const empty=<div className="mk-empty"><Icon name="search" size={32}/><h3>No matching finds yet</h3><p>Try another product, change your category or explore a wider area.</p><button className="mk-primary" onClick={()=>setLocationOpen(true)}>Change location</button>{isSearch&&<button className="mk-text" onClick={()=>navigate('/search')}>Clear search filters</button>}</div>;
  const renderSection=s=>{
    if(!s.enabled)return null;
    if(s.type==='campaign'){const c=platform.campaigns?.find(c=>c.id===s.groupId);if(!c||!c.enabled||c.city&&c.city.toLowerCase()!==(location?.city||'').toLowerCase()||c.startAt&&Date.parse(c.startAt)>Date.now()||c.endAt&&Date.parse(c.endAt)<=Date.now())return null;return <Campaigns key={s.id} campaign={c} onOpen={openPoster}/>;}
    if(s.type==='products')return <section key={s.id} className="mk-section mk-home-products">{sectionHeading(s.title||'Discover local products',location?'Listings around '+location.label:'Everyday essentials, tech, style and more from local shops.',<button className="mk-text" onClick={()=>go('/search')}>View all products <Icon name="arrow" size={16}/></button>)}{nearbyProducts.length?<div className="mk-product-grid">{homeProducts(nearbyProducts,20,platform.featuredProductIds).map(productCard)}</div>:empty}</section>;
    if(s.type==='shops')return <section key={s.id} className="mk-section">{sectionHeading(s.title||'Meet your local shops','Independent businesses. Their own websites. A familiar local connection.',<button className="mk-text" onClick={()=>go('/search?view=shops')}>Explore shops <Icon name="arrow" size={16}/></button>)}{nearbyShops.length?row(nearbyShops.slice(0,4),'shops'):empty}</section>;
    if(s.type==='collections'){const shelves=categories.map(c=>({...c,products:homeProducts(nearbyProducts.filter(p=>categoryMatches(p.category,c.name)),6,platform.featuredProductIds)})).filter(c=>c.products.length);return shelves.length?<section key={s.id} className="mk-category-shelves">{sectionHeading(s.title||'Explore your local market','Browse products by category.')} {shelves.map(c=><section className="mk-section mk-category-shelf" key={c._id}>{sectionHeading(c.name,`${new Set(c.products.map(p=>String(p.shopId._id))).size} local ${new Set(c.products.map(p=>String(p.shopId._id))).size===1?'shop':'shops'} in this selection`,<button className="mk-text" onClick={()=>exploreCategory(c.name)}>View all <Icon name="arrow" size={16}/></button>)}{row(c.products)}</section>)}</section>:null;}
    if(s.type==='offers'){const deals=homeProducts(nearbyProducts.filter(p=>p.inStock&&p.mrp>p.price),12,platform.featuredProductIds);return deals.length?<section key={s.id} className="mk-section">{sectionHeading(s.title||'Local offers','Listed discounts from shops in your selected area.',<button className="mk-text" onClick={()=>go('/search?offers=1')}>See offers <Icon name="arrow" size={16}/></button>)}{row(deals)}</section>:null;}
    if(s.type==='merchant')return <section key={s.id} className="mk-merchant"><div><span className="mk-eyebrow">FOR SHOPKEEPERS</span><h2>{s.title||'Create a website for your shop'}</h2><p>List your products, manage stock and accept local orders from your own shop website.</p><button className="mk-light-button" onClick={()=>go(user?.role==='shopkeeper'?'/dashboard':'/create-shop')}>{user?.role==='shopkeeper'?'Open shop dashboard':'Create your shop website'}<Icon name="arrow" size={18}/></button></div><div className="mk-store-preview" aria-label="Illustration of your shop website"><div><span>● ● ●</span><small>yourshop.localfind.in</small></div><img src="/themes/furniture.jpg" alt="" loading="lazy"/><h3>Your shop, online</h3><p>Products · Collections · Our story · Contact</p></div></section>;
    return null;
  };
  const searchPath=extra=>'/search?'+new URLSearchParams({...(q?{q}:{}),...(category?{category}:{}),...(offerOnly?{offers:'1'}:{}),view,sort, ...(stockOnly?{stock:'1'}:{}),...extra});
  const setFilters=extra=>navigate(searchPath(extra));
  const pages=Math.max(1,Math.ceil((view==='shops'?shops.length:listing.total)/24));
  const shopResults=shops.slice((page-1)*24,page*24);
  return <div className="mk-root">
    <Link className="mk-shopping-assistant" to="/ai-shopping"><Icon name="bag" size={19}/> <span>AI Shopping Assistant</span></Link>
    {preview&&<div className="mk-preview-bar">HOME PREVIEW · Saved draft · Customers see the published version.<Link to="/admin?tab=content">Back to editor →</Link></div>}
    <MarketHeader platform={platform} headlines={headlines} user={user} query={query} setQuery={setQuery} searchRef={searchRef} location={location} products={nearbyProducts} shops={nearbyShops} categories={categories} loading={loading} area={area} go={go} onLocation={()=>setLocationOpen(true)} onWebsite={async()=>{try{const shop=await customerApi('/shop/'+(user.id||user._id));navigate('/shop/'+shop.subdomain);}catch(e){setNotice(e.message);}}} onLogout={()=>{localStorage.removeItem('token');localStorage.removeItem('user');setUser(null);setLikes([]);toast.success('Signed out.');navigate('/');}}/>
    <main className="mk-main">{notice&&<p className="mk-notice" role="status">{notice}</p>}{contentError&&<p className="mk-error" role="alert">{contentError}</p>}{marketWarnings.length>0&&<p className="mk-error" role="status">{marketWarnings.join(' and ')} could not load. <button type="button" className="mk-text" onClick={()=>setRevision(r=>r+1)}>Retry</button></p>}<CategoryNav categories={categories} selected={category} onSelect={exploreCategory}/>
    {!isSearch&&<div className="mk-intro-line"><h1>{'Shop from stores near you'}</h1><span>Find products, compare prices and explore nearby shops.</span></div>}{(loading&&view!=='shops')?<div className="mk-loading" role="status"><span/><p>Loading shops and products…</p></div>:error&&view!=='shops'?<div className="mk-empty" role="alert"><h2>Unable to load products</h2><p>{error}</p><button className="mk-primary" onClick={()=>setRevision(r=>r+1)}>Try again</button></div>:isSearch?<section className="mk-section mk-results"><div className="mk-breadcrumb"><Link to="/">Home</Link> / Explore the market</div>{sectionHeading(q?'Results for “'+q+'”':category|| (offerOnly?'Local offers':'Explore the market'),location?location.label:'Select a location to explore nearby listings.')}<div className="mk-results-tools"><div className="mk-view-tabs"><button className={view==='products'?'active':''} onClick={()=>setFilters({view:'products'})}>Products ({listing.total})</button><button className={view==='shops'?'active':''} onClick={()=>setFilters({view:'shops'})}>Shops ({shops.length})</button></div><label>Category<select value={category} onChange={e=>setFilters({category:e.target.value})}><option value="">All categories</option>{categories.map(c=><option key={c._id}>{c.name}</option>)}</select></label>{view==='products'&&<><label>Sort by<select value={sort} onChange={e=>setFilters({sort:e.target.value})}><option value="relevance">Availability</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label><label className="mk-checkbox"><input type="checkbox" checked={stockOnly} onChange={e=>setFilters({stock:e.target.checked?'1':''})}/>In stock</label></>}</div>{view==='shops'?(shopResults.length?row(shopResults,'shops'):empty):products.length?<div className="mk-product-grid">{products.map(productCard)}</div>:empty}{pages>1&&<nav className="mk-results-pagination" aria-label="Results pages"><button className="mk-text" disabled={page<=1} onClick={()=>setFilters({page:page-1})}>Previous</button><span>Page {page} of {pages}</span><button className="mk-text" disabled={page>=pages} onClick={()=>setFilters({page:page+1})}>Next</button></nav>}</section>:<>{platform.banner&&<img className="mk-legacy-banner" src={platform.banner} alt="Local Find announcement"/>}{platform.sections?.map(renderSection)}</>}
    </main>
    <footer className="mk-footer"><div><Link className="mk-brand" to="/">local<span>find</span><i>●</i></Link><p>Good finds.<br/>Closer to home.</p></div><div><h3>Explore</h3><button onClick={()=>go('/search')}>Local products</button><button onClick={()=>go('/search?view=shops')}>Nearby shops</button><button onClick={()=>go('/orders')}>My orders</button></div><div><h3>For your business</h3><Link to="/themes/preview">Explore website themes</Link><Link to="/support">Help & support</Link></div><div><h3>Get in touch</h3>{platform.supportEmail&&<a href={'mailto:'+platform.supportEmail}>{platform.supportEmail}</a>}{platform.supportPhone&&<a href={'tel:'+platform.supportPhone}>{platform.supportPhone}</a>}<a href="/demo-products/premium-v1/credits.html" target="_blank" rel="noreferrer">Product image credits</a><p>Delivery timing and charges<br/>are confirmed by each shop.</p></div><small className="mk-footer-bottom">© {new Date().getFullYear()} {(platform.brandName||'Local Find').replace(/\.$/,'')}. Supporting independent local businesses.</small></footer>
    <nav className="mk-mobile-nav lf-nav-surface" aria-label="Mobile navigation"><Link className="lf-nav-action" to="/" aria-current={!isSearch?'page':undefined}><Icon name="shop"/>Home</Link><button className="lf-nav-action" onClick={()=>searchRef.current?.focus()}><Icon name="search"/>Search</button><button className="lf-nav-action" onClick={()=>go('/orders')}><Icon name="bag"/>Orders</button><button className="lf-nav-action" onClick={()=>go('/profile')}><Icon name="user"/>Account</button></nav>
    {locationOpen&&<LocationDialog value={location} shops={data.shops} close={()=>setLocationOpen(false)} save={saveLocation}/>}{compare&&<Dialog title="Compare local listings" close={()=>setCompare(null)}><p className="mk-muted">{compare[0].name} · {compare[0].unit}. Matching brand and listed specifications; confirm compatibility with the shop.</p>{compare.map(p=><div className="mk-compare-row" key={p._id}><div><strong>{p.shopId.shopName}</strong><small>{p.inStock?'In stock':'Out of stock'}{distance(location,p.shopId)!=null?' · '+distanceLabel(distance(location,p.shopId)):''}</small></div><strong>{money(p.price)}</strong><button className="mk-primary" onClick={()=>go('/product/'+p._id)}>View</button></div>)}</Dialog>}
  </div>;
}
