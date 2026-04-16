import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import client from "../api/client";

export default function AdminUserListPage() {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchUsers() {
      try {
        const response = await client.get("/admin/users");
        setUsers(response.data);
      } catch (err) {
        setError(err.response?.data?.detail || "Failed to load users");
      } finally {
        setLoading(false);
      }
    }

    fetchUsers();
  }, []);

  return (
    <div className="page">
      <section className="form-card card">
        <h1 className="section-title">사용자 관리</h1>
        {loading && <p>Loading...</p>}
        {error && <p className="error-text">{error}</p>}

        {!loading && !error && (
          <table className="list-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>아이디</th>
                <th>닉네임</th>
                <th>관리자</th>
                <th>수정</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.id}</td>
                  <td>{user.username}</td>
                  <td>{user.nickname}</td>
                  <td>{user.is_admin ? "Y" : "N"}</td>
                  <td>
                    <Link to={`/admin/users/${user.id}/edit`}>수정</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
