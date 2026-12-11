import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import client from "../api/client";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 20;

export default function ExamSelectPage({ currentUser }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [exams, setExams] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(Boolean(currentUser));
  const [error, setError] = useState("");
  const page = Number(searchParams.get("page") || "1");

  useEffect(() => {
    if (!currentUser) {
      setExams([]);
      setTotal(0);
      setLoading(false);
      return;
    }

    async function fetchExams() {
      setLoading(true);
      try {
        const response = await client.get("/exams", { params: { page, page_size: PAGE_SIZE } });
        setExams(response.data.items);
        setTotal(response.data.total);
        setError("");
      } catch (err) {
        setError(err.response?.data?.detail || "시험 목록을 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    }

    fetchExams();
  }, [currentUser, page]);

  function handlePageChange(nextPage) {
    setSearchParams({ page: String(nextPage) });
  }

  if (!currentUser) {
    return (
      <div className="page exam-page">
        <section className="empty-panel login-prompt">
          <span className="eyebrow">SQOJ</span>
          <h1>시험 응시</h1>
          <Link className="btn primary" to="/login">로그인</Link>
        </section>
      </div>
    );
  }

  return (
    <div className="page exam-page">
      <section className="exam-page-header">
        <div>
          <span className="eyebrow">MY EXAMS</span>
          <h1 className="section-title">응시 가능한 시험</h1>
        </div>
        {!loading && <span className="count-label">{total}개</span>}
      </section>

      {loading && <div className="loading-state">불러오는 중</div>}
      {error && <p className="error-text">{error}</p>}

      {!loading && !error && (
        <>
          {exams.length === 0 ? (
            <div className="empty-panel">
              <h2>응시 가능한 시험이 없습니다</h2>
            </div>
          ) : (
            <div className="exam-choice-grid">
              {exams.map((exam) => (
                <Link key={exam.id} className="exam-choice" to={`/exams/${exam.id}`}>
                  <div>
                    <span className="exam-choice-label">시험</span>
                    <strong>{exam.name}</strong>
                    {exam.description && <p>{exam.description}</p>}
                  </div>
                  <span className="exam-choice-arrow" aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={handlePageChange} />
        </>
      )}
    </div>
  );
}
