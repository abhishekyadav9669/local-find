const {point} = require('../maps/geometry');
const {activeShopFilter, fail} = require('../middleware/access');
const {normalizeItem, canonicalUnit, unitPattern} = require('./intent');
const {normalizeBarcode} = require('./barcode');

const MAX_RADIUS_KM = 100;
const boundary = '[\\p{L}\\p{M}\\p{N}]';
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const amountPattern = new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])(\\d+(?:[.,]\\d+)?)\\s*(${unitPattern})(?![\\p{L}\\p{M}\\p{N}])`, 'iu');
const termPattern = term => `(?<!${boundary})${escape(term).replace(/\s+/g, '[\\s-]+')}(?!${boundary})`;
const roundMoney = value => Math.round(value * 100) / 100;

function measure(amount, unit) {
  if (unit === 'g' || unit === 'kg') return {type: 'weight', size: amount * (unit === 'kg' ? 1000 : 1)};
  if (unit === 'ml' || unit === 'l') return {type: 'volume', size: amount * (unit === 'l' ? 1000 : 1)};
  return {type: 'count', size: amount};
}

function packMeasure(unit, name) {
  for (const label of [unit, name]) {
    const match = label?.match(amountPattern);
    if (match) {
      const amount = Number(match[1].replace(',', '.'));
      if (amount > 0 && Number.isFinite(amount)) return measure(amount, canonicalUnit(match[2]));
    }
  }
  const plain = String(unit || '').replace(/^per\s+/, '').trim();
  if (new RegExp(`^(?:${unitPattern})$`, 'i').test(plain)) return measure(1, canonicalUnit(plain));
  return null;
}

function listing(product, variant, shop, item) {
  const stock = variant?.stockQuantity ?? product.stockQuantity;
  const price = variant?.price ?? product.price;
  if (!Number.isInteger(stock) || stock < 1 || !Number.isFinite(price) || price < 0) return null;
  const unit = variant?.unit || product.unit;
  const pack = packMeasure(unit, product.name);
  const needed = item.quantity && measure(item.quantity.amount, item.quantity.unit);
  const comparable = Boolean(needed && pack?.type === needed.type);
  const qty = comparable ? Math.ceil(needed.size / pack.size) : 1;
  const maxQty = Math.min(99, stock);
  const canConfigure = (product.customizations || []).some(option => option.required);
  const deliveryAvailable = require('../commerce/deliveryWindow').acceptsDelivery(shop);
  const deliveryCandidate = Boolean(deliveryAvailable && shop.deliveryRules?.maxKm &&
    shop.distanceMeters <= shop.deliveryRules.maxKm * 1000);
  const imageUrl = variant?.imageUrl || product.imageUrl || '';
  return {
    productId: String(product._id),
    variantId: variant?.id || '',
    variantLabel: (variant?.selections || []).map(option => option.value).join(' / '),
    name: product.name,
    unit: unit || 'Piece',
    packLabel: pack && (pack.type === 'count' ? `${pack.size} pc` :
      pack.type === 'weight' ? (pack.size >= 1000 ? `${pack.size / 1000} kg` : `${pack.size} g`) :
      (pack.size >= 1000 ? `${pack.size / 1000} L` : `${pack.size} ml`)),
    imageUrl: imageUrl.length <= 180000 ? imageUrl : '',
    shop: {id: String(shop._id), name: shop.shopName, subdomain: shop.subdomain},
    distanceMeters: shop.distanceMeters,
    price,
    unitPrice: pack?.type === 'weight' || pack?.type === 'volume' ? roundMoney(price * 1000 / pack.size) : null,
    unitPriceLabel: pack?.type === 'weight' ? 'kg' : 'L',
    qty,
    maxQty,
    total: roundMoney(price * qty),
    quantityUnknown: Boolean(needed && !comparable),
    deliveryAvailable,
    deliveryCandidate,
    canAdd: deliveryCandidate && product.saleMode !== 'enquiry' && !canConfigure && qty <= maxQty,
    enquiry: product.saleMode === 'enquiry',
    canConfigure,
  };
}

function searchArea(input) {
  const origin = point(input?.location?.lat, input?.location?.lng);
  const radiusKm = input?.radiusKm;
  if (!origin) fail(400, 'Choose an exact shopping location to find nearby shops.');
  if (typeof radiusKm !== 'number' || !Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_RADIUS_KM) {
    fail(400, 'Choose a search radius above 0 and up to 100 km.');
  }
  return {origin, radiusKm};
}

async function nearbyShops({origin, radiusKm}, {Shop, User}, deliveryOnly = false) {
  const active = await activeShopFilter(User);
  await Shop.init();
  return Shop.aggregate([
    {$geoNear: {
      near: {type: 'Point', coordinates: [origin.lng, origin.lat]},
      key: 'location',
      distanceField: 'distanceMeters',
      maxDistance: radiusKm * 1000,
      spherical: true,
      query: {...active, ...(deliveryOnly && {deliveryAvailable: true})},
    }},
    {$project: {shopName: 1, subdomain: 1, distanceMeters: 1, deliveryPause: 1, deliveryAvailable: 1, 'deliveryRules.maxKm': 1}},
  ]);
}

async function nearbyCatalog(input, catalog) {
  const area = searchArea(input);
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 16) fail(400, 'Choose up to 16 products or ingredients.');
  const items = input.items.map(normalizeItem);
  if (items.some(item => !item)) fail(400, 'Enter a valid product name for every item.');
  const criteria = items.map(item => {
    const source = item.terms.map(termPattern).join('|');
    return {item, mongoRegex: {$regex: source, $options: 'i'}, matcher: new RegExp(source, 'iu')};
  });
  const {Product, inventory} = catalog;
  const deliveryOnly = input.deliveryOnly === true;
  const shops = await nearbyShops(area, catalog, deliveryOnly);
  const byShop = new Map(shops.map(shop => [String(shop._id), shop]));
  if (!shops.length) return items.map(() => []);
  const products = await Product.find({
    shopId: {$in: shops.map(shop => shop._id)},
    $or: criteria.map(({mongoRegex}) => ({name: mongoRegex})),
  }).select('shopId name price unit inStock stockQuantity imageUrl saleMode options variants customizations').lean();
  const available = (await inventory.withStock(products)).filter(product => product.inStock);
  return criteria.map(({item, matcher}) => {
    const options = available.filter(product => matcher.test(product.name)).flatMap(product => {
      const shop = byShop.get(String(product.shopId));
      const variants = product.variants?.length ? product.variants.filter(variant => variant.inStock) : [null];
      return variants.map(variant => listing(product, variant, shop, item))
        .filter(option => option && (!deliveryOnly || option.deliveryCandidate));
    });
    const compare = (a, b) => {
      const readiness = Number(a.quantityUnknown || a.qty > a.maxQty) - Number(b.quantityUnknown || b.qty > b.maxQty);
      const price = a.total - b.total;
      const distance = a.distanceMeters - b.distanceMeters;
      return readiness || (input.sort === 'price' ? price || distance : distance || price);
    };
    return options.sort(compare).slice(0, 12);
  });
}

async function nearbyBarcode(input, catalog) {
  const barcode = normalizeBarcode(input?.barcode);
  const shops = await nearbyShops(searchArea(input), catalog);
  if (!shops.length) return {status: 'no_match', offers: []};

  const {Product, inventory} = catalog;
  const shopIndex = new Map(shops.map(shop => [String(shop._id), shop]));
  const products = await Product.find({
    shopId: {$in: shops.map(shop => shop._id)},
    $or: [{barcode}, {'variants.barcode': barcode}],
  }).select('shopId name brand barcode price unit inStock stockQuantity imageUrl saleMode options variants customizations').lean();
  const offers = [];
  let listed = false;
  for (const product of await inventory.withStock(products)) {
    const variants = product.variants.length
      ? product.variants.filter(variant => variant.barcode === barcode)
      : product.barcode === barcode ? [null] : [];
    for (const variant of variants) {
      listed = true;
      if (!(variant ? variant.inStock : product.inStock)) continue;
      const offer = listing(product, variant, shopIndex.get(String(product.shopId)), {});
      if (offer) offers.push({
        ...offer, brand: product.brand || '', stockQuantity: variant?.stockQuantity ?? product.stockQuantity,
      });
    }
  }
  const byPrice = input.sort === 'price';
  offers.sort((a, b) => byPrice
    ? a.price - b.price || a.distanceMeters - b.distanceMeters
    : a.distanceMeters - b.distanceMeters || a.price - b.price);
  return {status: offers.length ? 'matched' : listed ? 'out_of_stock' : 'no_match', offers: offers.slice(0, 30)};
}

module.exports = {nearbyCatalog, nearbyBarcode, packMeasure, searchArea, nearbyShops, listing};
