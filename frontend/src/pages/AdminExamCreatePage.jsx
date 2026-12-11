import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import client from "../api/client";

export default function AdminExamCreatePage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const response = await client.post("/exams", {
        name: form.name.trim(),
        description: form.description.trim() || null,
      });
      navigate(`/admin/exams/${response.data.id}/edit`);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to create exam");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <section className="form-card card">
        <div className="panel-header">
          <div>
            <h1 className="section-title">시험 생성</h1>
            <p className="muted">새로운 시험을 생성합니다.</p>
          </div>
          <div className="button-row">
            <Link className="btn" to="/admin/exams">
              시험 목록
            </Link>
          </div>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <section className="admin-section">
            <h2 className="subsection-title">기본 정보</h2>
            <label>
              <span className="label">시험명</span>
              <input
                className="input"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="예: 2024년 1월 정기 시험"
                required
              />
            </label>
            <label>
              <span className="label">설명</span>
              <textarea
                className="textarea"
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
                placeholder="시험에 대한 설명을 입력하세요."
              />
            </label>
          </section>

          {error && <p className="error-text">{error}</p>}

          <div className="toolbar-actions">
            <Link className="btn" to="/admin/exams">
              취소
            </Link>
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "생성 중..." : "시험 생성"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
