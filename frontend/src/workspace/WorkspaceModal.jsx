import {useEffect,useId,useRef} from 'react';
import {createPortal} from 'react-dom';
import {useWorkspace} from './context';
export default function WorkspaceModal({title,onClose,children,wide=false,guardClose=true}){
  const panel=useRef(null),close=useRef(onClose),id=useId();
  const {confirmLeave}=useWorkspace();
  useEffect(()=>{close.current=onClose;},[onClose]);
  useEffect(()=>{
    const previous=document.activeElement,overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';panel.current?.focus();
    const keyboard=event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!guardClose||confirmLeave())close.current();}
      if(event.key!=='Tab')return;
      const nodes=[...panel.current.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(node=>node.getClientRects().length);
      if(!nodes.length){event.preventDefault();return;}
      if(event.shiftKey&&(document.activeElement===nodes[0]||document.activeElement===panel.current)){event.preventDefault();nodes.at(-1).focus();}
      else if(!event.shiftKey&&(document.activeElement===nodes.at(-1)||document.activeElement===panel.current)){event.preventDefault();nodes[0].focus();}
    };
    document.addEventListener('keydown',keyboard);
    return()=>{document.removeEventListener('keydown',keyboard);document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};
  },[confirmLeave,guardClose]);
  return createPortal(<div className="dw-overlay" onMouseDown={event=>{if(event.target===event.currentTarget&&(!guardClose||confirmLeave()))onClose();}}><section className={'dw-modal'+(wide?' dw-modal-wide':'')} ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}><header><h2 id={id}>{title}</h2><button type="button" onClick={()=>{if(!guardClose||confirmLeave())onClose();}} aria-label="Close dialog">×</button></header><div className="dw-modal-body">{children}</div></section></div>,document.getElementById('root'));
}
