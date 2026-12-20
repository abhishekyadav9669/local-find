import PageNavigation from '../components/PageNavigation';
import {useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {customerApi} from '../auth/customerSession';
import {validPoint} from '../maps/location';
import {savedRadius} from '../market/searchSuggestions';
import LocationControl from '../market/LocationControl';
import LocationDialog from '../market/LocationDialog';
import {Icon} from '../market/MarketUI';
import {distanceLabel, money, stored} from '../market/marketUtils';
import ShoppingBasket from './ShoppingBasket';
import {optionKey, saveShoppingBag} from './bag';
import './shopping.css';

const starterMessages = ['Mujhe rajma banana hai', 'Sugar 2 km', 'Poha for two'];
const pantryStates = {want: 'Mangwaana hai', have: 'Mere paas hai', skip: 'Skip'};
const defaultRadius = 3;
const showRadius = km => km < 1 ? `${Math.round(km * 1000)} m` : `${km} km`;
const quantityText = value => value ? `${value.amount} ${value.unit === 'piece' ? 'pc' : value.unit}` : '';

function ProductChoices({options, selected, choose}) {
  return <div className="sa-products">{options.map(option => {
    const key = optionKey(option);
    const isSelected = selected && optionKey(selected) === key;
    return <article className={`sa-product${isSelected ? ' is-selected' : ''}`} key={key}>
      <div className="sa-product-image">
        {option.imageUrl ? <img src={option.imageUrl} alt="" loading="lazy" /> : <Icon name="bag" size={22} />}
      </div>
      <div className="sa-product-details">
        <Link to={`/product/${option.productId}`}>{option.name}</Link>
        <small>{[option.variantLabel, option.packLabel || option.unit].filter(Boolean).join(' · ')}</small>
        <small>{option.shop.name} · {distanceLabel(option.distanceMeters / 1000)}</small>
        <small>{option.enquiry ? 'Contact shop' : option.deliveryCandidate ? 'Delivery · check address' :
          option.deliveryAvailable ? 'Visit shop or check another address' : 'Available in store'}</small>
        {option.quantityUnknown && <small>Check pack size for your requested quantity</small>}
        {option.qty > option.maxQty && <small>Only {option.maxQty} packs available</small>}
      </div>
      <div className="sa-product-price">
        <strong>{money(option.price)}</strong>
        {option.unitPrice !== null && <small>{money(option.unitPrice)}/{option.unitPriceLabel}</small>}
        {option.qty > 1 && option.qty <= option.maxQty && <small>{option.qty} packs · {money(option.total)}</small>}
        {option.canAdd
          ? <button type="button" className="sa-button" aria-pressed={Boolean(isSelected)} onClick={() => choose(option)}>
            {isSelected ? 'Selected' : 'Select'}
          </button>
          : option.canConfigure && !option.enquiry
            ? <Link to={`/product/${option.productId}`}>Choose options</Link>
            : <Link to={`/shop/${option.shop.subdomain}`}>Visit shop</Link>}
      </div>
    </article>;
  })}</div>;
}

export default function ShoppingAssistant() {
  const [location, setLocation] = useState(() => stored('lf-market-location'));
  const [radius, setRadius] = useState(() => savedRadius(location, defaultRadius));
  const [shops, setShops] = useState([]);
  const [locationOpen, setLocationOpen] = useState(false);
  const [message, setMessage] = useState('');
  const transcript = useRef(null);
  const [history, setHistory] = useState([]);
  const [pending, setPending] = useState(false);
  const [plan, setPlan] = useState(null);
  const [servings, setServings] = useState(4);
  const [showRecipeResults, setShowRecipeResults] = useState(false);
  const [sort, setSort] = useState('nearest');
  const [deliveryOnly, setDeliveryOnly] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [results, setResults] = useState(null);
  const [selected, setSelected] = useState({});
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState('');
  const hasLocation = Boolean(validPoint(location));
  const isRecipe = plan?.kind === 'recipe';
  const items = isRecipe ? plan.ingredients.filter(item => item.status === 'want') : plan?.kind === 'search' ? [plan.item] : [];
  const requested = hasLocation && items.length > 0 && (!isRecipe || showRecipeResults);
  const payload = requested ? JSON.stringify({location: {lat: location.lat, lng: location.lng}, radiusKm: radius, sort, deliveryOnly, items}) : '';
  const resultsKey = payload ? `${searchAttempt}:${payload}` : '';
  const current = results?.key === resultsKey ? results : null;
  const grouped = new Map(current?.groups?.map((options, index) => [items[index].name, options]));

  useEffect(() => {
    if (!payload) return;
    const controller = new AbortController();
    customerApi('/shopping/nearby', {method: 'POST', body: JSON.parse(payload), signal: controller.signal})
      .then(response => { if (!controller.signal.aborted) setResults({key: resultsKey, groups: response.groups}); })
      .catch(failure => { if (!controller.signal.aborted) setResults({key: resultsKey, error: failure.message}); });
    return () => controller.abort();
  }, [payload, resultsKey]);

  useEffect(() => { if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight; }, [history]);

  function openLocation() {
    setLocationOpen(true);
    customerApi('/shops').then(setShops).catch(() => {});
  }

  function saveLocation(value) {
    setLocation(value);
    if (value) localStorage.setItem('lf-market-location', JSON.stringify(value));
    else localStorage.removeItem('lf-market-location');
    setRadius(savedRadius(value, defaultRadius));
    setSelected({});
  }

  function reply(prompt, details) {
    setHistory(entries => [...entries.slice(-5), {prompt, details}]);
  }

  function setPantry(changes) {
    setPlan(previous => ({
      ...previous,
      ingredients: previous.ingredients.map((item, index) => ({...item, status: changes.get(index) || item.status})),
    }));
    setSelected(previous => {
      const next = {...previous};
      for (const index of changes.keys()) delete next[plan.ingredients[index].name];
      return next;
    });
  }

  async function send(prompt, servingsOverride) {
    const text = prompt.trim();
    if (!text || pending || adding) return;
    setError('');
    if (!servingsOverride) setMessage('');
    const radiusMessage = text.match(/^(?:(?:change radius to|search within|radius|within|ab)\s+|\d+\s+ki jagah\s+)?(\d+(?:\.\d+)?)\s*(km|m)(?:\s*(?:karo|mein dekho|kar do|instead))?[.!]?$/i);
    if (plan && radiusMessage) {
      const next = Number(radiusMessage[1]) / (radiusMessage[2].toLowerCase() === 'm' ? 1000 : 1);
      if (next <= 0 || next > 100) { setError('Choose a radius above 0 and up to 100 km.'); return; }
      setRadius(next);
      setSelected({});
      reply(text, `Search radius updated to ${showRadius(next)}.`);
      return;
    }
    if (plan && /^(?:sirf delivery wale(?: dikhao)?|delivery only|only delivery|show all shops|sab shops dikhao)[.!]?$/i.test(text)) {
      const enabled = !/all shops|sab shops/i.test(text);
      setDeliveryOnly(enabled);
      setSelected({});
      reply(text, enabled ? 'Showing shops that may deliver. Confirm your address for charges.' : 'Showing shops with in-store or delivery options.');
      return;
    }
    setPending(true);
    try {
      const intent = await customerApi('/shopping/message', {
        method: 'POST',
        body: {message: text, servings: servingsOverride, ingredients: isRecipe ? plan.ingredients.map(item => item.name) : []},
      });
      if (intent.radiusKm !== null && intent.radiusKm !== undefined) {
        if (!Number.isFinite(intent.radiusKm) || intent.radiusKm <= 0 || intent.radiusKm > 100) {
          setError('Choose a radius above 0 and up to 100 km.');
          setMessage(text);
          return;
        }
        setRadius(intent.radiusKm);
      }
      if (typeof intent.deliveryOnly === 'boolean') setDeliveryOnly(intent.deliveryOnly);
      if (intent.kind === 'recipe') {
        const previous = servingsOverride && isRecipe
          ? new Map(plan.ingredients.map(item => [item.name.toLowerCase(), item.status])) : new Map();
        setPlan({...intent, prompt: text, ingredients: intent.ingredients.map(item => ({
          ...item, status: previous.get(item.name.toLowerCase()) || (item.optional ? 'skip' : 'want'),
        }))});
        setServings(intent.servings);
        setShowRecipeResults(false);
        setSelected({});
        reply(servingsOverride ? `${servingsOverride} servings` : text, `Here's your ${intent.name} checklist for ${intent.servings}. Mark what you already have.`);
      } else if (intent.kind === 'search') {
        setPlan(intent);
        setSelected({});
        setSearchAttempt(attempt => attempt + 1);
        reply(text, hasLocation ? `Looking for ${intent.item.name} near you.` : `Choose your location to find ${intent.item.name} nearby.`);
      } else if (intent.kind === 'pantry' && isRecipe) {
        setPantry(new Map(intent.changes.map(change => [change.index, change.status])));
        reply(text, 'Checklist updated.');
      } else {
        reply(text, 'Ask for a product and a distance, or tell me which dish you want to make.');
      }
    } catch (failure) {
      setError(failure.message);
      if (!servingsOverride) setMessage(text);
    } finally {
      setPending(false);
    }
  }

  async function addToBag() {
    setAdding(true);
    setError('');
    try {
      const result = await saveShoppingBag(Object.values(selected));
      if (result.prices) {
        setSelected(previous => Object.fromEntries(Object.entries(previous).map(([key, value]) =>
          [key, {...value, price: result.prices[optionKey(value)] ?? value.price}])));
        setSearchAttempt(attempt => attempt + 1);
        setError('A price changed. Review the updated total before adding your selection.');
      } else {
        setSelected({});
        setAdded(true);
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setAdding(false);
    }
  }

  function renderOptions(item) {
    const options = grouped.get(item.name);
    if (!options) return null;
    if (options.length === 0) return <div className="sa-no-results">
      <p>No in-stock matches for {item.name} within {showRadius(radius)}.</p>
      {radius < 5 && <button type="button" className="sa-button" disabled={adding} onClick={() => {
        setRadius(5);
        setSelected({});
      }}>Search within 5 km</button>}
    </div>;
    return <ProductChoices options={options} selected={selected[item.name]} choose={option => {
      if (adding) return;
      setAdded(false);
      setSelected(previous => ({...previous, [item.name]: option}));
    }} />;
  }

  return <div className="sa-page">
    <PageNavigation><Link className="lf-nav-action" to="/cart"><Icon name="bag" size={18}/>Shopping bag</Link></PageNavigation>
    <main className="sa-main">
      <section className="sa-intro">
        <h1>AI Shopping Assistant</h1>
        <p>Compare products from shops near your selected location.</p>
        <div className="mk-root sa-location"><LocationControl location={location} onLocation={openLocation} radiusLabel={hasLocation ? showRadius(radius) : undefined}/></div>
      </section>
      <div className="sa-layout">
        <section className="sa-workspace">
          <div className="sa-card sa-chat">
            {!history.length && <div className="sa-welcome"><span><Icon name="bag" size={24}/></span><h2>What are you shopping for?</h2><p>Try a dish for an ingredient checklist, or enter a product and distance.</p></div>}
            {history.length > 0 && <div ref={transcript} className="sa-history" role="log" aria-label="Shopping conversation">
              {history.map((entry, index) => <div className="sa-exchange" key={index}>
                <p className="sa-prompt">{entry.prompt}</p><p className="sa-reply">{entry.details}</p>
              </div>)}
            </div>}
            <form className="sa-compose" onSubmit={event => { event.preventDefault(); send(message); }}>
              <input aria-label="Message the shopping assistant" maxLength={400} placeholder="Ask in Hindi, Hinglish or English"
                value={message} onChange={event => setMessage(event.target.value)} />
              <button className="sa-primary" disabled={pending || adding || !message.trim()}>Send <Icon name="arrow" size={17} /></button>
            </form>
            {!history.length && <div className="sa-starters">{starterMessages.map(prompt => <button type="button" key={prompt}
              className="sa-button" disabled={pending || adding} onClick={() => send(prompt)}>{prompt}</button>)}</div>}
            {pending && <p className="sa-muted" role="status">Understanding your request…</p>}
            {error && <p className="sa-error" role="alert">{error}</p>}
          </div>
          {plan && <section className="sa-card sa-plan" aria-label={isRecipe ? 'Recipe checklist' : 'Nearby products'}>
            <div className="sa-plan-header">
              <div><h2>{isRecipe ? plan.name : plan.item.name}</h2>
                <p className="sa-muted">{isRecipe ? 'Ingredient checklist' : [quantityText(plan.item.quantity), 'Nearby products'].filter(Boolean).join(' · ')}</p>
              </div>
              {isRecipe && <form className="sa-servings" onSubmit={event => {
                event.preventDefault();
                send(plan.prompt, Number(servings));
              }}>
                <label>Servings <input type="number" min="1" max="50" required value={servings} onChange={event => setServings(event.target.value)} /></label>
                <button className="sa-button" disabled={pending || adding || Number(servings) === plan.servings}>Update</button>
              </form>}
            </div>
            {(!isRecipe || showRecipeResults) && <div className="sa-filters">
              <label>Sort by <select value={sort} disabled={adding} onChange={event => setSort(event.target.value)}>
                <option value="nearest">Nearest</option><option value="price">Lowest price</option>
              </select></label>
              <label><input type="checkbox" checked={deliveryOnly} disabled={adding} onChange={event => {
                setDeliveryOnly(event.target.checked);
                setSelected({});
              }} /> Delivery only</label>
              {hasLocation && <small>Distance is measured in a straight line.</small>}
            </div>}
            {isRecipe && <div className="sa-checklist">{plan.ingredients.map((item, index) => <section className="sa-ingredient" key={item.name}>
              <div className="sa-ingredient-row">
                <div><h3>{item.name}</h3><small>{quantityText(item.quantity)}{item.optional && ' · Optional'}</small></div>
                <select aria-label={`Shopping status for ${item.name}`} value={item.status} disabled={pending || adding}
                  onChange={event => setPantry(new Map([[index, event.target.value]]))}>
                  {Object.entries(pantryStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              {item.status === 'want' && renderOptions(item)}
            </section>)}</div>}
            {!isRecipe && renderOptions(plan.item)}
            {isRecipe && !showRecipeResults && <button type="button" className="sa-primary" disabled={!items.length || pending || adding}
              onClick={() => { setShowRecipeResults(true); if (!hasLocation) openLocation(); }}>Find nearby ingredients</button>}
            {isRecipe && !items.length && <p className="sa-muted">Mark an ingredient “Mangwaana hai” to find it nearby.</p>}
            {!hasLocation && (!isRecipe || showRecipeResults) && <button type="button" className="sa-button" onClick={openLocation}>Choose an exact location</button>}
            {requested && !current && <p className="sa-muted" role="status">Finding items in local shops…</p>}
            {current?.error && <div className="sa-error" role="alert">{current.error} <button type="button" className="sa-button"
              onClick={() => setSearchAttempt(attempt => attempt + 1)}>Try again</button></div>}
          </section>}
        </section>
        <ShoppingBasket selected={selected} busy={adding} added={added}
          update={(key, qty) => setSelected(previous => ({...previous, [key]: {...previous[key], qty}}))}
          remove={key => setSelected(previous => { const next = {...previous}; delete next[key]; return next; })}
          addToBag={addToBag} />
      </div>
    </main>
    {locationOpen && <div className="mk-root sa-location-overlay"><LocationDialog value={location} defaultRadius={Number(location?.radius) === radius ? undefined : radius} shops={shops} close={() => setLocationOpen(false)} save={saveLocation} /></div>}
  </div>;
}
