/**
 * Generic immutable sorter for table rows.
 * Supports numbers, dates, and case-insensitive strings.
 */
export const sortRows = (rows = [], sortConfig, accessors = {}) => {
  if (!sortConfig?.key || !accessors[sortConfig.key]) return rows;
  const getVal = accessors[sortConfig.key];
  const factor = sortConfig.dir === 'asc' ? 1 : -1;

  return [...rows].sort((a, b) => {
    const va = getVal(a);
    const vb = getVal(b);

    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * factor;
    }
    return String(va ?? '').localeCompare(String(vb ?? ''), 'en', { sensitivity: 'base' }) * factor;
  });
};

export const toggleSortConfig = (prev, key) => {
  if (prev?.key === key) {
    return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
  }
  return { key, dir: 'desc' };
};
