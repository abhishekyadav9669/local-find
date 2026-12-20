const mongoose = require('mongoose');
const {settings} = require('../models/Platform');
const {fail} = require('../middleware/access');
const {indiaDay} = require('../commerce/deliveryWindow');

const features = Object.freeze({photo_search: 30, shopping_assistant: 50, business_assistant: 60});
const usageSchema = new mongoose.Schema({_id: String, feature: String, day: String, count: Number, expiresAt: Date});
usageSchema.index({expiresAt: 1}, {expireAfterSeconds: 0});
const Usage = mongoose.model('FeatureDailyUsage', usageSchema);

function policy(value) {
  return Object.fromEntries(Object.entries(features).map(([id, dailyLimit]) => [id, {
    enabled: value?.[id]?.enabled !== false,
    dailyLimit: value?.[id]?.dailyLimit ?? dailyLimit,
  }]));
}

function validatePolicy(value) {
  for (const id of Object.keys(features)) {
    const entry = value?.[id];
    if (typeof entry?.enabled !== 'boolean' || !Number.isInteger(entry.dailyLimit) || entry.dailyLimit < 1 || entry.dailyLimit > 1000) {
      fail(400, 'Set each feature to enabled or disabled and enter a daily limit from 1 to 1000.');
    }
  }
  return policy(value);
}

function describedError(status, message, featureCode) {
  return Object.assign(new Error(message), {status, featureCode});
}

async function reserve(UsageModel, feature, accountId, limit, now = Date.now()) {
  const day = indiaDay(now);
  const _id = `${feature}:${accountId}:${day}`;
  const expiresAt = new Date(now + 3 * 86400000);
  try {
    await UsageModel.updateOne({_id}, {$setOnInsert: {feature, day, count: 0, expiresAt}}, {upsert: true});
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  const result = await UsageModel.updateOne({_id, count: {$lt: limit}}, {$inc: {count: 1}});
  if (!result.matchedCount) throw describedError(429, 'Your daily limit for this feature has been reached. Try again after midnight IST.', 'daily_limit');
}

async function admit(feature, account, charge) {
  const entry = policy((await settings()).searchAI)[feature];
  if (!entry.enabled) throw describedError(403, 'This feature is currently turned off by the administrator.', 'disabled');
  if (charge) await reserve(Usage, feature, account._id, entry.dailyLimit);
}

const reserveTest = account => reserve(Usage, 'admin_ai_test', account._id, 20);
module.exports = {features, policy, validatePolicy, reserve, admit, reserveTest, describedError};
