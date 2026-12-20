import {useFeedbackState} from '../feedback/useFeedbackState';
import { useEffect, useState } from 'react';
import { websiteApi, shopUrl } from './api';
import { blankWebsite } from './design';
import DesignControls from './DesignControls';
import ThemeCard from './ThemeCard';
import {campaignImage,creative} from './premiumConfig';
import Storefront from './Storefront';
import './editor.css';
import WorkspaceScreen from '../workspace/WorkspaceScreen';
import useUnsavedChanges from '../workspace/useUnsavedChanges';
import {useWorkspace} from '../workspace/context';
import { familyFor, profiles } from './categoryProfiles';

export default function WebsiteEditor({ shop }) {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [savedDraft, setSavedDraft] = useState('');
  const [tab, setTab] = useState('home');
  const [editorTab,setEditorTab]=useState('content');
  const {confirmLeave}=useWorkspace();
  const [device, setDevice] = useState('desktop');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useFeedbackState('error','');
  const [notice, setNotice] = useFeedbackState('success','');
  const [retry, setRetry] = useState(0);
  const [publishedAt, setPublishedAt] = useState(null);
  const dirty = draft && savedDraft !== JSON.stringify(draft);
  const {markSaved}=useUnsavedChanges(dirty,busy);
  const back=()=>{setDraft(savedDraft?JSON.parse(savedDraft):null);setTab('home');setError('');};
  useEffect(() => {
    const controller = new AbortController();
    websiteApi(`/shops/${shop._id}`, { signal: controller.signal }).then(result => {
      setError('');
      setData(result);
      const initial = result.shop.website?.draft || result.shop.website?.published || (result.themes[0] ? blankWebsite(result.themes[0]) : null);
      setDraft(initial); setSavedDraft(JSON.stringify(initial)); setPublishedAt(result.shop.website?.publishedAt);

    }).catch(err => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [shop._id, retry,setError]);
  const setContent = (key, value) => { setDraft(prev => ({ ...prev, content: { ...prev.content, [key]: value } })); setNotice(''); };
  const select = theme => { if(dirty&&!confirmLeave())return;setDraft(prev => ({ ...blankWebsite(theme), content: {...(theme.defaultContent||{}),...Object.fromEntries(Object.entries(prev?.content||{}).filter(([,value])=>value!==''&&value!==null))} })); setTab('customize'); setNotice('Theme selected. Preview and publish when you are ready.'); };
  const save = async publish => {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await websiteApi(`/shops/${shop._id}/draft`, { method: 'PUT', body: JSON.stringify(draft) });
      setDraft(result.draft); setSavedDraft(JSON.stringify(result.draft));markSaved();
      if (publish) {
        const live = await websiteApi(`/shops/${shop._id}/publish`, { method: 'POST' });
        setPublishedAt(live.publishedAt); setNotice('Your website is published. Open it to see your changes.');
      } else setNotice('Draft saved. Your published website has not changed.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const upload = (key, file) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) return setError('Choose a PNG, JPEG or WebP image smaller than 1 MB.');
    const reader = new FileReader();
    reader.onload = () => { setContent(key, reader.result); setError(''); };
    reader.onerror = () => setError('This image could not be read. Please try another file.');
    reader.readAsDataURL(file);
  };
  if (!data) return <div className="we-root we-loading" role="status">{error ? <><p role="alert">{error}</p><button onClick={() => setRetry(n => n + 1)}>Try again</button><a href="/login">Log in</a></> : 'Loading your website studio…'}</div>;
  const currentTheme = data.themes.find(t => t.key === draft?.themeKey);
  const liveTheme=data.themes.find(t=>t.key===data.shop.website?.published?.themeKey);
  const updateAvailable=liveTheme&&(liveTheme.version||1)>(data.shop.website?.published?.themeVersion||1);
  const artworkFamily=familyFor(shop.category,draft?.design.family==='auto'?data.shop.categoryFamily:draft?.design.family);
  const profile=profiles[artworkFamily];
  const fields = [['brandName', 'Website name', shop.shopName, 100], ['tagline', 'Tagline', `${profile.label} in ${shop.city || 'your neighbourhood'}`, 160], ['headline', 'Welcome headline', creative[artworkFamily].title, 160], ['intro', 'Welcome message', shop.description || profile.intro, 600], ['announcement', 'Announcement bar', 'Optional offer or store update', 180], ['collectionTitle', 'Collection heading', profile.collection, 120], ['aboutTitle', 'Story heading', `Meet ${shop.shopName}`, 120], ['about', 'Your story', 'Introduce your shop, your people and your products.', 3000], ['promotionLabel', 'Campaign label', 'THE STORE EDIT', 60], ['promotionTitle', 'Campaign headline', 'Latest in store', 120], ['promotionText', 'Campaign message', 'Introduce your collection or a store update.', 600]];
  if(tab==='home')return <section className="we-root"><div className="we-heading"><div><span className="we-kicker">SHOP WEBSITE</span><h1>Website studio</h1><p>Choose an area to update your shop website.</p></div><a className="we-secondary" href={shopUrl(shop.subdomain)} target="_blank" rel="noreferrer">Open website ↗</a></div><div className="dw-hub"><article className="dw-tile"><h2>Website themes</h2><p>Browse category-specific themes and select a design for your shop.</p><button className="we-secondary" onClick={()=>setTab('themes')}>Browse themes →</button></article><article className="dw-tile"><h2>Content & design</h2><p>Manage text, logo, banners, colours and page sections.</p><button className="we-primary" disabled={!draft} onClick={()=>{setEditorTab('content');setTab('customize');}}>Edit website →</button></article></div></section>;
  return <section className="we-root dw-studio"><WorkspaceScreen key={tab} section="Website studio" title={tab==='themes'?'Choose a website theme':'Edit website'} description={tab==='themes'?'Preview category themes with your products.':'Update your website, save a draft or publish it for customers.'} onBack={back}>

    <div className="we-toolbar"><div className="we-tabs"><button className={tab==='themes'?'active':''} disabled={busy} onClick={()=>setTab('themes')}>Choose a theme</button><button className={tab==='customize'?'active':''} disabled={busy||!draft} onClick={()=>setTab('customize')}>Edit website</button></div><div className="we-actions"><span className="we-hint">{dirty?'Unsaved changes':publishedAt?'Published website · Draft editor':'Draft website'}</span><button className="we-secondary" disabled={busy||!draft||!currentTheme} onClick={()=>save(false)}>Save draft</button><button className="we-primary" disabled={busy||!draft||!currentTheme} onClick={()=>save(true)}>{busy?'Saving…':'Publish changes ↗'}</button></div></div>
    {error && <div className="we-alert error" role="alert">{error}</div>}{notice && <div className="we-alert success" role="status">{notice}</div>}
    {updateAvailable&&<div className="we-alert success">A newer version of {liveTheme.name} is available. Your live website keeps its saved design. Choose this theme in the library to preview the latest version, then publish when ready.</div>}
    {draft && !currentTheme && <div className="we-alert error">Your previously selected theme is no longer available for this category. Choose another theme to publish. Your current live website is still available.</div>}
{tab==='customize'&&<div className="dw-tabs" role="tablist" aria-label="Website editor sections">{[['content','Content'],['images','Logo & banners'],['design','Design & sections'],['preview','Preview']].map(([key,label])=><button type="button" key={key} role="tab" aria-selected={editorTab===key} onClick={()=>setEditorTab(key)}>{label}</button>)}</div>}
{tab === 'themes' ? <><div className="we-section-heading"><h2>Themes for {shop.category}</h2><span>{data.themes.length} available designs</span></div><p className="we-hint">Select a design to preview it with your own products. Your text and images stay with you when you switch themes.</p><div className="we-theme-grid">{data.themes.map(theme => <ThemeCard category={shop.category} key={theme.key} theme={theme} selected={draft?.themeKey === theme.key} onSelect={() => select(theme)} />)}</div>{data.themes.length === 0 && <div className="we-loading">No themes are available for this category yet. Contact the platform administrator.</div>}</> : draft && <div className="we-workspace">
      {editorTab!=='preview'&&<fieldset className="we-controls" disabled={busy}>{editorTab==='content'&&<section><h2>Store content</h2><div className="we-fields">{fields.map(([key, label, placeholder, max]) => <label key={key}>{label}{(max > 200 || key==='headline') ? <textarea rows={key === 'about' ? 5 : key==='headline' ? 2 : 3} maxLength={max} value={draft.content?.[key] || ''} placeholder={placeholder} onChange={e => setContent(key, e.target.value)} /> : <input maxLength={max} value={draft.content?.[key] || ''} placeholder={placeholder} onChange={e => setContent(key, e.target.value)} />}</label>)}</div></section>}
        {editorTab==='images'&&<section><h2>Logo & campaign images</h2><div className="we-fields">{[['logo', 'Store logo'], ['banner', 'Homepage banner'], ['promotionBanner', 'Campaign poster']].map(([key, label]) => <div className="we-image-field" key={key}><label>{label}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => upload(key, e.target.files?.[0])}/></label><p className="we-hint">PNG, JPEG or WebP · Up to 1 MB</p>{key!=='logo'&&<button type="button" className="we-secondary" onClick={()=>setContent(key,campaignImage(artworkFamily))}>Use professional category image</button>}{draft.content?.[key] && <><img src={draft.content[key]} alt={`${label} preview`}/><button className="we-text-button" onClick={() => setContent(key, '')}>Remove image</button></>}<label>Or paste an image URL<input type="url" placeholder="https://…" value={(draft.content?.[key]?.startsWith('data:')||draft.content?.[key]?.startsWith('/themes/')) ? '' : draft.content?.[key] || ''} onChange={e => setContent(key, e.target.value)} /></label></div>)}</div></section>}
        {editorTab==='design'&&<section><h2>Design & sections</h2><label className="we-check"><input type="checkbox" checked={draft.content?.showPromotions!==false} onChange={e=>setContent('showPromotions',e.target.checked)}/>Show campaign posters on homepage</label><DesignControls category={shop.category} value={draft.design} onChange={design => { setDraft({ ...draft, design }); setNotice(''); }} /></section>}
      </fieldset>}
      {editorTab==='preview'&&<div className="we-preview-column"><div className="we-preview-toolbar"><span>LIVE PREVIEW · {currentTheme?.name || 'Saved theme'}</span><div><button className={device === 'desktop' ? 'active' : ''} onClick={() => setDevice('desktop')}>Desktop</button><button className={device === 'mobile' ? 'active' : ''} onClick={() => setDevice('mobile')}>Mobile</button></div></div><div className="we-preview-surface"><div className={`we-preview-device ${device}`}><div className="we-browser-bar"><span>● ● ●</span><span>{shop.subdomain}.localfind.in</span><span>↗</span></div><Storefront key={draft.themeKey} shop={{...shop,categoryFamily:data.shop.categoryFamily}} products={data.products} website={draft} preview /></div></div><p className="we-hint">Preview uses your shop's products. Checkout is available on the published website.</p></div>}
    </div>}
  </WorkspaceScreen></section>;
}
