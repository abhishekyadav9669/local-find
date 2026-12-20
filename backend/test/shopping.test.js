const {test} = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const {startShoppingFixture} = require('./fixture');
const {interpret} = require('../shopping/intent');

test('shopping terms, quantities and pantry updates work without Gemini', async () => {
  const sugar = await interpret({message: 'Sugar 2 km'}, {env: {}});
  assert.equal(sugar.kind, 'search');
  assert.equal(sugar.radiusKm, 2);
  assert.ok(sugar.item.terms.includes('chini'));
  const bag = await interpret({message: 'Mujhe 1 kg chini 500 m ke andar chahiye'}, {env: {}});
  assert.equal(bag.radiusKm, 0.5);
  assert.deepEqual(bag.item.quantity, {amount: 1, unit: 'kg'});
  const lemon = await interpret({message: 'Nimbu 2 km'}, {env: {}});
  assert.ok(lemon.item.terms.includes('lemons'));
  assert.deepEqual(await interpret({message: 'Chawal mere paas hai', ingredients: ['Rajma', 'Rice']}, {env: {}}),
    {kind: 'pantry', changes: [{index: 1, status: 'have'}]});
});

test('recipe generation uses validated ingredient data and a serving override', async () => {
  const output = await interpret({message: 'Mujhe rajma banana hai', servings: 6}, {
    env: {GEMINI_API_KEY: 'fixture-key'},
    async fetchImpl(url, request) {
      assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
      assert.equal(request.headers['x-goog-api-key'], 'fixture-key');
      const sent = JSON.parse(request.body);
      assert.equal(sent.generationConfig.responseMimeType, 'application/json');
      assert.equal(JSON.parse(sent.contents[0].parts[0].text).servings, 6);
      return Response.json({candidates: [{content: {parts: [{text: JSON.stringify({
        kind: 'recipe', name: 'Rajma', servings: 4, ingredients: [
          {name: 'Rajma', quantity: {amount: 450, unit: 'g'}, terms: ['kidney beans']},
          {name: 'Invalid', quantity: {amount: -1, unit: 'kg'}},
        ],
      })}]}}]});
    },
  });
  assert.equal(output.servings, 6);
  assert.equal(output.ingredients.length, 1);
  assert.equal(output.ingredients[0].quantity.amount, 450);
  assert.ok(output.ingredients[0].terms.includes('राजमा'));
  await assert.rejects(interpret({message: 'Mujhe rajma banana hai'}, {env: {}}), {status: 503});
});

test('nearby search enforces radius and shop status and sorts in-stock packs by price or distance', async () => {
  const fixture = await startShoppingFixture();
  try {
    const db = mongoose.connection;
    const nearId = new mongoose.Types.ObjectId(fixture.shopId);
    const farId = new mongoose.Types.ObjectId(fixture.secondShopId);
    const outsideId = new mongoose.Types.ObjectId();
    const pendingId = new mongoose.Types.ObjectId();
    const near = await db.collection('shops').findOne({_id: nearId});
    await db.collection('shops').updateOne({_id: nearId}, {$set: {deliveryRules: {maxKm: 5}}});
    await db.collection('shops').updateOne({_id: farId}, {$set: {
      location: {type: 'Point', coordinates: [72.585, 23.0225]}, deliveryAvailable: false,
    }});
    await db.collection('shops').insertMany([
      {...near, _id: outsideId, subdomain: 'outside-shop', location: {type: 'Point', coordinates: [72.61, 23.0225]}},
      {...near, _id: pendingId, subdomain: 'pending-shop', status: 'Pending'},
    ]);
    const product = {name: 'Sugar', category: 'Grocery', unit: '500 g', price: 26, inStock: true, stockQuantity: 10};
    await db.collection('products').insertMany([
      {...product, shopId: nearId},
      {...product, name: 'चीनी 1 kg', unit: '1 kg', shopId: farId, price: 45},
      {...product, shopId: outsideId, price: 1},
      {...product, shopId: pendingId, price: 1},
      {...product, shopId: nearId, price: 1, inStock: false},
      {...product, shopId: nearId, price: 1, name: 'Sugarlite'},
    ]);
    await db.collection('shops').createIndex({location: '2dsphere'});
    const headers = {Authorization: 'Bearer ' + fixture.owner.token};
    const parsed = await fixture.request('/api/shopping/message', {method: 'POST', headers, body: {message: 'Sugar 2 km'}});
    assert.equal(parsed.status, 200);
    assert.equal(parsed.data.radiusKm, 2);
    const body = {
      items: [{...parsed.data.item, quantity: {amount: 1, unit: 'kg'}}],
      location: {lat: 23.0225, lng: 72.5714}, radiusKm: 2,
    };
    const search = async filters => {
      const response = await fixture.request('/api/shopping/nearby', {method: 'POST', headers, body: {...body, ...filters}});
      assert.equal(response.status, 200, JSON.stringify(response.data));
      return response.data.groups[0];
    };
    const byPrice = await search({sort: 'price'});
    assert.deepEqual(byPrice.map(row => row.total), [45, 52]);
    assert.deepEqual(byPrice.map(row => row.qty), [1, 2]);
    assert.deepEqual(byPrice.map(row => row.unitPrice), [45, 52]);
    assert.ok(byPrice.every(row => row.distanceMeters <= 2000));
    assert.equal((await search({sort: 'nearest'}))[0].shop.id, String(nearId));
    assert.equal((await search({deliveryOnly: true})).length, 1);
    assert.equal((await fixture.request('/api/shopping/nearby', {method: 'POST', body})).status, 401);
  } finally {
    await fixture.stop();
  }
});
