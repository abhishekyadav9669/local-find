import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useBlocker,useBeforeUnload,useLocation} from 'react-router-dom';
import {toast} from '../feedback/notify';
import {WorkspaceContext} from './context';
import {leaveState} from './state.mjs';
import './workspace.css';

export default function WorkspaceProvider({children}){
  const location=useLocation();
  const guards=useRef(new Map());
  const [screens,setScreens]=useState(0);
  const registerGuard=useCallback((id,value)=>{guards.current.set(id,value);return()=>guards.current.delete(id);},[]);
  const clearGuard=useCallback(id=>guards.current.delete(id),[]);
  const confirmLeave=useCallback(()=>{
    const state=leaveState(guards.current.values());
    if(state==='busy'){toast.info('Please wait for the current operation to finish.');return false;}
    return state!=='dirty'||window.confirm('You have unsaved changes. Discard them and leave this screen?');
  },[]);
  const clearGuards=useCallback(()=>guards.current.clear(),[]);
  const enterScreen=useCallback(()=>{setScreens(value=>value+1);return()=>setScreens(value=>Math.max(0,value-1));},[]);
  const shouldBlock=useCallback(({currentLocation,nextLocation})=>currentLocation.key!==nextLocation.key&&leaveState(guards.current.values())!=='clear',[]);
  const blocker=useBlocker(shouldBlock);
  useEffect(()=>{window.scrollTo({top:0});},[location.key]);
  useEffect(()=>{
    if(blocker.state!=='blocked')return;
    if(confirmLeave())blocker.proceed();else blocker.reset();
  },[blocker,confirmLeave]);
  useBeforeUnload(useCallback(event=>{if(leaveState(guards.current.values())!=='clear'){event.preventDefault();event.returnValue='';}},[]));
  const context=useMemo(()=>({registerGuard,clearGuard,confirmLeave,clearGuards,enterScreen,screenActive:screens>0}),[registerGuard,clearGuard,confirmLeave,clearGuards,enterScreen,screens]);
  return <WorkspaceContext.Provider value={context}>{children}</WorkspaceContext.Provider>;
}
