import {optionSummary} from './purchase';
import './variants.css';
export default function OrderOptions({item}){const options=optionSummary(item.selections);if(!options&&!item.customizations?.length&&!item.sku&&!item.unit)return null;return <div className="pv-order-options">{options&&<div>{options}</div>}{item.unit&&item.unit!=='Piece'&&<div>Unit: {item.unit}</div>}{(item.customizations||[]).map(c=><div key={c.name}>{c.name}: {c.value}</div>)}{item.sku&&<small>SKU: {item.sku}</small>}</div>;}
