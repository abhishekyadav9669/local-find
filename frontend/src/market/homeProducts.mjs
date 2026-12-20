// Rotate categories and avoid repeating the same item from another shop until
// different products have had a chance to appear. Admin picks remain first.
export function homeProducts(products, limit = 20, featuredIds = []) {
  const priority = new Map(featuredIds.map((id, index) => [String(id), index]));
  const ranked = [...products].sort((a, b) =>
    (priority.get(String(a._id)) ?? Infinity) - (priority.get(String(b._id)) ?? Infinity) ||
    Number(b.inStock) - Number(a.inStock));
  const selected = [], ids = new Set(), items = new Set(), groups = new Map(), duplicates = [];
  const signature = p => [p.category, p.brand, p.name, p.unit].map(v => String(v || '').trim().toLowerCase()).join('|');
  const add = p => { if (selected.length < limit && !ids.has(String(p._id))) { selected.push(p); ids.add(String(p._id)); items.add(signature(p)); } };
  ranked.filter(p => priority.has(String(p._id))).forEach(add);
  for (const p of ranked) {
    if (ids.has(String(p._id))) continue;
    const key = p.category || 'Other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  while (selected.length < limit && [...groups.values()].some(g => g.length)) {
    for (const group of groups.values()) {
      let p;
      while ((p = group.shift())) {
        if (items.has(signature(p))) { duplicates.push(p); continue; }
        add(p); break;
      }
    }
  }
  duplicates.forEach(add);
  return selected;
}
