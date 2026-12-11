import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";

import client from "./api/client";
import AdminExamCreatePage from "./pages/AdminExamCreatePage";
import AdminExamEditPage from "./pages/AdminExamEditPage";
import AdminExamListPage from "./pages/AdminExamListPage";
import AdminExamManagePage from "./pages/AdminExamManagePage";
import AdminProblemCreatePage from "./pages/AdminProblemCreatePage";
import AdminProblemEditPage from "./pages/AdminProblemEditPage";
import AdminSubmissionListPage from "./pages/AdminSubmissionListPage";
import AdminUserEditPage from "./pages/AdminUserEditPage";
import AdminUserListPage from "./pages/AdminUserListPage";
import LoginPage from "./pages/LoginPage";
import ExamSelectPage from "./pages/ExamSelectPage";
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

  function handleLogin(user) {
    setCurrentUser(user);
    setStoredUser(user);
  }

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
            <Link to="/">Online-Judge</Link>
            <nav className="nav-links">
              <Link to="/">시험</Link>
              {currentUser?.is_admin && <Link to="/admin/exams">시험 관리</Link>}
              {currentUser?.is_admin && <Link to="/admin/problems/new">문제 생성</Link>}
              {currentUser?.is_admin && <Link to="/admin/submissions">제출 기록</Link>}
              {currentUser?.is_admin && <Link to="/admin/users">사용자 관리</Link>}
            </nav>
          </div>
          <div className="nav-meta">
            {currentUser ? (
              <>
                <span className="muted">
                  {currentUser.nickname} ({currentUser.username})
                  {currentUser.is_admin ? " / admin" : ""}
                </span>
                <button className="btn" type="button" onClick={handleLogout}>
                  로그아웃
                </button>
              </>
            ) : (
              <Link className="btn" to="/login">
                로그인
              </Link>
            )}
          </div>
        </div>
      </header>

      <Routes>
        <Route path="/" element={<ExamSelectPage currentUser={currentUser} />} />
        <Route path="/exams/:examId" element={<ProblemListPage />} />
        <Route path="/login" element={<LoginPage onLogin={handleLogin} />} />
        <Route
          path="/problems/:problemId"
          element={<ProblemDetailPage currentUser={currentUser} onLogin={handleLogin} />}
        />
        <Route path="/submissions/:submissionId" element={<SubmissionResultPage currentUser={currentUser} />} />
        <Route
          path="/admin/exams"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminExamListPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/admin/exams/manage"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminExamManagePage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/admin/exams/create"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminExamCreatePage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/admin/exams/:examId/edit"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminExamEditPage />
            </ProtectedAdminRoute>
          }
        />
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
        <Route
          path="/admin/submissions"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminSubmissionListPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminUserListPage />
            </ProtectedAdminRoute>
          }
        />
        <Route
          path="/admin/users/:userId/edit"
          element={
            <ProtectedAdminRoute currentUser={currentUser}>
              <AdminUserEditPage />
            </ProtectedAdminRoute>
          }
        />
      </Routes>
    </div>
  );
}
