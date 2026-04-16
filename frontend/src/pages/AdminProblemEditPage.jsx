import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import client from "../api/client";

const initialForm = {
  title: "",
  description: "",
  input_description: "",
  output_description: "",
  time_limit_ms: 2000,
  memory_limit_mb: 256,
  sample_input: "",
  sample_output: "",
};

export default function AdminProblemEditPage() {
  const { problemId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [testcases, setTestcases] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    async function fetchProblem() {
      try {
        const [response, testcaseResponse] = await Promise.all([
          client.get(`/problems/${problemId}`),
          client.get(`/problems/${problemId}/testcases`),
        ]);
        setForm({
          title: response.data.title,
          description: response.data.description,
          input_description: response.data.input_description,
          output_description: response.data.output_description,
          time_limit_ms: response.data.time_limit_ms,
          memory_limit_mb: response.data.memory_limit_mb,
          sample_input: response.data.sample_input,
          sample_output: response.data.sample_output,
        });
        setTestcases(testcaseResponse.data);
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load problem");
      } finally {
        setLoading(false);
      }
    }

    fetchProblem();
  }, [problemId]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await client.put(`/problems/${problemId}`, {
        ...form,
        title: form.title.trim(),
        time_limit_ms: Number(form.time_limit_ms),
        memory_limit_mb: Number(form.memory_limit_mb),
      });
      navigate(`/problems/${problemId}`);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to update problem");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm("이 문제를 삭제하시겠습니까? 제출 기록과 테스트케이스도 함께 삭제됩니다.");
    if (!confirmed) {
      return;
    }

    setDeleting(true);
    setError("");

    try {
      await client.delete(`/problems/${problemId}`);
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to delete problem");
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <div className="page">Loading...</div>;
  }

  return (
    <div className="page">
      <section className="form-card card">
        <div className="panel-header">
          <div>
            <h1 className="section-title">문제 수정</h1>
            <p className="muted">문제 본문과 테스트케이스를 함께 확인하면서 수정할 수 있습니다.</p>
          </div>
          <div className="button-row">
            <Link className="btn" to={`/problems/${problemId}`}>
              문제 보기
            </Link>
            <button className="btn danger" type="button" onClick={handleDelete} disabled={deleting}>
              {deleting ? "삭제 중..." : "문제 삭제"}
            </button>
          </div>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <section className="admin-section">
            <h2 className="subsection-title">기본 정보</h2>
            <label>
              <span className="label">제목</span>
              <input className="input" value={form.title} onChange={(event) => updateField("title", event.target.value)} />
            </label>
            <div className="form-grid two">
              <label>
                <span className="label">시간 제한 (ms)</span>
                <input className="input" type="number" value={form.time_limit_ms} onChange={(event) => updateField("time_limit_ms", event.target.value)} />
              </label>
              <label>
                <span className="label">메모리 제한 (MB)</span>
                <input className="input" type="number" value={form.memory_limit_mb} onChange={(event) => updateField("memory_limit_mb", event.target.value)} />
              </label>
            </div>
          </section>

          <section className="admin-section">
            <h2 className="subsection-title">문제 본문</h2>
            <label>
              <span className="label">문제 설명</span>
              <textarea className="textarea tall" value={form.description} onChange={(event) => updateField("description", event.target.value)} />
            </label>
            <label>
              <span className="label">입력 설명</span>
              <textarea className="textarea" value={form.input_description} onChange={(event) => updateField("input_description", event.target.value)} />
            </label>
            <label>
              <span className="label">출력 설명</span>
              <textarea className="textarea" value={form.output_description} onChange={(event) => updateField("output_description", event.target.value)} />
            </label>
          </section>

          <section className="admin-section">
            <h2 className="subsection-title">예제</h2>
            <div className="form-grid two">
              <label>
                <span className="label">예제 입력</span>
                <textarea className="textarea" value={form.sample_input} onChange={(event) => updateField("sample_input", event.target.value)} />
              </label>
              <label>
                <span className="label">예제 출력</span>
                <textarea className="textarea" value={form.sample_output} onChange={(event) => updateField("sample_output", event.target.value)} />
              </label>
            </div>
          </section>

          <section className="admin-section">
            <h2 className="subsection-title">테스트케이스</h2>
            <table className="list-table">
              <thead>
                <tr>
                  <th style={{ width: 120 }}>구분</th>
                  <th>입력</th>
                  <th>출력</th>
                </tr>
              </thead>
              <tbody>
                {testcases.length === 0 && (
                  <tr>
                    <td colSpan={3}>등록된 테스트케이스가 없습니다.</td>
                  </tr>
                )}
                {testcases.map((testcase) => (
                  <tr key={testcase.id}>
                    <td>{testcase.is_public ? "공개" : "비공개"}</td>
                    <td><pre>{testcase.input_data}</pre></td>
                    <td><pre>{testcase.output_data}</pre></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {error && <p className="error-text">{error}</p>}

          <div className="toolbar-actions">
            <Link className="btn" to={`/problems/${problemId}`}>
              취소
            </Link>
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "저장 중..." : "변경 저장"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
