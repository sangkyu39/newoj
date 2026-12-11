import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import client from "../api/client";
import Pagination from "../components/Pagination";
import "./AdminExamListPage.css";

const PAGE_SIZE = 20;

function ExamIcon({ name, size = 18 }) {
  const paths = {
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14v3" /></>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    check: <path d="m5 12 4 4L19 6" />,
    reset: <><path d="M3 10a9 9 0 1 1 2 9M3 4v6h6" /></>,
    edit: <><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15v5Z" /></>,
    file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export default function AdminExamListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [exams, setExams] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draftVisibility, setDraftVisibility] = useState({});
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState("");

  const page = Number(searchParams.get("page") || "1");

  useEffect(() => {
    let cancelled = false;
    async function fetchExams() {
      setLoading(true);
      try {
        const response = await client.get("/exams", {
          params: {
            page,
            page_size: PAGE_SIZE,
          },
        });
        if (cancelled) return;
        setExams(response.data.items);
        setTotal(response.data.total);
        setError("");
      } catch (err) {
        if (!cancelled) setError("시험 목록을 불러오지 못했습니다.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchExams();
    return () => { cancelled = true; };
  }, [page]);

  function handlePageChange(nextPage) {
    if (saving) return;
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    setSearchParams(next);
  }

  const pendingCount = Object.keys(draftVisibility).length;

  function changeVisibility(exam, isPublic) {
    setSuccess("");
    setDraftVisibility((current) => {
      const next = { ...current };
      if (isPublic === exam.is_public) {
        delete next[exam.id];
      } else {
        next[exam.id] = isPublic;
      }
      return next;
    });
  }

  function setPageVisibility(isPublic) {
    setSuccess("");
    setDraftVisibility((current) => {
      const next = { ...current };
      for (const exam of exams) {
        if (isPublic === exam.is_public) delete next[exam.id];
        else next[exam.id] = isPublic;
      }
      return next;
    });
  }

  async function saveVisibility() {
    if (saving || pendingCount === 0) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await client.put("/exams/visibility", {
        items: Object.entries(draftVisibility).map(([examId, isPublic]) => ({
          exam_id: Number(examId),
          is_public: isPublic,
        })),
      });
      const saved = new Map(response.data.map((exam) => [exam.id, exam]));
      setExams((current) => current.map((exam) => saved.get(exam.id) || exam));
      setDraftVisibility({});
      setSuccess(`${response.data.length}개 시험의 공개 설정을 저장했습니다.`);
    } catch {
      setError("공개 설정을 저장하지 못했습니다. 변경 사항을 확인하고 다시 저장해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page exam-admin-page">
      <header className="exam-admin-heading">
        <div>
          <div className="exam-admin-title"><h1>시험 관리</h1><span className="exam-total">{total}</span></div>
          <p>시험과 공개 설정을 한곳에서 관리하세요.</p>
        </div>
        <div className="exam-admin-header-actions">
          <button className="exam-icon-button" type="button" aria-label="문제 배치" title="문제 배치" onClick={() => navigate("/admin/exams/manage")}><ExamIcon name="grid" /></button>
          <Link className="btn primary exam-create-button" to="/admin/exams/create"><ExamIcon name="plus" />새 시험</Link>
        </div>
      </header>

      {error && <p className="exam-admin-message error-text" role="alert">{error}</p>}
      {success && <p className="exam-admin-message success" role="status"><ExamIcon name="check" />{success}</p>}

      <section className="exam-admin-card" aria-label="시험 목록과 공개 설정">
        <div className="exam-admin-toolbar">
          <div className="exam-public-guide"><span className="exam-guide-icon"><ExamIcon name="eye" /></span><div><strong>공개 설정</strong><span>공개된 시험은 모든 로그인 사용자가 볼 수 있어요.</span></div></div>
          <div className="exam-bulk-actions">
            <span>일괄 설정</span>
            <div className="exam-button-group">
              <button className="exam-icon-button" type="button" disabled={loading || saving || exams.length === 0} onClick={() => setPageVisibility(true)} aria-label="현재 페이지 모두 체크" title="현재 페이지 모두 공개"><ExamIcon name="eye" /></button>
              <button className="exam-icon-button" type="button" disabled={loading || saving || exams.length === 0} onClick={() => setPageVisibility(false)} aria-label="현재 페이지 모두 해제" title="현재 페이지 모두 비공개"><ExamIcon name="lock" /></button>
            </div>
          </div>
        </div>

        {loading ? <div className="exam-admin-empty" role="status">시험을 불러오는 중…</div> : (
          <div className="exam-admin-table-scroll">
            <table className="list-table exam-admin-table">
              <thead>
                <tr><th>시험명</th><th>현재 상태</th><th>전체 공개</th><th>생성일</th><th><span className="exam-sr-only">수정</span></th></tr>
              </thead>
              <tbody>
                {exams.length === 0 && <tr><td colSpan={5}><div className="exam-admin-empty"><ExamIcon name="file" size={32} /><span>등록된 시험이 없습니다.</span></div></td></tr>}
                {exams.map((exam) => {
                  const changed = Object.hasOwn(draftVisibility, exam.id);
                  return (
                    <tr key={exam.id} className={changed ? "exam-row-changed" : ""}>
                      <td><div className="exam-name-cell"><span className="exam-file-icon"><ExamIcon name="file" size={20} /></span><div><Link to={`/admin/exams/${exam.id}/edit`}>{exam.name}</Link><span className="exam-id-caption">#{exam.id}</span></div></div></td>
                      <td><span className={`exam-state-badge ${exam.is_public ? "is-public" : "is-private"}`}><ExamIcon name={exam.is_public ? "eye" : "lock"} size={14} />{exam.is_public ? "전체 공개" : "비공개"}</span></td>
                      <td>
                        <label className="exam-switch-label">
                          <span className="exam-switch">
                            <input type="checkbox" aria-label={`${exam.name} 전체 공개`} checked={draftVisibility[exam.id] ?? exam.is_public} disabled={saving} onChange={(event) => changeVisibility(exam, event.target.checked)} />
                            <span className="exam-switch-track" aria-hidden="true"><span /></span>
                          </span>
                          {changed && <span className="exam-change-dot" title="저장 전 변경"><span className="exam-sr-only">변경됨</span></span>}
                        </label>
                      </td>
                      <td className="exam-date">{new Date(exam.created_at).toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" })}</td>
                      <td><Link className="exam-icon-button exam-edit-button" to={`/admin/exams/${exam.id}/edit`} aria-label={`${exam.name} 수정`} title="시험 수정"><ExamIcon name="edit" size={17} /></Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <footer className={`exam-admin-savebar ${pendingCount > 0 ? "has-changes" : ""}`}>
          <div className="exam-save-status" role="status"><span className="exam-save-dot" /><span>{pendingCount > 0 ? `${pendingCount}개 시험 변경` : "모든 변경 사항 저장됨"}</span></div>
          <div className="exam-save-actions">
            {pendingCount > 0 && <button className="exam-icon-button" type="button" title="변경 취소" aria-label="변경 취소" disabled={saving} onClick={() => { setDraftVisibility({}); setSuccess(""); }}><ExamIcon name="reset" /></button>}
            <button className="btn primary exam-save-button" type="button" aria-label="공개 설정 저장" disabled={saving || pendingCount === 0} onClick={saveVisibility}><ExamIcon name="check" />{saving ? "저장 중…" : "저장"}</button>
          </div>
        </footer>
      </section>
      {!loading && <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={handlePageChange} />}
    </div>
  );
}
