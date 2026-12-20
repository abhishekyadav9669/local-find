export const DEFAULT_DESIGN = {
  layout: 'market', primary: '#25634b', background: '#f7f8f2', text: '#172c23', font: 'sans', radius: 'rounded', columns: 3,
  sections: ['hero', 'products', 'about', 'contact'].map(type => ({ type, enabled: true })),
};
export const FONT_STACKS = { sans: "'LF Interface', Inter, 'Segoe UI', sans-serif", serif: "Georgia, 'Times New Roman', serif", mono: "'Courier New', monospace" };
export function buttonText(color) {
  const rgb = (color || '#25634b').slice(1).match(/.{2}/g).map(v => parseInt(v, 16));
  return (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 > 150 ? '#17212a' : '#ffffff';
}

function rgb(color) {
  return [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16));
}

function mixColor(base, tint, amount) {
  const tintChannels = rgb(tint);
  return '#' + rgb(base).map((channel, index) => (
    Math.round(channel + (tintChannels[index] - channel) * amount).toString(16).padStart(2, '0')
  )).join('');
}

function luminance(color) {
  const channels = rgb(color).map(value => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function storeHeaderColors({ primary, background, text }) {
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const readableText = color => contrast(color, 0) > contrast(color, 1) ? '#000000' : '#ffffff';
  const surface = mixColor(background, readableText(luminance(background)) === '#000000' ? '#ffffff' : '#000000', 0.48);
  const panel = mixColor(surface, primary, 0.085);
  const utility = mixColor(primary, '#000000', 0.29);
  const surfaceLight = luminance(surface);
  const panelLight = luminance(panel);
  const textLight = luminance(text);
  const brandLight = luminance(primary);
  const ink = contrast(surfaceLight, textLight) >= 4.5 ? text : readableText(surfaceLight);

  return {
    '--sf-header-surface': surface,
    '--sf-header-ink': ink,
    '--sf-header-accent': contrast(surfaceLight, brandLight) >= 3 ? primary : ink,
    '--sf-header-panel': panel,
    '--sf-header-panel-ink': contrast(panelLight, textLight) >= 4.5 ? text : readableText(panelLight),
    '--sf-header-utility': utility,
    '--sf-header-utility-ink': readableText(luminance(utility)),
    '--sf-header-action-ink': readableText(brandLight),
  };
}

export function blankWebsite(theme) {
  return { themeKey: theme.key,themeVersion:theme.version||1, design: structuredClone(theme.design), content: structuredClone(theme.defaultContent||{}) };
}
export function makePreviewShop(category = 'Grocery') {
  return { shopName: `${category} & Co.`, category, description: '', address: '12, Market Road', city: 'Ahmedabad', whatsapp: '', openTime: '09:00', closeTime: '21:00', deliveryAvailable: true };
}
export const DEMO_PRODUCTS = [
  { _id: 'preview-1', name: 'Your featured product', price: 249, unit: 'Piece', inStock: true },
  { _id: 'preview-2', name: 'A customer favourite', price: 499, unit: 'Piece', inStock: true },
  { _id: 'preview-3', name: 'Something new in store', price: 349, unit: 'Piece', inStock: false },
];
