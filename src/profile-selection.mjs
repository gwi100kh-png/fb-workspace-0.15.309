// Set preserves the order in which the user checked the rows.
export function selectionOrigin(visible, checked) {
  const first = checked.values().next().value;
  return first === undefined ? -1 : visible.findIndex(row => row.id === first);
}

// Keep the origin first in the new Set, even when extending upwards.
export function selectionRange(visible, mode, count, origin = -1) {
  if (mode === 'all') return visible.map(row => row.id);
  if (!Number.isSafeInteger(count) || count < 1) return [];
  if (mode === 'first') return visible.slice(0, count).map(row => row.id);
  if (mode === 'last') return visible.slice(-count).map(row => row.id);
  if (!Number.isInteger(origin) || origin < 0 || origin >= visible.length) return [];
  if (mode === 'up') return visible.slice(Math.max(0, origin + 1 - count), origin + 1).reverse().map(row => row.id);
  if (mode === 'down') return visible.slice(origin, origin + count).map(row => row.id);
  return [];
}
