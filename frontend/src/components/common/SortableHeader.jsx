import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

/**
 * Reusable sortable table column header button.
 */
const SortableHeader = ({
  label,
  sortKey,
  sortConfig,
  onSort,
  align = 'left',
}) => {
  const isActive = sortConfig?.key === sortKey;
  const dir = isActive ? sortConfig.dir : null;

  return (
    <button
      type="button"
      className={`vd-sort-btn ${align === 'right' ? 'num' : ''} ${isActive ? 'active' : ''}`}
      onClick={() => onSort(sortKey)}
      title={`Sort by ${label}`}
    >
      <span>{label}</span>
      {dir === 'asc' ? (
        <ArrowUp size={13} />
      ) : dir === 'desc' ? (
        <ArrowDown size={13} />
      ) : (
        <ArrowUpDown size={12} className="vd-sort-idle" />
      )}
    </button>
  );
};

export default SortableHeader;
