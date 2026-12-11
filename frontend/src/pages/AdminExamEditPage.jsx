import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import client from "../api/client";

export default function AdminExamEditPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    description: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    async function fetchExam() {
      try {
        const response = await client.get(`/exams/${examId}`);
        setForm({
          name: response.data.name,
          description: response.data.description || "",
        });
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load exam");
      } finally {
        setLoading(false);
      }
    }

    fetchExam();
  }, [examId]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await client.put(`/exams/${examId}`, {
        name: form.name.trim(),
        description: form.description.trim() || null,
      });
      navigate("/admin/exams");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to update exam");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm("이 시험을 삭제하시겠습니까? 이 시험에 속한 문제들의 시험 정보는 제거됩니다.");
    if (!confirmed) {
      return;
    }

    setDeleting(true);
    setError("");

    try {
      await client.delete(`/exams/${examId}`);
      navigate("/admin/exams");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to delete exam");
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
            <h1 className="section-title">시험 수정</h1>
            <p className="muted">시험 정보를 수정합니다.</p>
          </div>
          <div className="button-row">
            <Link className="btn" to="/admin/exams">
              시험 목록
            </Link>
            <button className="btn danger" type="button" onClick={handleDelete} disabled={deleting}>
              {deleting ? "삭제 중..." : "시험 삭제"}
            </button>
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
              {saving ? "저장 중..." : "시험 수정"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
