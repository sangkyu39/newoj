import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import client from "../api/client";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 20;

export default function ProblemListPage() {
  const { examId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [exam, setExam] = useState(null);
  const [problems, setProblems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const page = Number(searchParams.get("page") || "1");
  const listPath = `/exams/${examId}${searchParams.toString() ? `?${searchParams}` : ""}`;

  useEffect(() => {
    async function fetchExamAndProblems() {
      setLoading(true);
      try {
        const [examResponse, problemsResponse] = await Promise.all([
          client.get(`/exams/${examId}`),
          client.get("/problems", { params: { exam_id: examId, page, page_size: PAGE_SIZE } }),
        ]);
        setExam(examResponse.data);
        setProblems(problemsResponse.data.items);
        setTotal(problemsResponse.data.total);
        setError("");
      } catch (err) {
        setError(err.response?.data?.detail || "문제 목록을 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    }

    fetchExamAndProblems();
  }, [examId, page]);

  function handlePageChange(nextPage) {
    setSearchParams({ page: String(nextPage) });
  }

  return (
    <div className="page problem-list-page">
      <div className="problem-list-header">
        <div>
          <Link className="back-link" to="/">← 시험 목록</Link>
          <h1 className="section-title">{exam?.name || "시험"}</h1>
        </div>
        {!loading && <span className="count-label">{total}문제</span>}
      </div>

      {loading && <div className="loading-state">불러오는 중</div>}
      {error && <p className="error-text">{error}</p>}

      {!loading && !error && (
        <>
          {problems.length === 0 ? (
            <div className="empty-panel"><h2>등록된 문제가 없습니다</h2></div>
          ) : (
            <div className="problem-list">
              {problems.map((problem) => (
                <Link
                  key={problem.id}
                  className="problem-list-item"
                  to={`/problems/${problem.id}`}
                  state={{ returnTo: listPath }}
                >
                  <strong>{problem.title}</strong>
                  <div className="problem-limits">
                    <span className={problem.current_score > 0 ? "score-badge scored" : "score-badge"}>
                      {problem.current_score}점
                    </span>
                    <span>{problem.time_limit_ms} ms</span>
                    <span>{problem.memory_limit_mb} MB</span>
                  </div>
                  <span className="problem-list-arrow" aria-hidden="true">→</span>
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
