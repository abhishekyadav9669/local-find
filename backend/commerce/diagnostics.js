const mongoose = require('mongoose');
const {Quote, Flow} = require('./models');
const {observe} = require('../admin/featureEvents');

function quote(req, execute) {
  return observe('delivery_quote', 'checkout', execute, {context:{shopId:req.body?.shopId}});
}

function placement(req, execute) {
  return observe('order_placement', 'checkout', execute, {
    context: async ({order}) => ({orderId:order?._id,shopId:order?.shopId}),
    outcome: result => result.repeated ? null : 'success',
    errorContext: async () => {
      if (!mongoose.isObjectIdOrHexString(req.body?.quoteId)) return {};
      const quote = await Quote.findOne({_id:req.body.quoteId,customerId:String(req.account._id)}).select('shopId').lean();
      return {shopId:quote?.shopId};
    },
  });
}

function payment(feature, req, execute) {
  const context = async () => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return {};
    const flow = await Flow.findOne({_id:req.params.id,customerId:String(req.account._id)}).select('shopId').lean();
    return flow ? {orderId:flow._id,shopId:flow.shopId} : {};
  };
  return observe(feature, 'checkout', execute, {
    context, errorContext:context,
    outcome: () => feature === 'payment_check' ? null : 'success',
  });
}

module.exports = {quote,placement,payment};
