import {useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {Icon} from './MarketUI';
import LocationControl from './LocationControl';
import {money} from './marketUtils';
import {searchSuggestions} from './searchSuggestions';
import {customerApi} from '../auth/customerSession';
import './market-header.css';
export default function MarketHeader({platform,headlines,user,query,setQuery,searchRef,location,products,shops,categories,loading,go,onLocation,onWebsite,onLogout,area}){
  const [searchOpen,setSearchOpen]=useState(false),[active,setActive]=useState(-1),[accountOpen,setAccountOpen]=useState(false);
  const searchBox=useRef(),accountBox=useRef();
  const [remote,setRemote] = useState({key:'',items:[]});
  const suggestionKey = searchOpen && query.trim().length >= 2 ? new URLSearchParams({...area,q:query.trim()}).toString() : '';
  useEffect(() => {
    if (!suggestionKey) return;
    const controller = new AbortController();
    const timer = setTimeout(() => customerApi('/market/products?' + suggestionKey, {signal:controller.signal})
      .then(data => {if (!controller.signal.aborted) setRemote({key:suggestionKey,items:data.items});}).catch(() => {}), 240);
    return () => {clearTimeout(timer);controller.abort();};
  }, [suggestionKey]);
  const suggestions=useMemo(()=>searchSuggestions(query,remote.key===suggestionKey && suggestionKey ? remote.items : products,shops,categories),[query,products,shops,categories,remote,suggestionKey]);
  useEffect(()=>{setActive(-1);},[query]);
  useEffect(()=>{const outside=e=>{if(!searchBox.current?.contains(e.target))setSearchOpen(false);if(!accountBox.current?.contains(e.target))setAccountOpen(false);};const escape=e=>{if(e.key==='Escape'){setSearchOpen(false);if(accountOpen){setAccountOpen(false);accountBox.current?.querySelector('button')?.focus();}}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};},[accountOpen]);
  const open=path=>{setSearchOpen(false);setAccountOpen(false);go(path);};
  const dashboard=user?.role==='admin'?['Admin workspace','/admin']:user?.role==='shopkeeper'?['Shop dashboard','/dashboard']:null;
  const items=[...new Set([platform.announcement,...headlines.map(h=>h.text)].filter(t=>typeof t==='string'&&t.trim()))];
  const announcement = items[0];

  const showSuggestions=searchOpen&&query.trim();
  const chooseSuggestion=s=>open(s.path);
  const submit=e=>{e.preventDefault();if(searchOpen&&active>=0&&suggestions[active])chooseSuggestion(suggestions[active]);else open('/search?q='+encodeURIComponent(query.trim()));};
  const keyboard=e=>{if(e.key==='ArrowDown'){e.preventDefault();setSearchOpen(true);setActive(i=>Math.min(i+1,suggestions.length-1));}if(e.key==='ArrowUp'){e.preventDefault();setActive(i=>Math.max(-1,i-1));}if(e.key==='Escape')setSearchOpen(false);};
  const accountLinks=[['user','My profile','/profile'],['bag','My orders','/orders'],['heart','Wishlist','/wishlist'],...(dashboard ? [['shop',...dashboard]] : [])];
  const firstName=user?.name?.split(' ')[0]||'there';
  return <header className="mk-header mh-header"><div className="mh-inner lf-nav-surface"><Link className="mh-brand" to="/" aria-label={platform.brandName||'Local Find'}>{platform.logo?<img src={platform.logo} alt={platform.brandName||'Local Find'}/>:<><strong>{platform.brandName&&!/^local find\.?$/i.test(platform.brandName)?platform.brandName:<>LOCAL FIND<i>.</i></>}</strong></>}</Link>
    <LocationControl location={location} onLocation={onLocation}/>
    <div className="mh-search-wrap" ref={searchBox}><form className={'mh-search '+(searchOpen?'is-focused':'')} role="search" onSubmit={submit}><Icon name="search" size={20}/><input ref={searchRef} role="combobox" aria-label="Search products, brands and shops" aria-autocomplete="list" aria-expanded={Boolean(showSuggestions)} aria-controls={showSuggestions?'market-suggestions':undefined} aria-activedescendant={showSuggestions&&active>=0?'suggestion-'+active:undefined} autoComplete="off" placeholder="Search products, brands & nearby shops" value={query} onFocus={()=>setSearchOpen(true)} onChange={e=>{setQuery(e.target.value);setSearchOpen(true);}} onKeyDown={keyboard}/>{query&&<button type="button" className="mh-clear" aria-label="Clear search" onClick={()=>{setQuery('');setActive(-1);searchRef.current?.focus();}}><Icon name="close" size={16}/></button>}<button type="button" className="mh-search-submit mh-scan-action" onClick={()=>open('/scan')} aria-label="Search by photo or barcode" title="Search by photo or barcode"><Icon name="camera" size={18}/></button><button type="submit" className="mh-search-submit" aria-label="Search"><Icon name="arrow" size={19}/></button></form>
    {showSuggestions&&<div className="mh-suggestions"><div className="mh-suggestions-heading"><span>{loading?'Loading local products…':'Suggestions from your local market'}</span><span>↵ to select</span></div><div role="listbox" id="market-suggestions" aria-label="Search suggestions">{suggestions.map((s,i)=><button type="button" role="option" id={'suggestion-'+i} aria-selected={active===i} key={s.id} onMouseEnter={()=>setActive(i)} onClick={()=>chooseSuggestion(s)} className={active===i?'is-active':''}><span className="mh-suggestion-image">{s.image?<img src={s.image} alt=""/>:<Icon name={s.type==='shop'?'shop':'search'} size={20}/>}</span><span className="mh-suggestion-copy"><strong>{s.label}</strong><small>{s.detail}</small></span>{s.type==='product'?<span className="mh-suggestion-price">{money(s.price)}</span>:<Icon name="arrow" size={15}/>}</button>)}</div>{!loading&&!suggestions.length&&<p className="mh-no-suggestions">No matching local listing yet. Try a brand, product or shop name.</p>}<button type="button" className="mh-all-results" onClick={()=>open('/search?q='+encodeURIComponent(query.trim()))}><Icon name="search" size={16}/>Search all results for “{query.trim()}”<Icon name="arrow" size={16}/></button></div>}</div>
    <div className="mh-actions"><div className="mh-account-wrap" ref={accountBox}><button className="mh-action lf-nav-action" onClick={()=>user?setAccountOpen(v=>!v):open('/login')} aria-label={user?'Your account':'Sign in'} aria-expanded={user?accountOpen:undefined} aria-controls={accountOpen?'market-account':undefined}><Icon name="user"/><span>{user?'Account':'Sign in'}</span>{user&&<span className="mh-action-chevron">⌄</span>}</button>{user&&accountOpen&&<div className="mh-account-panel" id="market-account"><div className="mh-account-welcome"><span className="mh-avatar">{firstName[0]?.toUpperCase()}</span><div><small>WELCOME BACK</small><strong>Hello, {firstName}</strong><p>{user.role==='admin'?'Your platform workspace':user.role==='shopkeeper'?'Manage your shop and orders':'Manage your profile and orders'}</p></div></div><nav aria-label="Your account">{accountLinks.map(([icon,label,path])=><button key={path} onClick={()=>open(path)}><span><Icon name={icon} size={18}/></span>{label}<Icon name="arrow" size={14}/></button>)}{user.role==='shopkeeper'&&<button onClick={()=>{setAccountOpen(false);onWebsite();}}><span><Icon name="shop" size={18}/></span>My website<Icon name="arrow" size={14}/></button>}</nav><button className="mh-signout" onClick={()=>{setAccountOpen(false);onLogout();}}><Icon name="arrow" size={17}/>Sign out</button></div>}</div><button className="mh-action lf-nav-action" onClick={()=>open('/cart')} aria-label="Shopping bag"><Icon name="bag"/><span>Bag</span></button></div>
    </div>{announcement && <p className="mh-announcement">{announcement}</p>}</header>;
}
