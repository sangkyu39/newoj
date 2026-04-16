import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import client from "../api/client";
import { setStoredUser, setToken } from "../lib/auth";

export default function LoginPage({ onLogin, embedded = false, redirectTo = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ username: "", nickname: "", password: "" });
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
          username: form.username.trim(),
          nickname: form.nickname.trim(),
          password: form.password,
        });
      }

      const loginResponse = await client.post("/auth/login", {
        username: form.username.trim(),
        password: form.password,
      });
      setToken(loginResponse.data.access_token);

      const meResponse = await client.get("/auth/me");
      setStoredUser(meResponse.data);
      onLogin(meResponse.data);

      navigate(redirectTo || location.state?.from || "/", { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  const content = (
    <section className="auth-card">
      <h1 className="section-title">{mode === "login" ? "로그인" : "회원가입"}</h1>
      <p className="muted">아이디, 닉네임, 비밀번호를 입력해 계정을 만들고 바로 로그인할 수 있습니다.</p>

      <form className="form-grid" onSubmit={handleSubmit}>
        <label>
          <span className="label">아이디</span>
          <input className="input" value={form.username} onChange={(event) => updateField("username", event.target.value)} />
        </label>

        {mode === "register" && (
          <label>
            <span className="label">닉네임</span>
            <input className="input" value={form.nickname} onChange={(event) => updateField("nickname", event.target.value)} />
          </label>
        )}

        <label>
          <span className="label">비밀번호</span>
          <input className="input" type="password" value={form.password} onChange={(event) => updateField("password", event.target.value)} />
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
    </section>
  );

  if (embedded) {
    return content;
  }

  return <div className="page">{content}</div>;
}
