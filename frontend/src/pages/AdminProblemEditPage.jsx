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
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function fetchProblem() {
      try {
        const response = await client.get(`/problems/${problemId}`);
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

  if (loading) {
    return <div className="page">Loading...</div>;
  }

  return (
    <div className="page">
      <section className="form-card card">
        <h1 className="section-title">문제 수정</h1>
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
          {error && <p className="error-text">{error}</p>}
          <div className="button-row">
            <Link className="btn" to={`/problems/${problemId}`}>문제로 돌아가기</Link>
            <button className="btn primary" type="submit" disabled={saving}>{saving ? "저장 중..." : "문제 저장"}</button>
            <button className="btn danger" type="button" onClick={handleDelete}>문제 삭제</button>
          </div>
        </form>
      </section>
    </div>
  );
}
