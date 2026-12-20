const dayMs = 86400000;
function indiaDay(now = Date.now()) {
  return new Date(Number(now) + 19800000).toISOString().slice(0, 10);
}
function evening(day) {
  const start = new Date(day + 'T18:00:00+05:30');
  return {start, end: new Date(+start + dayMs / 4)};
}
function acceptsDelivery(shop, now = Date.now()) {
  const pause = shop?.deliveryPause;
  return Boolean(shop?.deliveryAvailable && !(pause && +new Date(pause.start) <= +now && +now < +new Date(pause.end)));
}
module.exports = {indiaDay, evening, acceptsDelivery};
