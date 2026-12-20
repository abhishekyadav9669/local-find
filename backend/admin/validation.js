const mongoose=require('mongoose');
const {fail}=require('../middleware/access');
function text(value,max=500,required=false){if(typeof value!=='string'||value.length>max||(required&&!value.trim()))fail(400,`Enter valid text${required?' (required)':''}, up to ${max} characters.`);return value.trim();}
function id(value){if(!mongoose.isValidObjectId(value))fail(400,'Invalid record reference.');return value;}
function list(value,max=30){if(!Array.isArray(value)||value.length>max)fail(400,'Check the list of values.');return [...new Set(value.map(v=>text(v,100,true)))];}
const escaped=value=>String(value||'').slice(0,120).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function paging(query){const page=Math.max(1,Math.min(10000,parseInt(query.page)||1));return {page,limit:20,skip:(page-1)*20};}
function errors(e,req,res,next){if(res.headersSent)return next(e);const status=e.status||(e.code===11000?409:['ValidationError','CastError'].includes(e.name)?400:500);res.status(status).json({message:e.status?e.message:e.code===11000?'This name is already in use.':status===400?'Please check the submitted details.':'The request could not be completed. Please retry.'});}
module.exports={text,id,list,escaped,paging,errors};
