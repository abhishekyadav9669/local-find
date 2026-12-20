import test from 'node:test';
import assert from 'node:assert/strict';
import {readApiResponse} from '../src/auth/readApiResponse.mjs';
import {marketArea,radiusKm,savedRadius} from '../src/market/searchSuggestions.js';

test('HTML errors keep the status and show a readable message', async () => {
  await assert.rejects(readApiResponse(new Response('<html>Temporary failure</html>', {
    status: 503, headers: {'content-type': 'text/html'},
  })), {status: 503, message: 'The server could not complete this request. Try again.'});
});

test('JSON API errors and successful responses retain their payload', async () => {
  await assert.rejects(readApiResponse(Response.json({message: 'Update the delivery pin.'}, {status: 400})), {
    status: 400, message: 'Update the delivery pin.',
  });
  assert.deepEqual(await readApiResponse(Response.json({items: []})), {items: []});
  assert.equal(await readApiResponse(new Response(null, {status: 204})), null);
});

test('the market, AI and scan can share one maximum distance', () => {
  assert.equal(radiusKm(100000, 'm'), 100);
  assert.equal(radiusKm(100001, 'm'), null);
  assert.equal(radiusKm(120, 'km'), null);
  assert.equal(savedRadius({radius: 120}), 100);
  assert.deepEqual(marketArea({lat: 23, lng: 72, radius: 120}), {lat: 23, lng: 72, radius: 100});
});
