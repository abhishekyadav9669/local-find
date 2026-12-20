const mongoose = require('mongoose');

// Definitions are data, never executable JSX/HTML from the admin browser.
const schema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    categories: { type: [String], required: true },
    design: { type: mongoose.Schema.Types.Mixed, required: true },
    isActive: { type: Boolean, default: true }
    ,version:{type:Number,default:1},draft:mongoose.Schema.Types.Mixed,defaultContent:{type:mongoose.Schema.Types.Mixed,default:{}}
}, { timestamps: true });
module.exports = mongoose.model('WebsiteTheme', schema);
