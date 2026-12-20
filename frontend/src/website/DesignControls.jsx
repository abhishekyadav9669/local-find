import { profiles, familyFor } from './categoryProfiles';
export default function DesignControls({ value, onChange, category }) {
  const update = (key, next) => onChange({ ...value, [key]: next });
  const move = (index, delta) => {
    const sections = [...value.sections];
    [sections[index], sections[index + delta]] = [sections[index + delta], sections[index]];
    update('sections', sections);
  };
  return <div className="we-fields">
    <label>Business experience<select value={value.family || 'auto'} onChange={e => update('family', e.target.value)}><option value="auto">Automatically match the shop category</option>{Object.entries(profiles).filter(([key]) => !category || key === familyFor(category) || key === value.family).map(([key,p]) => <option key={key} value={key}>{p.label}</option>)}</select></label>
    <label>Homepage composition<select value={value.variant || 'signature'} onChange={e => update('variant', e.target.value)}><option value="signature">Signature — category collection & campaign</option><option value="directory">Directory — departments, store information & buying guide</option></select></label>
    <label>Product card styling<select value={value.layout} onChange={e => update('layout', e.target.value)}><option value="market">Clean catalogue</option><option value="editorial">Editorial typography</option><option value="studio">Framed product cards</option></select></label>
    <div className="we-colors">{[['primary', 'Brand colour'], ['background', 'Background'], ['text', 'Text colour']].map(([key, label]) => <label key={key}>{label}<div><input aria-label={label} type="color" value={value[key]} onChange={e => update(key, e.target.value)} /><span>{value[key]}</span></div></label>)}</div>
    <div className="we-row"><label>Heading font<select value={value.font} onChange={e => update('font', e.target.value)}><option value="sans">Modern sans</option><option value="serif">Classic serif</option><option value="mono">Technical mono</option></select></label><label>Corners<select value={value.radius} onChange={e => update('radius', e.target.value)}><option value="rounded">Soft rounded</option><option value="square">Crisp square</option></select></label></div>
    <label>Products per row on desktop<select value={value.columns} onChange={e => update('columns', Number(e.target.value))}>{[2, 3, 4].map(n => <option key={n} value={n}>{n} products</option>)}</select></label>
    <div><span className="we-label">Homepage sections</span><p className="we-hint">Arrange your homepage. The product collection stays visible.</p>{value.sections.map((section, index) => <div className="we-section-row" key={section.type}><label><input type="checkbox" checked={section.enabled} disabled={section.type === 'products'} onChange={e => update('sections', value.sections.map(s => s.type === section.type ? { ...s, enabled: e.target.checked } : s))} />{({ hero: 'Welcome banner', products: 'Product collection', about: 'Our story', contact: 'Visit & contact' })[section.type]}</label><div><button type="button" aria-label={`Move ${section.type} up`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button><button type="button" aria-label={`Move ${section.type} down`} disabled={index === value.sections.length - 1} onClick={() => move(index, 1)}>↓</button></div></div>)}</div>
  </div>;
}
