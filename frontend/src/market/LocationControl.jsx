import {Icon} from './MarketUI';
import {savedRadius} from './searchSuggestions';
import './market-header.css';

export default function LocationControl({location,onLocation,radiusLabel}) {
  const km = savedRadius(location);
  const radius = location?.lat != null ? radiusLabel || (km < 1 ? km * 1000 + ' m' : km + ' km') : '';
  const label = [location?.label || 'Choose shopping location', radius].filter(Boolean).join(' · ');
  return <div className="mh-location-card">
    <button type="button" className="mh-location-main" onClick={onLocation} title={label}>
      <span className="mh-location-icon"><Icon name="pin" size={21}/></span>
      <span><strong>{label}</strong></span><span className="mh-chevron" aria-hidden="true">⌄</span>
    </button>
  </div>;
}
