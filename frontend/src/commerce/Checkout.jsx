import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {customerApi} from '../auth/customerSession';
import DeliveryAddress from './DeliveryAddress';
import {savedAddress,saveAddress,money,quoteKey} from './delivery';

export function QuoteBill({quote}) {
  return <div className="co-bill">
    <div><span>Products</span><strong>{money(quote.subtotal)}</strong></div>
    <div><span>Delivery · {(quote.delivery.distanceMeters / 1000).toFixed(2)} km by road</span>
      <strong>{quote.delivery.charge ? money(quote.delivery.charge) : 'Free'}</strong></div>
    <div className="co-bill-total"><span>Total to pay</span><strong>{money(quote.total)}</strong></div>
  </div>;
}

export default function Checkout({shopId,items,placing,onSubmit,externalAddress,addressHint}) {
  const [ownAddress,setAddress] = useState(savedAddress);
  const [name,setName] = useState(() => {try{return JSON.parse(localStorage.getItem('user'))?.name || '';}catch{return '';}});
  const [phone,setPhone] = useState(() => {try{return String(JSON.parse(localStorage.getItem('user'))?.phone || '');}catch{return '';}});
  const [method,setMethod] = useState('cash');
  const [result,setResult] = useState(null);
  const [error,setError] = useState('');
  const [login,setLogin] = useState(false);
  const [busy,setBusy] = useState(false);
  const [clock,setClock] = useState(() => Date.now());
  const address = externalAddress || ownAddress;
  const key = quoteKey(shopId,address,items);
  const quote = result?.key === key && +new Date(result.quote.expiresAt) > clock ? result.quote : null;
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const check = async () => {
    setBusy(true);
    setError('');
    setLogin(false);
    try {
      const next = await customerApi('/commerce/quote',{method:'POST',body:{shopId,address,items}});
      setResult({key,quote:next});
      setClock(Date.now());
      setMethod(next.methods.includes(method) ? method : next.methods[0]);
    } catch (failure) {
      setResult(null);
      setLogin(failure.status === 401 && Boolean(externalAddress));
      if (failure.status !== 401 || !externalAddress) setError(failure.message);
    } finally {setBusy(false);}
  };
  return <form className="co-checkout" onSubmit={async event => {
    event.preventDefault();
    if (quote && +new Date(quote.expiresAt) > Date.now() && !placing) {
      setError('');
      try {
        await onSubmit({quoteId:quote.id,customerName:name.trim(),customerPhone:phone,paymentMethod:method});
      } catch (failure) {
        if (failure.status === 409 || failure.status === 404) setResult(null);
        setError(failure.message);
      }
    }
  }}>
    {!externalAddress && <DeliveryAddress value={address} onChange={value => {
      saveAddress(value);
      setAddress(value);
      setError('');
    }} disabled={placing || busy}/>}
    {!quote && <button className={externalAddress ? 'customer-secondary' : 'sf-outline'} type="button"
      disabled={placing || busy || !address.confirmed} onClick={check}>
      {busy ? 'Checking road distance…' : 'Check delivery & total'}
    </button>}
    {!address.confirmed && addressHint && <p>{addressHint}</p>}
    {error && <p className="co-error" role="alert">{error}</p>}
    {login && <Link to="/login?returnTo=%2Fcart">Sign in to check delivery</Link>}
    {quote && <>
      <QuoteBill quote={quote}/>
      <div className="co-two">
        <label>Your name<input required maxLength={100} autoComplete="name" value={name} disabled={placing} onChange={event=>setName(event.target.value)}/></label>
        <label>Mobile number<input required type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10}
          autoComplete="tel-national" value={phone} disabled={placing} onChange={event=>setPhone(event.target.value.replace(/\D/g,''))}/></label>
      </div>
      <fieldset className="co-methods" disabled={placing}><legend>Payment method</legend>
        {quote.methods.map(value => <label key={value}><input type="radio" name={'payment-' + shopId} value={value}
          checked={method === value} onChange={() => setMethod(value)}/>
          {value === 'cash' ? 'Cash on delivery' : 'Online after shop confirmation (test mode)'}</label>)}
      </fieldset>
      <button className={externalAddress ? 'customer-button' : 'sf-button'} type="submit" disabled={placing}>
        {placing ? 'Sending request…' : 'Place order request · ' + money(quote.total)}
      </button>
    </>}
  </form>;
}

