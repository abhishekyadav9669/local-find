export const feedbackEvent='localfind:feedback';
let sequence=0;
let latest={key:'',at:0};
let fallback;

function publish(kind,value){
  const message=String(value?.text??value?.message??value??'').trim();
  if(!message)return;
  const type=kind==='error'?'error':kind==='info'?'info':'success';
  clearTimeout(fallback);fallback=undefined;
  const key=type+':'+message,now=Date.now();
  if(latest.key===key&&now-latest.at<900)return;
  latest={key,at:now};
  window.dispatchEvent(new CustomEvent(feedbackEvent,{detail:{id:++sequence,type,message}}));
}

export const toast={success:value=>publish('success',value),error:value=>publish('error',value),info:value=>publish('info',value)};

// A precise message from the action takes precedence over this API fallback.
export function cancelOperationToast(){
  clearTimeout(fallback);
  fallback=undefined;
}

export function operationToast(kind,message){
  clearTimeout(fallback);
  fallback=setTimeout(()=>publish(kind,message),120);
}
