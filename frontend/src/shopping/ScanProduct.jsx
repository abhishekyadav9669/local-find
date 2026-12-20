import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {customerApi} from '../auth/customerSession';
import PageNavigation from '../components/PageNavigation';
import {validPoint} from '../maps/location';
import {savedRadius} from '../market/searchSuggestions';
import LocationControl from '../market/LocationControl';
import LocationDialog from '../market/LocationDialog';
import {Icon} from '../market/MarketUI';
import {stored} from '../market/marketUtils';
import BarcodeCapture from './BarcodeCapture';
import PhotoLookup from './PhotoLookup';
import ScanOffers from './ScanOffers';
import './barcode.css';

export default function ScanProduct() {
  const [mode, setMode] = useState('photo');
  const [location, setLocation] = useState(() => stored('lf-market-location'));
  const [locationOpen, setLocationOpen] = useState(false);
  const [shops, setShops] = useState([]);
  const [entry, setEntry] = useState('');
  const [barcode, setBarcode] = useState('');
  const [sort, setSort] = useState('nearest');
  const [response, setResponse] = useState(null);
  const [retry, setRetry] = useState(0);
  const radius = savedRadius(location);
  const locationValid = Boolean(validPoint(location));
  const body = mode === 'barcode' && barcode && locationValid
    ? JSON.stringify({barcode, location: {lat: Number(location.lat), lng: Number(location.lng)}, radiusKm: radius, sort})
    : '';
  const key = body && body + ':' + retry;
  const current = response?.key === key ? response : null;

  useEffect(() => {
    if (!body) return;
    const controller = new AbortController();
    customerApi('/shopping/barcode', {method: 'POST', body: JSON.parse(body), signal: controller.signal})
      .then(data => { if (!controller.signal.aborted) setResponse({key, data}); })
      .catch(error => { if (!controller.signal.aborted) setResponse({key, error: error.message}); });
    return () => controller.abort();
  }, [body, key]);

  function openLocation() {
    setLocationOpen(true);
    customerApi('/shops').then(setShops).catch(() => {});
  }
  function saveLocation(next) {
    setLocation(next);
    if (next) localStorage.setItem('lf-market-location', JSON.stringify(next));
    else localStorage.removeItem('lf-market-location');
  }
  function lookup(value) {
    setEntry(value);
    setBarcode(value);
    setRetry(attempt => attempt + 1);
    if (!locationValid) openLocation();
  }

  return <div className="customer-root scan-page">
    <PageNavigation>
      <Link className="lf-nav-action" to="/search"><Icon name="search" size={17}/> Search</Link>
      <Link className="lf-nav-action" to="/cart"><Icon name="bag" size={17}/> Bag</Link>
    </PageNavigation>
    <main className="customer-main">
      <header className="scan-heading">
        <div><h1>Scan to Find</h1><p className="customer-muted">Use a photo or barcode to find products in nearby shops.</p></div>
        <div className="mk-root scan-location"><LocationControl location={location} onLocation={openLocation}/></div>
      </header>
      <div className="scan-modes" role="group" aria-label="Search method">
        <button type="button" className="customer-secondary" aria-pressed={mode==='photo'} onClick={()=>setMode('photo')}>Product photo</button>
        <button type="button" className="customer-secondary" aria-pressed={mode==='barcode'} onClick={()=>setMode('barcode')}>Barcode</button>
      </div>
      {mode==='photo' ? <PhotoLookup location={location} locationValid={locationValid} radius={radius} openLocation={openLocation}/> : <div className="scan-layout">
        <section className="customer-card scan-controls-card" aria-label="Scan a barcode">
          <h2><Icon name="camera" size={21}/> Product barcode</h2>
          <p className="customer-muted">Use the barcode printed on the pack.</p>
          <BarcodeCapture key={retry} onRead={lookup}/>
          <form className="scan-form" onSubmit={event => {event.preventDefault(); lookup(entry);}}>
            <label htmlFor="barcode-entry">Enter barcode</label>
            <input id="barcode-entry" required inputMode="numeric" autoComplete="off" maxLength={14}
              pattern="(?:[0-9]{8}|[0-9]{12,14})" placeholder="8, 12, 13 or 14 digits" value={entry}
              onChange={event => setEntry(event.target.value.replace(/\D/g, ''))}/>
            <button className="customer-button" type="submit"><Icon name="search" size={17}/> Find nearby</button>
          </form>
        </section>
        <section className="customer-card scan-results" aria-label="Nearby results" aria-busy={Boolean(key && !current)}>
          <div className="scan-results-heading">
            <h2>Nearby offers</h2>
            <label>Sort by <select value={sort} onChange={event => setSort(event.target.value)}>
              <option value="nearest">Nearest</option><option value="price">Lowest price</option>
            </select></label>
          </div>
          {!barcode && <p className="customer-muted">Scan or enter a barcode to see shops and prices here.</p>}
          {barcode && !locationValid && <div><p>Choose a precise location to search around you.</p>
            <button className="customer-secondary" type="button" onClick={openLocation}>Choose location</button></div>}
          {body && !current && <p role="status">Finding nearby shops…</p>}
          {current?.error && <p role="alert" className="customer-error">{current.error}</p>}
          {current?.data && !current.data.offers.length && <div className="scan-empty" role="status">
            <h3>{current.data.status === 'out_of_stock' ? 'This pack is out of stock nearby' : 'No listing for this barcode nearby'}</h3>
            <p className="customer-muted">Search a wider area or check the barcode on the pack.</p>
            <button className="customer-secondary" type="button" onClick={openLocation}>Change search area</button>
          </div>}
          {current?.data?.offers.length > 0 && <>
            <p className="scan-matched" role="status">Exact barcode match · {current.data.offers.length} nearby offers</p>
            <ScanOffers offers={current.data.offers}/>
          </>}
        </section>
      </div>}
    </main>
    {locationOpen && <div className="mk-root scan-location-dialog"><LocationDialog value={location} shops={shops}
      save={saveLocation} close={() => setLocationOpen(false)}/></div>}
  </div>;
}
