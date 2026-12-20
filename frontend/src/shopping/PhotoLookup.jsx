import {useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {customerApi} from '../auth/customerSession';
import {Icon} from '../market/MarketUI';
import ScanOffers from './ScanOffers';

function photoRequestError(error) {
  if (error.status === 404) {
    return 'Photo search is missing from the running backend. Restart the Local Find backend with the latest code, then try this photo again.';
  }
  return error.message;
}

function toPhoto(source, width, height) {
  if (!width || !height) throw new Error('This image could not be opened.');
  const scale = Math.min(1, 1400 / Math.max(width,height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(source,0,0,canvas.width,canvas.height);
  for (const quality of [.88,.76,.62]) {
    const data = canvas.toDataURL('image/jpeg',quality);
    if (data.startsWith('data:image/jpeg;') && data.length < 1350000) return data;
  }
  throw new Error('Choose a smaller photo and try again.');
}

function PhotoCamera({onTake, onClose, onError}) {
  const video = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(()=>{
    let cancelled = false;
    let stream;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error();
        stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if (cancelled) { stream.getTracks().forEach(track=>track.stop()); return; }
        video.current.srcObject = stream;
      } catch {
        if (!cancelled) setError('Could not open the camera. Check camera permission or choose a photo.');
      }
    }
    start();
    return ()=>{cancelled=true; stream?.getTracks().forEach(track=>track.stop());};
  },[]);
  return <div className="scan-photo-camera">
    <video ref={video} className="scan-video" playsInline muted autoPlay onLoadedData={()=>setReady(true)} aria-label="Product photo camera preview"/>
    <div className="scan-controls">
      <button type="button" className="customer-button" disabled={!ready} onClick={()=>{
        try {onTake(toPhoto(video.current,video.current.videoWidth,video.current.videoHeight));}
        catch (failure) {onError(failure.message);}
      }}>Take photo</button>
      <button type="button" className="customer-secondary" onClick={onClose}>Close camera</button>
    </div>
    {error && <p role="alert" className="customer-error">{error}</p>}
  </div>;
}

export default function PhotoLookup({location,locationValid,radius,openLocation}) {
  const [image,setImage] = useState('');
  const [camera,setCamera] = useState(false);
  const [reading,setReading] = useState(false);
  const [identified,setIdentified] = useState(null);
  const [recognizing,setRecognizing] = useState(false);
  const [error,setError] = useState('');
  const [sort,setSort] = useState('match');
  const [results,setResults] = useState(null);
  const [retry,setRetry] = useState(0);
  const fileInput = useRef(null);
  const recognition = useRef(null);
  const fileTask = useRef(0);
  useEffect(()=>()=>{recognition.current?.abort();fileTask.current+=1;},[]);

  const lat = locationValid ? Number(location.lat) : null;
  const lng = locationValid ? Number(location.lng) : null;
  const item = identified?.item;
  const searchKey = item && locationValid ? JSON.stringify([item,lat,lng,radius,retry]) : '';
  const current = results?.key === searchKey ? results : null;

  useEffect(()=>{
    if (!searchKey) return;
    const signal = new AbortController();
    customerApi('/shopping/photo/nearby',{method:'POST',signal:signal.signal,body:{image,item,location:{lat,lng},radiusKm:radius}})
      .then(data=>{if(!signal.signal.aborted)setResults({key:searchKey,data});})
      .catch(failure=>{if(!signal.signal.aborted)setResults({key:searchKey,error:photoRequestError(failure)});});
    return ()=>signal.abort();
  },[image,item,lat,lng,radius,searchKey]);

  function selectImage(next) {
    recognition.current?.abort();
    setCamera(false);
    setRecognizing(false);
    setIdentified(null);
    setResults(null);
    setError('');
    setImage(next);
  }
  async function readFile(file) {
    if (!file) return;
    selectImage('');
    if (file.size > 20*1024*1024) {setError('Choose an image up to 20 MB.');return;}
    const task = ++fileTask.current;
    const objectUrl = URL.createObjectURL(file);
    setReading(true);
    try {
      const photo = new Image();
      photo.src = objectUrl;
      await photo.decode();
      if (task === fileTask.current) selectImage(toPhoto(photo,photo.naturalWidth,photo.naturalHeight));
    } catch {
      if (task === fileTask.current) setError('Could not open this image. Choose a JPEG, PNG or WebP photo.');
    } finally {
      URL.revokeObjectURL(objectUrl);
      if (task === fileTask.current) setReading(false);
    }
  }
  async function recognizePhoto() {
    recognition.current?.abort();
    const controller = new AbortController();
    recognition.current = controller;
    setRecognizing(true);
    setIdentified(null);
    setResults(null);
    setError('');
    try {
      const data = await customerApi('/shopping/photo/identify',{method:'POST',signal:controller.signal,body:{image}});
      if (!controller.signal.aborted) setIdentified(data);
    } catch(failure) {
      if (!controller.signal.aborted) setError(photoRequestError(failure));
    } finally {
      if (!controller.signal.aborted) setRecognizing(false);
    }
  }

  const offers = [...(current?.data?.offers || [])];
  if (sort === 'price') offers.sort((a,b)=>a.price-b.price || a.distanceMeters-b.distanceMeters);
  if (sort === 'nearest') offers.sort((a,b)=>a.distanceMeters-b.distanceMeters || a.price-b.price);

  return <div className="scan-layout">
    <section className="customer-card scan-controls-card" aria-labelledby="photo-search-title">
      <h2 id="photo-search-title"><Icon name="camera" size={21}/> Search by photo</h2>
      <p className="customer-muted">Frame one item clearly. You can scan packaging, shoes, furniture or other products.</p>
      <div className="scan-controls">
        {!camera && <button type="button" className="customer-secondary" disabled={reading||recognizing} onClick={()=>{setError('');setCamera(true);}}>Open camera</button>}
        <button type="button" className="customer-secondary" disabled={reading||recognizing} onClick={()=>fileInput.current?.click()}>Choose photo</button>
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={event=>{const file=event.target.files?.[0];event.target.value='';readFile(file);}}/>
      </div>
      {camera && <PhotoCamera onTake={selectImage} onClose={()=>setCamera(false)} onError={setError}/>}
      {image && !camera && <div className="scan-photo-preview">
        <img src={image} alt="Photo selected for product search"/>
        <button type="button" className="customer-button" disabled={recognizing} onClick={recognizePhoto}>
          <Icon name="search" size={17}/>{recognizing?'Identifying item…':'Find this item'}
        </button>
        <small>Google Gemini processes the selected photo to identify the item.</small>
      </div>}
      {reading && <p role="status">Opening your photo…</p>}
      {error && <p role="alert" className="customer-error">{error}</p>}
    </section>
    <section className="customer-card scan-results" aria-label="Photo search results" aria-busy={recognizing || Boolean(searchKey&&!current)}>
      <div className="scan-results-heading">
        <h2>Photo results</h2>
        {item && <label>Sort by <select value={sort} onChange={event=>setSort(event.target.value)}>
          <option value="match">Best match</option><option value="nearest">Nearest</option><option value="price">Lowest price</option>
        </select></label>}
      </div>
      {!identified && !recognizing && <p className="customer-muted">Upload a photo to identify an item and find nearby listings.</p>}
      {recognizing && <p role="status">Reading the photo and checking visible details…</p>}
      {identified && !item && <p role="status">No clear product found. Try another angle with one item filling most of the photo.</p>}
      {item && <>
        <div className="scan-identified">
          <span className="customer-muted">Identified item</span>
          <h3>{item.name}</h3>
          <p>{[...new Set([item.brand,item.model,item.pack,...item.features].filter(Boolean))].join(' · ')}</p>
          <div className="scan-controls">
            <Link className="customer-secondary" to={'/search?q='+encodeURIComponent(item.name)}>Search by name</Link>
            <a className="customer-secondary" href={'https://www.google.com/search?q='+encodeURIComponent(item.name)}
              target="_blank" rel="noreferrer">Search web</a>
          </div>
        </div>
        {!locationValid && <p>Choose an exact location to find nearby listings. <button type="button" className="customer-secondary" onClick={openLocation}>Choose location</button></p>}
        {searchKey && !current && <p role="status">Checking nearby listings and comparing catalog photos…</p>}
        {current?.error && <div role="alert"><p className="customer-error">{current.error}</p>
          <button type="button" className="customer-secondary" onClick={()=>setRetry(value=>value+1)}>Retry nearby search</button></div>}
        {current?.data && !offers.length && <div className="scan-empty">
          <h3>No in-stock matches nearby</h3><p className="customer-muted">Try a wider search area.</p>
          <button type="button" className="customer-secondary" onClick={openLocation}>Change search area</button>
        </div>}
        {!!offers.length && <ScanOffers offers={offers}/>}
      </>}
    </section>
  </div>;
}
