import {useEffect,useRef,useState} from 'react';
import {profiles,familyFor} from '../website/categoryProfiles';
import './category-nav.css';

function CategoryIcon({category}){
  const known=Object.values(profiles).some(p=>p.aliases.some(a=>a.toLowerCase()===category.name.toLowerCase()));
  const family=profiles[category.family]?category.family:known?familyFor(category.name):'other';
  const drawings={
    grocery:<><path className="cn-fill" d="M9 14h22l-2 19H11L9 14Z"/><path d="M9 14h22l-2 19H11L9 14Zm6 0 3-8m7 8-3-8M15 20v7m5-7v7m5-7v7"/></>,
    electronics:<><rect className="cn-fill" x="6" y="8" width="28" height="20" rx="2"/><path d="M6 24h28M15 33h10m-5-5v5"/><path className="cn-detail" d="M12 12h10"/></>,
    fashion:<><path className="cn-fill" d="m14 7-8 6 5 8 4-3v15h16V18l4 3 5-8-8-6h-5c0 6-8 6-8 0h-5Z" transform="translate(-3 0)"/><path d="m11 7-8 6 5 8 4-3v15h16V18l4 3 5-8-8-6h-5c0 6-8 6-8 0h-5Z"/><path className="cn-detail" d="M13 28h14"/></>,
    bakery:<><path className="cn-fill" d="M10 17a6 6 0 0 1 3-11c3-3 11-3 14 0a6 6 0 0 1 3 11v16H10V17Z"/><path d="M10 17a6 6 0 0 1 3-11c3-3 11-3 14 0a6 6 0 0 1 3 11v16H10V17Z"/><path className="cn-detail" d="m16 18-2 6m8-7-2 6m8-5-2 6M11 29h18"/></>,
    pharmacy:<><rect className="cn-fill" x="8" y="12" width="24" height="22" rx="3"/><path d="M13 12V7h14v5M8 20h24"/><rect x="8" y="12" width="24" height="22" rx="3"/><path className="cn-detail" d="M20 24v7m-3.5-3.5h7"/></>,
    hardware:<><path className="cn-fill" d="m26 5-5 5 2 6 6 2 5-5c2 7-4 12-10 9L12 34l-6-6 12-12c-3-6 2-12 8-11Z"/><path d="m26 5-5 5 2 6 6 2 5-5c2 7-4 12-10 9L12 34l-6-6 12-12c-3-6 2-12 8-11Z"/><circle className="cn-detail" cx="11" cy="29" r="1"/></>,
    beauty:<><path className="cn-fill" d="M13 18h14v16H13V18Zm3 0V8l8-4v14"/><path d="M13 18h14v16H13V18Zm3 0V8l8-4v14M13 25h14"/><path className="cn-detail" d="M17 29h6"/></>,
    furniture:<><rect className="cn-fill" x="9" y="10" width="22" height="17" rx="4"/><path d="M9 19v-5a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v5M8 27h24M10 31v3m20-3v3"/><path d="M5 21a3 3 0 0 1 6 0v3h18v-3a3 3 0 0 1 6 0v10H5V21Z"/></>,
    sports:<><path className="cn-fill" d="m8 17 15 15 6-6-15-15-6 6Z"/><path d="m8 17 15 15m-9-21 15 15M5 14l9-9m12 30 9-9M3 10l7-7m20 34 7-7m-25-8 10-10m-4 16 10-10"/></>,
    footwear:<><path className="cn-fill" d="M6 16c5 3 8 2 9-4l7 4c1 7 5 8 11 10 3 1 4 4 3 7H5V19l1-3Z"/><path d="M6 16c5 3 8 2 9-4l7 4c1 7 5 8 11 10 3 1 4 4 3 7H5V19l1-3ZM5 28h31"/><path className="cn-detail" d="m19 19 4-2m-2 6 5-3"/></>,
    jewelry:<><path className="cn-fill" d="m13 6-6 8 13 12 13-12-6-8H13Z"/><path d="m13 6-6 8 13 12 13-12-6-8H13ZM7 14h26M13 6l7 20 7-20"/><path className="cn-detail" d="M13 27a9 9 0 1 0 14 0"/></>,
    books:<><path className="cn-fill" d="M7 7h23v27H7a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Z"/><path d="M10 7v22m-3 0h23V7H7a3 3 0 0 0-3 3v21a3 3 0 0 0 3 3h23v-5"/><path className="cn-detail" d="M15 13h10m-10 5h7"/></>,
    toys:<><circle className="cn-fill" cx="20" cy="15" r="9"/><ellipse className="cn-fill" cx="20" cy="29" rx="8" ry="7"/><circle cx="11" cy="7" r="4"/><circle cx="29" cy="7" r="4"/><circle cx="20" cy="15" r="9"/><path d="M14 23a8 8 0 0 0 12 0M12 25l-4 5m20-5 4 5"/><ellipse cx="20" cy="29" rx="8" ry="7"/><path className="cn-detail" d="M16 14h.1m8 0h.1m-6 5h4"/></>,
    other:<><path className="cn-fill" d="M7 17h26v17H7V17Z"/><path d="M7 17v17h26V17M5 17l3-11h24l3 11M5 17c0 5 7 5 7 0 0 5 8 5 8 0 0 5 8 5 8 0 0 5 7 5 7 0M16 34V23h8v11"/><path className="cn-detail" d="M14 6v10m12-10v10"/></>
  };
  return <svg viewBox="0 0 40 40" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawings[family]||drawings.other}</svg>;
}

export default function CategoryNav({categories,selected,onSelect}){
  const rail=useRef(null),[scroll,setScroll]=useState({overflow:false,left:false,right:false});
  useEffect(()=>{
    const element=rail.current;if(!element)return;
    const measure=()=>setScroll({overflow:element.scrollWidth>element.clientWidth+2,left:element.scrollLeft>2,right:element.scrollLeft+element.clientWidth<element.scrollWidth-2});
    let previousWidth=element.clientWidth;
    const observer=new ResizeObserver(()=>{if(element.clientWidth!==previousWidth){previousWidth=element.clientWidth;const active=element.querySelector('[aria-current="page"]');if(active)element.scrollTo({left:active.offsetLeft-(element.clientWidth-active.offsetWidth)/2,behavior:'instant'});}measure();});observer.observe(element);element.addEventListener('scroll',measure,{passive:true});measure();
    return()=>{observer.disconnect();element.removeEventListener('scroll',measure);};
  },[categories]);
  useEffect(()=>{const active=rail.current?.querySelector('[aria-current="page"]');if(!active)return;const element=rail.current;const left=active.offsetLeft-(element.clientWidth-active.offsetWidth)/2;element.scrollTo({left,behavior:'instant'});},[selected,categories]);
  if(!categories.length)return null;
  const page=direction=>{const element=rail.current;element.scrollBy({left:direction*Math.max(200,element.clientWidth*.7),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
  const keyboard=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const buttons=[...rail.current.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);if(index<0)return;
    e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:Math.min(buttons.length-1,Math.max(0,index+(e.key==='ArrowRight'?1:-1)));buttons[next]?.focus({preventScroll:true});const node=buttons[next],element=rail.current;element.scrollTo({left:node.offsetLeft-(element.clientWidth-node.offsetWidth)/2,behavior:'instant'});
  };
  const chevron=direction=><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={direction==='left'?'m12 5-5 5 5 5':'m8 5 5 5-5 5'}/></svg>;
  return <nav className={'mk-category-nav'+(scroll.overflow?' has-overflow':'')} aria-label="Shop by category"><button className="cn-scroll cn-previous" type="button" aria-label="Scroll categories left" disabled={!scroll.left} onClick={()=>page(-1)}>{chevron('left')}</button><div className="cn-rail" ref={rail} onKeyDown={keyboard}>{categories.map(category=><button type="button" key={category._id} className={'cn-item'+(selected===category.name?' is-selected':'')} aria-current={selected===category.name?'page':undefined} title={category.name} onClick={()=>onSelect(category.name)}><span className="cn-icon"><CategoryIcon category={category}/></span><span className="cn-label">{category.name}</span><span className="cn-indicator"/></button>)}</div><button className="cn-scroll cn-next" type="button" aria-label="Scroll categories right" disabled={!scroll.right} onClick={()=>page(1)}>{chevron('right')}</button></nav>;
}
