import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import client from "../api/client";
import CodeEditor from "../components/CodeEditor";

const defaultCode = {
  python: "a, b = map(int, input().split())\nprint(a + b)\n",
  c: "#include <stdio.h>\n\nint main(void) {\n    int a, b;\n    scanf(\"%d %d\", &a, &b);\n    printf(\"%d\\n\", a + b);\n    return 0;\n}\n",
};

export default function ProblemDetailPage({ currentUser }) {
  const { problemId } = useParams();
  const navigate = useNavigate();
  const [problem, setProblem] = useState(null);
  const [language, setLanguage] = useState("python");
  const [sourceCode, setSourceCode] = useState(defaultCode.python);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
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

  function handleLanguageChange(nextLanguage) {
    setLanguage(nextLanguage);
    setSourceCode(defaultCode[nextLanguage]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const response = await client.post("/submissions", {
        problem_id: Number(problemId),
        language,
        source_code: sourceCode,
      });
      navigate(`/submissions/${response.data.id}`);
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
      navigate("/");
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
    <div className="page">
      <table className="meta-table" style={{ marginBottom: 20 }}>
        <tbody>
          <tr>
            <th style={{ width: 120 }}>문제</th>
            <td>{problem.title}</td>
            <th style={{ width: 120 }}>시간 제한</th>
            <td>{problem.time_limit_ms} ms</td>
            <th style={{ width: 120 }}>메모리 제한</th>
            <td>{problem.memory_limit_mb} MB</td>
          </tr>
        </tbody>
      </table>

      <div className="problem-layout">
        <section className="problem-content">
          <div className="button-row" style={{ marginTop: 0, marginBottom: 16 }}>
            <Link to="/" className="btn">
              목록
            </Link>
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

          <div className="problem-block">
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
        </section>

        <section className="submit-panel">
          <h2 style={{ marginTop: 0, fontSize: 24, marginBottom: 14 }}>코드 제출</h2>
          <form onSubmit={handleSubmit}>
            <div className="form-grid two" style={{ marginBottom: 14 }}>
              <label>
                <span className="label">언어</span>
                <select className="select" value={language} onChange={(event) => handleLanguageChange(event.target.value)}>
                  <option value="python">Python</option>
                  <option value="c">C</option>
                </select>
              </label>
              <div className="notice" style={{ alignSelf: "end" }}>
                로그인 없이도 제출할 수 있습니다. 관리자 기능만 로그인이 필요합니다.
              </div>
            </div>

            <CodeEditor value={sourceCode} onChange={setSourceCode} language={language} />

            {error && <p className="error-text">{error}</p>}

            <div className="button-row" style={{ marginTop: 16 }}>
              <button className="btn primary" type="submit" disabled={submitting}>
                {submitting ? "제출 중..." : "제출"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
