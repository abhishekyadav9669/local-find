const express = require('express');
const mongoose = require('mongoose');
const {wrap, fail} = require('../middleware/access');
const {audit} = require('../models/Platform');
const {normalizeBarcode} = require('../shopping/barcode');
const {id, text, paging} = require('../admin/validation');
const {safeId} = require('../variants/config');

const schema = new mongoose.Schema({
  barcode: String, productId: {type: mongoose.Schema.Types.ObjectId, ref: 'Product'}, variantId: String,
  shopId: {type: mongoose.Schema.Types.ObjectId, ref: 'Shop'}, productName: String, pack: String,
  status: {type: String, enum: ['Open', 'Resolved'], default: 'Open'}, reason: String, resolution: String,
  resolvedAt: Date,
}, {timestamps: true});
schema.index({productId: 1, variantId: 1, barcode: 1}, {unique: true, partialFilterExpression: {status: 'Open'}});
schema.index({status: 1, createdAt: -1});
const Flag = mongoose.model('BarcodeReviewFlag', schema);

const normalized = value => {
  try { return normalizeBarcode(value, true); } catch { return ''; }
};
const storedCodes = barcode => [...new Set([8, 12, 13, 14].map(size => barcode.slice(-size)).filter(value => normalized(value) === barcode))];

function matches(product, barcode) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const rows = variants.length ? variants : [null];
  return rows.filter(variant => normalized(variant ? variant.barcode : product.barcode) === barcode).map(variant => ({
    productId: product._id, shop: product.shopId, name: product.name, brand: product.brand || '',
    variantId: variant?.id || '', unit: variant?.unit || product.unit,
    options: variant?.selections?.map(option => option.value).join(' / ') || '',
  }));
}

module.exports = ({Product}) => {
  const router = express.Router();
  router.get('/lookup', wrap(async (req, res) => {
    const barcode = normalizeBarcode(req.query.barcode);
    const {page, limit, skip} = paging(req.query);
    const codes = storedCodes(barcode);
    const filter = {$or: [{barcode: {$in: codes}}, {'variants.barcode': {$in: codes}}]};
    const [products, total, flags] = await Promise.all([
      Product.find(filter).select('shopId name brand barcode unit variants').sort({_id: 1}).skip(skip).limit(limit)
        .populate({path: 'shopId', select: 'shopName city status'}).lean(),
      Product.countDocuments(filter),
      Flag.find({barcode, status: 'Open'}).select('productId variantId').lean(),
    ]);
    const open = new Set(flags.map(flag => `${flag.productId}:${flag.variantId}`));
    res.json({barcode, total, page, pages: Math.ceil(total / limit), items: products.flatMap(product => matches(product, barcode))
      .map(row => ({...row, flagged: open.has(`${row.productId}:${row.variantId}`)}))});
  }));

  router.get('/flags', wrap(async (req, res) => {
    const {page, limit, skip} = paging(req.query);
    const status = req.query.status || 'Open';
    if (!['Open', 'Resolved'].includes(status)) fail(400, 'Choose open or resolved flags.');
    const filter = {status};
    const [items, total] = await Promise.all([
      Flag.find(filter).sort({createdAt: -1}).skip(skip).limit(limit).populate({path: 'shopId', select: 'shopName city'}).lean(),
      Flag.countDocuments(filter),
    ]);
    res.json({items, total, page, pages: Math.ceil(total / limit)});
  }));

  router.post('/flags', wrap(async (req, res) => {
    const {variantId = ''} = req.body;
    if (variantId !== '' && !safeId(variantId)) fail(400, 'Invalid product variant.');
    const barcode = normalizeBarcode(req.body.barcode);
    const reason = text(req.body.reason, 300, true);
    const product = await Product.findById(id(req.body.productId)).select('shopId name brand barcode unit variants').lean();
    const row = product && matches(product, barcode).find(entry => entry.variantId === variantId);
    if (!row) fail(409, 'The barcode mapping changed. Search again before opening a review.');
    let flag;
    try {
      await Flag.init();
      flag = await Flag.create({barcode, productId: product._id, variantId, shopId: product.shopId,
        productName: row.name, pack: [row.options, row.unit].filter(Boolean).join(' / '), reason});
    } catch (error) {
      if (error.code === 11000) fail(409, 'This mapping already has an open review.');
      throw error;
    }
    await audit(req, 'barcode.flag.opened', 'barcode', flag._id, 'Barcode mapping flagged for review', reason, {}, {barcode, productId: product._id, variantId});
    res.status(201).json(flag);
  }));

  router.put('/flags/:id/resolve', wrap(async (req, res) => {
    const resolution = text(req.body.resolution, 300, true);
    const flag = await Flag.findOneAndUpdate({_id: id(req.params.id), status: 'Open'},
      {$set: {status: 'Resolved', resolution, resolvedAt: new Date()}}, {returnDocument: 'after'});
    if (!flag) fail(409, 'This review is no longer open. Refresh the list.');
    await audit(req, 'barcode.flag.resolved', 'barcode', flag._id, 'Barcode review resolved', resolution, {status: 'Open'}, {status: 'Resolved'});
    res.json(flag);
  }));
  return router;
};
