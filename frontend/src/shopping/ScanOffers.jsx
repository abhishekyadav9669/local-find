import {Link} from 'react-router-dom';
import {Icon} from '../market/MarketUI';
import {distanceLabel,money} from '../market/marketUtils';

export default function ScanOffers({offers}) {
  return <>
    <ul className="scan-offers">{offers.map(offer => (
      <li className="scan-offer" key={offer.productId + ':' + offer.variantId}>
        {offer.imageUrl ? <img src={offer.imageUrl} loading="lazy" alt=""/> : <span className="scan-offer-photo"><Icon name="bag" size={24}/></span>}
        <div>
          {offer.brand && <small>{offer.brand}</small>}
          <h3>{offer.name}</h3>
          <p>{[offer.variantLabel, offer.packLabel || offer.unit].filter(Boolean).join(' · ')}</p>
          <p>{offer.shop.name} · {distanceLabel(offer.distanceMeters / 1000)}</p>
          {offer.match && <p className="scan-match-label">{offer.match === 'visual' ? 'Visually similar' : 'Related listing'}</p>}
          <small>{offer.enquiry ? 'Contact store' : offer.deliveryCandidate ? 'Delivery or store visit' : 'Visit store'} · {offer.stockQuantity} in stock</small>
        </div>
        <div className="scan-price"><strong>{money(offer.price)}</strong>
          <Link className="customer-secondary" to={'/product/' + offer.productId + (offer.variantId ? '?variant=' + encodeURIComponent(offer.variantId) : '')}>View product</Link>
        </div>
      </li>
    ))}</ul>
    <p className="customer-muted">Distance is measured in a straight line.</p>
  </>;
}
