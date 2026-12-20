import {useEffect,useState} from 'react';
import {shopApi} from './shopApi';
import {rupees,orderDate} from '../../commerce/finance';
import './finance.css';

export default function ShopFinance({shopId}){
  const [from,setFrom]=useState(''),[to,setTo]=useState(''),[page,setPage]=useState(1),[revision,setRevision]=useState(0),[value,setValue]=useState({path:'',report:null,error:''});
  const path='/commerce/shops/'+shopId+'/finance?'+new URLSearchParams({from,to,page});
  useEffect(()=>{
    const controller=new AbortController();
    const load=()=>shopApi(path,{signal:controller.signal}).then(report=>setValue({path,report,error:''})).catch(e=>{if(e.name!=='AbortError')setValue({path,report:null,error:e.message});});
    load();
    return()=>controller.abort();
  },[path,revision]);
  const report=value.path===path?value.report:null,error=value.path===path?value.error:'';
  const s=report?.summary;
  return <section className="sd-finance sd-panel" aria-labelledby="shop-finance-title">
    <div className="sd-finance-head"><div><h2 id="shop-finance-title">Sales & payments</h2><p>Completed orders, collected money and refunds for your shop.</p></div><div className="sd-finance-filters"><label>From<input type="date" value={from} max={to||undefined} onChange={e=>{setFrom(e.target.value);setPage(1);}}/></label><label>To<input type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setPage(1);}}/></label>{(from||to)&&<button className="sd-secondary" onClick={()=>{setFrom('');setTo('');setPage(1);}}>All time</button>}<button className="sd-secondary" onClick={()=>setRevision(v=>v+1)}>Refresh ↻</button></div></div>
    <p className="sd-finance-note">Dates refer to when orders were placed (IST). Amounts reflect their current order and payment status. Online payments are in Razorpay test mode; no real money is transferred.</p>
    {error&&<p className="sd-notice error" role="alert">{error}</p>}
    {!report&&!error?<p role="status">Loading sales record…</p>:s&&<>
      <div className="sd-finance-metrics">
        {[['Completed orders',s.completedOrders,'Delivered requests'],['Completed sales',rupees(s.completedTotalPaise),'Products + delivery'],['Completed & collected',rupees(s.completedCollectedPaise),'Verified payment on delivered orders'],['Awaiting collection',rupees(s.awaitingCollectionPaise),'Delivered orders without recorded payment']].map(([label,value,hint])=><div className="sd-finance-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>)}
      </div>
      <div className="sd-finance-breakdown"><div><span>Product sales</span><strong>{rupees(s.completedProductPaise)}</strong></div><div><span>Delivery charges</span><strong>{rupees(s.completedDeliveryPaise)}</strong></div><div><span>Online captured</span><strong>{rupees(s.onlineCapturedPaise)}</strong></div><div><span>Cash recorded</span><strong>{rupees(s.cashCollectedPaise)}</strong></div><div><span>Refund pending</span><strong>{rupees(s.refundPendingPaise)}</strong></div><div><span>Refund processed</span><strong>{rupees(s.refundedPaise)}</strong></div></div>
      <div className="sd-finance-orders"><div className="sd-finance-subhead"><h3>Order records</h3><span>{s.orders} placed · {s.cancelledOrders} cancelled · {s.openOrders} in progress</span></div><div className="sd-table-wrap"><table className="sd-table"><thead><tr><th>Order / placed</th><th>Status</th><th>Method</th><th>Order total</th><th>Payment record</th></tr></thead><tbody>{report.rows.map(row=><tr key={row.id}><td><strong>#{row.id.slice(-6).toUpperCase()}</strong><small>{orderDate(row.createdAt)}</small></td><td>{row.status}</td><td>{row.method==='online'?'Online · test':row.method==='cash'?'Cash':'Not recorded'}</td><td>{rupees(row.total)}</td><td>{row.paymentStatus}</td></tr>)}</tbody></table></div>{!report.rows.length&&<p className="sd-finance-empty">No orders in this period.</p>}{report.pagination.pages>1&&<div className="sd-finance-pages"><button className="sd-secondary" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {report.pagination.pages}</span><button className="sd-secondary" disabled={page>=report.pagination.pages} onClick={()=>setPage(p=>p+1)}>Next</button></div>}</div>
    </>}
  </section>;
}
