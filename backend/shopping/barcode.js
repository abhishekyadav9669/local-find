const {fail} = require('../middleware/access');

function normalizeBarcode(value, optional = false) {
  if (optional && (value === undefined || value === '')) return '';
  if (typeof value !== 'string') fail(400, 'Enter the barcode as printed on the pack.');
  const digits = value.trim();
  if (optional && !digits) return '';
  if (!/^(?:\d{8}|\d{12,14})$/.test(digits)) {
    fail(400, 'Enter an 8, 12, 13 or 14 digit product barcode.');
  }
  const barcode = digits.padStart(14, '0');
  const total = [...barcode].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 3 : 1), 0);
  if (total % 10 !== 0 || /^0+$/.test(barcode)) {
    fail(400, 'Check all the barcode digits and try again.');
  }
  return barcode;
}

module.exports = {normalizeBarcode};
