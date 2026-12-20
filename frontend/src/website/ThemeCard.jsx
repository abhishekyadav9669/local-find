import { FONT_STACKS, makePreviewShop } from './design';
import { familyFor, profiles, previewProducts } from './categoryProfiles';
import CategoryHome from './CategoryHome';
export default function ThemeCard({ theme, category, selected, onSelect, action = 'Preview theme' }) {
  const d = theme.design;
  const family = familyFor(category || theme.categories.find(c => c !== 'All'), d.family);
  return <article className={`we-theme-card ${selected ? 'is-selected' : ''}`}>
<div className="we-category-thumb" aria-hidden="true" inert={true} style={{ background:d.background,color:d.text,'--sf-primary':d.primary,'--sf-bg':d.background,'--sf-text':d.text,'--sf-button-text':'white','--sf-font':FONT_STACKS[d.font],'--sf-radius':'12px' }}><div className="we-thumb-canvas sf-root" style={{background:d.background}}><div className="we-thumb-brand">{profiles[family].label.toUpperCase()} & CO. <span>COLLECTION · OUR STORE</span></div><CategoryHome family={family} variant={d.variant || 'signature'} shop={makePreviewShop(profiles[family].label)} content={{}} products={previewProducts(family)} go={() => {}} chooseDepartment={() => {}}/></div></div>
    <div className="we-theme-meta"><div><h3>{theme.name}</h3><p>{theme.description}</p></div><button type="button" className={selected ? 'we-primary' : 'we-secondary'} onClick={onSelect}>{selected ? 'Selected ✓' : action}</button></div>
  </article>;
}
