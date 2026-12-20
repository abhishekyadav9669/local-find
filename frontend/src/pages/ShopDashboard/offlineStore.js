const DB_NAME = 'localfind-shop-offline';
const STORE = 'entries';

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function entry(key, value, write = false) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, write ? 'readwrite' : 'readonly');
      const request = write ? transaction.objectStore(STORE).put(value, key) : transaction.objectStore(STORE).get(key);
      if (!write) request.onsuccess = () => resolve(request.result);
      if (write) transaction.oncomplete = () => resolve(value);
      request.onerror = () => reject(request.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export const savedShop = accountId => entry(`shop:${accountId}`);
export const saveShop = (accountId, shop) => entry(`shop:${accountId}`, shop, true);
export const savedProducts = shopId => entry(`products:${shopId}`);
export const saveProducts = (shopId, products) => entry(`products:${shopId}`, products, true);
export const pendingStock = async shopId => await entry(`stock:${shopId}`) || [];
export const savePendingStock = (shopId, changes) => entry(`stock:${shopId}`, changes, true);

export async function queueStock(shopId, product, quantity) {
  const current = await pendingStock(shopId);
  const previous = current.find(change => change.productId === product._id);
  const change = {
    productId: product._id,
    name: product.name,
    quantity,
    baseRevision: previous?.baseRevision ?? product.stockRevision,
    savedAt: Date.now(),
    state: previous?.state === 'conflict' ? 'conflict' : 'queued',
  };
  const next = [...current.filter(item => item.productId !== product._id), change];
  await savePendingStock(shopId, next);
  return next;
}

export function showPending(products, changes) {
  return products.map(product => {
    const change = changes.find(item => item.productId === product._id);
    if (!change) return product;
    return {...product, serverStockQuantity: product.stockQuantity, stockQuantity: change.quantity, inStock: !product.stockPaused && change.quantity > 0, offlineStock: change.state};
  });
}
