import {customerApi} from '../auth/customerSession';
import {cartSnapshot, lineKey, purchaseForLine} from '../variants/purchase';

export function optionKey(option) {
  return JSON.stringify([option.productId, option.variantId]);
}

export function bagItems(selected) {
  const items = new Map();
  for (const option of selected) {
    const key = optionKey(option);
    const previous = items.get(key);
    items.set(key, {...option, qty: (previous?.qty || 0) + option.qty});
  }
  return [...items.values()];
}

export async function saveShoppingBag(selected) {
  const items = bagItems(selected);
  const products = new Map(await Promise.all([...new Set(items.map(item => item.productId))].map(async id => [
    id, await customerApi('/product/' + id),
  ])));
  const prices = {};
  const prepared = items.map(item => {
    const product = products.get(item.productId);
    if (product.saleMode === 'enquiry' || !product.shopId?.deliveryAvailable || !product.shopId?.deliveryRules) {
      throw new Error(`${item.name} is unavailable for online ordering. You can visit its shop instead.`);
    }
    const purchase = purchaseForLine(product, item);
    if (!purchase.ready) throw new Error(`${item.name}: ${purchase.message}`);
    if (purchase.price !== item.price) prices[optionKey(item)] = purchase.price;
    return {
      line: {productId: product._id, shopId: product.shopId._id, ...cartSnapshot(product, purchase), qty: item.qty},
      stock: Math.min(99, purchase.stockQuantity),
    };
  });
  if (Object.keys(prices).length) return {prices};

  let saved;
  try {
    saved = JSON.parse(localStorage.getItem('cart'));
  } catch {
    // A missing or invalid browser cart can be replaced.
  }
  const cart = Array.isArray(saved) ? saved.filter(item => typeof item?.productId === 'string' && Number.isInteger(item.qty) && item.qty > 0) : [];
  for (const {line, stock} of prepared) {
    const productQuantity = cart.filter(item => item.productId === line.productId && (item.variantId || '') === line.variantId)
      .reduce((total, item) => total + item.qty, 0);
    if (productQuantity + line.qty > stock) {
      throw new Error(`Your bag already has ${line.name}. Review the combined quantity against available stock.`);
    }
    const previous = cart.find(item => lineKey(item) === lineKey(line));
    if (previous) Object.assign(previous, {...line, qty: previous.qty + line.qty});
    else cart.push(line);
  }
  localStorage.setItem('cart', JSON.stringify(cart));
  return {count: items.length};
}
