const mongoose = require('mongoose');
const {indiaDay} = require('../commerce/deliveryWindow');

const groups = {
  search: ['photo_search', 'shopping_assistant', 'business_assistant', 'market_search', 'barcode_search'],
  checkout: ['delivery_quote', 'order_placement', 'payment_start', 'payment_verify', 'payment_check', 'payment_provider'],
  photo_studio: ['studio_ai', 'studio_cleanup'],
};
const codes = [
  'success', 'no_results', 'out_of_stock', 'disabled', 'daily_limit', 'rate_limit', 'invalid_request', 'conflict',
  'setup_required', 'provider_auth', 'provider_limit', 'provider_model', 'provider_error', 'processing_error',
  'unavailable', 'delivery_unavailable', 'payment_unavailable', 'payment_failed',
];
const schema = new mongoose.Schema({
  feature: {type: String, enum: [...Object.values(groups).flat(), 'admin_ai_test'], required: true},
  operation: {type: String, required: true},
  code: {type: String, enum: codes, required: true},
  shopId: {type: mongoose.Schema.Types.ObjectId, ref: 'Shop'},
  orderId: mongoose.Schema.Types.ObjectId,
  at: {type: Date, default: Date.now},
}, {versionKey: false});
schema.index({at: 1}, {expireAfterSeconds: 14 * 86400});
schema.index({feature: 1, at: -1});
const Event = mongoose.model('PlatformFeatureEvent', schema);

function errorCode(error) {
  if (codes.includes(error.featureCode)) return error.featureCode;
  const status = error.status || error.statusCode;
  if (status === 429) return 'rate_limit';
  if (status === 409) return 'conflict';
  if (status === 400 || status === 413 || status === 415) return 'invalid_request';
  if (status >= 400 && status < 500) return 'unavailable';
  if (status === 503 || status === 504) return 'provider_error';
  return 'processing_error';
}

const validId = value => mongoose.isObjectIdOrHexString(value) ? value : undefined;

async function record(feature, operation, code, context = {}) {
  try {
    await Event.create({feature, operation, code, shopId: validId(context.shopId), orderId: validId(context.orderId)});
  } catch {
    console.warn('Platform feature event could not be recorded.');
  }
}

async function observe(feature, operation, execute, options = {}) {
  try {
    const result = await execute();
    const code = options.outcome ? options.outcome(result) : 'success';
    if (code) {
      const context = typeof options.context === 'function' ? await options.context(result).catch(() => ({})) : options.context;
      await record(feature, operation, code, context);
    }
    return result;
  } catch (error) {
    if (options.errorContext) {
      const context = await options.errorContext(error).catch(() => ({}));
      await record(feature, operation, errorCode(error), context);
    } else {
      await record(feature, operation, errorCode(error), typeof options.context === 'function' ? {} : options.context);
    }
    throw error;
  }
}

async function report(group, days, shopId, now = Date.now()) {
  const day = indiaDay(now - (days - 1) * 86400000);
  const filter = {feature: {$in: groups[group]}, at: {$gte: new Date(day + 'T00:00:00+05:30')}};
  if (shopId) filter.shopId = new mongoose.Types.ObjectId(shopId);
  const [totals, recent] = await Promise.all([
    Event.aggregate([{$match: filter}, {$group: {
      _id: {feature: '$feature', operation: '$operation', code: '$code'}, count: {$sum: 1},
    }}, {$sort: {'_id.feature': 1, '_id.operation': 1, '_id.code': 1}}]),
    Event.find({...filter, code: {$ne: 'success'}}).sort({at: -1}).limit(30)
      .populate({path: 'shopId', select: 'shopName'}).lean(),
  ]);
  return {days, totals: totals.map(({_id, count}) => ({..._id, count})), recent};
}

async function latestTests() {
  const rows = await Event.aggregate([
    {$match: {feature: 'admin_ai_test'}}, {$sort: {at: -1}},
    {$group: {_id: '$operation', code: {$first: '$code'}, at: {$first: '$at'}}},
  ]);
  return Object.fromEntries(rows.map(({_id, ...result}) => [_id, result]));
}

module.exports = {groups, record, observe, report, latestTests, errorCode};
