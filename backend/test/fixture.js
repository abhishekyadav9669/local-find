const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const testSecret = 'isolated-test-session-secret-only';

async function seedFixture() {
    const dbName = `local-find-theme-test-${randomUUID()}`;
    const uri = `mongodb://127.0.0.1:27017/${dbName}`;
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    const db = mongoose.connection;
    const ownerId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const shopId = new mongoose.Types.ObjectId();
    const secondShopId = new mongoose.Types.ObjectId();
    const productId = new mongoose.Types.ObjectId();
    const outId = new mongoose.Types.ObjectId();
    const password = 'LocalPreview-2026!';
    const passwordHash = await bcrypt.hash(password, 4);
    await db.collection('users').insertMany([
        { _id: ownerId, name: 'Preview Shopkeeper', email: 'owner@example.test', role: 'shopkeeper', password: passwordHash },
        { _id: otherId, name: 'Other Owner', email: 'other@example.test', role: 'shopkeeper', password: passwordHash },
        { _id: adminId, name: 'Preview Admin', email: 'admin@example.test', role: 'admin', password: passwordHash }
    ]);
    const shop = { _id: shopId, ownerId, shopName: 'The Neighbourhood Pantry', ownerName: 'Preview Shopkeeper', category: 'Grocery', subdomain: 'preview-pantry', description: 'Everyday essentials, thoughtfully chosen. Your familiar local store, now a little closer.', address: '12 Market Road', city: 'Ahmedabad', state: 'Gujarat', pincode: 380001, location: { type: 'Point', coordinates: [72.5714, 23.0225] }, whatsapp: 0, openTime: '09:00', closeTime: '21:00', deliveryAvailable: true };
    await db.collection('shops').insertMany([shop, { ...shop, _id: secondShopId, ownerId: otherId, subdomain: 'preview-second' }]);
    await db.collection('products').insertMany([
        { _id: productId, shopId, name: 'Everyday coffee blend', price: 249, category: 'Grocery', description: 'A rich, comforting coffee for slow mornings.', unit: '250 g', inStock: true, stockQuantity:20 },
        { _id: new mongoose.Types.ObjectId(), shopId, name: 'Whole grain pantry oats', price: 180, category: 'Grocery', unit: '500 g', inStock: true, stockQuantity:8 },
        { _id: outId, shopId, name: 'Wildflower honey', price: 349, category: 'Grocery', unit: '250 g', inStock: false, stockQuantity:3 }
    ]);
    await db.collection('categories').insertMany([{ name: 'Grocery', icon: '🛒', isActive: true }, { name: 'Electronics', icon: '💻', isActive: true }]);
    async function stop() {
        if (db.name !== dbName || !dbName.startsWith('local-find-theme-test-')) throw new Error('Refusing to remove an unexpected database.');
        await db.dropDatabase();
        await mongoose.disconnect();
    }
    const token = id => ({token:require('jsonwebtoken').sign({id},testSecret)});
    return {uri,dbName,password,stop,owner:token(ownerId),other:token(otherId),admin:token(adminId),
        shopId:String(shopId),secondShopId:String(secondShopId),productId:String(productId),outId:String(outId)};
}

async function startFixture(port = 5012) {
    const data = await seedFixture();
    const {uri,password} = data;
    const child = spawn(process.execPath, [path.join(__dirname, '../server.js')], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGODB_URI: uri, PORT: String(port), JWT_SECRET: testSecret, NODE_ENV:'test', ALLOW_LEGACY_TEST_CHECKOUT:'true' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk.toString(); });
    child.stderr.on('data', chunk => { output += chunk.toString(); });
    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
        if (child.exitCode !== null) break;
        try { const response = await fetch(`${base}/api/website/themes`); if (response.ok) { ready = true; break; } } catch {}
        await new Promise(resolve => setTimeout(resolve, 200));
    }
    async function stop() {
        if (child.exitCode === null) {
            child.kill();
            await new Promise(resolve => { child.once('exit', resolve); setTimeout(resolve, 3000); });
        }
        await data.stop();
    }
    if (!ready) { await stop(); throw new Error(`Test server could not start: ${output.slice(-1000)}`); }
    async function request(route, options = {}) {
        const response = await fetch(`${base}${route}`, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers }, body: options.body === undefined ? undefined : JSON.stringify(options.body) });
        return { status: response.status, data: await response.json() };
    }
    const login = async email => (await request('/login', { method: 'POST', body: { email, password } })).data;
    const owner = await login('owner@example.test');
    const other = await login('other@example.test');
    const admin = await login('admin@example.test');
    return {...data,request,stop,owner,other,admin,base};
}
async function startShoppingFixture() {
    const data = await seedFixture();
    const express = require('express');
    const {ObjectId,Mixed} = mongoose.Schema.Types;
    const schema = fields => new mongoose.Schema(fields,{strict:false});
    const User = mongoose.model('User', schema({role:String,blocked:Boolean}));
    const Shop = mongoose.model('Shop', schema({ownerId:ObjectId,location:Mixed,status:String,deliveryAvailable:Boolean}));
    Shop.schema.index({location:'2dsphere'});
    const Product = mongoose.model('Product', schema({
        shopId:{type:ObjectId,ref:'Shop'}, price:Number, stockQuantity:Number, inStock:Boolean, barcode:String,
        variants:{type:[Mixed],default:[]}, options:{type:[Mixed],default:[]}, customizations:{type:[Mixed],default:[]},
    }));
    const Order = mongoose.model('Order', schema({shopId:ObjectId,customerId:ObjectId,createdAt:Date,status:String,totalAmount:Number}));
    const app = express();
    const {access} = require('../middleware/access');
    const inventory = require('../website/inventory')({Product,getOrder:()=>Order});
    const permissions = access({User,jwtSecret:testSecret});
    app.use(express.json());
    app.use('/api/shopping',require('../routes/shoppingRoutes')({
        User,Shop,Product,inventory,secret:testSecret,...permissions,
    }));
    app.use('/api/business',require('../routes/businessRoutes')({Shop,Product,Order,inventory,...permissions}));
    app.use('/api',require('../routes/inventoryRoutes')({User,Shop,Product,inventory,jwtSecret:testSecret,getOrder:()=>Order}));
    app.use(require('../admin/validation').errors);
    const server = app.listen(0,'127.0.0.1');
    await new Promise((resolve,reject) => {server.once('listening',resolve);server.once('error',reject);});
    const base = 'http://127.0.0.1:' + server.address().port;
    async function request(route, {body,...options} = {}) {
        const response = await fetch(base+route, {...options,
            headers:{'Content-Type':'application/json',...options.headers},
            body:body === undefined ? undefined : JSON.stringify(body),
        });
        return {status:response.status,data:await response.json()};
    }
    async function stop() {
        server.closeAllConnections();
        await new Promise((resolve,reject) => server.close(error => error ? reject(error) : resolve()));
        await data.stop();
    }
    return {...data,base,request,stop};
}

module.exports = {startFixture,seedFixture,testSecret,startShoppingFixture};

if (require.main === module) {
    startFixture(Number(process.argv[2]) || 5002).then(fixture => {
        console.log(`Isolated preview ready at ${fixture.base}. Store: /shop/preview-pantry. Database: ${fixture.dbName}`);
        console.log('Test accounts: owner@example.test or admin@example.test; password: LocalPreview-2026!');
        let closing = false;
        const close = async () => { if (closing) return; closing = true; await fixture.stop(); process.exit(0); };
        process.on('SIGINT', close); process.on('SIGTERM', close);
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', input => { if (input.trim() === 'stop') close(); });
    }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
