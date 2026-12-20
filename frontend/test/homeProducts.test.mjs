import test from 'node:test';
import assert from 'node:assert/strict';
import {homeProducts} from '../src/market/homeProducts.mjs';
const products = ['Grocery','Electronics','Fashion','Books','Sports'].flatMap(category =>
  Array.from({length:10},(_,i)=>({_id:category+i,category,name:'Item '+i,brand:category,unit:'Piece',inStock:i!==9})));
test('homepage includes every category rather than only the first shop',()=>{
  assert.equal(homeProducts(products).length,20);
  assert.deepEqual(homeProducts(products,5).map(p=>p.category),['Grocery','Electronics','Fashion','Books','Sports']);
});
test('admin picks lead and input order is not changed',()=>{
  const before=JSON.stringify(products);
  assert.equal(homeProducts(products,5,['Sports5'])[0]._id,'Sports5');
  assert.equal(JSON.stringify(products),before);
});
test('same item from two shops does not crowd out different items',()=>{
  const first=products[0],duplicate={...first,_id:'other-shop'};
  assert.deepEqual(homeProducts([first,duplicate,products[1]],2).map(p=>p._id),[first._id,products[1]._id]);
  assert.equal(homeProducts([first,duplicate],3).length,2);
});
test('empty nearby inventory stays empty and out-of-stock items follow available items',()=>{
  assert.deepEqual(homeProducts([],20),[]);
  assert(homeProducts(products,20).every(p=>p.inStock));
});
