import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import client from "../api/client";

export default function ProblemListPage() {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchProblems() {
      try {
        const response = await client.get("/problems");
        setProblems(response.data);
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load problems");
      } finally {
        setLoading(false);
      }
    }

    fetchProblems();
  }, []);

  return (
    <div className="page">
      <section className="hero-card card" style={{ marginBottom: 20 }}>
        <h1 className="section-title">문제 목록</h1>
        <p className="muted">백준 스타일의 기본 문제집 화면입니다. 문제를 열고 바로 제출할 수 있습니다.</p>
      </section>

      {loading && <p>Loading...</p>}
      {error && <p className="error-text">{error}</p>}

      {!loading && !error && (
        <table className="list-table">
          <thead>
            <tr>
              <th style={{ width: 90 }}>번호</th>
              <th>제목</th>
              <th style={{ width: 170 }}>시간 제한</th>
              <th style={{ width: 170 }}>메모리 제한</th>
            </tr>
          </thead>
          <tbody>
            {problems.length === 0 && (
              <tr>
                <td colSpan={4}>등록된 문제가 없습니다.</td>
              </tr>
            )}
            {problems.map((problem) => (
              <tr key={problem.id}>
                <td>{problem.id}</td>
                <td><Link to={`/problems/${problem.id}`}>{problem.title}</Link></td>
                <td>{problem.time_limit_ms} ms</td>
                <td>{problem.memory_limit_mb} MB</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
