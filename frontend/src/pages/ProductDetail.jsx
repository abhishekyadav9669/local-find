import PageNavigation from '../components/PageNavigation';
import {useFeedbackState} from '../feedback/useFeedbackState';
import {toast} from '../feedback/notify';
import {useEffect,useState} from 'react';
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom';
import {customerApi} from '../auth/customerSession';
import ShopDirections from '../maps/ShopDirections';
import './customer.css';
import './product-detail.css';
import PurchaseSelector from '../variants/PurchaseSelector';
import {purchaseFor,lineKey,cartSnapshot,loadSelection,saveSelection,emptySelection} from '../variants/purchase';
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n);
export default function ProductDetail(){
 const {id}=useParams();
 const [params]=useSearchParams();
 const variant=params.get('variant')||'';
 return <ProductDetails key={id+':'+variant} id={id} scannedVariant={variant}/>;
}
function ProductDetails({id,scannedVariant}){
 const navigate=useNavigate();
 const [selection,setSelection]=useState(()=>scannedVariant?null:loadSelection(id));
 const [product,setProduct]=useState(null),[error,setError]=useFeedbackState('error',''),[notice,setNotice]=useFeedbackState('success',''),[adding,setAdding]=useState(false),[photo,setPhoto]=useState('');
 useEffect(()=>{const controller=new AbortController();let pending=false;const load=async()=>{if(pending)return;pending=true;try{const value=await customerApi('/product/'+id,{signal:controller.signal});setProduct(value);setError('');}catch(e){if(e.name!=='AbortError')setError(e.message);}finally{pending=false;}};load();const timer=setInterval(load,10000);window.addEventListener('focus',load);return()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',load);};},[id,setError]);
 function selectionForProduct(value){
  if(selection?.productId===id)return selection;
  if(!scannedVariant)return loadSelection(id);
  const variant=value?.variants?.find(option=>option.id===scannedVariant);
  return {...emptySelection(),productId:id,options:Object.fromEntries((variant?.selections||[]).map(option=>[option.name,option.value]))};
 }
 const add=async checkout=>{
  if(adding)return;setAdding(true);setNotice('');
  try{
   const chosen=purchaseFor(product,selectionForProduct(product));if(!chosen.ready){setNotice(chosen.message);return;}
   const latest=await customerApi('/product/'+id);setProduct(latest);
   if(scannedVariant&&!selection&&!latest.variants?.some(option=>option.id===scannedVariant)){setNotice('The scanned pack changed. Open the product again to choose a pack.');return;}
   if(!latest.shopId.deliveryAvailable){setNotice('Online delivery is unavailable. Please visit the store.');return;}
   if(!latest.inStock||latest.saleMode==='enquiry'){setNotice('This item is not available for online ordering. Please contact the store.');return;}
   let cart=[];try{cart=JSON.parse(localStorage.getItem('cart'))||[];}catch{/* Start an empty bag if saved data is damaged. */}
   if(!Array.isArray(cart))cart=[];
   const chosenNow=purchaseFor(latest,selectionForProduct(latest));if(!chosenNow.ready){setNotice(chosenNow.message);return;}
   const item={productId:latest._id,shopId:latest.shopId._id,...cartSnapshot(latest,chosenNow),qty:chosenNow.qty};const existing=cart.find(i=>lineKey(i)===lineKey(item));
   if(existing){if(existing.qty+item.qty>Math.min(99,chosenNow.stockQuantity)){setNotice('Your bag already contains this option. Review the available quantity.');return;}existing.qty+=item.qty;}else cart.push(item);
   localStorage.setItem('cart',JSON.stringify(cart));if(checkout){toast.success('Added to your bag. Review this shop’s order.');navigate('/cart');}else setNotice('Added to your bag.');
  }catch(e){setNotice(e.message);}finally{setAdding(false);}
 };
 const purchase=purchaseFor(product,selectionForProduct(product));
 const updateSelection=next=>{saveSelection(next);setSelection(next);setPhoto('');setNotice('');};
 const scannedPackMissing=Boolean(product&&scannedVariant&&!selection&&!product.variants?.some(option=>option.id===scannedVariant));
 const shop=product?.shopId,canOrder=!scannedPackMissing&&product?.inStock&&shop?.deliveryAvailable&&product?.saleMode!=='enquiry';
 const photos=[...new Set([purchase.imageUrl,product?.imageUrl,...(product?.gallery||[])].filter(Boolean))];
 const phone=String(shop?.whatsapp||'').replace(/\D/g,''),fullPhone=phone.length===10?'91'+phone:phone;
 return <div className="customer-root pd-root"><PageNavigation><Link className="lf-nav-action" to="/cart">Shopping bag</Link><Link className="lf-nav-action" to="/orders">My orders</Link></PageNavigation><main className="customer-main">{error?<p role="alert" className="customer-error">{error}</p>:!product?<p role="status">Loading product details…</p>:<><nav className="pd-breadcrumb"><Link to="/">Local market</Link><span>/</span><Link to={'/search?category='+encodeURIComponent(product.category)}>{product.category}</Link><span>/</span><span>{product.name}</span></nav><div className="customer-product"><section className="pd-gallery"><div className="customer-card customer-photo">{photos.length?<img src={photos.includes(photo)?photo:photos[0]} alt={product.name}/>:<span>Photograph not added</span>}</div>{photos.length>1&&<div className="pd-thumbnails">{photos.map((src,i)=><button key={src} aria-label={'View photo '+(i+1)} aria-pressed={src===(photo||photos[0])} onClick={()=>setPhoto(src)}><img src={src} alt=""/></button>)}</div>}</section><section className="customer-card pd-information"><span className="customer-kicker">{product.brand||product.category}</span><h1>{product.name}</h1><div className="pd-price-line"><strong>{purchase.from&&<small className="pv-price-from">From</small>}{money(purchase.price)}</strong><span>/ {purchase.unit}</span>{purchase.mrp>purchase.price&&<><del>{money(purchase.mrp)}</del><small>{Math.round((1-purchase.price/purchase.mrp)*100)}% off</small></>}</div><span className={'customer-status '+(!product.inStock?'cancelled':'')}>{product.variants?.length&&!purchase.variant?'Choose your options':purchase.inStock?purchase.stockQuantity+' available':'Out of stock'}</span><h2>About this product</h2><p>{product.description||'Contact the shop for more details about this product.'}</p>{product.attributes?.length>0&&<dl className="pd-specs">{product.attributes.map((a,i)=><div key={a.label+i}><dt>{a.label}</dt><dd>{a.value}</dd></div>)}</dl>}{shop.deliveryAvailable?<p className="customer-muted">Checkout checks your selected address and delivery charge. The shop confirms delivery timing.</p>:<div className="customer-delivery-note"><strong>Online delivery unavailable</strong><p>Browse here, then visit the shop to purchase.</p></div>}{product.saleMode==='enquiry'&&<p className="customer-muted">Contact the shop to confirm options and price before purchasing.</p>}{scannedPackMissing&&<p className="pd-notice" role="status">The scanned pack has changed. <Link to={'/product/'+id}>Choose an available pack</Link></p>}{notice&&<p role="status" className="pd-notice">{notice} {canOrder&&<Link to="/cart">Review bag →</Link>}</p>}<PurchaseSelector product={product} value={selectionForProduct(product)} onChange={updateSelection} showQuantity={Boolean(shop.deliveryAvailable&&product.saleMode!=='enquiry')} disabled={adding}/><div className="customer-actions">{canOrder&&<><button className="customer-secondary" disabled={adding||!purchase.ready} onClick={()=>add(false)}>{adding?'Checking…':'Add to bag'}</button><button className="customer-button" disabled={adding||!purchase.ready} onClick={()=>add(true)}>Order now →</button></>}<Link className="customer-secondary" to={'/shop/'+shop.subdomain}>Visit shop website</Link></div><div className="pd-seller"><h2>{shop.shopName}</h2><p>{shop.address}{shop.city?', '+shop.city:''}</p>{shop.openTime&&shop.closeTime&&<p className="customer-muted">Store hours · {shop.openTime}–{shop.closeTime}</p>}<div className="pd-contact-links"><a href="#shop-directions">Distance & directions ↓</a>{phone&&<><a href={'tel:+'+fullPhone}>Call shop</a><a href={'https://wa.me/'+fullPhone+'?text='+encodeURIComponent('Hi, please confirm availability of '+product.name+'.')} target="_blank" rel="noreferrer">WhatsApp ↗</a></>}</div></div></section></div><div id="shop-directions" className="pd-directions"><ShopDirections shop={shop}/></div></>}</main></div>;
}
