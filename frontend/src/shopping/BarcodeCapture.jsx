import {useCallback, useEffect, useRef, useState} from 'react';
import {Icon} from '../market/MarketUI';
import './barcode.css';

async function barcodeReader() {
  const [{BrowserMultiFormatReader}, {BarcodeFormat}] = await Promise.all([
    import('@zxing/browser'), import('@zxing/library'),
  ]);
  const reader = new BrowserMultiFormatReader();
  reader.possibleFormats = [BarcodeFormat.EAN_8, BarcodeFormat.EAN_13, BarcodeFormat.UPC_A, BarcodeFormat.ITF];
  return {reader, BarcodeFormat};
}

function readProductCode(result, formats) {
  if (!result) return '';
  const text = result.getText();
  if (result.getBarcodeFormat() === formats.ITF) return /^\d{14}$/.test(text) ? text : '';
  return /^(?:\d{8}|\d{12,13})$/.test(text) ? text : '';
}

function Camera({onRead, onError}) {
  const video = useRef(null);
  useEffect(() => {
    let stopped = false;
    let stream;
    let controls;
    const stopTracks = () => stream?.getTracks().forEach(track => track.stop());
    const open = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera requires a secure page. Try a photo or enter the barcode.');
        const {reader, BarcodeFormat} = await barcodeReader();
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}}, audio: false});
        if (stopped) { stopTracks(); return; }
        controls = await reader.decodeFromStream(stream, video.current, (result, _error, scanner) => {
          if (stopped) return;
          const code = readProductCode(result, BarcodeFormat);
          if (!code) return;
          stopped = true;
          scanner.stop();
          stopTracks();
          onRead(code);
        });
        if (stopped) controls.stop();
      } catch (error) {
        stopTracks();
        if (!stopped) onError(!navigator.mediaDevices?.getUserMedia ? error.message :
          'Could not open the camera. Check camera permission or choose a barcode photo.');
      }
    };
    open();
    return () => {stopped = true; controls?.stop(); stopTracks();};
  }, [onRead, onError]);
  return <video className="scan-video" ref={video} muted autoPlay playsInline aria-label="Live barcode camera preview"/>;
}

export default function BarcodeCapture({onRead}) {
  const [camera, setCamera] = useState(false);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');
  const libraryInput = useRef(null);
  const listener = useRef(onRead);
  useEffect(() => { listener.current = onRead; }, [onRead]);
  const photoTask = useRef(0);
  useEffect(() => () => { photoTask.current += 1; }, []);
  const cameraRead = useCallback(code => { setCamera(false); setMessage(''); listener.current(code); }, []);
  const cameraError = useCallback(text => { setCamera(false); setMessage(text); }, []);

  async function readPhoto(file) {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) {
      setMessage('Choose an image up to 12 MB.');
      return;
    }
    const task = ++photoTask.current;
    setCamera(false);
    setReading(true);
    setMessage('');
    const url = URL.createObjectURL(file);
    try {
      const {reader, BarcodeFormat} = await barcodeReader();
      const result = await reader.decodeFromImageUrl(url);
      const code = readProductCode(result, BarcodeFormat);
      if (!code) throw new Error('Unsupported barcode');
      if (task === photoTask.current) listener.current(code);
    } catch {
      if (task === photoTask.current) setMessage('No retail barcode found. Try a clear photo of the barcode or enter the digits.');
    } finally {
      URL.revokeObjectURL(url);
      if (task === photoTask.current) setReading(false);
    }
  }

  return <div className="barcode-capture">
    <div className="scan-controls">
      <button type="button" className="customer-secondary" disabled={reading} aria-expanded={camera}
        onClick={() => {setMessage('');setCamera(open => !open);}}>
        <Icon name="camera" size={17}/>{camera ? 'Close camera' : 'Open camera'}
      </button>
      <button type="button" className="customer-secondary" disabled={reading} onClick={() => libraryInput.current?.click()}>Choose barcode photo</button>
      <input ref={libraryInput} type="file" accept="image/*" hidden onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        readPhoto(file);
      }}/>
    </div>
    {camera && <Camera onRead={cameraRead} onError={cameraError}/>}
    {reading && <p role="status">Reading the barcode photo…</p>}
    {message && <p className="scan-error" role="alert">{message}</p>}
  </div>;
}
