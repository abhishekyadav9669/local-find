import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginDestination } from '../src/auth/loginDestination.mjs';

test('regular admin login defaults to the dashboard and preserves explicit shopping flow links', () => {
  assert.equal(loginDestination('admin'), '/admin');
  assert.equal(loginDestination('admin', '/product/example'), '/admin');
  assert.equal(loginDestination('admin', '/search?q=coffee'), '/search?q=coffee');
});
test('customers preserve safe return paths and cannot be redirected to admin or external destinations', () => {
  assert.equal(loginDestination('user', '/shop/example'), '/shop/example');
  assert.equal(loginDestination('shopkeeper', '/dashboard'), '/dashboard');
  assert.equal(loginDestination('user', '/admin'), '/');
  assert.equal(loginDestination('user', '//external.example'), '/');
  assert.equal(loginDestination('user', 'https://external.example'), '/');
  assert.equal(loginDestination('user', '/\\external.example'), '/');
  assert.equal(loginDestination('user', '/shop/pantry/products?checkout=1'), '/shop/pantry/products?checkout=1');
  assert.equal(loginDestination('user', '/products?checkout=1'), '/products?checkout=1');
  assert.equal(loginDestination('admin', '/products?checkout=1'), '/products?checkout=1');
});
