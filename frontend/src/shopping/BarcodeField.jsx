import {useState} from 'react';
import BarcodeCapture from './BarcodeCapture';

export default function BarcodeField({value, onChange}) {
  const [open, setOpen] = useState(false);
  return <div className="merchant-barcode">
    <label>Barcode (optional)
      <input inputMode="numeric" autoComplete="off" maxLength={14} pattern="(?:[0-9]{8}|[0-9]{12,14})"
        value={value || ''} onChange={event => onChange(event.target.value.replace(/\D/g, ''))}
        placeholder="Digits under the barcode"/>
    </label>
    <button type="button" className="sd-secondary" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      {open ? 'Close scanner' : 'Scan barcode'}
    </button>
    {open && <BarcodeCapture onRead={code => { onChange(code); setOpen(false); }}/>}
  </div>;
}
