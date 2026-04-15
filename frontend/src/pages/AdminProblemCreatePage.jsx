import { useState } from "react";
import { useNavigate } from "react-router-dom";

import client, { API_BASE_URL } from "../api/client";

const initialForm = {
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
  const navigate = useNavigate();

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const problemResponse = await client.post("/problems", {
        title: form.title,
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
        requests.push(client.post(`/problems/${problemId}/testcases`, { input_data: form.public_input, output_data: form.public_output, is_public: true }));
      }
      if (form.hidden_input || form.hidden_output) {
        requests.push(client.post(`/problems/${problemId}/testcases`, { input_data: form.hidden_input, output_data: form.hidden_output, is_public: false }));
      }
      if (bulkFile) {
        const uploadData = new FormData();
        uploadData.append("file", bulkFile);
        requests.push(client.post(`/problems/${problemId}/testcases/bulk-upload`, uploadData, { headers: { "Content-Type": "multipart/form-data" } }));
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
        <h1 className="section-title">문제 생성</h1>
        <form className="form-grid" onSubmit={handleSubmit}>
          <label><span className="label">제목</span><input className="input" value={form.title} onChange={(e) => updateField("title", e.target.value)} /></label>
          <label><span className="label">문제 설명</span><textarea className="textarea" value={form.description} onChange={(e) => updateField("description", e.target.value)} /></label>
          <label><span className="label">입력 설명</span><textarea className="textarea" value={form.input_description} onChange={(e) => updateField("input_description", e.target.value)} /></label>
          <label><span className="label">출력 설명</span><textarea className="textarea" value={form.output_description} onChange={(e) => updateField("output_description", e.target.value)} /></label>
          <div className="form-grid two">
            <label><span className="label">시간 제한(ms)</span><input className="input" type="number" value={form.time_limit_ms} onChange={(e) => updateField("time_limit_ms", e.target.value)} /></label>
            <label><span className="label">메모리 제한(MB)</span><input className="input" type="number" value={form.memory_limit_mb} onChange={(e) => updateField("memory_limit_mb", e.target.value)} /></label>
          </div>
          <label><span className="label">예제 입력</span><textarea className="textarea" value={form.sample_input} onChange={(e) => updateField("sample_input", e.target.value)} /></label>
          <label><span className="label">예제 출력</span><textarea className="textarea" value={form.sample_output} onChange={(e) => updateField("sample_output", e.target.value)} /></label>

          <div className="notice">
            <strong>대량 테스트케이스 업로드</strong>
            <p style={{ marginBottom: 10 }}>CSV/XLSX 파일 하나에 여러 테스트케이스를 넣을 수 있습니다.</p>
            <div className="button-row" style={{ marginTop: 0 }}>
              <a className="btn" href={`${API_BASE_URL}/testcase-templates/template.csv`} target="_blank" rel="noreferrer">CSV 템플릿</a>
              <a className="btn" href={`${API_BASE_URL}/testcase-templates/template.xlsx`} target="_blank" rel="noreferrer">Excel 템플릿</a>
            </div>
            <input className="file-input" type="file" accept=".csv,.xlsx" onChange={(event) => setBulkFile(event.target.files?.[0] || null)} />
            <div className="muted" style={{ marginTop: 8 }}>선택된 파일: {bulkFile ? bulkFile.name : "없음"}</div>
          </div>

          <div className="form-grid two">
            <label><span className="label">공개 테스트케이스 입력</span><textarea className="textarea" value={form.public_input} onChange={(e) => updateField("public_input", e.target.value)} /></label>
            <label><span className="label">공개 테스트케이스 출력</span><textarea className="textarea" value={form.public_output} onChange={(e) => updateField("public_output", e.target.value)} /></label>
          </div>
          <div className="form-grid two">
            <label><span className="label">비공개 테스트케이스 입력</span><textarea className="textarea" value={form.hidden_input} onChange={(e) => updateField("hidden_input", e.target.value)} /></label>
            <label><span className="label">비공개 테스트케이스 출력</span><textarea className="textarea" value={form.hidden_output} onChange={(e) => updateField("hidden_output", e.target.value)} /></label>
          </div>

          {error && <p className="error-text">{error}</p>}
          <div className="button-row">
            <button className="btn primary" type="submit" disabled={saving}>{saving ? "저장 중..." : "문제 생성"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
