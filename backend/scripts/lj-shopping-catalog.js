const CAMPUS = {lat: 22.982675, lng: 72.484471};
const FIXTURE = 'lj-shopping-v1';
const ASSET_PREFIX = '/demo-products/lj-shopping/';

// The keys follow the row order of the three studio contact sheets.
const SHEETS = {
  pantry: {columns: 4, rows: 4, keys: [
    'rajma', 'rice', 'onion', 'tomato', 'ginger', 'garlic', 'cumin', 'oil',
    'garam', 'salt', 'sugar', 'chana', 'poha', 'atta', 'toor', 'turmeric',
  ]},
  fresh: {columns: 4, rows: 4, keys: [
    'chole', 'potato', 'peas', 'lemon', 'coriander', 'cauliflower', 'capsicum', 'peanuts',
    'milk', 'oats', 'curd', 'bread', 'butter', 'banana', 'tea', 'bhaji',
  ]},
  specials: {columns: 3, rows: 2, keys: ['chilli', 'pav', 'paneer', 'cream', 'moong', 'ghee']},
};

const ITEMS = {
  rajma: ['Red Kidney Beans (Rajma)', '500 g', 84, 'Pulses & grains'],
  rice: ['Basmati Rice (Chawal)', '1 kg', 128, 'Pulses & grains'],
  onion: ['Fresh Red Onions (Pyaz)', '500 g', 27, 'Fresh produce'],
  tomato: ['Fresh Red Tomatoes (Tamatar)', '500 g', 28, 'Fresh produce'],
  ginger: ['Fresh Ginger (Adrak)', '100 g', 21, 'Fresh produce'],
  garlic: ['Fresh Garlic (Lahsun)', '100 g', 31, 'Fresh produce'],
  cumin: ['Whole Cumin Seeds (Jeera)', '100 g', 54, 'Spices & seasonings'],
  oil: ['Sunflower Cooking Oil', '1 litre', 144, 'Cooking essentials'],
  garam: ['Garam Masala', '50 g', 56, 'Spices & seasonings'],
  salt: ['Iodised Table Salt (Namak)', '1 kg', 24, 'Spices & seasonings'],
  sugar: ['White Granulated Sugar (Chini)', '1 kg', 49, 'Cooking essentials'],
  chana: ['Dry Kabuli Chana (Chickpeas)', '500 g', 73, 'Pulses & grains'],
  poha: ['Thick Poha (Flattened Rice)', '500 g', 42, 'Pulses & grains'],
  atta: ['Whole Wheat Atta (Wheat Flour)', '1 kg', 55, 'Cooking essentials'],
  toor: ['Toor Dal (Split Pigeon Peas)', '500 g', 79, 'Pulses & grains'],
  turmeric: ['Turmeric Powder (Haldi)', '100 g', 41, 'Spices & seasonings'],
  chole: ['Chole Masala', '50 g', 49, 'Spices & seasonings'],
  potato: ['Fresh Potatoes (Aloo)', '1 kg', 43, 'Fresh produce'],
  peas: ['Fresh Green Peas (Matar)', '250 g', 36, 'Fresh produce'],
  lemon: ['Fresh Lemons (Nimbu)', '3 pieces', 24, 'Fresh produce'],
  coriander: ['Fresh Coriander Leaves (Dhania)', '50 g', 16, 'Fresh produce'],
  cauliflower: ['Fresh Cauliflower (Gobi)', '1 piece', 39, 'Fresh produce'],
  capsicum: ['Green Capsicum (Bell Pepper)', '250 g', 33, 'Fresh produce'],
  peanuts: ['Raw Peanuts (Moongfali)', '200 g', 49, 'Pulses & grains'],
  milk: ['Full Cream Milk (Doodh)', '500 ml', 34, 'Dairy & bakery'],
  oats: ['Rolled Oats', '500 g', 109, 'Breakfast'],
  curd: ['Plain Curd (Dahi)', '400 g', 42, 'Dairy & bakery'],
  bread: ['Sliced White Sandwich Bread', '400 g', 44, 'Dairy & bakery'],
  butter: ['Salted Butter (Makhan)', '100 g', 58, 'Dairy & bakery'],
  banana: ['Fresh Bananas (Kela)', '6 pieces', 38, 'Fresh produce'],
  tea: ['Loose Black Tea Leaves (Chai Patti)', '250 g', 96, 'Breakfast'],
  bhaji: ['Pav Bhaji Masala', '50 g', 52, 'Spices & seasonings'],
  chilli: ['Red Chilli Powder (Lal Mirch)', '100 g', 55, 'Spices & seasonings'],
  pav: ['Soft Pav Bread Rolls', '6 pieces', 33, 'Dairy & bakery'],
  paneer: ['Fresh Paneer', '200 g', 87, 'Dairy & bakery'],
  cream: ['Fresh Dairy Cream (Malai)', '200 ml', 72, 'Dairy & bakery'],
  moong: ['Yellow Moong Dal (Split Mung Beans)', '500 g', 81, 'Pulses & grains'],
  ghee: ['Cow Ghee (Clarified Butter)', '200 ml', 141, 'Cooking essentials'],
};

const SHOPS = [
  {name: 'LJ Rajma Pantry', km: 1.10, bearing: 22, delivery: 5,
    items: ['rajma', 'rice', 'onion', 'tomato', 'ginger', 'garlic', 'cumin', 'oil', 'garam', 'salt']},
  {name: 'Sarkhej Grain Market', km: 1.24, bearing: 64, delivery: 6,
    items: [['rajma', '1 kg', 152], ['rice', '500 g', 69], ['sugar', '500 g', 28], 'chana', 'poha', 'atta', 'toor', 'cumin', 'turmeric', 'chole']},
  {name: 'Makarba Fresh Basket', km: 1.41, bearing: 2, delivery: 0,
    items: [['onion', '1 kg', 46], ['tomato', '1 kg', 48], 'potato', 'peas', 'lemon', 'coriander', 'cauliflower', 'capsicum', 'ginger', 'garlic']},
  {name: 'Campus Breakfast Corner', km: 1.62, bearing: 45, delivery: 6,
    items: [['poha', '1 kg', 73], 'peanuts', ['sugar', '1 kg', 46], 'milk', ['oats', '500 g', 102, 2], 'curd', 'bread', 'butter', 'banana', 'tea']},
  {name: 'SG Road Spice Shelf', km: 1.86, bearing: 20, delivery: 6,
    items: [['rajma', '500 g', 76], 'chole', ['bhaji', '50 g', 45, 0], 'garam', 'cumin', 'turmeric', 'chilli', 'salt', 'oil', ['sugar', '1 kg', 52]]},
  {name: 'Bhaji and Breads Market', km: 2.28, bearing: 103, delivery: 7,
    items: ['pav', 'butter', 'tomato', 'potato', 'onion', 'peas', 'capsicum', 'cauliflower', 'coriander', 'bhaji']},
  {name: 'Fresh Dairy Junction', km: 2.95, bearing: 12, delivery: 7,
    items: ['paneer', 'milk', 'curd', 'butter', 'cream', 'tomato', 'onion', 'ginger', 'garlic', 'garam']},
  {name: 'Dal and Grain House', km: 3.75, bearing: 45, delivery: 8,
    items: ['moong', ['toor', '1 kg', 151], 'rice', 'ghee', 'turmeric', 'cumin', 'salt', 'tomato', 'peas', 'coriander']},
  {name: 'Chana and Atta Store', km: 5.10, bearing: 75, delivery: 10,
    items: [['chana', '1 kg', 135], ['atta', '5 kg', 236], 'onion', 'tomato', 'ginger', 'garlic', 'chilli', 'chole', 'oil', 'lemon']},
  {name: 'Everyday Grocery Basket', km: 8.40, bearing: 58, delivery: 12,
    items: ['rice', ['rajma', '1 kg', 139, 0], ['sugar', '1 kg', 44], 'tea', 'oats', ['milk', '1 litre', 65], 'poha', 'peanuts', 'banana', 'bread']},
];

function shopPin(km, bearing) {
  const toRadians = Math.PI / 180;
  const d = km / 6371;
  const direction = bearing * toRadians;
  const lat1 = CAMPUS.lat * toRadians;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(direction));
  const lng2 = CAMPUS.lng + Math.atan2(Math.sin(direction) * Math.sin(d) * Math.cos(lat1),
    Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)) / toRadians;
  return {type: 'Point', coordinates: [lng2, lat2 / toRadians]};
}

function makeCatalog() {
  return SHOPS.map((shop, index) => {
    const number = index + 1;
    const name = `${shop.name} (Demo)`;
    return {
      ...shop, number, name, email: `testabhi${number}@localfind.test`, subdomain: `lj-shopping-demo-${number}`,
      pin: shopPin(shop.km, shop.bearing),
      products: shop.items.map((entry, productIndex) => {
        const [key, unit, price, quantity] = Array.isArray(entry) ? entry : [entry];
        const [itemName, defaultUnit, defaultPrice, department] = ITEMS[key];
        const delta = number <= 2 ? 0 : ((number + productIndex) % 5 - 2) * (defaultPrice > 100 ? 3 : 1);
        return {
          key, name: itemName, unit: unit || defaultUnit, price: price ?? defaultPrice + delta,
          department, stockQuantity: quantity ?? 12 + (number * 7 + productIndex * 11) % 38,
          imageUrl: ASSET_PREFIX + key + '.webp',
        };
      }),
    };
  });
}

module.exports = {makeCatalog, CAMPUS, FIXTURE, SHEETS, ASSET_PREFIX};
