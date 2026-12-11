import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import client from "../api/client";
import CodeViewer from "../components/CodeViewer";

const liveStatuses = new Set(["pending", "judging"]);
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

export default function SubmissionResultPage({ currentUser }) {
  const { submissionId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [submission, setSubmission] = useState(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [rejudging, setRejudging] = useState(false);
  const examListPath = location.state?.returnTo || (submission?.exam_id ? `/exams/${submission.exam_id}` : "/");
  const problemPath = location.state?.problemPath || `/problems/${submission?.problem_id ?? ""}`;

  useEffect(() => {
    let timerId;

    async function fetchSubmission() {
      try {
        const response = await client.get(`/submissions/${submissionId}`);
        setSubmission(response.data);
        if (liveStatuses.has(response.data.status)) {
          timerId = window.setTimeout(fetchSubmission, 2000);
        }
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load submission");
      }
    }

    fetchSubmission();

    return () => {
      if (timerId) {
        window.clearTimeout(timerId);
      }
    };
  }, [submissionId]);

  const testcaseResults = useMemo(() => {
    if (!submission?.result_detail) {
      return [];
    }
    try {
      return JSON.parse(submission.result_detail);
    } catch {
      return [];
    }
  }, [submission]);

  function visualizeWhitespace(text) {
    if (text === null || text === undefined) return "-";
    return String(text).replace(/ /g, "_").replace(/\t/g, "\\t");
  }

  async function handleDeleteSubmission() {
    const confirmed = window.confirm("이 제출 기록을 삭제하시겠습니까?");
    if (!confirmed) {
      return;
    }

    setDeleting(true);
    setError("");

    try {
      await client.delete(`/admin/submissions/${submissionId}`);
      navigate("/admin/submissions");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to delete submission");
    } finally {
      setDeleting(false);
    }
  }

  async function handleRejudgeSubmission() {
    const confirmed = window.confirm("이 제출을 다시 채점하시겠습니까?");
    if (!confirmed) {
      return;
    }

    setRejudging(true);
    setError("");

    try {
      await client.post(`/admin/submissions/${submissionId}/rejudge`);
      const response = await client.get(`/submissions/${submissionId}`);
      setSubmission(response.data);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to rejudge submission");
    } finally {
      setRejudging(false);
    }
  }

  function handleResubmit() {
    if (!submission) {
      return;
    }

    navigate(`/problems/${submission.problem_id}`, {
      state: {
        returnTo: examListPath,
        prefillSubmission: {
          language: submission.language,
          source_code: submission.source_code,
        },
      },
    });
  }

  return (
    <div className="page result-page">
      <section className="result-card card">
        <div className="panel-header">
          <div>
            <span className="eyebrow">SUBMISSION</span>
            <h1 className="section-title">채점 결과</h1>
          </div>
          <div className="button-row">
            <Link className="btn" to={currentUser?.is_admin ? "/admin/submissions" : problemPath}>
              {currentUser?.is_admin ? "제출 목록" : "문제로 돌아가기"}
            </Link>
            {!!submission && (
              <button className="btn primary" type="button" onClick={handleResubmit}>
                재제출
              </button>
            )}
            {currentUser?.is_admin && !!submission && (
              <button className="btn" type="button" onClick={handleRejudgeSubmission} disabled={rejudging}>
                {rejudging ? "재채점 중..." : "재채점"}
              </button>
            )}
            {currentUser?.is_admin && (
              <button className="btn danger" type="button" onClick={handleDeleteSubmission} disabled={deleting}>
                {deleting ? "삭제 중..." : "제출 삭제"}
              </button>
            )}
          </div>
        </div>

        {error && <p className="error-text">{error}</p>}
        {!submission && !error && <div className="loading-state">채점 결과를 불러오는 중</div>}

        {submission && (
          <>
            <div className="score-box">
              <div>
                <div className={`status-chip ${submission.status}`}>{statusLabel[submission.status] || submission.status}</div>
                <div style={{ marginTop: 8 }} className="muted">
                  맞은 테스트케이스 {submission.passed_testcases} / {submission.total_testcases}
                </div>
              </div>
              <div className="score-number">{submission.score}<small>점</small></div>
            </div>

            <table className="meta-table" style={{ marginBottom: 20 }}>
              <tbody>
                <tr>
                  <th>문제</th>
                  <td>{submission.problem_title || "문제"}</td>
                  <th>사용자</th>
                  <td>{submission.user_nickname || submission.username || "사용자"}</td>
                </tr>
                <tr>
                  <th>제출 시간</th>
                  <td>{new Date(submission.created_at).toLocaleString("ko-KR")}</td>
                  <th>언어</th>
                  <td>{submission.language}</td>
                </tr>
                <tr>
                  <th>메모리 사용량</th>
                  <td>{submission.memory_used_kb ?? "-"} KB</td>
                  <th>실행 시간</th>
                  <td>{submission.execution_time_ms ?? "-"} ms</td>
                </tr>
              </tbody>
            </table>

            <div className="problem-block" style={{ marginTop: 0, marginBottom: 18 }}>
              <h3>제출 코드</h3>
              <CodeViewer value={submission.source_code} language={submission.language} />
            </div>

            {testcaseResults.length > 0 ? (
              <div style={{ display: "grid", gap: 16, marginBottom: 18 }}>
                {testcaseResults.map((item) => (
                  <div key={item.testcase_id} className="notice">
                    <div className="button-row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
                      <strong>테스트케이스</strong>
                      <span className={`status-chip ${item.status}`}>{statusLabel[item.status] || item.status}</span>
                    </div>
                    <div className="form-grid two">
                      <div>
                        <div className="label">입력</div>
                        <pre>{item.input_data || "-"}</pre>
                      </div>
                      <div>
                        <div className="label">기대 출력</div>
                        <pre>{currentUser?.is_admin ? visualizeWhitespace(item.expected_output) : item.expected_output || "-"}</pre>
                      </div>
                    </div>
                    <div className="form-grid two" style={{ marginTop: 12 }}>
                      <div>
                        <div className="label">실제 출력</div>
                        <pre>{currentUser?.is_admin ? visualizeWhitespace(item.actual_output) : item.actual_output || "-"}</pre>
                      </div>
                      <div>
                        <div className="label">에러</div>
                        <pre>{item.stderr || "-"}</pre>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="notice" style={{ marginBottom: 18 }}>
                <pre>{submission.result_detail || "-"}</pre>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
