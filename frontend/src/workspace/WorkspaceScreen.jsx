import {useLayoutEffect,useRef} from 'react';
import {useWorkspace} from './context';
export default function WorkspaceScreen({section,title,description,onBack,children,actions}){
  const heading=useRef(null);
  const {enterScreen,confirmLeave,clearGuards}=useWorkspace();
  useLayoutEffect(()=>{
    const previous=document.activeElement,scrollY=window.scrollY;
    const leave=enterScreen();
    heading.current?.focus({preventScroll:true});
    heading.current?.closest('.dw-screen')?.scrollIntoView({block:'start'});
    return()=>{leave();window.scrollTo({top:scrollY});if(previous?.isConnected)previous.focus({preventScroll:true});};
  },[enterScreen]);
  const back=()=>{if(confirmLeave()){clearGuards();onBack?.();}};
  return <section className="dw-screen">
    <nav className="dw-breadcrumb" aria-label="Breadcrumb">{onBack?<button type="button" onClick={back}>{section}</button>:<span>{section}</span>}<span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>
    <header className="dw-heading"><div>{onBack&&<button type="button" className="dw-back" onClick={back}>← Back to {section.toLowerCase()}</button>}<h1 ref={heading} tabIndex={-1}>{title}</h1>{description&&<p>{description}</p>}</div>{actions&&<div className="dw-heading-actions">{actions}</div>}</header>
    <div className="dw-screen-body">{children}</div>
  </section>;
}
