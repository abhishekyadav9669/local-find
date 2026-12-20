const mongoose = require('mongoose');
const {activeShopFilter, fail} = require('../middleware/access');
const {point} = require('../maps/geometry');
const Category = require('../models/Category');
const {settings} = require('../models/Platform');

const perPage = 24;
const escape = value => value.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
const exact = value => new RegExp('^' + escape(value) + '$', 'i');
const fields = ['name', 'description', 'brand', 'category', 'catalogCategory', 'attributes.label',
  'attributes.value', 'options.name', 'options.values', 'variants.sku'];
const shopFields = 'shopName subdomain city location deliveryAvailable deliveryPause';

function stockStages() {
  return [
    {$lookup: {
      from: mongoose.model('Inventory').collection.name, localField: 'shopId', foreignField: '_id',
      let: {product: {$toString: '$_id'}},
      pipeline: [{$project: {_id: 0, item: {$first: {$filter: {
        input: {$objectToArray: {$ifNull: ['$stock', {}]}}, cond: {$eq: ['$$this.k', '$$product']},
      }}}}}],
      as: 'stockRecord',
    }},
    {$set: {stock: {$first: '$stockRecord.item.v'}}},
    {$set: {
      optionsForSale: {$filter: {
        input: {$objectToArray: {$ifNull: ['$stock.variants', {}]}},
        cond: {$and: [{$gt: ['$$this.v.quantity', 0]}, {$ne: ['$$this.v.paused', true]}]},
      }},
      currentOptions: {$ifNull: ['$stock.configuration.variants', {$ifNull: ['$variants', []]}]},
    }},
    {$set: {
      firstPrice: {$reduce: {
        input: '$currentOptions', initialValue: null,
        in: {$cond: [{$or: [{$eq: ['$$value', null]}, {$lt: ['$$this.price', '$$value.price']}]}, '$$this', '$$value']},
      }},
      available: {$cond: [
        {$ne: [{$type: '$stock'}, 'missing']},
        {$and: [{$ne: ['$stock.paused', true]}, {$cond: [
          {$gt: [{$size: '$currentOptions'}, 0]}, {$gt: [{$size: '$optionsForSale'}, 0]}, {$gt: ['$stock.quantity', 0]},
        ]}]},
        {$and: [{$ne: ['$inStock', false]}, {$cond: [
          {$gt: [{$size: '$currentOptions'}, 0]},
          {$anyElementTrue: [{$map: {input: '$currentOptions', as: 'option', in: {
            $and: [{$gt: ['$$option.stockQuantity', 0]}, {$ne: ['$$option.enabled', false]}],
          }}}]},
          {$gt: ['$stockQuantity', 0]},
        ]}]},
      ]},
    }},
    {$set: {
      amount: {$ifNull: ['$firstPrice.price', '$price']},
      offer: {$cond: [{$ne: ['$firstPrice', null]}, {$gt: ['$firstPrice.mrp', '$firstPrice.price']}, {$gt: ['$mrp', '$price']}]},
    }},
  ];
}

module.exports = ({Product, Shop, User, inventory}) => async (req, res) => {
  const {lat, lng, radius, city, mode, sort, stock, offers} = req.query;
  const keyword = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim().slice(0, 80) : '';
  const page = Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1));
  const shopFilter = await activeShopFilter(User);
  if (lat !== undefined || lng !== undefined || radius !== undefined) {
    const origin = point(lat, lng);
    const km = Number(radius);
    if (!origin || !Number.isFinite(km) || km <= 0 || km > 100) fail(400, 'Choose an exact location and a radius up to 100 km.');
    shopFilter.location = {$geoWithin: {$centerSphere: [[origin.lng, origin.lat], km / 6371]}};
  } else if (typeof city === 'string' && city.trim()) {
    shopFilter.city = exact(city.trim().slice(0, 100));
  }
  const shops = await Shop.find(shopFilter).select('_id shopName').lean();
  const filter = {shopId: {$in: shops.map(shop => shop._id)}};
  if (category) filter.category = exact(category);
  if (keyword) {
    const pattern = new RegExp(escape(keyword), 'i');
    filter.$or = [...fields.map(field => ({[field]: pattern})),
      {shopId: {$in: shops.filter(shop => pattern.test(shop.shopName)).map(shop => shop._id)}}];
  }
  const pipeline = [{$match: filter}, ...stockStages(), {$project: {_id: 1, category: 1, available: 1, amount: 1, offer: 1}}];
  let ids, total;
  if (mode === 'home') {
    const [categories, platform] = await Promise.all([Category.find({isActive: true}).select('name').lean(), settings()]);
    const featuredIds = (platform.published?.featuredProductIds || []).filter(mongoose.isObjectIdOrHexString)
      .map(id => new mongoose.Types.ObjectId(id));
    const shelves = Object.fromEntries(categories.map((entry, index) => ['category' + index, [
      {$match: {category: exact(entry.name)}}, {$limit: 8},
    ]]));
    const [selections] = await Product.aggregate([...pipeline, {$sort: {available: -1, _id: -1}}, {$facet: {
      products: [{$limit: perPage}],
      offers: [{$match: {offer: true, available: true}}, {$limit: 16}],
      featured: [{$match: {_id: {$in: featuredIds}}}],
      ...shelves,
    }}]);
    ids = [...new Map(Object.values(selections || {}).flat().map(row => [String(row._id), row._id])).values()];
    total = ids.length;
  } else {
    if (stock === '1' || offers === '1') pipeline.push({$match: {
      ...(stock === '1' && {available: true}), ...(offers === '1' && {offer: true}),
    }});
    const ranking = sort === 'price-low' || sort === 'price-high'
      ? {amount: sort === 'price-low' ? 1 : -1, _id: -1}
      : {available: -1, _id: -1};
    const [results] = await Product.aggregate([...pipeline, {$facet: {
      items: [{$sort: ranking}, {$skip: (page - 1) * perPage}, {$limit: perPage}], count: [{$count: 'total'}],
    }}]);
    ids = results?.items.map(row => row._id) || [];
    total = results?.count[0]?.total || 0;
  }
  const products = await inventory.withStock(await Product.find({_id: {$in: ids}})
    .select('name description brand category catalogCategory attributes options variants customizations barcode unit price mrp imageUrl stockQuantity inStock saleMode shopId')
    .populate({path: 'shopId', select: shopFields}).lean());
  const byId = new Map(products.filter(product => product.shopId).map(product => [String(product._id), product]));
  return res.json({items: ids.map(id => byId.get(String(id))).filter(Boolean), total, page, perPage});
};
