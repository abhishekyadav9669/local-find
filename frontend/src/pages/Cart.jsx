import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import PageNavigation from '../components/PageNavigation';
import Checkout from '../commerce/Checkout';
import DeliveryAddress from '../commerce/DeliveryAddress';
import {money,savedAddress,saveAddress} from '../commerce/delivery';
import {customerApi,loginForCheckout} from '../auth/customerSession';
import {useFeedbackState} from '../feedback/useFeedbackState';
import {toast} from '../feedback/notify';
import {Icon} from '../market/MarketUI';
import OrderOptions from '../variants/OrderOptions';
import {cartProblem,lineKey,optionSummary,purchaseForLine} from '../variants/purchase';
import './customer.css';
import './cart.css';

function savedCart() {
  try {
    const value = JSON.parse(localStorage.getItem('cart'));
    return Array.isArray(value) ? value.filter(item => typeof item?.productId === 'string' && Number.isInteger(item.qty) && item.qty > 0) : [];
  } catch { return []; }
}

const linePrice = ({purchase}) => purchase.unit && !purchase.from && Number.isFinite(purchase.price) ? purchase.price : null;
const productSubtotal = items => items.reduce((sum,item) => sum + (linePrice(item) ?? 0) * item.qty, 0);

function BagItem({item,busy,deliveryAvailable,onChange,onRemove}) {
  const {product,purchase,qty} = item;
  const name = product?.name || item.name || 'Saved product';
  const selections = purchase.variant ? purchase.selections : item.selections;
  const label = [name,optionSummary(selections)].filter(Boolean).join(', ');
  const image = purchase.imageUrl || product?.imageUrl || item.imageUrl;
  const price = linePrice(item);
  const maxQty = Math.min(99,purchase.stockQuantity ?? 0);
  const unit = purchase.unit || item.unit;
  return <li className="bag-item">
    <div className="bag-item-photo">
      <Icon name="bag" size={24}/>
      {image && <img key={image} src={image} alt="" loading="lazy" onError={event=>{event.currentTarget.hidden=true;}}/>}
    </div>
    <div className="bag-item-info">
      <h3>{product ? <Link to={'/product/'+item.productId}>{name}</Link> : name}</h3>
      {unit && <p className="bag-meta">{unit}</p>}
      <OrderOptions item={{...item,selections}}/>
      {price !== null && <p className="bag-meta">{money(price)} each</p>}
      {!purchase.ready && <p className="bag-item-warning">
        {purchase.message || 'This product is unavailable.'}
        {product && <> <Link to={'/product/'+item.productId}>Review options</Link></>}
      </p>}
    </div>
    <div className="bag-item-actions">
      <strong className="bag-line-price">{price !== null ? money(price * qty) : 'Unavailable'}</strong>
      <div className="bag-item-controls">
        <div className="customer-quantity bag-quantity" role="group" aria-label={'Quantity for '+label}>
          <button type="button" aria-label={'Reduce '+label} disabled={busy} onClick={()=>onChange(item,-1)}>−</button>
          <span aria-live="polite">{qty}</span>
          <button type="button" aria-label={'Increase '+label} disabled={busy||!deliveryAvailable||!purchase.inStock||qty>=maxQty}
            onClick={()=>onChange(item,1)}>+</button>
        </div>
        <button type="button" className="customer-text" aria-label={'Remove '+label} disabled={busy} onClick={()=>onRemove(item)}>Remove</button>
      </div>
    </div>
  </li>;
}

function BagShop({shopId,group,address,busy,onChange,onRemove,onCheckout}) {
  const {shop,items} = group;
  const problem = cartProblem(items);
  const deliveryAvailable = Boolean(shop?.deliveryAvailable);
  return <section className="customer-card bag-shop">
    <header className="bag-shop-heading">
      <div className="bag-shop-name">
        <span className="bag-shop-icon"><Icon name="shop" size={22}/></span>
        <div>
          <h2>{shop?.shopName || 'Unavailable items'}</h2>
          {shop && <p className="bag-meta">{[shop.city, deliveryAvailable ? 'Delivery available' : 'In-store only'].filter(Boolean).join(' · ')}</p>}
        </div>
      </div>
      {shop && <Link className="bag-shop-link" to={'/shop/'+shop.subdomain}>Visit store <Icon name="arrow" size={15}/></Link>}
    </header>
    <ul className="bag-items">{items.map(item=><BagItem key={lineKey(item)} item={item} busy={busy}
      deliveryAvailable={deliveryAvailable} onChange={onChange} onRemove={onRemove}/>)}</ul>
    <footer className="bag-shop-footer">
      <div className="bag-shop-subtotal"><span>Shop subtotal</span><strong>{money(productSubtotal(items))}</strong></div>
      {deliveryAvailable && !problem && <Checkout shopId={shopId} externalAddress={address}
        addressHint={<a href="#bag-delivery-address">Confirm your delivery address</a>}
        items={items.map(item=>({productId:item.product._id,variantId:item.purchase.variantId,
          customizations:item.purchase.customizations,price:item.purchase.price,qty:item.qty}))}
        placing={busy} onSubmit={details=>onCheckout(group,details)}/>}
      {problem && <p className="customer-error" role="status">{problem}</p>}
    </footer>
  </section>;
}

export default function Cart() {
  const navigate = useNavigate();
  const [address,setAddress] = useState(savedAddress);
  const [cart,setCart] = useState(savedCart);
  const [products,setProducts] = useState({});
  const [loading,setLoading] = useState(true);
  const [error,setError] = useFeedbackState('error','');
  const [busy,setBusy] = useState(false);
  const [order,setOrder] = useState(null);
  const placing = useRef(false);
  const requestIds = useRef(new Map());

  useEffect(()=>{localStorage.setItem('cart',JSON.stringify(cart));},[cart]);
  const productIds = JSON.stringify([...new Set(cart.map(item=>item.productId))]);
  useEffect(()=>{
    const controller = new AbortController();
    const ids = JSON.parse(productIds);
    async function load() {
      const results = await Promise.allSettled(ids.map(id=>customerApi('/product/'+id,{signal:controller.signal})));
      if (controller.signal.aborted) return;
      const next = {};
      let unavailable = false;
      results.forEach((result,index)=>{
        if (result.status === 'fulfilled') next[ids[index]] = result.value;
        else if (result.reason.status !== 404) unavailable = true;
      });
      setProducts(next);
      setLoading(false);
      setError(unavailable?'Some products could not be refreshed. Try again before checkout.':'');
    }
    load();
    const timer = setInterval(load,10000);
    return ()=>{controller.abort();clearInterval(timer);};
  },[productIds,setError]);

  const groups = new Map();
  for (const item of cart) {
    const product = products[item.productId];
    const shop = product?.shopId;
    const key = shop?._id || item.shopId || 'unavailable';
    const group = groups.get(key) || {shop:null,items:[]};
    if (shop) group.shop = shop;
    group.items.push({...item,product,purchase:purchaseForLine(product,item)});
    groups.set(key,group);
  }

  function change(item,delta) {
    setCart(old=>old.map(entry=>lineKey(entry)===lineKey(item)?{...entry,qty:Math.min(99,entry.qty+delta)}:entry).filter(entry=>entry.qty>0));
    toast.success(delta<0?'Bag quantity reduced.':'Bag quantity updated.');
  }
  function removeItem(item) {
    setCart(old=>old.filter(entry=>lineKey(entry)!==lineKey(item)));
    toast.success('Removed from your bag.');
  }
  async function checkout(group, details) {
    if (placing.current) return;
    placing.current = true;
    setBusy(true);
    setError('');
    try {
      const key = details.quoteId + ':' + details.paymentMethod;
      if (!requestIds.current.has(key)) requestIds.current.set(key, crypto.randomUUID());
      const result = await customerApi('/orders', {method:'POST', feedback:false, body:{
        shopId:group.shop._id, ...details, requestId:requestIds.current.get(key),
      }});
      const bought = new Map(group.items.map(item => [lineKey(item), item.qty]));
      const remaining = savedCart().map(item => ({...item, qty: item.qty - (bought.get(lineKey(item)) || 0)}))
        .filter(item => item.qty > 0);
      try { localStorage.setItem('cart', JSON.stringify(remaining)); } catch { /* Keep the successful order visible. */ }
      setCart(remaining);
      setOrder(result.order);
      requestIds.current.delete(key);
    } catch (failure) {
      if (failure.status === 401) loginForCheckout(navigate, '/cart');
      else throw failure;
    } finally {
      placing.current = false;
      setBusy(false);
    }
  }

  const itemCount = cart.reduce((sum,item)=>sum+item.qty,0);
  const shopCount = [...groups.values()].filter(group=>group.shop).length;
  const total = [...groups.values()].reduce((sum,group)=>sum+productSubtotal(group.items),0);

  return <div className="customer-root bag-page">
    <PageNavigation>
      <Link className="lf-nav-action" to="/">Continue browsing</Link>
      <Link className="lf-nav-action" to="/orders">My orders</Link>
    </PageNavigation>
    <main className="customer-main bag-main">
      <header className="bag-heading">
        <div className="bag-heading-copy">
          <span className="bag-heading-icon"><Icon name="bag" size={27}/></span>
          <div><h1>Your shopping bag</h1><p className="customer-muted">Review your items and check out with each shop separately.</p></div>
        </div>
        {itemCount>0 && <span className="bag-count">{itemCount} {itemCount===1?'item':'items'}</span>}
      </header>
      {error && <p className="customer-error" role="alert">{error}</p>}
      {order && <p className="customer-success" role="status">Order #{String(order._id).slice(-6).toUpperCase()} placed. <Link to="/orders">View my orders</Link></p>}
      {loading && cart.length>0 ? <div className="customer-card bag-loading" role="status">Refreshing your bag…</div>
        : !cart.length ? <section className="customer-card bag-empty">
          <span className="bag-heading-icon"><Icon name="bag" size={29}/></span>
          <h2>Your bag is empty</h2>
          <Link className="customer-button" to="/">Explore the market <Icon name="arrow" size={17}/></Link>
        </section>
        : <div className="bag-layout">
          <div className="bag-groups">
            {[...groups].map(([key,group])=><BagShop key={key} shopId={key} group={group}
              address={address} busy={busy} onChange={change} onRemove={removeItem} onCheckout={checkout}/>)}
          </div>
          <aside className="bag-aside" aria-label="Bag summary and delivery">
            <section className="customer-card bag-summary">
              <h2>Bag summary</h2>
              <dl>
                <div><dt>Items</dt><dd>{itemCount}</dd></div>
                <div><dt>Shops</dt><dd>{shopCount}</dd></div>
                <div className="bag-summary-total"><dt>Items subtotal</dt><dd>{money(total)}</dd></div>
              </dl>
              <p className="bag-meta">Delivery charges are confirmed separately for each shop.</p>
            </section>
            <section id="bag-delivery-address" tabIndex={-1} className="customer-card bag-address" aria-label="Delivery address">
              <DeliveryAddress value={address} onChange={value=>{saveAddress(value);setAddress(value);}} disabled={busy}/>
            </section>
          </aside>
        </div>}
    </main>
  </div>;
}

