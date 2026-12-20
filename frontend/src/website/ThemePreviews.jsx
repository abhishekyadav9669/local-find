import {useFeedbackState} from '../feedback/useFeedbackState';
import { useEffect, useState } from 'react';
import { websiteApi } from './api';
import { profiles, familyFor, previewProducts } from './categoryProfiles';
import { makePreviewShop } from './design';
import Storefront from './Storefront';
import './editor.css';
export default function ThemePreviews() {
  const [themes,setThemes] = useState([]);
  const [family,setFamily] = useState('grocery');
  const [key,setKey] = useState('');
  const [error,setError] = useFeedbackState('error','');
  const [device,setDevice]=useState('desktop');
  useEffect(() => { const c = new AbortController(); websiteApi('/themes',{signal:c.signal}).then(setThemes).catch(e => { if(e.name !== 'AbortError')setError(e.message); }); return () => c.abort(); },[]);
  const options = themes.filter(t => !t.categories.includes('All') && familyFor(t.categories[0],t.design.family) === family);
  const theme = options.find(t => t.key === key) || options[0];
return <><div className="we-root" style={{padding:'18px 24px',borderBottom:'1px solid #ddd',background:'#fff'}}><div className="we-gallery-header lf-nav-surface"><div><strong>Local Find · Website design gallery</strong><p className="we-hint">13 business experiences · Preview the design with illustrative products. Your live shop uses your own inventory.</p></div><div className="we-gallery-controls"><label>Business category <select aria-label="Preview business category" value={family} onChange={e => {setFamily(e.target.value);setKey('');}}>{Object.entries(profiles).map(([id,p]) => <option key={id} value={id}>{p.label}</option>)}</select></label><label>Website theme <select aria-label="Preview website theme" value={theme?.key || ''} onChange={e => setKey(e.target.value)}>{options.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}</select></label><div className="we-gallery-devices" aria-label="Preview size"><button className="lf-nav-action" aria-pressed={device==='desktop'} onClick={()=>setDevice('desktop')}>Desktop</button><button className="lf-nav-action" aria-pressed={device==='mobile'} onClick={()=>setDevice('mobile')}>Mobile</button></div><a className="lf-nav-action" href="/admin">Manage themes ↗</a></div></div>{error && <p role="alert">{error}</p>}</div>{theme ? <div className={'we-gallery-device '+device}><Storefront key={theme.key} shop={makePreviewShop(profiles[family].label)} products={previewProducts(family)} website={{design:theme.design,content:theme.defaultContent||{}}} preview/></div> : !error && <p style={{padding:40}}>Loading designs…</p>}</>;
}
