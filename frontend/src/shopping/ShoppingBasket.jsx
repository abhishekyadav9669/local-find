import {useState} from 'react';
import {Link} from 'react-router-dom';
import {customerApi} from '../auth/customerSession';
import {QuoteBill} from '../commerce/Checkout';
import DeliveryAddress from '../commerce/DeliveryAddress';
import {quoteKey, savedAddress, saveAddress} from '../commerce/delivery';
import {money} from '../market/marketUtils';
import {bagItems, optionKey} from './bag';

export default function ShoppingBasket({selected, busy, added, update, remove, addToBag}) {
  const [address, setAddress] = useState(savedAddress);
  const [addressOpen, setAddressOpen] = useState(false);
  const [quotes, setQuotes] = useState({});
  const [quoting, setQuoting] = useState(null);
  const items = bagItems(Object.values(selected));
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.shop.id)) groups.set(item.shop.id, []);
    groups.get(item.shop.id).push(item);
  }
  const total = items.reduce((sum, item) => sum + item.qty * item.price, 0);

  async function checkDelivery(shopId, lines, key) {
    setQuoting(shopId);
    try {
      const quote = await customerApi('/commerce/quote', {method: 'POST', body: {shopId, address, items: lines}});
      setQuotes(current => ({...current, [shopId]: {key, quote}}));
    } catch (error) {
      setQuotes(current => ({...current, [shopId]: {key, error: error.message}}));
    } finally {
      setQuoting(null);
    }
  }

  return <aside className="sa-basket sa-card" aria-label="Selected products">
    <h2>Your selection</h2>
    {items.length === 0 ? <p className="sa-muted">{added ? 'Items added to your shopping bag.' : 'Select a product to see your total here.'}</p> : <>
      <ul className="sa-basket-items">
        {Object.entries(selected).map(([key, option]) => <li key={key}>
          <div>
            <strong>{option.name}</strong>
            <small>{[option.variantLabel, option.packLabel || option.unit, option.shop.name].filter(Boolean).join(' · ')}</small>
          </div>
          <label>Packs
            <select disabled={busy} aria-label={`Packs of ${option.name}`} value={option.qty}
              onChange={event => update(key, Number(event.target.value))}>
              {Array.from({length: option.maxQty}, (_, index) => index + 1).map(qty => <option key={qty}>{qty}</option>)}
            </select>
          </label>
          <strong>{money(option.price * option.qty)}</strong>
          <button type="button" className="sa-text-button" disabled={busy} onClick={() => remove(key)}>Remove</button>
        </li>)}
      </ul>
      <div className="sa-total"><span>Product total</span><strong>{money(total)}</strong></div>
      <button type="button" className="sa-primary sa-wide" disabled={busy} onClick={addToBag}>
        {busy ? 'Checking price and stock…' : 'Add selected items to bag'}
      </button>
      <details className="sa-delivery" onToggle={event => setAddressOpen(event.currentTarget.open)}>
        <summary>Check delivery charges by shop</summary>
        {addressOpen && <>
          <DeliveryAddress value={address} disabled={Boolean(quoting)}
            onChange={value => { saveAddress(value); setAddress(value); }} />
          {[...groups].map(([shopId, products]) => {
            const lines = products.map(({productId, variantId, qty, price}) => ({productId, variantId, qty, price}));
            const key = quoteKey(shopId, address, products.map(option => [optionKey(option), option.qty, option.price]));
            const result = quotes[shopId]?.key === key ? quotes[shopId] : null;
            return <div className="sa-shop-quote" key={shopId}>
              <strong>{products[0].shop.name}</strong>
              <button type="button" className="sa-button" disabled={!address.confirmed || Boolean(quoting)}
                onClick={() => checkDelivery(shopId, lines, key)}>
                {quoting === shopId ? 'Checking…' : 'Check delivery'}
              </button>
              {result?.quote && <QuoteBill quote={result.quote} />}
              {result?.error && <p role="alert" className="sa-error">{result.error}</p>}
            </div>;
          })}
        </>}
      </details>
    </>}
    <Link className="sa-bag-link" to="/cart">Open shopping bag →</Link>
  </aside>;
}
