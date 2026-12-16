import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable pagination bar matching VyaparDesk vd-* design tokens.
 */
const TablePagination = ({
  totalItems = 0,
  page = 1,
  pageSize = 10,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
}) => {
  if (totalItems <= 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="vd-pagination">
      <div className="vd-pagination-info">
        Showing <strong>{startIdx}</strong>–<strong>{endIdx}</strong> of{' '}
        <strong>{totalItems}</strong>
      </div>

      <div className="vd-pagination-controls">
        {onPageSizeChange && (
          <label className="vd-pagination-size">
            <span>Rows:</span>
            <select
              className="vd-select"
              style={{ width: 'auto', padding: '5px 8px', fontSize: 12.5 }}
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              aria-label="Rows per page"
            >
              {pageSizeOptions.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="vd-pagination-btns">
          <button
            type="button"
            className="vd-btn vd-btn-outline vd-btn-sm"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={14} /> Prev
          </button>
          <span className="vd-pagination-page">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            className="vd-btn vd-btn-outline vd-btn-sm"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Next page"
          >
            Next <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default TablePagination;
