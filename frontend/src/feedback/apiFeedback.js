import {operationToast} from './notify';

export function apiFeedback(path,method='GET',error){
  const action=String(method).toUpperCase();
  if(action==='GET'||path.startsWith('/shopping/')||path.startsWith('/business/')||/\/commerce\/(quote|orders\/[^/]+\/(payment|verify|check))\b/.test(path))return;
  if(error)return;
  if(/\/photo-studio\/jobs(?:\/|$)/.test(path))return;
  const label=/\/orders\b/.test(path)?action==='POST'?'Order placed.':'Order updated.'
    :/\/products?\b/.test(path)?action==='DELETE'?'Product deleted.':'Product updated.'
    :/wishlist/.test(path)?'Wishlist updated.'
    :/\/delivery\b/.test(path)?'Delivery settings saved.'
    :/\/themes?\b|\/website\b/.test(path)?'Website changes saved.'
    :/\/photo-studio\b/.test(path)?'Photo updated.'
    :/\/support\b/.test(path)?'Support request updated.'
    :/\/admin\b/.test(path)?'Admin changes saved.'
    :'Changes saved.';
  operationToast('success',label);
}
