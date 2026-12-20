import {useCallback,useId,useLayoutEffect} from 'react';
import {useWorkspace} from './context';
export default function useUnsavedChanges(dirty,busy=false){
  const id=useId();
  const {registerGuard,clearGuard}=useWorkspace();
  useLayoutEffect(()=>registerGuard(id,{dirty:Boolean(dirty),busy:Boolean(busy)}),[id,dirty,busy,registerGuard]);
  const markSaved=useCallback(()=>clearGuard(id),[clearGuard,id]);
  return {markSaved};
}
