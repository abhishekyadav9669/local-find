const {fail}=require('../middleware/access');
const cleanupPresets=require('../../shared/photoCleanupPresets.json');
const cleanupControls=require('../../shared/photoCleanupControls.json');
const STYLES=cleanupPresets.map(preset=>preset.id);
const PHOTO_STYLES=['original',...STYLES,'ai'];
const originalStyles=['white','studio','custom'];
const DEFAULTS={enabled:true,aiEnabled:true,dailyLimit:30,styles:STYLES,cleanupVersion:1};
function config(value={}){
  const styles=Array.isArray(value.styles)?value.styles:STYLES;
  const allOriginalStyles=!value.cleanupVersion&&styles.length===originalStyles.length&&originalStyles.every(style=>styles.includes(style));
  return {...DEFAULTS,...value,styles:allOriginalStyles?STYLES:styles};
}
function validate(value){
  if(!value||typeof value.enabled!=='boolean'||!Number.isInteger(value.dailyLimit)||value.dailyLimit<1||value.dailyLimit>500||!Array.isArray(value.styles)||!value.styles.length||value.styles.some(s=>!STYLES.includes(s)))fail(400,'Choose at least one photo style and a daily limit from 1 to 500.');
  if(value.aiEnabled!==undefined&&typeof value.aiEnabled!=='boolean')fail(400,'Choose whether AI photo editing is enabled.');
  return {enabled:value.enabled,aiEnabled:value.aiEnabled??true,dailyLimit:value.dailyLimit,styles:[...new Set(value.styles)],cleanupVersion:1};
}
function cleanupOptions({style,color='#edf1f2',framing='balanced',shadow='auto',edge='soft'},allowedStyles){
  if(!allowedStyles.includes(style))fail(400,'Choose an available photo style.');
  if(typeof color!=='string'||!/^#[a-f0-9]{6}$/i.test(color))fail(400,'Choose a valid background colour.');
  if(!cleanupControls.framing.some(option=>option.id===framing))fail(400,'Choose an available product framing.');
  if(!cleanupControls.shadows.some(option=>option.id===shadow))fail(400,'Choose an available shadow.');
  if(!cleanupControls.edges.some(option=>option.id===edge))fail(400,'Choose an available edge finish.');
  return {style,color,framing,shadow:style==='transparent'?'none':shadow,edge};
}
function imageBuffer(value){
  if(typeof value!=='string'||value.length>1500000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))fail(400,'Upload a JPEG, PNG or WebP photo up to 1 MB.');
  const buffer=Buffer.from(value.split(',')[1],'base64');
  if(buffer.length>1048576||buffer.length<32)fail(400,'Upload a valid photo up to 1 MB.');
  return buffer;
}
module.exports={DEFAULTS,PHOTO_STYLES,config,validate,cleanupOptions,imageBuffer};
