import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import client from "../api/client";
import { setStoredUser, setToken } from "../lib/auth";

const passwordRequirements = [
  { id: "length", label: "8자 이상", test: (value) => value.length >= 8 },
  { id: "letter", label: "영문 1자 이상", test: (value) => /[A-Za-z]/.test(value) },
  { id: "number", label: "숫자 1자 이상", test: (value) => /\d/.test(value) },
];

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

  const failedPasswordRequirements = passwordRequirements.filter((requirement) => !requirement.test(form.password));
  const passwordIsValid = failedPasswordRequirements.length === 0;

  function parseErrorMessage(err) {
    const detail = err?.response?.data?.detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (typeof first?.msg === "string" && first.msg.trim()) {
        return first.msg;
      }
    }
    return "Authentication failed";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (mode === "register" && !passwordIsValid) {
      setError("비밀번호 조건을 모두 충족해 주세요.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      if (mode === "register") {
        const username = form.username.trim();
        const nickname = form.nickname.trim() || username;
        await client.post("/auth/register", {
          username,
          nickname,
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
      setError(parseErrorMessage(err));
    } finally {
      setForm((prev) => ({ ...prev, password: "" }));
      setLoading(false);
    }
  }

  const content = (
    <section className="auth-card">
      <h1 className="section-title">{mode === "login" ? "로그인" : "회원가입"}</h1>

      <form className="form-grid" onSubmit={handleSubmit} autoComplete="on">
        <label>
          <span className="label">아이디</span>
          <input
            className="input"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={form.username}
            onChange={(event) => updateField("username", event.target.value)}
            required
            minLength={3}
            maxLength={50}
          />
        </label>

        {mode === "register" && (
          <label>
            <span className="label">닉네임</span>
            <input className="input" value={form.nickname} onChange={(event) => updateField("nickname", event.target.value)} placeholder="선택" maxLength={50} />
          </label>
        )}

        <label>
          <span className="label">비밀번호</span>
          <input
            className="input"
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={form.password}
            onChange={(event) => updateField("password", event.target.value)}
            required
            minLength={8}
            maxLength={128}
            aria-invalid={mode === "register" && form.password.length > 0 && !passwordIsValid}
            aria-describedby={mode === "register" ? "password-requirements" : undefined}
          />
        </label>

        {mode === "register" && (
          <div id="password-requirements" className="password-requirements" aria-live="polite">
            <p className="password-requirements-title">안전한 비밀번호 조건</p>
            <ul>
              {passwordRequirements.map((requirement) => {
                const met = requirement.test(form.password);
                return (
                  <li key={requirement.id} className={met ? "met" : "unmet"}>
                    <span aria-hidden="true">{met ? "✓" : "○"}</span> {requirement.label}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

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
