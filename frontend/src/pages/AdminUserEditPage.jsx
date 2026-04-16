import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import client from "../api/client";
import { getStoredUser, setStoredUser } from "../lib/auth";

export default function AdminUserEditPage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", nickname: "", password: "", is_admin: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchUser() {
      try {
        const response = await client.get(`/admin/users/${userId}`);
        setForm({
          username: response.data.username,
          nickname: response.data.nickname,
          password: "",
          is_admin: response.data.is_admin,
        });
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load user");
      } finally {
        setLoading(false);
      }
    }

    fetchUser();
  }, [userId]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload = {
        username: form.username.trim(),
        nickname: form.nickname.trim(),
        is_admin: form.is_admin,
      };
      if (form.password.trim()) {
        payload.password = form.password;
      }

      const response = await client.put(`/admin/users/${userId}`, payload);
      const currentUser = getStoredUser();
      if (currentUser && currentUser.id === response.data.id) {
        setStoredUser(response.data);
        window.location.assign("/admin/users");
        return;
      }
      navigate("/admin/users");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to update user");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm("이 사용자를 삭제하시겠습니까?");
    if (!confirmed) {
      return;
    }

    try {
      await client.delete(`/admin/users/${userId}`);
      navigate("/admin/users");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to delete user");
    }
  }

  if (loading) {
    return <div className="page">Loading...</div>;
  }

  return (
    <div className="page">
      <section className="form-card card">
        <h1 className="section-title">사용자 수정</h1>
        <form className="form-grid" onSubmit={handleSubmit}>
          <label>
            <span className="label">아이디</span>
            <input className="input" value={form.username} onChange={(event) => updateField("username", event.target.value)} />
          </label>
          <label>
            <span className="label">닉네임</span>
            <input className="input" value={form.nickname} onChange={(event) => updateField("nickname", event.target.value)} />
          </label>
          <label>
            <span className="label">새 비밀번호</span>
            <input className="input" type="password" value={form.password} onChange={(event) => updateField("password", event.target.value)} />
          </label>
          <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input type="checkbox" checked={form.is_admin} onChange={(event) => updateField("is_admin", event.target.checked)} />
            <span>관리자 권한</span>
          </label>

          {error && <p className="error-text">{error}</p>}

          <div className="button-row">
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "저장 중..." : "저장"}
            </button>
            <button className="btn danger" type="button" onClick={handleDelete}>
              삭제
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
