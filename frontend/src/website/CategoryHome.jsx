import {profiles} from './categoryProfiles';
import {campaignImage,creative,storeDepartments} from './premiumConfig';
import Icon from './StoreIcon';
import './category.css';

export default function CategoryHome({family,variant='signature',shop,content,products=[],go,chooseDepartment}) {
  const p=profiles[family],c=creative[family],departments=storeDepartments(products);
  const title=content.headline||c.title,intro=content.intro||c.intro,image=content.banner||campaignImage(family);
  const photo=<img className="cx-photo" src={image} alt={p.label+' collection inspiration'} fetchPriority="high"/>;
  const copy=<div className="cx-copy"><span className="sf-eyebrow">{content.tagline||c.kicker}</span><h1>{title}</h1><p>{intro}</p><div className="cx-hero-actions"><button className="sf-button" onClick={()=>go('products')}>{c.action}<Icon name="arrow" size={17}/></button><button className="cx-quiet-link" onClick={()=>go('contact')}>Visit our store<Icon name="diagonal" size={15}/></button></div></div>;
  const label=<span className="cx-photo-caption">{shop.city||'Your neighbourhood'} / {p.label}</span>;
  const guide=<div className="cx-buying-guide"><span className="sf-eyebrow">A LITTLE HELP CHOOSING</span><h2>Details make the difference.</h2><p>Explore {p.fields.slice(0,3).map(f=>f.toLowerCase()).join(', ')} in each product. Our store team can help with the rest.</p><button className="cx-quiet-link" onClick={()=>go('contact')}>Talk to our team<Icon name="arrow" size={16}/></button></div>;
  const categories=<div className="cx-department-cards">{departments.map((d,i)=>{const product=products.find(p=>p.catalogCategory===d&&p.imageUrl);return <button key={d} onClick={()=>chooseDepartment(d)}>{product?<span className="cx-department-image"><img src={product.imageUrl} alt="" loading="lazy"/></span>:<span className="cx-department-number">{String(i+1).padStart(2,'0')}</span>}<span>{d}</span><Icon name="diagonal" size={15}/></button>;})}</div>;
  const notice=<div className="cx-campaign-note"><span className="cx-note-line"/><span>{c.note}</span><span className="cx-note-line"/></div>;
  const compositions={
    grocery:<div className="cx-grocery-stage">{copy}<div className="cx-grocery-visual">{photo}<span className="cx-stamp"><Icon name="store" size={22}/>Your local<br/>everyday store</span></div></div>,
    electronics:<div className="cx-electronics-stage">{copy}<div className="cx-electronics-visual">{photo}<span className="cx-photo-caption">EXPLORE / COMPARE / CONNECT</span></div><span className="cx-stage-index">TECH / 01</span></div>,
    fashion:<div className="cx-fashion-stage">{photo}{copy}<span className="cx-fashion-caption">THE COLLECTION · {new Date().getFullYear()}</span></div>,
    bakery:<div className="cx-bakery-stage"><div className="cx-bakery-copy">{copy}<span className="cx-handwritten">A little something good.</span></div><div className="cx-bakery-visual">{photo}{label}</div></div>,
    pharmacy:<div className="cx-pharmacy-stage">{copy}<div className="cx-pharmacy-visual">{photo}<div className="cx-pharmacist-note"><Icon name="chat" size={23}/><span><strong>A familiar face for your questions.</strong><small>Confirm medicine & prescription requirements with the pharmacist.</small></span></div></div></div>,
    hardware:<div className="cx-hardware-stage"><div className="cx-trade-label">THE LOCAL TRADE COUNTER <span>TOOLS / PARTS / SUPPLIES</span></div>{copy}<div className="cx-hardware-visual">{photo}</div><div className="cx-trade-footnote"><span>Know the part number?</span><button onClick={()=>go('products')}>Find it in the catalogue<Icon name="arrow" size={16}/></button></div></div>,
    beauty:<div className="cx-beauty-stage"><div className="cx-beauty-visual">{photo}<span className="cx-vertical-caption">A MOMENT FOR YOU</span></div>{copy}</div>,
    furniture:<div className="cx-furniture-stage">{photo}<div className="cx-room-panel">{copy}</div><span className="cx-room-caption">THE LIVING COLLECTION / DISCOVER IN STORE</span></div>,
    sports:<div className="cx-sports-stage"><div className="cx-sports-heading">{copy}<span className="cx-sports-side">EVERY DAY.<br/>EVERY GAME.</span></div><div className="cx-sports-visual">{photo}<span>{shop.shopName} / THE SPORTS EDIT</span></div></div>,
    footwear:<div className="cx-footwear-stage">{copy}<div className="cx-footwear-visual">{photo}<span className="cx-shoe-caption">FORM. FEEL. FIT.</span></div><span className="cx-footwear-index" aria-hidden="true">01 / EVERYDAY</span></div>,
    jewelry:<div className="cx-jewelry-stage"><div className="cx-jewelry-intro">{copy}</div><div className="cx-jewelry-visual">{photo}<span className="cx-jewelry-note">A considered<br/><em>collection.</em></span></div></div>,
    books:<div className="cx-books-stage"><div>{copy}<p className="cx-reading-note">INDEPENDENT SHELVES. INFINITE POSSIBILITIES.</p></div><div className="cx-books-visual">{photo}{label}</div></div>,
    toys:<div className="cx-toys-stage">{copy}<div className="cx-toys-visual">{photo}<span className="cx-play-tag">Made for<br/><strong>imagination.</strong></span></div></div>,
  };
  return <section className={`cx-home cx-${family} cx-${variant} sf-wrap`}>
    {variant==='directory'?<div className="cx-directory-layout"><aside><span className="sf-eyebrow">{p.label.toUpperCase()} / THE DIRECTORY</span><h2>Find your<br/>next favourite.</h2>{departments.length?<div className="cx-directory-menu">{departments.map(d=><button key={d} onClick={()=>chooseDepartment(d)}>{d}<Icon name="arrow" size={15}/></button>)}</div>:<button className="sf-button" onClick={()=>go('products')}>Browse all<Icon name="arrow" size={16}/></button>}<span className="cx-directory-hours"><Icon name="clock" size={16}/>{shop.openTime&&shop.closeTime?`${shop.openTime} – ${shop.closeTime}`:'Explore online. Visit nearby.'}</span></aside><div className="cx-directory-feature"><div className="cx-directory-visual">{photo}</div>{copy}</div></div>:compositions[family]}
    {notice}
    {variant==='signature'&&departments.length>0&&<div className="cx-browse-departments"><div className="cx-departments-heading"><div><span className="sf-eyebrow">A GOOD PLACE TO START</span><h2>{family==='books'?'Find your kind of story.':family==='sports'?'Find your game.':family==='fashion'?'Explore your wardrobe.':'Explore the collection.'}</h2></div><button className="cx-quiet-link" onClick={()=>go('products')}>View all<Icon name="arrow" size={16}/></button></div>{categories}</div>}
    {variant==='directory'&&guide}
  </section>;
}
