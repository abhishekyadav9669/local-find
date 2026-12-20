import profiles from '../../../shared/storefrontProfiles.json';
import previewCatalogue from './previewCatalogue.json';
export { profiles };
export function familyFor(category, selected = 'auto') {
  if (profiles[selected]) return selected;
  const value = String(category || '').trim().toLowerCase();
  return Object.keys(profiles).find(key => profiles[key].aliases.some(a => value === a.toLowerCase() || value.startsWith(`${a.toLowerCase()} `))) || 'grocery';
}
export const categoryPhoto = family => `/themes/${family}.jpg`;
export function previewProducts(family) {
  if(previewCatalogue[family])return previewCatalogue[family].map((p,i)=>({...p,_id:'sample-'+family+'-'+i,description:'Illustrative sample for theme preview. Replace with your own product information and photograph.'}));
  const p = profiles[family] || profiles.grocery;
  const facts = {
    grocery: {'Pack size':['1 kg','500 g','250 g']}, electronics:{Model:['Demo A','Demo B','Demo C'],Compatibility:['3.5 mm jack','Bluetooth','USB-C']},
    fashion:{Fabric:['Cotton','Linen','Cotton blend'],'Available sizes':['S, M, L','M, L, XL','S, M']},
    bakery:{Weight:['400 g','600 g','350 g'],'Egg / eggless':['Eggless','Eggless','Contains egg']},
    pharmacy:{Manufacturer:['Sample manufacturer','Sample manufacturer','Sample manufacturer'],'Pack size':['1 kit','1 pack','1 kit']},
    hardware:{'Model / part number':['Demo H1','Demo H2','Demo H3'],Material:['Steel','Steel','Mixed materials']},
    beauty:{Shade:['Rose','Coral','Neutral'],Volume:['50 ml','30 ml','100 ml']},
    furniture:{Dimensions:['180 × 200 cm','160 × 200 cm','140 × 200 cm'],Material:['Wood','Fabric','Wood']},
    sports:{Sport:['Fitness','Fitness','Fitness'],Weight:['5 kg','2 kg','10 kg']},
    footwear:{'Available sizes':['6, 7, 8','7, 8, 9','5, 6, 7'],Material:['Textile','Textile','Textile']},
    jewelry:{Material:['Silver-tone','Gold-tone','Silver-tone'],Size:['Ask in store','Ask in store','Ask in store']},
    books:{Author:['Sample author A','Sample author B','Sample author C'],Language:['English','Hindi','English'],Binding:['Paperback','Hardcover','Paperback']},
    toys:{'Recommended age':['6+ years','8+ years','6+ years'],Material:['Mixed materials','Mixed materials','Mixed materials']}
  };
  const sampleNames={"grocery": ["Toor Dal", "Basmati Rice", "Chocolate Cookies"], "electronics": ["65W USB-C Laptop Charger", "Wireless Optical Mouse", "Compact USB Keyboard"], "fashion": ["Classic Cotton T-Shirt", "Oxford Casual Shirt", "Relaxed Fit Hoodie"], "books": ["Pride and Prejudice", "The Adventures of Sherlock Holmes", "A Tale of Two Cities"], "sports": ["Kashmir Willow Cricket Bat", "Tennis Cricket Balls", "Non-Slip Yoga Mat"]};
  return (sampleNames[family]||p.names).map((name, i) => ({ _id: `sample-${family}-${i}`, name, price: p.prices[i], unit: 'Piece', inStock: i !== 2,
    imageUrl: ({grocery:[1,2,9],electronics:[11,12,17],fashion:[21,22,25],books:[31,32,36],sports:[41,42,46]})[family]?.[i] ? '/demo-products/premium-v1/'+String(({grocery:[1,2,9],electronics:[11,12,17],fashion:[21,22,25],books:[31,32,36],sports:[41,42,46]})[family][i]).padStart(2,'0')+'.webp' : categoryPhoto(family), catalogCategory: p.departments[i%p.departments.length], description: 'Illustrative sample for theme preview. Replace with your own product and photograph.',
    attributes: Object.entries(facts[family] || {}).map(([label,values]) => ({label,value:values[i]})) }));
}
export {productSearchText} from './productSearchText.js';
