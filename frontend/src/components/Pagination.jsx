export default function Pagination({ page, pageSize, total, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  if (totalPages <= 1) {
    return null;
  }

  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, start + 4);
  const pages = [];

  for (let current = start; current <= end; current += 1) {
    pages.push(current);
  }

  return (
    <div className="pagination">
      <button className="btn" type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        이전
      </button>
      {pages.map((current) => (
        <button
          key={current}
          className={`btn ${current === page ? "active-page" : ""}`}
          type="button"
          onClick={() => onPageChange(current)}
        >
          {current}
        </button>
      ))}
      <button className="btn" type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        다음
      </button>
    </div>
  );
}
