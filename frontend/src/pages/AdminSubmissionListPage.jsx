import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import client from "../api/client";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 20;

export default function AdminSubmissionListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [submissions, setSubmissions] = useState([]);
  const [users, setUsers] = useState([]);
  const [problems, setProblems] = useState([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const selectedUserId = searchParams.get("user_id") || "";
  const selectedProblemId = searchParams.get("problem_id") || "";
  const page = Number(searchParams.get("page") || "1");

  useEffect(() => {
    async function fetchFilters() {
      try {
        const [userResponse, problemResponse] = await Promise.all([
          client.get("/admin/users"),
          client.get("/admin/problems"),
        ]);
        setUsers(userResponse.data);
        setProblems(problemResponse.data);
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load filters");
      }
    }

    fetchFilters();
  }, []);

  async function fetchSubmissions() {
    setLoading(true);
    try {
      const response = await client.get("/admin/submissions", {
        params: {
          user_id: selectedUserId || undefined,
          problem_id: selectedProblemId || undefined,
          page,
          page_size: PAGE_SIZE,
        },
      });
      setSubmissions(response.data.items);
      setTotal(response.data.total);
      setError("");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to load submissions");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSubmissions();
  }, [selectedProblemId, selectedUserId, page]);

  function updateFilter(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    next.set("page", "1");
    setSearchParams(next);
  }

  function handlePageChange(nextPage) {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    setSearchParams(next);
  }

  async function handleDeleteSubmission(submissionId) {
    const confirmed = window.confirm("이 제출 기록을 삭제하시겠습니까?");
    if (!confirmed) {
      return;
    }

    try {
      await client.delete(`/admin/submissions/${submissionId}`);
      fetchSubmissions();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to delete submission");
    }
  }

  const filterSummary = useMemo(() => {
    const parts = [];

    if (selectedUserId) {
      const user = users.find((item) => String(item.id) === String(selectedUserId));
      if (user) {
        parts.push(`사용자: ${user.nickname} (${user.username})`);
      }
    }

    if (selectedProblemId) {
      const problem = problems.find((item) => String(item.id) === String(selectedProblemId));
      if (problem) {
        parts.push(`문제: ${problem.title}`);
      }
    }

    return parts.join(" / ");
  }, [problems, selectedProblemId, selectedUserId, users]);

  return (
    <div className="page">
      <section className="form-card card">
        <div className="panel-header">
          <div>
            <h1 className="section-title">제출 기록 관리</h1>
            <p className="muted">사용자와 문제 기준으로 필터링하고 제출 상세 확인과 삭제를 처리할 수 있습니다.</p>
          </div>
          <div className="button-row">
            <button className="btn" type="button" onClick={() => setSearchParams(new URLSearchParams())}>
              필터 초기화
            </button>
            <button className="btn" type="button" onClick={fetchSubmissions}>
              새로고침
            </button>
          </div>
        </div>

        <div className="filter-grid">
          <label>
            <span className="label">사용자 필터</span>
            <select className="select" value={selectedUserId} onChange={(event) => updateFilter("user_id", event.target.value)}>
              <option value="">전체 사용자</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.nickname} ({user.username})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">문제 필터</span>
            <select className="select" value={selectedProblemId} onChange={(event) => updateFilter("problem_id", event.target.value)}>
              <option value="">전체 문제</option>
              {problems.map((problem) => (
                <option key={problem.id} value={problem.id}>
                  {problem.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {filterSummary && <div className="notice tight" style={{ marginBottom: 18 }}>{filterSummary}</div>}
        {loading && <p>Loading...</p>}
        {error && <p className="error-text">{error}</p>}

        {!loading && !error && (
          <>
            <table className="list-table">
              <thead>
                <tr>
                  <th>제출 시간</th>
                  <th>사용자</th>
                  <th>문제</th>
                  <th>언어</th>
                  <th>상태</th>
                  <th>점수</th>
                  <th>관리</th>
                </tr>
              </thead>
              <tbody>
                {submissions.length === 0 && (
                  <tr>
                    <td colSpan={7}>조건에 맞는 제출 기록이 없습니다.</td>
                  </tr>
                )}
                {submissions.map((submission) => (
                  <tr key={submission.id}>
                    <td>{new Date(submission.created_at).toLocaleString("ko-KR")}</td>
                    <td>
                      {submission.user_nickname || submission.username || "알 수 없음"}
                    </td>
                    <td>{submission.problem_title || "알 수 없음"}</td>
                    <td>{submission.language}</td>
                    <td>
                      <span className={`status-chip ${submission.status}`}>{submission.status}</span>
                    </td>
                    <td>{submission.score}</td>
                    <td>
                      <div className="table-actions">
                        <Link className="btn" to={`/submissions/${submission.id}`}>
                          상세
                        </Link>
                        <button className="btn danger" type="button" onClick={() => handleDeleteSubmission(submission.id)}>
                          삭제
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={handlePageChange} />
          </>
        )}
      </section>
    </div>
  );
}
