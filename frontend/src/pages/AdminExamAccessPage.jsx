import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import client from "../api/client";

export default function AdminExamAccessPage() {
  const { examId } = useParams();
  const [exam, setExam] = useState(null);
  const [users, setUsers] = useState([]);
  const [selectedUserIds, setSelectedUserIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    async function fetchAccess() {
      try {
        const [examResponse, accessResponse] = await Promise.all([
          client.get(`/exams/${examId}`),
          client.get(`/exams/${examId}/access`),
        ]);
        setExam(examResponse.data);
        setUsers(accessResponse.data.users);
        setSelectedUserIds(new Set(accessResponse.data.selected_user_ids));
      } catch (err) {
        setError(err.response?.data?.detail || "공개 대상 정보를 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    }

    fetchAccess();
  }, [examId]);

  function toggleUser(userId) {
    setSelectedUserIds((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
    setSuccess("");
  }

  function selectAllUsers() {
    setSelectedUserIds(new Set(users.map((user) => user.id)));
    setSuccess("");
  }

  function clearAllUsers() {
    setSelectedUserIds(new Set());
    setSuccess("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await client.put(`/exams/${examId}/access`, { user_ids: [...selectedUserIds] });
      setSelectedUserIds(new Set(response.data.selected_user_ids));
      setSuccess("공개 대상을 저장했습니다.");
    } catch (err) {
      setError(err.response?.data?.detail || "공개 대상을 저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="page">Loading...</div>;

  return (
    <div className="page">
      <section className="form-card card">
        <div className="panel-header">
          <div>
            <h1 className="section-title">시험 공개 대상</h1>
            <p className="muted">{exam?.name || "시험"} · {selectedUserIds.size}명 선택</p>
          </div>
          <Link className="btn" to={`/admin/exams/${examId}/edit`}>시험 수정</Link>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          {users.length === 0 ? (
            <div className="notice"><p>선택할 일반 사용자가 없습니다.</p></div>
          ) : (
            <>
              <div className="access-selection-actions">
                <button className="btn" type="button" onClick={selectAllUsers} disabled={selectedUserIds.size === users.length}>
                  전체 선택
                </button>
                <button className="btn" type="button" onClick={clearAllUsers} disabled={selectedUserIds.size === 0}>
                  전체 해제
                </button>
              </div>
              <div className="access-user-list">
                {users.map((user) => (
                  <label key={user.id} className="access-user-item">
                    <input type="checkbox" checked={selectedUserIds.has(user.id)} onChange={() => toggleUser(user.id)} />
                    <span>{user.nickname} <span className="muted">({user.username})</span></span>
                  </label>
                ))}
              </div>
            </>
          )}
          {error && <p className="error-text">{error}</p>}
          {success && <p className="success-text">{success}</p>}
          <div className="button-row">
            <button className="btn primary" type="submit" disabled={saving}>{saving ? "저장 중..." : "공개 대상 저장"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
