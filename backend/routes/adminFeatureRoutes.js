const express = require('express');
const {wrap, fail} = require('../middleware/access');
const {Settings, settings, audit} = require('../models/Platform');
const {features, policy, validatePolicy, reserveTest} = require('../admin/featureControl');
const {groups, record, report, latestTests, errorCode} = require('../admin/featureEvents');
const {config, ping} = require('../shopping/geminiConfig');
const {identifyPhoto} = require('../shopping/photoSearch');
const {id} = require('../admin/validation');

module.exports = ({Product}) => {
  const router = express.Router();
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/settings', wrap(async (req, res) => {
    const [value, tests] = await Promise.all([settings(), latestTests()]);
    const health = Object.fromEntries(Object.keys(features).map(feature => {
      const {configured, model} = config(feature);
      return [feature, {configured, model}];
    }));
    res.json({policy: policy(value.searchAI), revision: value.searchAIRevision || 0, health, tests});
  }));

  router.put('/settings', wrap(async (req, res) => {
    const {revision} = req.body;
    if (!Number.isSafeInteger(revision) || revision < 0) fail(400, 'Refresh settings before saving.');
    const next = validatePolicy(req.body.policy);
    try {
      await Settings.updateOne({_id: 'platform'}, {$setOnInsert: {_id: 'platform'}}, {upsert: true});
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    const before = await Settings.findOneAndUpdate({_id: 'platform', $or: [
      {searchAIRevision: revision}, ...(revision === 0 ? [{searchAIRevision: {$exists: false}}] : []),
    ]}, {$set: {searchAI: next}, $inc: {searchAIRevision: 1}}, {returnDocument: 'before'});
    if (!before) fail(409, 'Settings changed in another session. Refresh, then review the new values.');
    await audit(req, 'search_ai.settings', 'platform', 'platform', 'Search and AI controls updated', '', policy(before.searchAI), next);
    res.json({policy: next, revision: revision + 1});
  }));

  router.post('/test', wrap(async (req, res) => {
    const {feature, kind} = req.body;
    if (!Object.hasOwn(features, feature) || !['connection', 'photo'].includes(kind) || (kind === 'photo' && feature !== 'photo_search')) {
      fail(400, 'Choose a supported AI test.');
    }
    await reserveTest(req.account);
    const operation = kind === 'photo' ? 'photo_recognition' : feature;
    let code, item;
    if (kind === 'connection') code = await ping(feature);
    else {
      try {
        ({item} = await identifyPhoto({image: req.body.image}));
        code = item ? 'success' : 'no_results';
      } catch (error) { code = errorCode(error); }
    }
    await record('admin_ai_test', operation, code);
    res.json({operation, code, item, at: new Date()});
  }));

  router.get('/reports/:group', wrap(async (req, res) => {
    const {group} = req.params;
    if (!Object.hasOwn(groups, group)) fail(404, 'This report was not found.');
    const days = Number(req.query.days || 7);
    if (![1, 7, 14].includes(days)) fail(400, 'Choose today, 7 days or 14 days.');
    const shopId = req.query.shopId ? id(req.query.shopId) : undefined;
    res.json(await report(group, days, shopId));
  }));

  router.use('/barcodes', require('./adminBarcodeRoutes')({Product}));
  return router;
};
