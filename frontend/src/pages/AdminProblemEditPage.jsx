import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import client from "../api/client";

const initialForm = {
  exam_id: null,
  display_order: 0,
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
  const [savingTestcaseId, setSavingTestcaseId] = useState(null);
  const [deletingTestcaseId, setDeletingTestcaseId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exams, setExams] = useState([]);
  const [examsLoading, setExamsLoading] = useState(true);

  // 시험 목록 조회
  useEffect(() => {
    async function fetchExams() {
      setExamsLoading(true);
      try {
        const response = await client.get("/exams", {
          params: {
            page: 1,
            page_size: 100,
          },
        });
        setExams(response.data.items);
      } catch (err) {
        console.error("Failed to load exams:", err);
      } finally {
        setExamsLoading(false);
      }
    }

    fetchExams();
  }, []);

  useEffect(() => {
    async function fetchProblem() {
      try {
        const [response, testcaseResponse] = await Promise.all([
          client.get(`/problems/${problemId}`),
          client.get(`/problems/${problemId}/testcases`),
        ]);
        setForm({
          exam_id: response.data.exam_id || null,
          display_order: response.data.display_order ?? 0,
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

  function updateTestcase(testcaseId, key, value) {
    setTestcases((prev) => prev.map((testcase) => (
      testcase.id === testcaseId ? { ...testcase, [key]: value } : testcase
    )));
  }

  async function handleSaveTestcase(testcase) {
    setSavingTestcaseId(testcase.id);
    setError("");

    try {
      const response = await client.put(`/problems/${problemId}/testcases/${testcase.id}`, {
        input_data: testcase.input_data,
        output_data: testcase.output_data,
        is_public: testcase.is_public,
      });
      setTestcases((prev) => prev.map((item) => (item.id === testcase.id ? response.data : item)));
    } catch (err) {
      setError(err.response?.data?.detail || "테스트케이스를 저장하지 못했습니다.");
    } finally {
      setSavingTestcaseId(null);
    }
  }

  async function handleDeleteTestcase(testcase) {
    if (!window.confirm("이 테스트케이스를 삭제하시겠습니까?")) {
      return;
    }

    setDeletingTestcaseId(testcase.id);
    setError("");

    try {
      await client.delete(`/problems/${problemId}/testcases/${testcase.id}`);
      setTestcases((prev) => prev.filter((item) => item.id !== testcase.id));
    } catch (err) {
      setError(err.response?.data?.detail || "테스트케이스를 삭제하지 못했습니다.");
    } finally {
      setDeletingTestcaseId(null);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await client.put(`/problems/${problemId}`, {
        ...form,
        exam_id: form.exam_id ? Number(form.exam_id) : null,
        display_order: Number(form.display_order),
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
              <span className="label">시험</span>
              <select
                className="input"
                value={form.exam_id || ""}
                onChange={(event) => updateField("exam_id", event.target.value ? Number(event.target.value) : null)}
                disabled={examsLoading}
              >
                <option value="">시험 선택 (선택사항)</option>
                {exams.map((exam) => (
                  <option key={exam.id} value={exam.id}>
                    {exam.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">제목</span>
              <input className="input" value={form.title} onChange={(event) => updateField("title", event.target.value)} />
            </label>
            <div className="form-grid two">
              <label>
                <span className="label">문제 순서</span>
                <input className="input" type="number" min={0} value={form.display_order} onChange={(event) => updateField("display_order", event.target.value)} />
              </label>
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
                  <th style={{ width: 105 }}>공개</th>
                  <th>입력</th>
                  <th>출력</th>
                  <th style={{ width: 150 }}>작업</th>
                </tr>
              </thead>
              <tbody>
                {testcases.length === 0 && (
                  <tr>
                    <td colSpan={4}>등록된 테스트케이스가 없습니다.</td>
                  </tr>
                )}
                {testcases.map((testcase) => (
                  <tr key={testcase.id}>
                    <td>
                      <label className="testcase-visibility">
                        <input
                          type="checkbox"
                          checked={testcase.is_public}
                          onChange={(event) => updateTestcase(testcase.id, "is_public", event.target.checked)}
                        />
                        <span>{testcase.is_public ? "공개" : "비공개"}</span>
                      </label>
                    </td>
                    <td>
                      <textarea
                        className="textarea testcase-textarea"
                        value={testcase.input_data}
                        onChange={(event) => updateTestcase(testcase.id, "input_data", event.target.value)}
                        aria-label="테스트케이스 입력"
                      />
                    </td>
                    <td>
                      <textarea
                        className="textarea testcase-textarea"
                        value={testcase.output_data}
                        onChange={(event) => updateTestcase(testcase.id, "output_data", event.target.value)}
                        aria-label="테스트케이스 출력"
                      />
                    </td>
                    <td>
                      <div className="testcase-actions">
                        <button
                          className="btn primary"
                          type="button"
                          onClick={() => handleSaveTestcase(testcase)}
                          disabled={savingTestcaseId === testcase.id || deletingTestcaseId === testcase.id}
                        >
                          {savingTestcaseId === testcase.id ? "저장 중" : "저장"}
                        </button>
                        <button
                          className="btn danger"
                          type="button"
                          onClick={() => handleDeleteTestcase(testcase)}
                          disabled={savingTestcaseId === testcase.id || deletingTestcaseId === testcase.id}
                        >
                          {deletingTestcaseId === testcase.id ? "삭제 중" : "삭제"}
                        </button>
                      </div>
                    </td>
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
