const path = require('path');
const standalone = require.main === module;
if (standalone) require('dotenv').config({path: path.join(__dirname, '.env')});
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const fs = require('fs');

const app = express();

app.use(cors({
    origin(origin, callback) {
        if (!origin) return callback(null, true);
        try {
            const url = new URL(origin);
            const domain = process.env.STOREFRONT_DOMAIN || 'localfind.in';
            const local = (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname.endsWith('.localhost')) && ['5173', '5174', '4173'].includes(url.port);
            const hosted = url.protocol === 'https:' && (url.hostname === domain || url.hostname.endsWith(`.${domain}`));
            callback(null, local || hosted);
        } catch { callback(null, false); }
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
}));

// ⭐ Optimized Limit
app.use(express.json({ limit: '7mb', verify(req,res,buf) { if(req.originalUrl.split('?')[0]==='/api/commerce/webhook')req.rawWebhookBody=Buffer.from(buf); } }));
app.use(express.urlencoded({ limit: '7mb', extended: true }));

// Set JWT_SECRET in the environment to preserve sessions across server restarts.
const JWT_SECRET = require('./config/sessionSecret')();

// --- MONGODB CONNECTION ---
if (standalone) {
    mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/local-find-db')
        .then(() => console.log("MongoDB Connected Successfully"))
        .catch(err => console.log("MongoDB Connection Error: ", err));
}

// --- ROUTES ---
const heroRoutes = require('./routes/heroRoutes');
const categoryRoutes = require('./routes/categoryRoutes'); 

// --- SCHEMAS ---

// ⭐ UPDATED USER SCHEMA: Added Phone and Address
const userSchema = new mongoose.Schema({
    name: { type: String },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true, select: false },
    phone: { type: String, default: '' },      // Added for Profile
    address: { type: String, default: '' },    // Added for Profile
    role: { type: String, default: 'user' },
    blocked:{type:Boolean,default:false},blockReason:{type:String,default:''},
    resetOtp: { type: String, select: false },
    otpExpiry: { type: Date, select: false },
    otpSentAt: { type: Date, select: false },
    otpAttempts: { type: Number, select: false },
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }]
},{timestamps:true});
const User = mongoose.model('User', userSchema);

const shopSchema = new mongoose.Schema({
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    shopName: { type: String, required: true },
    ownerName: { type: String, required: true },
    category: { type: String, required: true },
    description: { type: String },
    subdomain: { type: String, required: true, unique: true, lowercase: true }, 
    theme: { type: String, default: 'Theme 1' },
    address: { type: String, required: true },
    city: { type: String, required: true },   
    state: { type: String, required: true },  
    pincode: { type: Number, required: true },
    location: {
        type: { type: String, enum: ['Point'], required: true },
        coordinates: { type: [Number], required: true } 
    },
    whatsapp: { type: Number, required: true },
    openTime: { type: String, required: true },
    closeTime: { type: String, required: true },
    deliveryPause: {start: Date, end: Date},
    deliveryAvailable: { type: Boolean, default: false },
    deliveryRules: {type:mongoose.Schema.Types.Mixed,default:null},
    deliveryRulesRevision: {type:Number,default:0},
    status:{type:String,enum:['Active','Pending','Suspended'],default:'Active'},moderationReason:{type:String,default:''},moderatedAt:Date,
    gstNumber: { type: String, default: '' },
    fssaiNumber: { type: String, default: '' },
    shopLogo: { type: String, default: '' },
    website: {
        type: mongoose.Schema.Types.Mixed,
        default: () => ({})
    }
},{timestamps:true});
shopSchema.index({ location: '2dsphere' }); 
const Shop = mongoose.model('Shop', shopSchema);

// ⭐ THEME SCHEMA
const themeSchema = new mongoose.Schema({
    name: { type: String, required: true },        
    category: { type: String, required: true },    
    thumbnail: { type: String, required: true },    
    componentName: { type: String, required: true },
    isActive: { type: Boolean, default: true }      
});
const Theme = mongoose.model('Theme', themeSchema);

// ⭐ PRODUCT SCHEMA
const productSchema = new mongoose.Schema({
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
    barcode: {type: String, default: ''},
    name: { type: String, required: true },
    price: { type: Number, required: true },
    category: { type: String, required: true },
    unit: { type: String, default: 'Piece' },   
    description: { type: String, default: '' },
    inStock: { type: Boolean, default: true },
    stockQuantity: { type: Number, default: null, min: 0 },
    imageUrl: { type: String, default: '' },
    photoOriginalUrl: { type: String, default: '', select: false },
  photoStyle: { type: String, enum: require('./photos/config').PHOTO_STYLES, default: 'original' },
    brand: { type: String, default: '' },
    catalogCategory: { type: String, default: '' },
    mrp: { type: Number, default: null },
    saleMode: { type: String, enum: ['purchase','enquiry'], default: 'purchase' },
    attributes: [{ _id: false, label: String, value: String }],
    gallery: [String],
    options: {type:[mongoose.Schema.Types.Mixed],default:[]},
    variants: {type:[mongoose.Schema.Types.Mixed],default:[]},
    customizations: {type:[mongoose.Schema.Types.Mixed],default:[]}
});
productSchema.index({barcode: 1}, {partialFilterExpression: {barcode: {$gt: ''}}});
productSchema.index({'variants.barcode': 1}, {partialFilterExpression: {'variants.barcode': {$gt: ''}}});
const Product = mongoose.model('Product', productSchema);
const access=require('./middleware/access').access({User,jwtSecret:JWT_SECRET});
const {activeShopFilter,shopAvailable}=require('./middleware/access');
const platform=require('./models/Platform');
app.use('/api/hero-texts',heroRoutes({User,Shop,...access}));
app.use('/api/categories',categoryRoutes({Shop,Product,...access}));
app.use('/api/admin',require('./routes/adminRoutes')({User,Shop,Product,getOrder:()=>Order,getInventory:()=>inventory,...access}));
app.use('/api/support',require('./routes/supportRoutes')({Shop,getOrder:()=>Order,...access}));
app.use('/api/photo-studio',require('./routes/photoRoutes')({Shop,Product,...access}));
app.get('/api/platform',async(req,res,next)=>{try{const value=await platform.settings();res.json(require('./admin/homeContent').publicHome({...platform.defaults,...value.published},req.query.city));}catch(e){next(e);}});
app.use(['/api/user/profile/:id','/api/wishlist/:userId'],access.auth,(req,res,next)=>{
    if(req.params.userId==='toggle'&&req.method==='POST')return next();
    if(String(req.params.id||req.params.userId)!==String(req.account._id))return res.status(403).json({message:'You can only access your own account.'});next();
});
app.get('/api/wishlist',access.auth,async(req,res)=>res.json({wishlist:(await User.findById(req.account._id).select('wishlist')).wishlist}));
app.use('/api/wishlist/toggle',access.auth,(req,res,next)=>{req.body.userId=String(req.account._id);next();});
const inventory = require('./website/inventory')({ Product, getOrder: () => Order });
app.use('/api/shopping', require('./routes/shoppingRoutes')({Shop, Product, User, inventory, secret: JWT_SECRET, auth: access.auth}));
let commerce,orderAlerts;
app.post('/api/commerce/webhook',async(req,res)=>{try{await commerce.webhook(req.rawWebhookBody||Buffer.alloc(0),req.get('x-razorpay-signature'));res.json({received:true});}catch(e){res.status(e.status||503).json({message:e.status?e.message:'Webhook will be retried.'});}});
app.use('/api/commerce',require('./routes/commerceRoutes')({Shop,User,getOrder:()=>Order,getCommerce:()=>commerce,getAlerts:()=>orderAlerts,auth:access.auth}));
app.use('/api', require('./routes/inventoryRoutes')({Product,Shop,User,getOrder:()=>Order,jwtSecret:JWT_SECRET,inventory,getCommerce:()=>commerce}));

const { publicShop } = require('./website/themeConfig');
app.use('/api/website', require('./routes/websiteRoutes')({ User, Shop, Product, jwtSecret: JWT_SECRET, withStock:inventory.withStock }));

// --- AUTH APIs ---
app.post('/register', async (req, res) => {  
    try {
        const { name, email, password } = req.body;
        const existingUser = await User.findOne({ email });
        if (existingUser) return res.status(400).json({ message: "User already exists" });
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        const newUser = new User({ name, email, password: hashedPassword });
        await newUser.save();
        const token = jwt.sign({ id: newUser._id, role: newUser.role }, JWT_SECRET, { expiresIn: '1d' });
        const userData = { id: newUser._id, name: newUser.name, email: newUser.email, role: newUser.role };
        res.status(201).json({ message: "Registration successful!", token, user: userData });
    } catch (error) { res.status(500).json({ message: "Server error" }); }
});

app.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email }).select('+password');
        if (!user) return res.status(400).json({ message: "Invalid credentials" });
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ message: "Invalid credentials" });
        if(user.blocked)return res.status(403).json({message:'Your account is blocked. Contact Local Find support.'});
        const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
        // Return phone and address as well
        const userData = { id: user._id, name: user.name, email: user.email, role: user.role, phone: user.phone, address: user.address };
        res.status(200).json({ message: "Login successful", token, user: userData });
    } catch (error) { res.status(500).json({ message: "Server error" }); }
});

app.post('/google-login', async (req, res) => {
    try {
        if (!req.body.credential) return res.status(401).json({ message: 'A verified Google credential is required.' });
        let googleIdentity;
        try {
            const result = await axios.get('https://oauth2.googleapis.com/tokeninfo', { params: { id_token: req.body.credential }, timeout: 10000 });
            googleIdentity = result.data;
        } catch {
            return res.status(401).json({ message: 'Google identity could not be verified.' });
        }
        const audience = process.env.GOOGLE_CLIENT_ID || '';
        if (googleIdentity.aud !== audience || !['accounts.google.com', 'https://accounts.google.com'].includes(googleIdentity.iss) || String(googleIdentity.email_verified) !== 'true' || Number(googleIdentity.exp) <= Date.now() / 1000) return res.status(401).json({ message: 'Invalid Google identity.' });
        const { name, email } = googleIdentity;
        let user = await User.findOne({ email });
        if (!user) {
            const randomPassword = Math.random().toString(36).slice(-10);
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(randomPassword, salt);
            user = new User({ name, email, password: hashedPassword });
            await user.save();
        }
        const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
        const userData = { id: user._id, name: user.name, email: user.email, role: user.role, phone: user.phone, address: user.address };
        if(user.blocked)return res.status(403).json({message:'Your account is blocked. Contact Local Find support.'});
        res.status(200).json({ message: "Google Login successful", token, user: userData });
    } catch (error) { res.status(500).json({ message: "Server error" }); }
});

// ⭐ NEW: Save User Profile Permanently
app.put('/api/user/profile/:id', async (req, res) => {
    try {
        const { name, phone, address } = req.body;
        const updatedUser = await User.findByIdAndUpdate(
            req.params.id, 
            { name, phone, address }, 
            { new: true }
        );
        if (!updatedUser) return res.status(404).json({message: "Account not found."});
        const { _id, name: profileName, email, phone: profilePhone, address: profileAddress, role } = updatedUser;
        res.json({ _id, id: _id, name: profileName, email, phone: profilePhone, address: profileAddress, role });
    } catch (error) {
        res.status(500).json({ message: "Failed to update profile" });
    }
});

require('./routes/passwordReset')(app, {User, secret: JWT_SECRET});

app.post('/create-shop',access.auth, async (req, res) => {
    try {
        const { 
            shopName, ownerName, category, description, subdomain, theme, 
            address, city, state, pincode, whatsapp, openTime, closeTime, deliveryAvailable, 
            gstNumber, fssaiNumber, latitude, longitude 
        } = req.body;
        const ownerId=req.account._id;
        const categoryRecord=await require('./models/Category').findOne({name:category,isActive:true});
        if(!categoryRecord)return res.status(400).json({message:'Select an active shop category.'});
        const preferences=await platform.settings();
        
        if(typeof shopName!=='string'||!shopName.trim()||shopName.length>120||typeof subdomain!=='string'||! /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/.test(subdomain.toLowerCase())||['www','admin','api','app'].includes(subdomain.toLowerCase()))return res.status(400).json({message:'Enter a valid shop name and website address.'});
        if(!require('./maps/geometry').point(latitude,longitude))return res.status(400).json({message:'Select a valid shop location.'});
        if(await Shop.exists({ownerId}))return res.status(409).json({message:'Your account already has a shop. Open your dashboard to manage it.'});
        const existingShop = await Shop.findOne({ subdomain: subdomain.toLowerCase() });
        if (existingShop) {
            return res.status(400).json({ message: "Yeh store name (subdomain) pehle se kisi ne le liya hai. Kripya naya naam chunein." });
        }
        
        const newShop = new Shop({
            ownerId, shopName, ownerName, category, description, subdomain: subdomain.toLowerCase(),
            theme: theme || 'Theme 1',status:preferences.requireShopApproval?'Pending':'Active', address, city, state, pincode, whatsapp, openTime, closeTime, deliveryAvailable, gstNumber, fssaiNumber,
            location: {
                type: "Point",
                coordinates: [longitude, latitude] 
            }
        });
        await newShop.save();
        const owner = await User.findById(ownerId);
        const updatedUser = await User.findByIdAndUpdate(ownerId, { role: owner?.role === 'admin' ? 'admin' : 'shopkeeper' }, { new: true });
        const userData = { id: updatedUser._id, name: updatedUser.name, email: updatedUser.email, role: updatedUser.role };

        const token=jwt.sign({id:updatedUser._id,role:updatedUser.role},JWT_SECRET,{expiresIn:'1d'});
        res.status(201).json({ message: newShop.status==='Pending'?'Your shop is created and awaiting admin approval. Prepare your products and website in the dashboard.':'Your digital shop is ready.', shop: newShop, user: userData,token });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error. Kripya form details check karein." });
    }
});

app.get('/api/shop/:ownerId',access.auth, async (req, res) => {
    try {
        if(String(req.params.ownerId)!==String(req.account._id)&&req.account.role!=='admin')return res.status(403).json({message:'You can only access your own shop dashboard.'});
        const shop = await Shop.findOne({ ownerId: req.params.ownerId }).select('-website');
        if (!shop) return res.status(404).json({ message: "Shop not found" });
        res.json(shop);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Server error" });
    }
});

app.put('/api/shop/update-delivery/:id', async (req, res) => {
    try {
        const { deliveryAvailable } = req.body;
        const updatedShop = await Shop.findByIdAndUpdate(
            req.params.id,
            { deliveryAvailable },
            { new: true }
        );
        if (!updatedShop) {
            return res.status(404).json({ message: "Shop not found" });
        }
        res.json(updatedShop);
    } catch (error) {
        console.error("Update delivery error:", error);
        res.status(500).json({ message: "Server error" });
    }
});

app.get('/api/themes/:category', async (req, res) => {
    try {
        const { category } = req.params;
        const themes = await Theme.find({
            $or: [{ category: category }, { category: 'All' }],
            isActive: true
        });
        res.json(themes);
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch themes" });
    }
});

// ==========================================
// ⭐ WISHLIST APIs
// ==========================================
app.post('/api/wishlist/toggle', async (req, res) => {
    try {
        const { userId, productId } = req.body;
        
        if (!userId || !productId) return res.status(400).json({ message: "Missing data" });

        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ message: "User not found" });

        const index = user.wishlist.indexOf(productId);
        if (index === -1) {
            user.wishlist.push(productId);
        } else {
            user.wishlist.splice(index, 1);
        }
        
        await user.save();
        res.status(200).json({ message: "Wishlist updated successfully", wishlist: user.wishlist });
    } catch (error) {
        console.error("Wishlist toggle error:", error);
        res.status(500).json({ message: "Server error" });
    }
});

app.get('/api/wishlist/:userId', async (req, res) => {
    try {
        const user = await User.findById(req.params.userId).populate({
            path: 'wishlist',
            populate: { path: 'shopId', select: 'shopName subdomain city' }
        });
        
        if (!user) return res.status(404).json({ message: "User not found" });
        
        res.status(200).json(user.wishlist);
    } catch (error) {
        console.error("Fetch wishlist error:", error);
        res.status(500).json({ message: "Server error" });
    }
});

// ==========================================
// ⭐ PRODUCT MANAGEMENT APIs
// ==========================================

// ==========================================
// ⭐ PUBLIC STOREFRONT APIs
// ==========================================

app.get('/api/shops', async (req, res) => {
    try {
        const shops = await Shop.find(await activeShopFilter(User)).select('-website.draft -moderationReason').lean();
        res.status(200).json(shops.map(({website,...shop})=>({...shop,deliveryAvailable:require('./commerce/deliveryWindow').acceptsDelivery(shop),storefrontBrand:{name:website?.published?.content?.brandName||shop.shopName,cover:website?.published?.content?.banner||'',logo:website?.published?.content?.logo||''}})));
    } catch (error) {
        console.error("Error fetching all shops:", error);
        res.status(500).json({ message: "Failed to fetch shops" });
    }
});

app.get('/api/public/shop/:subdomain', async (req, res) => {
    try {
        const searchName = req.params.subdomain;
        const shop = await Shop.findOne({ 
            $or: [
                { subdomain: searchName },
                { shopName: { $regex: new RegExp('^' + searchName + '$', 'i') } }
            ]
        });

        if (!shop) {
            return res.status(404).json({ message: "Dukaan nahi mili" });
        }
        if(!await shopAvailable(shop,User))return res.status(403).json({message:'This store is temporarily unavailable.'});

        const products = await Product.find({ shopId: shop._id });
        res.json({ shop: publicShop(shop.toObject()), products: await inventory.withStock(products) });
    } catch (error) {
        console.error("Public Shop Error:", error);
        res.status(500).json({ message: "Server error" });
    }
});

// ==========================================
// ⭐ SECURE OLA MAPS PROXY APIs
// ==========================================
const OLA_MAPS_API_KEY = process.env.OLA_MAPS_API_KEY || '';

const olaHeaders = {
    'X-Request-Id': 'localfind-' + Date.now(),
    'Origin': 'http://localhost:5173', 
    'Referer': 'http://localhost:5173/'
};

app.use('/api/map', require('./routes/mapRoutes')({apiKey:OLA_MAPS_API_KEY,Shop,auth:access.auth}));
orderAlerts=require('./commerce/alerts')({Shop,User});
commerce=require('./commerce/service')({Shop,Product,User,getOrder:()=>Order,inventory,road:require('./commerce/road')(OLA_MAPS_API_KEY),gateway:require('./commerce/razorpay')(),notify:orderAlerts.notify});
app.get('/api/map/autocomplete', async (req, res) => {
    try {
        const query = req.query.input;
        const response = await axios.get(`https://api.olamaps.io/places/v1/autocomplete`, {
            params: { input: query, api_key: OLA_MAPS_API_KEY },
            headers: olaHeaders
        });
        res.json(response.data);
    } catch (error) {
        console.error('Ola Maps Autocomplete Error:', error.response?.status, error.message);
        res.status(500).json({ message: 'Error fetching suggestions from Ola Maps' });
    }
});

app.get('/api/map/details', async (req, res) => {
    try {
        const placeId = req.query.place_id;
        const response = await axios.get(`https://api.olamaps.io/places/v1/details`, {
            params: { place_id: placeId, api_key: OLA_MAPS_API_KEY },
            headers: olaHeaders
        });
        res.json(response.data);
    } catch (error) {
        console.error('Ola Maps Details Error:', error.response?.status, error.message);
        res.status(500).json({ message: 'Error fetching place details from Ola Maps' });
    }
});

app.get('/api/map/reverse-geocode', async (req, res) => {
    try {
        const { lat, lng } = req.query;
        const response = await axios.get('https://api.olamaps.io/places/v1/reverse-geocode', {
            params: { latlng: `${lat},${lng}`, api_key: OLA_MAPS_API_KEY },
            headers: olaHeaders
        });
        res.json(response.data);
    } catch (error) {
        console.error("Ola Reverse Error:", error.response?.status, error.message);
        res.status(500).json({ message: "API Failed" });
    }
});

// ==========================================
// ⭐ SECURE ORDER SCHEMA & APIs
// ==========================================

// ⭐ UPDATED ORDER SCHEMA: Added customerId
const orderSchema = new mongoose.Schema({
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // Added for user tracking
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    customerPhone: { type: String, required: true, match: /^[0-9]{10}$/ }, 
    customerAddress: { type: String, required: true, trim: true, maxlength: 500 },
    items: [
        { productId: { type: String, required: true },
            name: { type: String, required: true },
            price: { type: Number, required: true, min: 0 }, 
            qty: { type: Number, required: true, min: 1 },
            variantId: {type:String,default:''},
            selections: [{_id:false,name:String,value:String}],
            customizations: [{_id:false,name:String,value:String}],
            unit:String,sku:String,imageUrl:String
        }
    ],
    totalAmount: { type: Number, required: true, min: 0 },
    checkout: mongoose.Schema.Types.Mixed,
    stockTracked: { type: Boolean, default: false },
    stockRevision: { type: Number, default: 0 },
    stockFingerprint: String,
    statusHistory: [{status:String,at:Date,actor:String}],
    status: { 
        type: String, 
        default: 'Pending', 
        enum: ['Pending', 'Accepted', 'Out for Delivery', 'Delivered', 'Cancelled'] 
    },
    createdAt: { type: Date, default: Date.now }
});
orderSchema.index({customerId:1,createdAt:-1});
orderSchema.index({shopId:1,createdAt:-1});
orderSchema.index({createdAt:-1});
const Order = mongoose.model('Order', orderSchema);
app.use('/api/business', require('./routes/businessRoutes')({Shop, Product, Order, inventory, auth: access.auth}));
if (standalone) {
    let reconcilingInventory = false;
    const inventoryRecovery = setInterval(async () => {
        if (reconcilingInventory) return;
        reconcilingInventory = true;
        try { await inventory.reconcile(); } catch (error) { console.error('Inventory recovery:', error.message); }
        finally { reconcilingInventory = false; }
    }, 30000);
    inventoryRecovery.unref();
    const commerceRecovery = setInterval(() => commerce.sweep().catch(() => console.error('Order recovery will retry.')), 30000);
    commerceRecovery.unref();
}

// Stock-aware product and order routes are mounted from routes/inventoryRoutes.js.

// Authenticated customer history and cancellation live in inventoryRoutes.

// One public origin keeps the storefront, dashboard, API, and PWA working on
// shared links without pointing a visitor's browser at their own localhost.
if (process.env.NODE_ENV === 'production') {
    const frontendDist = path.resolve(__dirname, '../frontend/dist');
    const entry = path.join(frontendDist, 'index.html');
    if (!fs.existsSync(entry)) throw new Error('Frontend build is missing. Run npm run build in frontend first.');
    app.use(express.static(frontendDist));
    app.get(/.*/, (req, res, next) => {
        if (req.path.startsWith('/api/') || !req.accepts('html') || path.extname(req.path)) return next();
        res.sendFile(entry);
    });
}
app.use('/api', (req, res) => res.status(404).json({message: 'This API endpoint was not found.'}));
app.use(require('./admin/validation').errors);
if (standalone) {
    const port = Number(process.env.PORT) || 5002;
    app.listen(port, () => console.log('Local Find server listening on port ' + port));
}
module.exports = app;
