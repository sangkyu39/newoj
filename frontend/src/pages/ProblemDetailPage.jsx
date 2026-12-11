import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import client from "../api/client";
import CodeEditor from "../components/CodeEditor";
import Pagination from "../components/Pagination";
import LoginPage from "./LoginPage";

const HISTORY_PAGE_SIZE = 10;

const statusLabel = {
  accepted: "정답",
  wrong_answer: "오답",
  pending: "대기",
  judging: "채점 중",
  compile_error: "컴파일 오류",
  runtime_error: "실행 오류",
  time_limit_exceeded: "시간 초과",
  memory_limit_exceeded: "메모리 초과",
  system_error: "채점 오류",
};

export default function ProblemDetailPage({ currentUser, onLogin }) {
  const { problemId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [problem, setProblem] = useState(null);
  const [language, setLanguage] = useState("c");
  const [sourceCode, setSourceCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [mySubmissions, setMySubmissions] = useState([]);
  const [mySubmissionsTotal, setMySubmissionsTotal] = useState(0);
  const [mySubmissionsPage, setMySubmissionsPage] = useState(1);
  const [mySubmissionsLoading, setMySubmissionsLoading] = useState(false);
  const [statementOpen, setStatementOpen] = useState(true);
  const examListPath = location.state?.returnTo || (problem?.exam_id ? `/exams/${problem.exam_id}` : "/");

  useEffect(() => {
    setLanguage("c");
    setSourceCode("");
    setError("");
    setMySubmissionsPage(1);

    async function fetchProblem() {
      try {
        const response = await client.get(`/problems/${problemId}`);
        setProblem(response.data);
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load problem");
      }
    }

    fetchProblem();
  }, [problemId]);

  useEffect(() => {
    const prefill = location.state?.prefillSubmission;
    if (!prefill) {
      return;
    }

    if (prefill.language === "python" || prefill.language === "c") {
      setLanguage(prefill.language);
    }
    if (typeof prefill.source_code === "string") {
      setSourceCode(prefill.source_code);
    }
  }, [location.state]);

  useEffect(() => {
    if (!currentUser) {
      setMySubmissions([]);
      setMySubmissionsTotal(0);
      return;
    }

    async function fetchMySubmissions() {
      setMySubmissionsLoading(true);
      try {
        const response = await client.get(`/submissions/problem/${problemId}/mine`, {
          params: {
            page: mySubmissionsPage,
            page_size: HISTORY_PAGE_SIZE,
          },
        });
        setMySubmissions(response.data.items || []);
        setMySubmissionsTotal(response.data.total || 0);
      } catch {
        setMySubmissions([]);
        setMySubmissionsTotal(0);
      } finally {
        setMySubmissionsLoading(false);
      }
    }

    fetchMySubmissions();
  }, [currentUser, mySubmissionsPage, problemId]);

  function handleLanguageChange(nextLanguage) {
    setLanguage(nextLanguage);
  }

  function handleSourceCodeChange(nextCode) {
    setSourceCode(nextCode);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!currentUser) {
      navigate("/login", { state: { from: `/problems/${problemId}` } });
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const response = await client.post("/submissions", {
        problem_id: Number(problemId),
        language,
        source_code: sourceCode,
      });
      setMySubmissionsPage(1);
      navigate(`/submissions/${response.data.id}`, {
        state: { returnTo: examListPath, problemPath: `/problems/${problemId}` },
      });
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteProblem() {
    const confirmed = window.confirm("정말로 이 문제를 삭제하시겠습니까?");
    if (!confirmed) {
      return;
    }

    try {
      await client.delete(`/problems/${problemId}`);
      navigate(examListPath);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to delete problem");
    }
  }

  if (error && !problem) {
    return (
      <div className="page">
        <p className="error-text">{error}</p>
      </div>
    );
  }

  if (!problem) {
    return <div className="page">Loading...</div>;
  }

  return (
    <div className="page problem-page">
      <header className="problem-header">
        <div>
          <Link to={examListPath} className="back-link">← 문제 목록</Link>
          <h1 className="section-title">{problem.title}</h1>
        </div>
        <div className="problem-header-actions">
          <div className="problem-limits">
            <span>시간 {problem.time_limit_ms} ms</span>
            <span>메모리 {problem.memory_limit_mb} MB</span>
          </div>
          <button
            className={`sidebar-toggle ${statementOpen ? "" : "closed"}`}
            type="button"
            onClick={() => setStatementOpen((open) => !open)}
            aria-expanded={statementOpen}
            aria-controls="problem-statement"
            aria-label={statementOpen ? "문제 설명 사이드바 숨기기" : "문제 설명 사이드바 보기"}
            title={statementOpen ? "문제 설명 사이드바 숨기기" : "문제 설명 사이드바 보기"}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M15 4v16" />
              {statementOpen ? <path d="m12 9 3 3-3 3" /> : <path d="m18 9-3 3 3 3" />}
            </svg>
          </button>
        </div>
      </header>

      <div className={`problem-layout ${statementOpen ? "" : "statement-closed"}`}>
        <aside id="problem-statement" className="problem-content">
          <div className="statement-panel-header">
            <strong>문제 설명</strong>
          </div>
          <div className="problem-actions">
            {currentUser?.is_admin && (
              <Link to={`/admin/problems/${problem.id}/edit`} className="btn">
                문제 수정
              </Link>
            )}
            {currentUser?.is_admin && (
              <button type="button" className="btn danger" onClick={handleDeleteProblem}>
                문제 삭제
              </button>
            )}
          </div>

          <div className="problem-block first-block">
            <h3>문제</h3>
            <pre>{problem.description}</pre>
          </div>
          <div className="problem-block">
            <h3>입력</h3>
            <pre>{problem.input_description}</pre>
          </div>
          <div className="problem-block">
            <h3>출력</h3>
            <pre>{problem.output_description}</pre>
          </div>
          <div className="problem-block">
            <h3>예제 입력</h3>
            <pre>{problem.sample_input}</pre>
          </div>
          <div className="problem-block">
            <h3>예제 출력</h3>
            <pre>{problem.sample_output}</pre>
          </div>
        </aside>

        <section className="submit-panel">
          {currentUser ? (
            <>
              <div className="submit-heading">
                <h2>제출</h2>
                <span className="live-dot">온라인</span>
              </div>
              <form onSubmit={handleSubmit}>
                <div className="form-grid two" style={{ marginBottom: 14 }}>
                  <label>
                    <span className="label">언어</span>
                    <select className="select" value={language} onChange={(event) => handleLanguageChange(event.target.value)}>
                      <option value="python">Python</option>
                      <option value="c">C</option>
                    </select>
                  </label>
                </div>

                <CodeEditor value={sourceCode} onChange={handleSourceCodeChange} language={language} />

                {error && <p className="error-text">{error}</p>}

                <div className="button-row" style={{ marginTop: 16 }}>
                  <button className="btn primary" type="submit" disabled={submitting}>
                    {submitting ? "제출 중..." : "제출"}
                  </button>
                </div>
              </form>

              <div className="problem-block">
                <div className="button-row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
                  <h3 style={{ margin: 0, borderBottom: "none", paddingBottom: 0 }}>내 제출 기록</h3>
                  <button type="button" className="btn" onClick={() => setMySubmissionsPage(1)} disabled={mySubmissionsLoading}>
                    새로고침
                  </button>
                </div>

                {mySubmissionsLoading && <p>Loading...</p>}

                {!mySubmissionsLoading && mySubmissions.length === 0 && (
                  <div className="notice">
                    <p>이 문제에 대한 제출 기록이 없습니다.</p>
                  </div>
                )}

                {!mySubmissionsLoading && mySubmissions.length > 0 && (
                  <>
                    <table className="list-table">
                      <thead>
                        <tr>
                          <th>제출 시간</th>
                          <th>언어</th>
                          <th>상태</th>
                          <th>점수</th>
                          <th>상세</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mySubmissions.map((submission) => (
                          <tr key={submission.id}>
                            <td>{new Date(submission.created_at).toLocaleString("ko-KR")}</td>
                            <td>{submission.language}</td>
                            <td><span className={`status-chip ${submission.status}`}>{statusLabel[submission.status] || submission.status}</span></td>
                            <td>{submission.score}</td>
                            <td>
                              <Link
                                className="btn"
                                to={`/submissions/${submission.id}`}
                                state={{ returnTo: examListPath, problemPath: `/problems/${problemId}` }}
                              >
                                결과
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <Pagination
                      page={mySubmissionsPage}
                      pageSize={HISTORY_PAGE_SIZE}
                      total={mySubmissionsTotal}
                      onPageChange={setMySubmissionsPage}
                    />
                  </>
                )}
              </div>
            </>
          ) : (
            <LoginPage onLogin={onLogin} embedded redirectTo={`/problems/${problemId}`} />
          )}
        </section>
      </div>
    </div>
  );
}
