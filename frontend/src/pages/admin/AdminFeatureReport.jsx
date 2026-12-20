import {useState} from 'react';
import {Link} from 'react-router-dom';
import {date,Load,useAdminData} from './AdminKit';

import {featureLabels,resultLabels} from './featureLabels';

const operations = {
  identify:'Recognize photo',message:'Send message',nearby:'Nearby products',visual_ranking:'Compare product photos',
  lookup:'Find barcode',classification:'Classify message',demand:'Local demand',pause_delivery:'Pause delivery',
  update_stock:'Update stock',checkout:'Checkout',preview:'Create preview',status:'Provider status',submit:'Start preview',
};

export default function AdminFeatureReport({group,title,shopId=''}) {
  const [days,setDays]=useState(group==='photo_studio'?'1':'7');
  const query=new URLSearchParams({days,...(shopId?{shopId}:{})});
  const {data,error,reload}=useAdminData('/features/reports/'+group+'?'+query);
  return <section className="ad-panel">
    <div className="ad-panel-heading"><h2>{title}</h2><button type="button" className="ad-secondary" onClick={reload}>Refresh report</button></div>
    <div className="ad-filters"><label>Period (IST)<select value={days} onChange={event=>setDays(event.target.value)}>
      <option value="1">Today</option><option value="7">Last 7 days</option><option value="14">Last 14 days</option>
    </select></label></div>
    {!data ? <Load error={error} reload={reload}/> : <>
      {data.totals.length===0 ? <p className="ad-empty">No activity recorded for this period.</p> :
        <div className="ad-table-scroll"><table className="ad-table">
          <thead><tr><th>Feature</th><th>Action</th><th>Result</th><th>Count</th></tr></thead>
          <tbody>{data.totals.map(row=><tr key={[row.feature,row.operation,row.code].join('/')}>
            <td data-label="Feature">{featureLabels[row.feature]}</td><td data-label="Action">{operations[row.operation]||row.operation}</td>
            <td data-label="Result">{resultLabels[row.code]}</td><td data-label="Count">{row.count}</td>
          </tr>)}</tbody>
        </table></div>}
      {data.recent.length>0&&<details className="ad-details"><summary>Recent issues and no-result events</summary>
        <div className="ad-table-scroll"><table className="ad-table">
          <thead><tr><th>Time</th><th>Feature</th><th>Result</th><th>Reference</th></tr></thead>
          <tbody>{data.recent.map(row=><tr key={row._id}>
            <td data-label="Time">{date(row.at)}</td><td data-label="Feature">{featureLabels[row.feature]} <small>{operations[row.operation]||row.operation}</small></td>
            <td data-label="Result">{resultLabels[row.code]}</td><td data-label="Reference">
              {row.orderId&&<Link to={'/admin?tab=orders&q='+row.orderId}>Order #{String(row.orderId).slice(-6).toUpperCase()}</Link>}
              {row.shopId?.shopName&&<small>{row.shopId.shopName}</small>}
              {!row.orderId&&!row.shopId&&'Platform'}
            </td>
          </tr>)}</tbody>
        </table></div></details>}
    </>}
  </section>;
}

