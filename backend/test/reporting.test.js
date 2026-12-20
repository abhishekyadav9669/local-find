const {test}=require('node:test');
const assert=require('node:assert/strict');
const {empty,orderFigures,add,dateFilter}=require('../commerce/reporting');

test('completed cash order counts as sales before collection, and as collected after receipt',()=>{
  const order={status:'Delivered',totalAmount:289,checkout:{subtotal:249,paymentMethod:'cash'}};
  const before=empty();add(before,order,orderFigures(order,{method:'cash'}));
  assert.equal(before.completedProductPaise,24900);
  assert.equal(before.completedDeliveryPaise,4000);
  assert.equal(before.completedCollectedPaise,0);
  assert.equal(before.awaitingCollectionPaise,28900);
  const after=empty();add(after,order,orderFigures(order,{method:'cash',cashReceivedAt:new Date()}));
  assert.equal(after.completedCollectedPaise,28900);
  assert.equal(after.awaitingCollectionPaise,0);
});

test('online captures count once for completed sales; extra payments and refunds remain separate',()=>{
  const order={status:'Delivered',totalAmount:289,checkout:{subtotal:249,paymentMethod:'online'}};
  const flow={method:'online',payments:[{winner:true,amount:28900},{winner:false,amount:28900,refundIntent:'retry',refundStatus:'pending'}]};
  const summary=empty();const figures=orderFigures(order,flow);add(summary,order,figures);
  assert.equal(summary.completedCollectedPaise,28900);
  assert.equal(summary.onlineCapturedPaise,57800);
  assert.equal(summary.refundPendingPaise,28900);
  assert.equal(summary.completedTotalPaise,28900);
});

test('cancelled captured order does not become shop earnings and processed refund is visible',()=>{
  const order={status:'Cancelled',totalAmount:289,checkout:{subtotal:249,paymentMethod:'online'}};
  const summary=empty();add(summary,order,orderFigures(order,{method:'online',payments:[{winner:true,amount:28900,refundIntent:'cancel',refundStatus:'processed'}]}));
  assert.equal(summary.cancelledOrders,1);
  assert.equal(summary.completedTotalPaise,0);
  assert.equal(summary.completedCollectedPaise,0);
  assert.equal(summary.refundedPaise,28900);
});

test('date filters use IST boundaries and reject invalid calendar ranges',()=>{
  const filter=dateFilter({from:'2026-10-01',to:'2026-10-21'}).createdAt;
  assert.equal(filter.$gte.toISOString(),'2026-09-30T18:30:00.000Z');
  assert.equal(filter.$lte.toISOString(),'2026-10-21T18:29:59.999Z');
  assert.throws(()=>dateFilter({from:'2026-02-30'}),{status:400});
  assert.throws(()=>dateFilter({from:'2026-10-22',to:'2026-10-21'}),{status:400});
});
