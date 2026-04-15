import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import client from "./api/client";
import AdminProblemCreatePage from "./pages/AdminProblemCreatePage";
import AdminProblemEditPage from "./pages/AdminProblemEditPage";
import LoginPage from "./pages/LoginPage";
import ProblemDetailPage from "./pages/ProblemDetailPage";
import ProblemListPage from "./pages/ProblemListPage";
import SubmissionResultPage from "./pages/SubmissionResultPage";
import { clearToken, getStoredUser, getToken, setStoredUser } from "./lib/auth";

function ProtectedAdminRoute({ currentUser, children }) {
  const location = useLocation();
  if (!currentUser) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!currentUser.is_admin) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(getStoredUser());

  useEffect(() => {
    async function hydrateUser() {
      const token = getToken();
      if (!token) {
        return;
      }
      try {
        const response = await client.get("/auth/me");
        setCurrentUser(response.data);
        setStoredUser(response.data);
      } catch {
        clearToken();
        setCurrentUser(null);
      }
    }

    hydrateUser();
  }, []);

  function handleLogout() {
    clearToken();
    setCurrentUser(null);
    navigate("/");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <Link to="/">BOJ Clone</Link>
            <nav className="nav-links">
              <Link to="/">문제</Link>
              {currentUser?.is_admin && <Link to="/admin/problems/new">문제 생성</Link>}
            </nav>
          </div>
          <div className="nav-meta">
            {currentUser ? (
              <>
                <span className="muted">{currentUser.username}{currentUser.is_admin ? " (admin)" : ""}</span>
                <button className="btn" type="button" onClick={handleLogout}>로그아웃</button>
              </>
            ) : (
              <Link className="btn" to="/login">로그인</Link>
            )}
          </div>
        </div>
      </header>

      <Routes>
        <Route path="/" element={<ProblemListPage />} />
        <Route path="/login" element={<LoginPage onLogin={setCurrentUser} />} />
        <Route path="/problems/:problemId" element={<ProblemDetailPage currentUser={currentUser} />} />
        <Route path="/submissions/:submissionId" element={<SubmissionResultPage />} />
        <Route
          path="/admin/problems/new"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminProblemCreatePage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/admin/problems/:problemId/edit"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminProblemEditPage />
            </ProtectedAdminRoute>
          }
        />
      </Routes>
    </div>
  );
}
