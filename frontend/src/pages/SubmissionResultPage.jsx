import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import client from "../api/client";

const liveStatuses = new Set(["pending", "judging"]);

export default function SubmissionResultPage() {
  const { submissionId } = useParams();
  const [submission, setSubmission] = useState(null);
  const [error, setError] = useState("");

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

  return (
    <div className="page">
      <section className="result-card card">
        <h1 className="section-title">제출 결과 #{submissionId}</h1>
        {error && <p className="error-text">{error}</p>}
        {!submission && !error && <p>Loading...</p>}

        {submission && (
          <>
            <div className="score-box">
              <div>
                <div className={`status-chip ${submission.status}`}>{submission.status}</div>
                <div style={{ marginTop: 8 }} className="muted">
                  맞은 테스트케이스 {submission.passed_testcases} / {submission.total_testcases}
                </div>
              </div>
              <div className="score-number">{submission.score}점</div>
            </div>

            <table className="meta-table" style={{ marginBottom: 20 }}>
              <tbody>
                <tr>
                  <th>문제 ID</th>
                  <td>{submission.problem_id}</td>
                  <th>언어</th>
                  <td>{submission.language}</td>
                </tr>
                <tr>
                  <th>실행 시간</th>
                  <td>{submission.execution_time_ms ?? "-"} ms</td>
                  <th>메모리 사용량</th>
                  <td>{submission.memory_used_kb ?? "-"} KB</td>
                </tr>
              </tbody>
            </table>

            {testcaseResults.length > 0 ? (
              <table className="list-table" style={{ marginBottom: 18 }}>
                <thead>
                  <tr>
                    <th>테스트케이스</th>
                    <th>상태</th>
                    <th>출력</th>
                    <th>에러</th>
                  </tr>
                </thead>
                <tbody>
                  {testcaseResults.map((item) => (
                    <tr key={item.testcase_id}>
                      <td>{item.testcase_id}</td>
                      <td>{item.status}</td>
                      <td><pre>{item.stdout || "-"}</pre></td>
                      <td><pre>{item.stderr || "-"}</pre></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="notice" style={{ marginBottom: 18 }}>
                <pre>{submission.result_detail || "-"}</pre>
              </div>
            )}

            <Link className="btn" to={`/problems/${submission.problem_id}`}>문제로 돌아가기</Link>
          </>
        )}
      </section>
    </div>
  );
}
