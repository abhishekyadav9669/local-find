import { useEffect, useId, useRef, useState } from 'react';
import Icon from './StoreIcon';
import { productSearchText } from './productSearchText';
import './store-header.css';

const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export default function StoreHeader({
  shop, name, content, profile, currentPage, go, departments, activeDepartment, chooseDepartment,
  products, onSearch, onOrders, onBag, cartTrigger, count, preview, directions, enabled,
}) {
  const [panel, setPanel] = useState(null);
  const [term, setTerm] = useState('');
  const root = useRef(null);
  const input = useRef(null);
  const menuTrigger = useRef(null);
  const searchTrigger = useRef(null);
  const mobileNav = useRef(null);
  const menuId = useId();
  const searchId = useId();
  const menuOpen = panel === 'menu';
  const searchOpen = panel === 'search';
  const query = term.trim();
  const normalizedQuery = query.toLowerCase();
  const matches = searchOpen && query
    ? products.filter(product => productSearchText(product).includes(normalizedQuery)).slice(0, 4)
    : [];
  const hasContact = enabled('contact');
  const links = [
    ['', 'Home'],
    ['products', profile.label === 'Bakery' ? 'Our menu' : 'Shop all'],
    ...(enabled('about') ? [['about', 'Our story']] : []),
    ...(hasContact ? [['contact', 'Visit & contact']] : []),
  ];
  const phone = String(shop.whatsapp || '').replace(/\D/g, '');
  const fullPhone = phone.length === 10 ? '91' + phone : phone;
  const hours = shop.openTime && shop.closeTime ? shop.openTime + ' – ' + shop.closeTime : '';
  const logo = content.logo || shop.shopLogo;

  useEffect(() => {
    if (!panel) return;
    const isSearch = panel === 'search';
    if (isSearch) input.current?.focus();
    else mobileNav.current?.querySelector('button')?.focus();

    const dismiss = event => {
      if (!root.current?.contains(event.target)) setPanel(null);
    };
    const escape = event => {
      if (event.key !== 'Escape') return;
      setPanel(null);
      if (root.current?.contains(document.activeElement)) {
        const trigger = isSearch ? searchTrigger : menuTrigger;
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [panel]);

  function navigate(page) {
    setPanel(null);
    setTerm('');
    go(page);
  }

  function showOrders() {
    setPanel(null);
    onOrders?.();
  }

  function renderLinks(mobile = false) {
    return links.map(([target, label]) => (
      <button key={target} type="button" aria-current={currentPage === target ? 'page' : undefined} onClick={() => navigate(target)}>
        {label}{mobile && <Icon name="arrow" size={16} />}
      </button>
    ));
  }

  return <>
    <a className="sf-skip-link" href="#sf-main">Skip to store content</a>
    {(shop.city || content.announcement || hours || fullPhone) && (
      <div className="sf-utility">
        <div className="sf-wrap sf-utility-inner">
          {shop.city && <span className="sf-utility-city"><Icon name="pin" size={14} />{shop.city}</span>}
          {content.announcement && <p className="sf-announcement">{content.announcement}</p>}
          {(hours || fullPhone) && <div className="sf-utility-details">
            {hours && <span><Icon name="clock" size={14} />{hours}</span>}
            {fullPhone && <a href={'tel:+' + fullPhone}><Icon name="phone" size={14} />Call store</a>}
          </div>}
        </div>
      </div>
    )}
    <header className="sf-header" ref={root}>
      <div className="sf-wrap sf-header-inner">
        <button ref={menuTrigger} type="button" className="sf-mobile-menu sf-icon-button"
          aria-label={menuOpen ? 'Close store menu' : 'Open store menu'} aria-expanded={menuOpen}
          aria-controls={menuId} onClick={() => setPanel(menuOpen ? null : 'menu')}>
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
        <button className="sf-brand" type="button" onClick={() => navigate('')} aria-label={name + ' home'}>
          {logo ? <img src={logo} alt="" /> : <span className="sf-brand-initial">{name.charAt(0)}</span>}
          <span className="sf-brand-details">
            <strong title={name}>{name}</strong><small>{content.tagline || profile.label}</small>
          </span>
        </button>
        <nav className="sf-desktop-navigation" aria-label="Store pages">{renderLinks()}</nav>
        <div className="sf-header-actions">
          <button ref={searchTrigger} type="button" className="sf-icon-button sf-search-trigger"
            aria-label={searchOpen ? 'Close store search' : 'Search this store'} aria-expanded={searchOpen}
            aria-controls={searchId} onClick={() => setPanel(searchOpen ? null : 'search')}>
            <Icon name={searchOpen ? 'close' : 'search'} size={18} /><span>{searchOpen ? 'Close' : 'Search'}</span>
          </button>
          {!preview && <button type="button" className="sf-icon-button sf-orders-link" aria-label="My orders" title="My orders" onClick={showOrders}>
            <Icon name="user" />
          </button>}
          {shop.deliveryAvailable ? (
            <button ref={cartTrigger} type="button" className="sf-bag" disabled={preview}
              onClick={() => { setPanel(null); onBag(); }} aria-label={'Shopping bag, ' + count + ' items'}>
              <Icon name="bag" size={18} /><span className="sf-bag-label">Bag</span><span className="sf-bag-count">{count}</span>
            </button>
          ) : (
            <a className="sf-bag" href={directions} target="_blank" rel="noreferrer" aria-label="Get directions to the store" title="Get directions">
              <Icon name="pin" size={18} /><span className="sf-bag-label">Visit store</span>
            </a>
          )}
        </div>
      </div>
      <nav ref={mobileNav} id={menuId} className="sf-mobile-navigation" aria-label="Store pages" hidden={!menuOpen}>
        <div className="sf-wrap">
          {renderLinks(true)}
          {!preview && <button type="button" onClick={showOrders}>My orders<Icon name="user" size={16} /></button>}
        </div>
      </nav>
      {departments.length > 0 && (
        <nav className="sf-department-bar" aria-label="Store departments">
          <div className="sf-wrap">
            <div className="sf-department-links">
              <button type="button" className="sf-all-departments" aria-pressed={currentPage === 'products' && activeDepartment === 'All'}
                onClick={() => navigate('products')}><Icon name="grid" size={17} />All departments</button>
              {departments.map(department => (
                <button key={department} type="button" aria-pressed={currentPage === 'products' && department === activeDepartment}
                  onClick={() => { setPanel(null); setTerm(''); chooseDepartment(department); }}>{department}</button>
              ))}
            </div>
            {hasContact && <button type="button" className="sf-department-visit" onClick={() => navigate('contact')}>
              <Icon name="pin" size={16} />Find our store
            </button>}
          </div>
        </nav>
      )}
      <div id={searchId} className="sf-header-search" hidden={!searchOpen}>
        <div className="sf-wrap">
          <form aria-label="Store product search" role="search" onSubmit={event => { event.preventDefault(); setPanel(null); onSearch(query); }}>
            <Icon name="search" />
            <input ref={input} type="search" value={term} onChange={event => setTerm(event.target.value)}
              aria-label="Search products in this store" placeholder="Search products" autoComplete="off" />
            <button className="sf-search-submit" type="submit">Search<Icon name="arrow" size={16} /></button>
          </form>
          {searchOpen && query && <div className="sf-search-results">
            {matches.length ? matches.map(product => (
              <button type="button" key={product._id} onClick={() => navigate('products/' + product._id)}>
                {product.imageUrl && <img src={product.imageUrl} alt="" />}
                <span><strong>{product.name}</strong><small>{product.brand || product.catalogCategory || profile.label}</small></span>
                <b>{price.format(Number(product.price))}</b>
                <Icon name="arrow" size={16} />
              </button>
            )) : <p role="status">No products found. Try a different name or brand.</p>}
          </div>}
        </div>
      </div>
    </header>
  </>;
}
