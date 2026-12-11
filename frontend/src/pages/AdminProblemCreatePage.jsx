import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import client, { API_BASE_URL } from "../api/client";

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
  public_input: "",
  public_output: "",
  hidden_input: "",
  hidden_output: "",
};

export default function AdminProblemCreatePage() {
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [bulkFile, setBulkFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [exams, setExams] = useState([]);
  const [examsLoading, setExamsLoading] = useState(true);
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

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

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function acceptBulkFile(file) {
    if (!file) {
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".csv") && !lowerName.endsWith(".xlsx")) {
      setError("CSV 또는 XLSX 파일만 업로드할 수 있습니다.");
      return;
    }

    setError("");
    setBulkFile(file);
  }

  function handleDragOver(event) {
    event.preventDefault();
    setDragActive(true);
  }

  function handleDragLeave(event) {
    event.preventDefault();
    setDragActive(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    acceptBulkFile(file);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const problemResponse = await client.post("/problems", {
        exam_id: form.exam_id ? Number(form.exam_id) : null,
        display_order: Number(form.display_order),
        title: form.title.trim(),
        description: form.description,
        input_description: form.input_description,
        output_description: form.output_description,
        time_limit_ms: Number(form.time_limit_ms),
        memory_limit_mb: Number(form.memory_limit_mb),
        sample_input: form.sample_input,
        sample_output: form.sample_output,
      });

      const problemId = problemResponse.data.id;
      const requests = [];

      if (form.public_input || form.public_output) {
        requests.push(
          client.post(`/problems/${problemId}/testcases`, {
            input_data: form.public_input,
            output_data: form.public_output,
            is_public: true,
          })
        );
      }

      if (form.hidden_input || form.hidden_output) {
        requests.push(
          client.post(`/problems/${problemId}/testcases`, {
            input_data: form.hidden_input,
            output_data: form.hidden_output,
            is_public: false,
          })
        );
      }

      if (bulkFile) {
        const uploadData = new FormData();
        uploadData.append("file", bulkFile);
        requests.push(
          client.post(`/problems/${problemId}/testcases/bulk-upload`, uploadData, {
            headers: { "Content-Type": "multipart/form-data" },
          })
        );
      }

      await Promise.all(requests);
      navigate(`/problems/${problemId}`);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to create problem");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <section className="form-card card">
        <div className="panel-header">
          <div>
            <h1 className="section-title">문제 생성</h1>
            <p className="muted">문제 본문과 테스트케이스를 한 번에 등록할 수 있습니다.</p>
          </div>
          <div className="button-row">
            <Link className="btn" to="/">
              문제 목록
            </Link>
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
            <div className="notice">
              <div className="button-row" style={{ marginTop: 0 }}>
                <a className="btn" href={`${API_BASE_URL}/testcase-templates/template.csv`} target="_blank" rel="noreferrer">
                  CSV 템플릿
                </a>
                <a className="btn" href={`${API_BASE_URL}/testcase-templates/template.xlsx`} target="_blank" rel="noreferrer">
                  Excel 템플릿
                </a>
              </div>
              <p style={{ marginTop: 12 }}>드래그 앤 드롭 또는 파일 선택으로 여러 테스트케이스를 한 번에 추가할 수 있습니다.</p>

              <div
                className={`dropzone ${dragActive ? "drag-active" : ""}`}
                onDragOver={handleDragOver}
                onDragEnter={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <strong>{bulkFile ? bulkFile.name : "파일을 여기로 끌어오세요"}</strong>
                <div className="muted" style={{ marginTop: 6 }}>
                  {bulkFile ? "다른 파일을 드롭하면 교체됩니다." : "또는 클릭해서 CSV/XLSX 파일을 선택하세요."}
                </div>
              </div>

              <input
                ref={fileInputRef}
                className="file-input hidden-file-input"
                type="file"
                accept=".csv,.xlsx"
                onChange={(event) => acceptBulkFile(event.target.files?.[0] || null)}
              />
            </div>

            <div className="form-grid two">
              <label>
                <span className="label">공개 테스트케이스 입력</span>
                <textarea className="textarea" value={form.public_input} onChange={(event) => updateField("public_input", event.target.value)} />
              </label>
              <label>
                <span className="label">공개 테스트케이스 출력</span>
                <textarea className="textarea" value={form.public_output} onChange={(event) => updateField("public_output", event.target.value)} />
              </label>
            </div>
            <div className="form-grid two">
              <label>
                <span className="label">비공개 테스트케이스 입력</span>
                <textarea className="textarea" value={form.hidden_input} onChange={(event) => updateField("hidden_input", event.target.value)} />
              </label>
              <label>
                <span className="label">비공개 테스트케이스 출력</span>
                <textarea className="textarea" value={form.hidden_output} onChange={(event) => updateField("hidden_output", event.target.value)} />
              </label>
            </div>
          </section>

          {error && <p className="error-text">{error}</p>}

          <div className="toolbar-actions">
            <Link className="btn" to="/">
              취소
            </Link>
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "생성 중..." : "문제 생성"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
