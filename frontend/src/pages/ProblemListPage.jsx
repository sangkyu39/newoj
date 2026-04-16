import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import client from "../api/client";
import Pagination from "../components/Pagination";

const PAGE_SIZE = 20;

export default function ProblemListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [problems, setProblems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const page = Number(searchParams.get("page") || "1");

  useEffect(() => {
    async function fetchProblems() {
      setLoading(true);
      try {
        const response = await client.get("/problems", {
          params: {
            page,
            page_size: PAGE_SIZE,
          },
        });
        setProblems(response.data.items);
        setTotal(response.data.total);
        setError("");
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load problems");
      } finally {
        setLoading(false);
      }
    }

    fetchProblems();
  }, [page]);

  function handlePageChange(nextPage) {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    setSearchParams(next);
  }

  return (
    <div className="page">
      {loading && <p>Loading...</p>}
      {error && <p className="error-text">{error}</p>}

      {!loading && !error && (
        <>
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
                <tr
                  key={problem.id}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      navigate(`/problems/${problem.id}`);
                    }
                  }}
                  tabIndex={0}
                  style={{ cursor: "pointer" }}
                >
                  <td onClick={() => navigate(`/problems/${problem.id}`)}>{problem.id}</td>
                  <td onClick={() => navigate(`/problems/${problem.id}`)}>{problem.title}</td>
                  <td onClick={() => navigate(`/problems/${problem.id}`)}>{problem.time_limit_ms} ms</td>
                  <td onClick={() => navigate(`/problems/${problem.id}`)}>{problem.memory_limit_mb} MB</td>
                </tr>
              ))}
            </tbody>
          </table>

          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={handlePageChange} />
        </>
      )}
    </div>
  );
}
