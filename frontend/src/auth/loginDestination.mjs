export function loginDestination(role, returnTo = '/') {
  if (typeof returnTo !== 'string' || !returnTo.startsWith('/') || returnTo.startsWith('//') || /[\\\u0000-\u001f]/.test(returnTo) || returnTo.startsWith('/admin')) return role==='admin'?'/admin':'/';
  const storeCheckout = /^\/(?:shop\/[a-z0-9-]+\/)?products\?checkout=1$/.test(returnTo);
  const shoppingSearch = /^\/search(?:\?|$)/.test(returnTo);
  if (role === 'admin' && !storeCheckout && !shoppingSearch) return '/admin';
  return returnTo;
}
