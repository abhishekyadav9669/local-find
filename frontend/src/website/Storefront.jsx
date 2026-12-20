import {useFeedbackState} from '../feedback/useFeedbackState';
import {toast} from '../feedback/notify';
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_DESIGN, FONT_STACKS, buttonText, storeHeaderColors } from './design';
import { placeStoreOrder } from './api';
import {customerApi} from '../auth/customerSession';
import './storefront.css';
import Checkout from '../commerce/Checkout';
import CategoryHome from './CategoryHome';
import ShopDirections from '../maps/ShopDirections';
import StoreHeader from './StoreHeader';
import StoreCampaigns from './StoreCampaigns';
import Icon from './StoreIcon';
import PurchaseSelector from '../variants/PurchaseSelector';
import OrderOptions from '../variants/OrderOptions';
import {emptySelection,purchaseFor,purchaseForLine,lineKey,cartSnapshot,cartProblem,loadSelection,saveSelection} from '../variants/purchase';
import {campaignImage,storeDepartments} from './premiumConfig';
import { familyFor, profiles, productSearchText } from './categoryProfiles';

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);
function saved(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; } }
function Photo({ product }) {
  return product.imageUrl ? <img src={product.imageUrl} alt={product.name} loading="lazy" /> : <div className="sf-placeholder" aria-label="Product photo not added"><svg viewBox="0 0 100 100" fill="none" aria-hidden="true"><path d="m25 30 25-12 25 12v40L50 84 25 70V30Z" stroke="currentColor" strokeWidth="2"/><path d="m25 30 25 14 25-14M50 44v40M38 24l25 14v14" stroke="currentColor" strokeWidth="2"/></svg></div>;
}
export default function Storefront({ shop, products = [], website, preview = false, page = '', onNavigate, onOrderPlaced,checkoutOpen=false,onLogin,onOrders }) {
  const design = { ...DEFAULT_DESIGN, ...website?.design };
  const content = website?.content || {};
  const family = familyFor(shop.category, !design.family||design.family==='auto'?shop.categoryFamily:design.family);
  const profile = profiles[family];
  const [department, setDepartment] = useState('All');
  const [sort, setSort] = useState('default');
  const [stockOnly, setStockOnly] = useState(false);
  const [facet,setFacet] = useState('All');
  const [compare, setCompare] = useState([]);
  const [detailImage, setDetailImage] = useState('');
  const [detailSelection,setDetailSelection]=useState(emptySelection);
  const name = content.brandName || shop.shopName;
  const [previewPage, setPreviewPage] = useState('');
  const currentPage = preview ? previewPage : page.replace(/^\/+|\/+$/g, '');
  const [query, setQuery] = useState('');
  const go = next => { setQuery(''); setDepartment('All'); setFacet('All'); setDetailImage(''); if (preview) setPreviewPage(next); else onNavigate?.(next); };
  const chooseDepartment = next => { go('products'); setDepartment(next); };
  const cartKey = `localfind:store-cart:${shop._id || shop.subdomain}`;
  const [cart, setCart] = useState(() => {
    const items = preview ? [] : saved(cartKey, []);
    return Array.isArray(items) ? items.filter(x => typeof x.id === 'string' && Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 99) : [];
  });
  const [cartOpen, setCartOpen] = useState(checkoutOpen);
  const [session,setSession]=useState({checking:true,user:null});
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useFeedbackState('error','');
  const [confirmation, setConfirmation] = useFeedbackState('success','');
  const dialog = useRef(null);
  const cartTrigger = useRef(null);
  const checkoutReference = useRef(null);
  const signIn=()=>onLogin?.();
  useEffect(()=>{
    if(preview||!cartOpen)return;
    const controller=new AbortController();
    customerApi('/session',{signal:controller.signal}).then(data=>setSession({checking:false,user:data.user})).catch(err=>{if(err.name!=='AbortError'){setSession({checking:false,user:null});if(err.status!==401)setError('Cannot verify your account. Please retry opening the bag.');}});
    return()=>controller.abort();
  },[cartOpen,preview]);
  useEffect(() => { if (!preview) localStorage.setItem(cartKey, JSON.stringify(cart)); }, [cart, cartKey, preview]);
  useEffect(()=>{checkoutReference.current=null;},[cart]);
  useEffect(() => {
    if(preview)return;
    const previous=document.title;
    const product=products.find(p=>currentPage==='products/'+p._id);
    const label=product?.name||({products:'Our collection',about:'Our story',contact:'Visit & contact'})[currentPage];
    document.title=label?`${label} | ${name}`:`${name} | ${shop.category}`;
    let description=document.querySelector('meta[name="description"]');const hadDescription=Boolean(description),previousDescription=description?.content;
    if(!description){description=document.createElement('meta');description.name='description';document.head.appendChild(description);}
    description.content=(product?.description||content.intro||shop.description||`${name}, your local ${shop.category} store in ${shop.city||'your neighbourhood'}.`).slice(0,300);
    let icon=document.querySelector('link[rel="icon"]');const hadIcon=Boolean(icon),previousIcon=icon?.getAttribute('href'),previousType=icon?.getAttribute('type');
    if(!icon){icon=document.createElement('link');icon.rel='icon';document.head.appendChild(icon);}
    const logo=content.logo||shop.shopLogo;
    const initial=name.charAt(0).toUpperCase().replace(/[<>&"']/g,'');
    icon.href=logo||'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${design.primary}"/><text x="32" y="44" text-anchor="middle" fill="${buttonText(design.primary)}" font-family="Arial,sans-serif" font-size="42" font-weight="600">${initial}</text></svg>`);
    if(logo)icon.removeAttribute('type');else icon.type='image/svg+xml';
    return()=>{document.title=previous;if(hadDescription)description.content=previousDescription||'';else description.remove();if(hadIcon){icon.setAttribute('href',previousIcon||'');if(previousType)icon.type=previousType;else icon.removeAttribute('type');}else icon.remove();};
  },[name,shop.category,shop.city,shop.description,shop.shopLogo,preview,currentPage,products,content.intro,content.logo,design.primary]);
  useEffect(() => {
    if(!cartOpen||preview||!shop.deliveryAvailable)return;
    const previous=document.body.style.overflow;document.body.style.overflow='hidden';
    return()=>{document.body.style.overflow=previous;};
  },[cartOpen,preview,shop.deliveryAvailable]);
  useEffect(() => {
    if (!cartOpen || !shop.deliveryAvailable) return;
    dialog.current?.focus();
    const keyboard = e => {
      if (e.key === 'Escape' && !placing) { setCartOpen(false); cartTrigger.current?.focus(); }
      if (e.key === 'Tab') {
        const nodes = [...(dialog.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href]') || [])];
        if (!nodes.length) return;
        if (e.shiftKey && (document.activeElement === nodes[0] || document.activeElement === dialog.current)) { e.preventDefault(); nodes.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === nodes.at(-1)) { e.preventDefault(); nodes[0].focus(); }
      }
    };
    document.addEventListener('keydown', keyboard);
    return () => document.removeEventListener('keydown', keyboard);
  }, [cartOpen, placing, shop.deliveryAvailable]);
  const phone = String(shop.whatsapp || '').replace(/\D/g, '');
  const fullPhone = phone.length === 10 ? `91${phone}` : phone;
  const coordinates = shop.location?.coordinates;
  const destination = coordinates?.length === 2 ? `${coordinates[1]},${coordinates[0]}` : [shop.address, shop.city].filter(Boolean).join(', ');
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
  const enabled = type => design.sections.some(s => s.type === type && s.enabled);
  const lines=cart.map(item=>{const product=products.find(p=>p._id===item.id);return {...item,product,purchase:purchaseForLine(product,item)};});
  const invalidCart=Boolean(cartProblem(lines));
  const total=lines.reduce((sum,item)=>sum+(item.purchase.price||0)*item.qty,0);
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
  const add=(product,selection={...emptySelection(),productId:product._id})=>{
    if(preview||!product.inStock||!shop.deliveryAvailable||product.saleMode==='enquiry')return;
    const purchase=purchaseFor(product,selection);if(!purchase.ready){setError(purchase.message);return;}
    const next={id:product._id,...cartSnapshot(product,purchase),qty:purchase.qty},key=lineKey(next),existing=cart.find(item=>lineKey(item)===key);
    if(existing&&existing.qty+next.qty>Math.min(99,purchase.stockQuantity)){setError('Your bag already contains this option. Review the available quantity.');setCartOpen(true);return;}
    setCart(previous=>previous.some(item=>lineKey(item)===key)?previous.map(item=>lineKey(item)===key?{...item,qty:item.qty+next.qty}:item):[...previous,next]);
    setConfirmation('');setError('');setCartOpen(true);
    toast.success(product.name+' added to your bag.');
  };
  const updateQty=(line,delta)=>setCart(previous=>previous.map(item=>{if(lineKey(item)!==lineKey(line))return item;const product=products.find(p=>p._id===item.id),purchase=purchaseForLine(product,item);return {...item,qty:delta<0?item.qty+delta:Math.min(99,purchase.stockQuantity??0,item.qty+delta)};}).filter(item=>item.qty>0));
  const submit = async details => {
    setError('');
    if (preview || placing) return;
    if (!shop.deliveryAvailable || invalidCart || !cart.length) return setError('Check delivery availability and the items in your bag.');
    setPlacing(true);
    try {
      await customerApi('/session');
      const payload={shopId:shop._id,...details};
      const signature=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload))))].map(b=>b.toString(16).padStart(2,'0')).join('');
      const checkoutKey=`localfind:checkout:${shop._id}`;
      const previous=saved(checkoutKey,null);
      checkoutReference.current=previous?.signature===signature&&typeof previous.requestId==='string'?previous.requestId:crypto.randomUUID();
      try{localStorage.setItem(checkoutKey,JSON.stringify({signature,requestId:checkoutReference.current}));}catch{/* Keep the reference in memory when browser storage is unavailable. */}
      const result = await placeStoreOrder({...payload,requestId:checkoutReference.current});
      localStorage.removeItem(checkoutKey);
      const purchased=new Set(cart.map(lineKey));
      localStorage.setItem('cart',JSON.stringify(saved('cart',[]).filter(i=>!purchased.has(lineKey(i)))));
      setCart([]); setConfirmation(`Order ${result.order._id.slice(-6).toUpperCase()} received. ${name} will contact you to confirm availability and delivery time.`);
      await onOrderPlaced?.();
    } catch (err) { if(err.status===401){signIn();localStorage.removeItem('token');localStorage.removeItem('user');}else{setError(err.message);await onOrderPlaced?.();} } finally { setPlacing(false); }
  };
  const departments = storeDepartments(products);
  const facetName = ({toys:'Recommended age',footwear:'Available sizes',fashion:'Available sizes',books:'Language',beauty:'Shade',furniture:'Material',sports:'Sport',bakery:'Egg / eggless'})[family] || 'Brand';
  const facetValues = p => facetName === 'Brand' ? [p.brand].filter(Boolean) : (p.attributes?.find(a => a.label.toLowerCase() === facetName.toLowerCase())?.value || '').split(',').map(v=>v.trim()).filter(Boolean);
  const facets = [...new Set(products.flatMap(facetValues))];
  const visibleProducts = products.filter(p => productSearchText(p).includes(query.toLowerCase()) && (department === 'All' || p.catalogCategory === department) && (!stockOnly || p.inStock) && (facet === 'All' || facetValues(p).includes(facet)))
    .sort((a,b) => sort === 'low' ? a.price-b.price : sort === 'high' ? b.price-a.price : sort === 'name' ? a.name.localeCompare(b.name) : 0);
  const productId = currentPage.startsWith('products/') ? currentPage.slice(9) : null;
  const detailProduct = products.find(p => p._id === productId);
  const detailValue=detailSelection.productId===productId?detailSelection:loadSelection(productId);
  const detailPurchase=purchaseFor(detailProduct,detailValue);
  const chooseDetail=next=>{if(!preview)saveSelection(next);setDetailSelection(next);setDetailImage('');};
  const hero = <CategoryHome key="hero" family={family} variant={design.variant || 'signature'} shop={shop} content={content} products={products} go={go} chooseDepartment={chooseDepartment}/>;
  const displayProducts=currentPage===''&&!query&&department==='All'&&!stockOnly&&facet==='All'?visibleProducts.slice(0,8):visibleProducts;
  const collection = <section className="sf-wrap sf-collection" key="products">
    <div className="sf-section-heading"><div><span className="sf-eyebrow">{currentPage==='products'?'THE COMPLETE COLLECTION':profile.label+' / SELECTED FOR YOU'}</span><h2>{content.collectionTitle || profile.collection}</h2><p>Discover the details. Find your favourites.</p></div><button className="cx-quiet-link" onClick={()=>{go('products');setStockOnly(false);setFacet('All');}}>{currentPage==='products'?products.length+' products':'Shop all products'}<Icon name="arrow" size={17}/></button></div>
    <div className="sf-catalog-toolbar"><label className="sf-search"><Icon name="search" size={18}/><input aria-label="Search this shop" placeholder={family==='books'?'Search title, author or ISBN…':family==='hardware'?'Search name, part or specification…':'Find something in our store…'} value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Clear search" onClick={()=>setQuery('')}><Icon name="close" size={16}/></button>}</label><div className="sf-catalog-filters"><label><span>{family==='books'?'Shelf':'Department'}</span><select value={department} onChange={e=>setDepartment(e.target.value)}><option value="All">All departments</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label>{facets.length>0&&<label><span>{facetName}</span><select value={facet} onChange={e=>setFacet(e.target.value)}><option value="All">All options</option>{facets.map(f=><option key={f}>{f}</option>)}</select></label>}<label><span>Sort by</span><select value={sort} onChange={e=>setSort(e.target.value)}><option value="default">Store selection</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="name">Name: A–Z</option></select></label></div></div>
    <div className="sf-catalog-summary"><span>{displayProducts.length===visibleProducts.length?visibleProducts.length:displayProducts.length+' of '+visibleProducts.length} {visibleProducts.length===1?'product':'products'}{department!=='All'?' · '+department:''}</span><label><input type="checkbox" checked={stockOnly} onChange={e=>setStockOnly(e.target.checked)}/>In stock only</label></div>
    {family==='electronics'&&compare.length>0&&<div className="cx-comparison"><h3>Compare specifications · {compare.length}/3</h3><table><thead><tr><th>Product</th>{products.filter(p=>compare.includes(p._id)).map(p=><th key={p._id}>{p.name}</th>)}</tr></thead><tbody>{['Price',...new Set(products.filter(p=>compare.includes(p._id)).flatMap(p=>(p.attributes||[]).map(a=>a.label)))].map(label=><tr key={label}><th>{label}</th>{products.filter(p=>compare.includes(p._id)).map(p=><td key={p._id}>{label==='Price'?money(p.price):p.attributes?.find(a=>a.label===label)?.value||'Not listed'}</td>)}</tr>)}</tbody></table></div>}
    {displayProducts.length?<div className="sf-product-grid">{displayProducts.map(product=><article className="sf-product" key={product._id}><button className="sf-product-image" onClick={()=>go('products/'+product._id)} aria-label={'View '+product.name}><Photo product={product}/>{!product.inStock?<span className="sf-stock-label">Out of stock</span>:product.mrp>product.price&&<span className="sf-saving-label">{Math.round((1-product.price/product.mrp)*100)}% off</span>}<span className="sf-photo-link"><Icon name="diagonal" size={16}/></span></button><div className="sf-product-info"><span className="sf-eyebrow">{product.brand||product.catalogCategory||shop.category}</span><button className="sf-product-name" onClick={()=>go('products/'+product._id)}>{product.name}</button><p className="cx-product-meta">{product.attributes?.length?product.attributes.slice(0,2).map(a=>a.value).join(' · '):product.unit||'Piece'}</p><div className="sf-product-pricing"><strong>{product.priceRange?.max>product.priceRange?.min&&<small className="pv-price-from">From</small>}{money(product.price)}</strong>{product.mrp>product.price&&<s>{money(product.mrp)}</s>}<span>/ {product.unit||'piece'}</span></div><div className="sf-product-bottom"><span className={'sf-product-stock '+(!product.inStock?'is-unavailable':'')}><span/>{product.inStock?'In stock':'Unavailable'}</span>{shop.deliveryAvailable&&product.saleMode!=='enquiry'?<button className="sf-add" disabled={!product.inStock||preview} onClick={()=>product.variants?.length||product.customizations?.length?go('products/'+product._id):add(product)} aria-label={(product.variants?.length||product.customizations?.length?'Choose options for ':'Add ')+product.name+(product.variants?.length||product.customizations?.length?'':' to bag')}><Icon name="plus" size={14}/>{product.variants?.length||product.customizations?.length?'Choose':'Add'}</button>:!shop.deliveryAvailable?<a className="sf-card-visit" href={directions} target="_blank" rel="noreferrer">Visit store<Icon name="diagonal" size={12}/></a>:<button className="sf-card-visit" onClick={()=>go('products/'+product._id)}>Enquire<Icon name="arrow" size={13}/></button>}</div>{!shop.deliveryAvailable&&<p className="sf-delivery-caption">Online delivery unavailable</p>}{family==='electronics'&&<label className="cx-compare-label"><input type="checkbox" checked={compare.includes(product._id)} disabled={!compare.includes(product._id)&&compare.length>=3} onChange={e=>setCompare(prev=>e.target.checked?[...prev,product._id]:prev.filter(id=>id!==product._id))}/>Compare specifications</label>}</div></article>)}</div>:<div className="sf-empty"><Icon name="search" size={34}/><h3>{query||department!=='All'||stockOnly||facet!=='All'?'No matching products':'Our collection is coming soon'}</h3><p>Try another department or contact our store for help.</p><button className="sf-outline" onClick={()=>{setDepartment('All');setStockOnly(false);setFacet('All');setQuery('');}}>Show all products<Icon name="arrow" size={16}/></button></div>}
    {displayProducts.length<visibleProducts.length&&<div className="sf-view-all"><button className="sf-outline" onClick={()=>go('products')}>Explore all {products.length} products<Icon name="arrow" size={16}/></button></div>}
    {currentPage===''&&<StoreCampaigns family={family} content={content} products={products} go={go}/>}
  </section>;
  const about=<section className="sf-wrap sf-about" key="about"><div className="sf-about-visual"><img src={content.promotionBanner||campaignImage(family)} alt={profile.label+' collection inspiration'} loading="lazy"/><span>{name} / {shop.city||'Your neighbourhood'}</span></div><div className="sf-about-copy"><span className="sf-eyebrow">INDEPENDENT SPIRIT. LOCAL HEART.</span><h2>{content.aboutTitle||'More than a store.\nPart of your neighbourhood.'}</h2><p>{content.about||shop.description||`We are ${name}, your local ${shop.category.toLowerCase()} store in ${shop.city||'the neighbourhood'}. Discover our collection online, then stop by to explore the details and speak with our team.`}</p><div className="sf-about-signature"><span className="sf-brand-mark">{name.charAt(0)}</span><span><strong>{name}</strong><small>{profile.label} · {shop.city||'Your neighbourhood'}</small></span></div><button className="cx-quiet-link" onClick={()=>go('contact')}>We would love to meet you<Icon name="arrow" size={17}/></button></div></section>;
  const contact=<section className="sf-wrap sf-contact" key="contact"><div className="sf-contact-intro"><span className="sf-eyebrow">JUST AROUND THE CORNER</span><h2>A real store.<br/>A familiar welcome.</h2><p>Find us nearby. Come see the details in person.</p></div><div className="sf-contact-layout"><div className="sf-contact-details"><div><Icon name="pin" size={22}/><span><h3>Find our store</h3><p>{shop.address}{shop.city?', '+shop.city:''}</p></span></div>{shop.openTime&&<div><Icon name="clock" size={22}/><span><h3>Store hours</h3><p>{shop.openTime} – {shop.closeTime}</p></span></div>}<div><Icon name={shop.deliveryAvailable?'bag':'store'} size={22}/><span><h3>{shop.deliveryAvailable?'Order from your local store':'Come shop in person'}</h3><p>{shop.deliveryAvailable?'Your address determines delivery charges. We confirm your order and delivery time by phone.':'Online delivery is unavailable. Browse here and purchase in store.'}</p></span></div><div className="sf-contact-actions"><button className="sf-button" onClick={()=>go(currentPage==='contact'?'products':'contact')}>{currentPage==='contact'?'Browse the collection':'Distance & directions'}<Icon name="arrow" size={16}/></button>{phone&&<a className="sf-outline" href={'tel:+'+fullPhone}><Icon name="phone" size={16}/>Call store</a>}</div>{phone&&<a className="sf-whatsapp-link" href={'https://wa.me/'+fullPhone} target="_blank" rel="noreferrer"><Icon name="chat" size={17}/>Chat with our store on WhatsApp<Icon name="diagonal" size={14}/></a>}</div><div className="sf-contact-card">{currentPage==='contact'?<ShopDirections shop={shop} preview={preview}/>:<><span className="sf-eyebrow">PLAN YOUR VISIT</span><Icon name="pin" size={48}/><h3>Good things are closer<br/>than you think.</h3><p>See our map location and find a route from your starting point.</p><button className="sf-outline" onClick={()=>go('contact')}>Find your way here<Icon name="diagonal" size={16}/></button></>}</div></div></section>;
  const sections={hero,products:collection,about,contact};
  const detail = detailProduct ? <section className="sf-wrap sf-detail"><button className="sf-text-button" onClick={() => go('products')}>← Back to {family === 'bakery' ? 'menu' : 'collection'}</button><div className="sf-detail-grid"><div><div className="sf-detail-photo"><Photo product={{ ...detailProduct, imageUrl: detailImage || detailPurchase.imageUrl || detailProduct.imageUrl }}/></div>{detailProduct.gallery?.length > 0 && <div className="cx-product-gallery">{[detailProduct.imageUrl,...detailProduct.gallery].filter(Boolean).map((url,i) => <button key={i} aria-label={`View product photo ${i+1}`} onClick={() => setDetailImage(url)}><img src={url} alt=""/></button>)}</div>}</div><div><span className="sf-eyebrow">{detailProduct.brand || detailProduct.catalogCategory || shop.category}</span><h1>{detailProduct.name}</h1><strong className="sf-detail-price">{detailPurchase.from&&<small className="pv-price-from">From</small>}{money(detailPurchase.price)} <small>/ {detailPurchase.unit}</small></strong>{detailPurchase.mrp > detailPurchase.price && <p>MRP <s>{money(detailPurchase.mrp)}</s></p>}<p className="sf-detail-description">{detailProduct.description || 'Contact our store for more details about this product.'}</p>{detailProduct.attributes?.length > 0 && <dl className="cx-specs">{detailProduct.attributes.map(a => <div key={a.label} style={{display:'contents'}}><dt>{a.label}</dt><dd>{a.value}</dd></div>)}</dl>}<p className="sf-availability">{detailProduct.variants?.length&&!detailPurchase.variant?'Choose your options to see availability':detailPurchase.inStock?'● '+detailPurchase.stockQuantity+' available':'○ Currently out of stock'}</p><PurchaseSelector product={detailProduct} value={detailValue} onChange={chooseDetail} showQuantity={Boolean(shop.deliveryAvailable&&detailProduct.saleMode!=='enquiry')} disabled={placing}/>{shop.deliveryAvailable && detailProduct.saleMode !== 'enquiry' ? <button className="sf-button" disabled={!detailPurchase.ready || preview} onClick={() => add(detailProduct,detailValue)}>Add to bag</button> : <a className="sf-button" href={directions} target="_blank" rel="noreferrer">Visit our store ↗</a>}{phone && <a className="sf-product-question" href={`https://wa.me/${fullPhone}?text=${encodeURIComponent(`Hi, I would like to ask about ${detailProduct.name}. Please confirm its options, availability and price.`)}`} target="_blank" rel="noreferrer">{detailProduct.saleMode === 'enquiry' ? 'Enquire about this product →' : 'Ask us about this product →'}</a>}{family === 'pharmacy' && <p className="cx-product-meta">Check medicine and prescription requirements directly with the pharmacist.</p>}</div></div><ShopDirections shop={shop} preview={preview}/></section> : <div className="sf-empty"><h2>Product not found</h2><button className="sf-button" onClick={() => go('products')}>Browse the collection</button></div>;
  return <div onClickCapture={preview?e=>{if(e.target.closest("button"))e.preventDefault();}:undefined} onKeyDownCapture={preview?e=>{if(e.key==="Enter"&&e.target.tagName==="INPUT")e.preventDefault();}:undefined} className={`sf-root sf-${design.layout} sf-family-${family} sf-variant-${design.variant || 'signature'} ${preview ? 'sf-preview' : ''}`} style={{ '--sf-primary': design.primary, '--sf-bg': design.background, '--sf-text': design.text, '--sf-button-text': buttonText(design.primary), '--sf-font': FONT_STACKS[design.font] || FONT_STACKS.sans, '--sf-radius': design.radius === 'square' ? '3px' : '12px', '--sf-columns': design.columns, ...storeHeaderColors(design) }}>
    <StoreHeader shop={shop} name={name} content={content} profile={profile} currentPage={currentPage} go={go} departments={departments} activeDepartment={department} chooseDepartment={chooseDepartment} products={products} onSearch={value=>{go('products');setQuery(value);}} onOrders={onOrders} onBag={()=>setCartOpen(true)} cartTrigger={cartTrigger} count={count} preview={preview} directions={directions} enabled={enabled}/>
    <main id="sf-main">{!shop.deliveryAvailable&&<div className="sf-wrap"><div className="sf-delivery-note"><Icon name="store" size={18}/><strong>Shop in store</strong><span>Online delivery is unavailable. Discover the collection here and visit us to purchase.</span><button onClick={()=>go('contact')}>Plan your visit<Icon name="arrow" size={14}/></button></div></div>}{productId?detail:currentPage==='products'?collection:currentPage==='about'?about:currentPage==='contact'?contact:currentPage===''?design.sections.filter(s=>s.enabled).map(s=>sections[s.type]):<div className="sf-empty"><h2>Page not found</h2><button className="sf-button" onClick={()=>go('')}>Return home</button></div>}</main>
    <section className="sf-service-bar" aria-label="Shopping with our store"><div className="sf-wrap"><div><Icon name="store" size={23}/><span><strong>A real local store</strong><small>{shop.city||'Right in your neighbourhood'}</small></span></div><div><Icon name="box" size={23}/><span><strong>Explore before you visit</strong><small>Products, details & current prices</small></span></div><div><Icon name={shop.deliveryAvailable?'phone':'pin'} size={23}/><span><strong>{shop.deliveryAvailable?'Personal order confirmation':'Discover online. Shop in store.'}</strong><small>{shop.deliveryAvailable?'Delivery timing confirmed by our team':'See it in person before you choose'}</small></span></div></div></section>
    <footer className="sf-footer"><div className="sf-wrap sf-footer-grid"><div className="sf-footer-brand"><strong>{name}</strong><p>{content.tagline||`Your neighbourhood ${shop.category.toLowerCase()} store. Browse online, discover in person.`}</p><span>{shop.city||'Your neighbourhood'} / {profile.label}</span></div><div><h3>Explore our store</h3><button onClick={()=>go('')}>Home</button><button onClick={()=>go('products')}>Our collection</button>{enabled('about')&&<button onClick={()=>go('about')}>Our story</button>}{!preview&&<button onClick={onOrders}>My orders</button>}</div><div><h3>Come say hello</h3><p>{shop.address}{shop.city?', '+shop.city:''}</p>{shop.openTime&&<span>{shop.openTime} – {shop.closeTime}</span>}<button className="sf-footer-directions" onClick={()=>go('contact')}>Visit & directions<Icon name="diagonal" size={14}/></button></div><div><h3>Here to help</h3><p>Questions about a product? Our team knows the collection.</p>{phone?<><a href={'tel:+'+fullPhone}>Call our store<Icon name="phone" size={13}/></a><a href={'https://wa.me/'+fullPhone} target="_blank" rel="noreferrer">WhatsApp<Icon name="diagonal" size={13}/></a></>:<button onClick={()=>go('contact')}>Visit our store<Icon name="arrow" size={14}/></button>}</div></div><div className="sf-wrap sf-footer-bottom"><small>© {new Date().getFullYear()} {name} · All rights reserved.</small><span>Independently yours. <span>Powered by Local Find</span></span></div></footer>
    {cartOpen && !preview && shop.deliveryAvailable && <div className="sf-modal-backdrop"><section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="sf-bag-title" className="sf-cart">
      <div className="sf-cart-title"><div><span className="sf-eyebrow">{name}</span><h2 id="sf-bag-title">Your shopping bag</h2></div><button className="sf-close" aria-label="Close shopping bag" disabled={placing} onClick={() => { setCartOpen(false); cartTrigger.current?.focus(); }}>×</button></div>
        {confirmation && <div className="sf-success" role="status"><p>{confirmation}</p><button className="sf-button" onClick={onOrders}>Track your order →</button></div>}{error && <div className="sf-error" role="alert"><p>{error}</p><button className="sf-text-button" onClick={onOrders}>Check existing orders before retrying →</button></div>}
      {!cart.length && !confirmation && <div className="sf-empty"><h3>A little room for something good.</h3><p>Your bag is empty. Explore our collection to get started.</p></div>}
{lines.map(item => <div className="sf-cart-line" key={lineKey(item)}><div><strong>{item.product?.name || 'Unavailable product'}</strong><OrderOptions item={item}/><p>{item.product ? money(item.purchase.price) : 'This item was removed'}{item.product && !item.purchase.inStock ? ' · Unavailable selection' : ''}{Number.isInteger(item.purchase.stockQuantity) && <span> · {item.purchase.stockQuantity} available</span>}</p></div><div className="sf-quantity"><button disabled={placing} aria-label={`Reduce quantity of ${item.product?.name || 'item'}`} onClick={() => updateQty(item, -1)}>−</button><span>{item.qty}</span><button disabled={placing || item.qty >= Math.min(99,item.purchase.stockQuantity??0)} aria-label={`Increase quantity of ${item.product?.name || 'item'}`} onClick={() => updateQty(item, 1)}>+</button></div><button className="sf-remove" disabled={placing} onClick={() => setCart(prev => prev.filter(x => lineKey(x)!==lineKey(item)))}>Remove</button></div>)}
      {cart.length > 0 && <><div className="sf-total"><span>Product total</span><strong>{money(total)}</strong></div>{!shop.deliveryAvailable ? <p className="sf-error">Home delivery is currently unavailable. Please call or visit our store.</p> : invalidCart ? <p className="sf-error">Please remove unavailable items before placing your order.</p> : session.checking ? <p role="status">Checking your account…</p> : !session.user ? <div className="sf-checkout"><h3>Sign in to order</h3><p>Your bag is saved. Sign in to place and track your order.</p><button className="sf-button" onClick={signIn}>Sign in &amp; continue →</button></div> : <Checkout shopId={shop._id} items={lines.map(({product,qty,purchase})=>({productId:product._id,...cartSnapshot(product,purchase),qty}))} placing={placing} onSubmit={submit}/>}</>}
    </section></div>}
  </div>;
}
