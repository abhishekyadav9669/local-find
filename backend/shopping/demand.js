const mongoose = require('mongoose');
const {createHmac} = require('node:crypto');
const {normalizeItem} = require('./intent');
const schema = new mongoose.Schema({
  term: String, shopper: String, cell: String, day: String, point: {type: {type: String}, coordinates: [Number]}, seen: Date
});
schema.index({point: '2dsphere'});
schema.index({seen: 1}, {expireAfterSeconds: 7 * 86400});
schema.index({term: 1, shopper: 1, day: 1, cell: 1}, {unique: true});
const Demand = mongoose.model('LocalDemand', schema);
const clean = value => String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
async function recordMisses(account, input, groups, secret) {
  if (account.role === 'shopkeeper' || account.role === 'admin' || input.deliveryOnly) return;
  const names = input.items.filter((_, i) => !groups[i].length).map(item => clean(item.name));
  const terms = [...new Set(names.filter(name => name.length >= 2 && name.length <= 64 &&
    /^[\p{L}\p{M}\p{N} -]+$/u.test(name) && !/\d{6}/.test(name)))];
  if (!terms.length) return;
  const coordinates = [input.location.lng, input.location.lat].map(n => Number(Number(n).toFixed(3)));
  const shopper = createHmac('sha256', secret).update(String(account._id)).digest('hex');
  const seen = new Date(), day = seen.toISOString().slice(0, 10);
  await Demand.init();
  await Promise.all(terms.map(term => Demand.updateOne({term, shopper, day, cell: coordinates.join(',')},
    {$set: {seen, point: {type: 'Point', coordinates}}}, {upsert: true}).catch(error => {
      if (error.code !== 11000) throw error;
    })));
}
async function localDemand(shop, products) {
  if (!shop.location?.coordinates?.length) return {text: 'Set your shop map pin in Shop profile to see nearby demand.'};
  await Demand.init();
  const rows = await Demand.aggregate([
    {$geoNear: {near: shop.location, key: 'point', distanceField: 'distance', spherical: true, maxDistance: 3000,
      query: {seen: {$gte: new Date(Date.now() - 7 * 86400000)}}}},
    {$group: {_id: {term: '$term', shopper: '$shopper'}}},
    {$group: {_id: '$_id.term', count: {$sum: 1}}},
    {$match: {count: {$gte: 3}}}, {$sort: {count: -1, _id: 1}}
  ]);
  const available = products.filter(p => p.inStock).map(p => clean(p.name));
  const missing = rows.filter(row => !normalizeItem({name: row._id}).terms.some(t => available.some(n => n.includes(t))));
  return {text: missing.length ? 'Customers within 3 km looked for these unavailable products in the last 7 days. Consider a small trial stock.' :
    'No demand alert yet. A product appears when at least 3 different shoppers nearby searched without finding it and your shop does not stock it.',
    rows: missing.slice(0, 10).map(row => ({label: row._id, value: row.count + ' shoppers'}))};
}
module.exports = {recordMisses, localDemand};
