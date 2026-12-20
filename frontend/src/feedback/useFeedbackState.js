import {useCallback,useRef,useState} from 'react';
import {cancelOperationToast} from './notify';

// The caller renders the message in context, so suppress the generic API popup.
export function useFeedbackState(_kind,initial=''){
  const [value,setValue]=useState(initial),current=useRef(initial);
  const update=useCallback(next=>{
    const result=typeof next==='function'?next(current.current):next;
    current.current=result;
    const message=typeof result==='string'?result:result?.text;
    if(message) cancelOperationToast();
    setValue(result);
  },[]);
  return [value,update];
}
