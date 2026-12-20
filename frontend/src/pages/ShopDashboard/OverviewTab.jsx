import {useEffect, useState} from 'react';
import {useFeedbackState} from '../../feedback/useFeedbackState';
import DashboardInsights from '../../components/DashboardInsights';
import {lastSevenDays} from '../../components/insightDates';
import {shopUrl} from '../../website/api';
import {shopApi} from './shopApi';

export default function OverviewTab({shop, onNavigate, onToggleDelivery, deliveryBusy}) {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [notice, setNotice] = useFeedbackState('success', '');
  const [error, setError] = useFeedbackState('error', '');

  useEffect(() => {
    const controller = new AbortController();
    const load = () => Promise.all([
      shopApi(`/products/${shop._id}`, {signal: controller.signal}),
      shopApi(`/orders/${shop._id}`, {signal: controller.signal}),
    ]).then(([nextProducts, nextOrders]) => {
      setProducts(nextProducts);
      setOrders(nextOrders);
    }).catch(reason => {
      if (reason.name !== 'AbortError') setError(reason.message);
    });
    load();
    const timer = setInterval(load, 10000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [shop._id, setError]);

  const url = shopUrl(shop.subdomain);
  const pending = orders.filter(order => order.status === 'Pending').length;
  const active = orders.filter(order => ['Accepted', 'Out for Delivery'].includes(order.status)).length;
  const delivered = orders.filter(order => order.status === 'Delivered').length;
  const cancelled = orders.filter(order => order.status === 'Cancelled').length;
  const counts = new Map(lastSevenDays().map(day => [day.key, 0]));
  orders.forEach(order => {
    if (!order.createdAt) return;
    const day = new Date(order.createdAt).toLocaleDateString('sv-SE', {timeZone: 'Asia/Kolkata'});
    if (counts.has(day)) counts.set(day, counts.get(day) + 1);
  });
  const trend = [...counts].map(([key, count]) => ({key, count}));
  const segments = [
    {label: 'Pending', value: pending, color: '#d69a55'},
    {label: 'In progress', value: active, color: '#6d9bb1'},
    {label: 'Delivered', value: delivered, color: '#79ad98'},
    {label: 'Cancelled', value: cancelled, color: '#b4bdc3'},
  ];
  const metrics = [
    ['Products', products.length, 'Your online catalogue'],
    ['Available units', products.reduce((sum, product) => sum + (product.stockQuantity || 0), 0), 'Counted across selling packs'],
    ['Low stock', products.filter(product => product.stockQuantity > 0 && product.stockQuantity <= 5).length, '5 units or fewer'],
    ['Pending orders', pending, 'Waiting for your confirmation'],
  ];
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setNotice('Website link copied.'); }
    catch { setNotice('Select and copy the website link below.'); }
  };

  return <section>
    <div className="sd-page-heading"><div><h1>Shop overview</h1><p>{shop.shopName} · {shop.city}{shop.state ? `, ${shop.state}` : ''}</p></div><button className="sd-primary" onClick={() => onNavigate('products')}>Manage your stock ↗</button></div>
    {error && <p className="sd-notice error" role="alert">{error}</p>}
    {notice && <p className="sd-notice" role="status">{notice}</p>}
    <div className="sd-metrics">{metrics.map(([label, value, hint]) => <div className="sd-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>)}</div>
    <DashboardInsights trend={trend} segments={segments} breakdownTitle="Order status" breakdownNote="Every order for your shop, grouped by its current status."/>
    <div className="sd-overview-grid">
      <div className="sd-brand-panel"><span>SHOP WEBSITE</span><h2>Your shop website</h2><p>Share your shop link with customers. Update your catalogue or edit your website design below.</p><div className="sd-share-link"><input aria-label="Your shop website link" readOnly value={url}/><button className="sd-secondary" onClick={copy}>Copy link</button></div><div className="sd-overview-actions"><a className="sd-secondary" href={url} target="_blank" rel="noreferrer">Visit website ↗</a><button className="sd-secondary" onClick={() => onNavigate('appearance')}>Open website studio</button></div></div>
      <div className="sd-panel"><h2>Recent orders</h2><p>{pending ? `${pending} customers are waiting for your confirmation.` : 'New customer requests will appear here.'} Call to confirm availability and delivery time.</p><button className="sd-primary" onClick={() => onNavigate('orders')}>View orders →</button><hr style={{border: 0, borderTop: '1px solid #d5dde1', margin: '26px 0'}}/><h2>Home delivery</h2><p>{shop.deliveryAvailable ? 'Your shop is accepting delivery requests.' : 'Customers can browse online and visit your shop.'}</p><button className="sd-secondary" disabled={deliveryBusy} onClick={onToggleDelivery}>{deliveryBusy ? 'Updating…' : shop.deliveryAvailable ? 'Turn delivery off' : 'Turn delivery on'}</button></div>
    </div>
  </section>;
}
