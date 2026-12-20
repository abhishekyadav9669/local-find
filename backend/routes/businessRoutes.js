const express = require('express');
const {fail, wrap} = require('../middleware/access');
const {dateFilter, financialReport} = require('../commerce/reporting');
const {indiaDay, evening} = require('../commerce/deliveryWindow');
const {localDemand} = require('../shopping/demand');
const {audit} = require('../models/Platform');
const {safeId} = require('../variants/config');
const {admit} = require('../admin/featureControl');
const {observe, record} = require('../admin/featureEvents');

function understand(message) {
  const text = message.toLowerCase();
  if (/demand|unmet|मांग|माँग|डिमांड/.test(text)) return 'demand';
  if (/delivery|डिलीवरी|डिलिवरी/.test(text) && /शाम|evening|tonight|shaam|sham/.test(text) &&
      /pause|off|disable|बंद|band|stop/.test(text) && !/tomorrow|कल|kal|नहीं|nahi|don't/.test(text)) return 'pause';
  if (/low stock|stock.*(low|running out|khatam|kam|खत्म|कम)|खत्म|restock|running low/.test(text)) return 'low';
  if (/stock|स्टॉक|स्टाक/.test(text)) return 'stock';
  if (/pending|पेंडिंग|लंबित/.test(text)) return 'pending';
  if (/sales?|revenue|बिक्री|सेल|bikri/.test(text)) return 'sales';
  return 'help';
}
function stockChoices(products, message) {
  const words = message.toLowerCase().replace(/दूध|doodh|dudh/g, 'milk').match(/[\p{L}\p{M}]+/gu) || [];
  const match = products.filter(p => words.some(w => w.length > 1 && p.name.toLowerCase().split(/[^\p{L}\p{M}]+/u).includes(w)));
  return (match.length ? match : products).flatMap(p => (p.variants?.length ? p.variants : [null]).map(v => ({
    id: String(p._id), variant: v?.id || '', label: [p.name, v?.selections?.map(s => s.value).join(' / '), v?.unit || p.unit].filter(Boolean).join(' · '),
    revision: p.stockRevision, quantity: v?.stockQuantity ?? p.stockQuantity
  })));
}
module.exports = ({auth, Shop, Product, Order, inventory}) => {
  const router = express.Router();
  router.use(auth, wrap(async (req, res, next) => {
    if (req.account.role !== 'shopkeeper') fail(403, 'Shopkeeper access required.');
    req.shop = await Shop.findOne({ownerId: req.account._id});
    if (!req.shop) fail(404, 'Create your shop first.');
    next();
  }));
  async function listings(shop) {
    return inventory.withStock(await Product.find({shopId: shop._id}).select('-imageUrl -photoOriginalUrl').lean());
  }
  const business = (operation, charge, run) => wrap((req, res) => observe('business_assistant', operation, async () => {
    await admit('business_assistant', req.account, charge);
    return run(req, res);
  }, {context: {shopId: req.shop._id}}));
  router.get('/demand', business('demand', true, async (req, res) => {
    res.json(await localDemand(req.shop, await listings(req.shop)));
  }));
  router.post('/message', business('message', true, async (req, res) => {
    const message = req.body?.message;
    if (typeof message !== 'string' || !message.trim() || message.length > 400) fail(400, 'Enter a question of up to 400 characters.');
    const known = understand(message);
    const intent = known === 'help' ? await require('../shopping/businessIntent').businessIntent(message, process.env, fetch,
      code => record('business_assistant', 'classification', code, {shopId: req.shop._id})) : known;
    const shop = req.shop, day = indiaDay();
    if (intent === 'pending') {
      const count = await Order.countDocuments({shopId: shop._id, status: 'Pending', ...dateFilter({from: day, to: day})});
      return res.json({text: 'Pending orders placed today (IST)', rows: [{label: 'Awaiting acceptance', value: String(count)}]});
    }
    if (intent === 'sales') {
      const {summary} = await financialReport(Order, {shopId: shop._id, from: day, to: day});
      return res.json({text: 'Completed sales from orders placed today (IST), including delivery.', rows: [
        {label: 'Delivered orders', value: String(summary.completedOrders)},
        {label: 'Total sales', value: new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'}).format(summary.completedTotalPaise / 100)}
      ]});
    }
    if (intent === 'pause') {
      if (!shop.deliveryAvailable) return res.json({text: 'Home delivery is already switched off.'});
      const window = evening(day);
      if (+shop.deliveryPause?.end === +window.end) return res.json({text: 'The evening pause is already scheduled for today.'});
      return res.json({text: 'Pause new delivery orders today from 6 PM to midnight IST? Existing orders continue. Normal delivery settings resume at midnight.', day});
    }
    if (['stock', 'low', 'demand'].includes(intent)) {
      const products = await listings(shop);
      if (intent === 'demand') return res.json(await localDemand(shop, products));
      if (intent === 'low') {
        const low = stockChoices(products, '').filter(p => Number.isInteger(p.quantity) && p.quantity <= 5).sort((a,b) => a.quantity-b.quantity);
        return res.json({text: low.length ? 'Products and packs with 5 or fewer units remaining.' : 'No product with a recorded quantity is at or below 5 units.',
          rows: low.map(p => ({label: p.label, value: p.quantity + ' left'}))});
      }
      const choices = stockChoices(products, message);
      const numbers = message.match(/-?\d+(?:\.\d+)?/g);
      return res.json({text: choices.length ? 'Choose the exact listing and confirm its new stock count.' : 'Add your first product before updating stock.',
        choices, suggested: numbers?.length === 1 && Number.isSafeInteger(+numbers[0]) && +numbers[0]>=0 ? +numbers[0] : null});
    }
    res.json({text: 'Ask about pending orders, sales today, low stock or nearby unmet demand. You can also update stock or pause delivery this evening.'});
  }));
  router.post('/pause-evening', business('pause_delivery', false, async (req, res) => {
    if (req.body.day !== indiaDay()) fail(409, 'The day changed. Review the evening window again.');
    const window = evening(req.body.day);
    const updated = await Shop.findOneAndUpdate({_id: req.shop._id, ownerId: req.account._id, deliveryAvailable: true,
      'deliveryPause.end': {$ne: window.end}}, {$set: {deliveryPause: window}}, {returnDocument: 'before'});
    if (!updated) {
      if (await Shop.exists({_id: req.shop._id, ownerId: req.account._id, deliveryAvailable: true, 'deliveryPause.end': window.end})) {
        return res.json({text: 'The evening pause is already scheduled for today.'});
      }
      fail(409, 'Delivery settings changed. Check your dashboard.');
    }
    await audit(req, 'assistant.delivery.pause', 'assistant', req.shop._id, 'Shopkeeper scheduled an evening delivery pause', '',
      {window: updated.deliveryPause || null}, {shopId: req.shop._id, window});
    res.json({text: 'Evening pause scheduled. Normal delivery settings resume at midnight IST.'});
  }));
  router.post('/stock', business('update_stock', false, async (req, res) => {
    const {productId, variantId = '', stockQuantity, stockRevision} = req.body;
    if (typeof productId !== 'string' || !/^[\da-f]{24}$/i.test(productId) || (variantId !== '' && !safeId(variantId))) {
      fail(400, 'Choose a valid product or variant.');
    }
    const product = await Product.findOne({_id: productId, shopId: req.shop._id}).select('-imageUrl -photoOriginalUrl');
    if (!product) fail(404, 'Product not found in your shop.');
    const [current] = await inventory.withStock([product]);
    const previousQuantity = variantId ? current.variants.find(variant => variant.id === variantId)?.stockQuantity : current.stockQuantity;
    if (variantId) await inventory.setVariantQuantity(product, variantId, stockQuantity, stockRevision);
    else await inventory.setQuantity(product, stockQuantity, stockRevision);
    await audit(req, 'assistant.stock.update', 'assistant', product._id, 'Shopkeeper updated stock for ' + product.name, '',
      {stockQuantity: previousQuantity}, {shopId: req.shop._id, variantId, stockQuantity});
    res.json({text: 'Stock quantity updated.'});
  }));
  return router;
};
