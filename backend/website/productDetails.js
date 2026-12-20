// Structured facts supplied by the merchant; no inferred specifications or warranties.
function normalizeProductDetails(input) {
  const fail = message => { const e = new Error(message); e.status = 400; throw e; };
  const str = (value, max) => {
    if (value == null) return '';
    if (typeof value !== 'string' || value.length > max) fail(`Product text must be at most ${max} characters.`);
    return value.trim();
  };
  const result = {};
  for (const [key,max] of [['brand',100],['catalogCategory',100],['unit',80]]) if (input[key] !== undefined) result[key] = str(input[key],max);
  if (input.mrp !== undefined) { result.mrp = input.mrp === '' || input.mrp === null ? null : Number(input.mrp); if (result.mrp !== null && (!Number.isFinite(result.mrp) || result.mrp < 0)) fail('Enter a valid MRP.'); }
  if (input.saleMode !== undefined) { if (!['purchase','enquiry'].includes(input.saleMode)) fail('Invalid selling method.'); result.saleMode = input.saleMode; }
  if (input.attributes !== undefined) {
    if (!Array.isArray(input.attributes) || input.attributes.length > 16) fail('Use at most 16 product specifications.');
    result.attributes = input.attributes.map(a => {
      if (!a || typeof a !== 'object' || Array.isArray(a)) fail('Each specification needs a label and value.');
      return {label:str(a.label,80),value:str(a.value,500)};
    }).filter(a => a.label && a.value);
    if (new Set(result.attributes.map(a => a.label.toLowerCase())).size !== result.attributes.length) fail('Each specification must have a different label.');
  }
  if (input.gallery !== undefined) {
    if (!Array.isArray(input.gallery) || input.gallery.length > 6) fail('Use at most six gallery images.');
    result.gallery = input.gallery.map(url => { const value = str(url,1500000); if (!/^https?:\/\/[^\s]+$/i.test(value) && !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(value)) fail('Use an HTTP(S), PNG, JPEG or WebP gallery image.'); return value; });
  }
  return result;
}
module.exports = { normalizeProductDetails };
