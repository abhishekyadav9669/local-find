const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true, // Ek naam ki do category nahi honi chahiye
    trim: true
  },
  icon: {
    type: String,
    default: '📌' // Agar admin koi icon na de, toh ye default rahega
  },
  isActive: {
    type: Boolean,
    default: true // By default nayi category active rahegi
  },
  description:{type:String,default:'',maxlength:500},
  family:{type:String},
  productFields:{type:[String],default:[]},
  departments:{type:[String],default:[]},
  themeKeys:{type:[String],default:[]}
}, { timestamps: true });

module.exports = mongoose.model('Category', categorySchema);
