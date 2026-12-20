const express = require('express');
const {fail, wrap} = require('../middleware/access');
const {interpret} = require('../shopping/intent');
const {nearbyCatalog, nearbyBarcode} = require('../shopping/catalog');
const {identifyPhoto, nearbyPhoto} = require('../shopping/photoSearch');
const {admit, describedError} = require('../admin/featureControl');
const {observe, record} = require('../admin/featureEvents');
const {recordMisses} = require('../shopping/demand');

module.exports = ({auth, secret, ...catalog}) => {
  const router = express.Router();
  const usage = new Map();
  let active = 0;
  let lastSweep = 0;
  const windowMs = 60000;

  router.use(auth);
  router.post('/barcode', wrap(async (req, res) => res.json(await observe('barcode_search', 'lookup',
    () => nearbyBarcode(req.body, catalog), {outcome: result => ({no_match: 'no_results', out_of_stock: 'out_of_stock'})[result.status] || 'success'}))));
  const request = (feature, operation, execute, {charge = false, controlled = true, outcome} = {}) => wrap(async (req, res) => {
    const result = await observe(feature, operation, async () => {
    const now = Date.now();
    if (now - lastSweep >= windowMs) {
      for (const [id, entry] of usage) if (entry.expires <= now) usage.delete(id);
      lastSweep = now;
    }
    const id = String(req.account._id);
    const current = usage.get(id);
    const entry = current?.expires > now ? current : {count: 0, expires: now + windowMs};
    if (entry.count >= 12 || active >= 8) throw describedError(429, 'Too many shopping requests. Please wait and try again.', 'rate_limit');
    entry.count += 1;
    usage.set(id, entry);
    active += 1;
    try {
      if (controlled) await admit(feature, req.account, typeof charge === 'function' ? charge(req.body) : charge);
      return await execute(req);
    } finally {
      active -= 1;
    }
    }, {outcome});
    res.json(result);
  });
  router.post('/message', request('shopping_assistant', 'message', req => interpret(req.body), {charge: true}));
  router.post('/photo/identify', request('photo_search', 'identify', req => identifyPhoto(req.body), {charge: true,
    outcome: result => result.item ? 'success' : 'no_results'}));
  router.post('/photo/nearby', request('photo_search', 'nearby', req => nearbyPhoto(req.body, catalog, {
    onUnavailable: code => record('photo_search', 'visual_ranking', code),
  }), {charge: body => Boolean(body?.image), outcome: result => result.offers.length ? 'success' : 'no_results'}));
  async function nearby(req) {
    const groups = await nearbyCatalog(req.body, catalog);
    await recordMisses(req.account, req.body, groups, secret)
      .catch(() => console.warn('Local demand event could not be recorded.'));
    return {groups};
  }
  const catalogOutcome = result => result.groups.some(group => !group.length) ? 'no_results' : 'success';
  router.post('/nearby', request('shopping_assistant', 'nearby', nearby, {outcome: catalogOutcome}));
  router.post('/search-misses', request('market_search', 'nearby', async req => {
    if (req.body?.items?.length !== 1) fail(400, 'Enter one product to check local availability.');
    return nearby(req);
  }, {controlled: false, outcome: result => result.groups[0].length ? null : 'no_results'}));
  return router;
};
