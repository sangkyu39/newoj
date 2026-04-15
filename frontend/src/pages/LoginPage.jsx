import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import client from "../api/client";
import { setStoredUser, setToken } from "../lib/auth";

export default function LoginPage({ onLogin }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      if (mode === "register") {
        await client.post("/auth/register", {
          username: form.username,
          email: form.email,
          password: form.password,
        });
      }

      const loginResponse = await client.post("/auth/login", {
        email: form.email,
        password: form.password,
      });
      setToken(loginResponse.data.access_token);

      const meResponse = await client.get("/auth/me");
      setStoredUser(meResponse.data);
      onLogin(meResponse.data);

      const redirectTo = location.state?.from || "/";
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <section className="auth-card">
        <h1 className="section-title">{mode === "login" ? "로그인" : "회원가입"}</h1>
        <p className="muted">문제 제출은 로그인 후 가능하고, 문제 생성과 수정은 관리자만 가능합니다.</p>
        <form className="form-grid" onSubmit={handleSubmit}>
          {mode === "register" && (
            <label>
              <span className="label">사용자명</span>
              <input className="input" value={form.username} onChange={(e) => updateField("username", e.target.value)} />
            </label>
          )}
          <label>
            <span className="label">이메일</span>
            <input className="input" type="email" value={form.email} onChange={(e) => updateField("email", e.target.value)} />
          </label>
          <label>
            <span className="label">비밀번호</span>
            <input className="input" type="password" value={form.password} onChange={(e) => updateField("password", e.target.value)} />
          </label>
          {error && <p className="error-text">{error}</p>}
          <div className="button-row">
            <button className="btn primary" type="submit" disabled={loading}>
              {loading ? "처리 중..." : mode === "login" ? "로그인" : "회원가입 후 로그인"}
            </button>
            <button className="btn" type="button" onClick={() => setMode((prev) => (prev === "login" ? "register" : "login"))}>
              {mode === "login" ? "회원가입" : "로그인으로 전환"}
            </button>
          </div>
        </form>
        <div className="notice" style={{ marginTop: 16 }}>
          기본 관리자 계정: <strong>demo@example.com</strong> / <strong>admin1234</strong>
        </div>
      </section>
    </div>
  );
}
