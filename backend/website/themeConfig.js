const SECTION_TYPES = ['hero', 'products', 'about', 'contact'];
const LAYOUTS = ['market', 'editorial', 'studio'];
const FONTS = ['sans', 'serif', 'mono'];
const profiles = require('../../shared/storefrontProfiles.json');
const baseDesign = {
    layout: 'market', primary: '#25634b', background: '#f7f8f2', text: '#172c23',
    font: 'sans', radius: 'rounded', columns: 3,
    sections: SECTION_TYPES.map(type => ({ type, enabled: true }))
};
const preset = (key, name, categories, description, design) => ({
    key, name, categories, description, isActive: true,
    design: { ...baseDesign, ...design }, builtIn: true
});
const LEGACY_THEMES = [
    preset('neighbourhood', 'Neighbourhood', ['All'], 'A welcoming store, with products at the heart of the experience.', {}),
    preset('atelier', 'Atelier', ['All'], 'An editorial storefront with expressive typography and generous space.', { layout: 'editorial', primary: '#8c442d', background: '#faf6f0', text: '#322820', font: 'serif', radius: 'square', columns: 2 }),
    preset('fresh-market', 'Fresh Market', ['Grocery', 'Groceries', 'Grocery Store', 'Kirana'], 'Fresh colours and a compact collection for everyday essentials.', { primary: '#367347', background: '#f6f9ed', columns: 4 }),
    preset('daily-pantry', 'Daily Pantry', ['Grocery', 'Groceries', 'Grocery Store', 'Kirana'], 'Warm, simple shelves for your neighbourhood pantry.', { layout: 'studio', primary: '#ae5e22', background: '#fff8ec' }),
    preset('circuit', 'Circuit', ['Electronics', 'Hardware', 'Computer', 'Mobile'], 'A precise, product-led showroom for technology and tools.', { layout: 'studio', primary: '#2457bf', background: '#f2f5fb', text: '#172541', font: 'mono', radius: 'square' }),
    preset('volt', 'Volt', ['Electronics', 'Hardware', 'Computer', 'Mobile'], 'A clean technology store with a bold product spotlight.', { layout: 'market', primary: '#6235b0', background: '#f6f3fc', text: '#282039' }),
    preset('linen', 'Linen', ['Clothing', 'Fashion', 'Apparel', 'Boutique'], 'A considered boutique for collections that deserve room to breathe.', { layout: 'editorial', primary: '#6b493f', background: '#f7f1ec', text: '#362924', font: 'serif', radius: 'square', columns: 2 }),
    preset('lookbook', 'Lookbook', ['Clothing', 'Fashion', 'Apparel', 'Boutique'], 'A contemporary studio for your latest collection.', { layout: 'studio', primary: '#9c305b', background: '#fff4f7', text: '#432432' }),
    preset('oven', 'The Oven', ['Bakery', 'Cake', 'Cakes', 'Food'], 'Warm colours and an editorial welcome for freshly baked favourites.', { layout: 'editorial', primary: '#a0472c', background: '#fff6e9', font: 'serif' }),
    preset('crumb', 'Crumb', ['Bakery', 'Cake', 'Cakes', 'Food'], 'A cheerful, easy-to-browse bakery counter.', { primary: '#7a4a28', background: '#fff9ef', columns: 4 }),
    preset('care', 'Care', ['Pharmacy', 'Medical', 'Medicine'], 'A calm and clear storefront for local care.', { primary: '#176d74', background: '#eff8f8', text: '#17383b' }),
    preset('wellness', 'Wellness', ['Pharmacy', 'Medical', 'Medicine'], 'An uncluttered product studio with reassuring colours.', { layout: 'studio', primary: '#365f87', background: '#f2f7fb', text: '#263b4e' })
];
const palettes = {
 grocery: ['#347342','#f8f8ee'], electronics: ['#153c65','#f4f6f8'], fashion: ['#322821','#fffdf9'],
 bakery: ['#694028','#fff9ef'], pharmacy: ['#087d81','#f4fbfa'], hardware: ['#d2541c','#f5f5f2'],
 beauty: ['#8d344b','#fff8f6'], furniture: ['#5a6150','#fbfaf6'], sports: ['#163eaa','#f5f7fc'],
 footwear: ['#b83c28','#faf9f6'], jewelry: ['#79603d','#fcf9f3'], books: ['#23443c','#f6f1e7'], toys: ['#b92d28','#fffcf2']
};
const BUILTIN_THEMES = [
 ...LEGACY_THEMES.filter(t => t.categories.includes('All')),
 ...Object.entries(profiles).flatMap(([family, p]) => p.themes.map((key, variant) => preset(key, p.variants[variant], p.aliases,
   `${p.label}: ${p.departments.slice(0,3).join(', ')}. ${variant ? 'Directory and guided browsing.' : 'Collection-led, with a category-specific homepage.'}`,
   { family, variant: variant ? 'directory' : 'signature', primary: palettes[family][0], background: palettes[family][1], text: '#252825',
     layout: ['fashion','bakery','beauty','furniture','jewelry','books'].includes(family) ? 'editorial' : 'market',
     font: ['fashion','bakery','furniture','jewelry','books'].includes(family) ? 'serif' : 'sans', radius: ['toys','grocery','pharmacy'].includes(family) ? 'rounded' : 'square', columns: family === 'grocery' ? 4 : 3 }
 )))
];
function bad(message) { const error = new Error(message); error.status = 400; throw error; }
function text(value, max = 200, fallback = '') {
    if (value === undefined || value === null) return fallback;
    if (typeof value !== 'string' || value.length > max) bad(`Text must be at most ${max} characters.`);
    return value.trim();
}
function choice(value, choices, fallback) {
    if (value === undefined) return fallback;
    if (!choices.includes(value)) bad('Unsupported design option.');
    return value;
}
function imageUrl(value = '') {
    const result = text(value, 1500000);
    if (!result) return '';
    if (/^\/themes\/(?:premium-v2\/)?[a-z0-9-]+\.(?:webp|jpg|png)$/i.test(result) || /^https?:\/\/[^\s]+$/i.test(result) || /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(result)) return result;
    bad('Use an HTTP(S) image URL or a PNG, JPEG or WebP image.');
}
function normalizeDesign(input = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Invalid theme design.');
    const result = { ...baseDesign };
    for (const key of ['primary', 'background', 'text']) {
        const color = input[key] ?? baseDesign[key];
        if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) bad('Colours must use a six-digit hex value.');
        result[key] = color;
    }
    result.layout = choice(input.layout, LAYOUTS, baseDesign.layout);
    result.font = choice(input.font, FONTS, baseDesign.font);
    result.radius = choice(input.radius, ['rounded', 'square'], baseDesign.radius);
    result.columns = choice(input.columns, [2, 3, 4], baseDesign.columns);
    result.family = choice(input.family, ['auto', ...Object.keys(profiles)], 'auto');
    result.variant = choice(input.variant, ['signature', 'directory'], 'signature');
    const sections = input.sections ?? baseDesign.sections;
    if (!Array.isArray(sections) || sections.length !== SECTION_TYPES.length || new Set(sections.map(s => s?.type)).size !== SECTION_TYPES.length) bad('Each website section must appear exactly once.');
    result.sections = sections.map(s => ({ type: choice(s.type, SECTION_TYPES), enabled: s.enabled !== false }));
    if (!result.sections.some(s => s.type === 'products' && s.enabled)) bad('The product collection must stay enabled.');
    return result;
}
function normalizeTheme(input) {
    const name = text(input.name, 80);
    if (!name) bad('Enter a theme name.');
    if (!Array.isArray(input.categories) || !input.categories.length || input.categories.length > 30) bad('Select at least one category.');
    const categories = [...new Set(input.categories.map(c => text(c, 80)).filter(Boolean))];
    if (!categories.length) bad('Select at least one category.');
    return { name, categories, description: text(input.description, 240), isActive: input.isActive !== false, design: normalizeDesign(input.design),defaultContent:normalizeContent(input.defaultContent||{}) };
}
function normalizeContent(input = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Invalid website content.');
    const result = {};
    for (const [key, max] of Object.entries({ brandName: 100, tagline: 160, headline: 160, intro: 600, announcement: 180, aboutTitle: 120, about: 3000, collectionTitle: 120, promotionLabel: 60, promotionTitle: 120, promotionText: 600 })) result[key] = text(input[key], max);
    result.logo = imageUrl(input.logo);
    result.banner = imageUrl(input.banner);
    result.promotionBanner = imageUrl(input.promotionBanner);
    result.showPromotions = input.showPromotions !== false;
    return result;
}
function matchesCategory(theme, category) {
    const current = String(category || '').trim().toLowerCase();
    const family = Object.values(profiles).find(p => p.aliases.some(a => a.toLowerCase() === current));
    return theme.categories.some(c => c.toLowerCase() === 'all' || current === c.toLowerCase() || current.startsWith(`${c.toLowerCase()} `) || family?.aliases.some(a => a.toLowerCase() === c.toLowerCase()));
}
function mergeThemes(stored) {
    const map = new Map(BUILTIN_THEMES.map(t => [t.key, { ...t }]));
    for (const theme of stored) {
        const builtIn = BUILTIN_THEMES.find(t => t.key === theme.key);
        map.set(theme.key, { ...theme, design: { ...builtIn?.design, ...theme.design }, builtIn: Boolean(builtIn) });
    }
    return [...map.values()].sort((a,b) => Number(a.categories.includes('All')) - Number(b.categories.includes('All')));
}
function publicShop(shop) {
    const { website,moderationReason,moderatedAt, ...data } = shop;
    return { ...data, website: website?.published ? { published: website.published, publishedAt: website.publishedAt } : undefined };
}
module.exports = { BUILTIN_THEMES, baseDesign, normalizeDesign, normalizeContent, normalizeTheme, matchesCategory, mergeThemes, publicShop };
