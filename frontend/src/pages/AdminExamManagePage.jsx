import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../api/client";
import "./AdminExamManagePage.css";

export default function AdminExamManagePage() {
  const [exams, setExams] = useState([]);
  const [problems, setProblems] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [selectedProblemIds, setSelectedProblemIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draggedProblemId, setDraggedProblemId] = useState(null);
  const [dropTargetProblemId, setDropTargetProblemId] = useState(null);
  const [moveDropdownOpen, setMoveDropdownOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  function getErrorMessage(err, fallback) {
    const detail = err?.response?.data?.detail;

    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail)) {
      return detail
        .map((item) => item?.msg || item?.message || JSON.stringify(item))
        .join("\n");
    }

    if (detail && typeof detail === "object") {
      return detail.message || detail.msg || JSON.stringify(detail);
    }

    return err?.message || fallback;
  }

  function sortProblems(items) {
    return [...items].sort((left, right) => {
      if (left.display_order !== right.display_order) {
        return left.display_order - right.display_order;
      }
      return left.id - right.id;
    });
  }

  // 시험 목록과 문제 목록 조회
  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const [examsRes, problemsRes] = await Promise.all([
          client.get("/exams", { params: { page: 1, page_size: 100 } }),
          client.get("/problems", { params: { page: 1, page_size: 100 } }),
        ]);
        setExams(examsRes.data.items);
        setProblems(sortProblems(problemsRes.data.items));
        setError("");
      } catch (err) {
        setError(getErrorMessage(err, "Failed to load data"));
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  // 시험별 문제 필터링
  const filteredProblems = selectedExamId === null 
    ? problems.filter(p => p.exam_id === null || p.exam_id === undefined)
    : problems.filter(p => p.exam_id === selectedExamId);

  // 문제 선택/해제
  function toggleProblemSelection(problemId) {
    const newSelection = new Set(selectedProblemIds);
    if (newSelection.has(problemId)) {
      newSelection.delete(problemId);
    } else {
      newSelection.add(problemId);
    }
    setSelectedProblemIds(newSelection);
  }

  // 모든 문제 선택
  function selectAllProblems() {
    const newSelection = new Set(filteredProblems.map(p => p.id));
    setSelectedProblemIds(newSelection);
  }

  // 모든 문제 선택 해제
  function deselectAllProblems() {
    setSelectedProblemIds(new Set());
  }

  // 드래그 시작
  function handleDragStart(problemId) {
    setError("");
    setDraggedProblemId(problemId);
  }

  // 드래그 오버
  function handleDragOver(event) {
    event.preventDefault();
  }

  // 드롭
  async function handleDrop(targetExamId) {
    if (!draggedProblemId) return;

    setUpdating(true);
    try {
      const sourceProblem = problems.find((problem) => problem.id === draggedProblemId);
      const targetItems = sortProblems(
        problems.filter((problem) => problem.exam_id === targetExamId && problem.id !== draggedProblemId)
      );
      const nextDisplayOrder = targetItems.length;

      await client.put(`/problems/${draggedProblemId}`, {
        exam_id: targetExamId,
        display_order: nextDisplayOrder,
      });

      setProblems((prev) =>
        sortProblems(
          prev.map((problem) =>
            problem.id === draggedProblemId
              ? { ...problem, exam_id: targetExamId, display_order: nextDisplayOrder }
              : problem
          )
        )
      );

      if (sourceProblem && sourceProblem.exam_id !== targetExamId) {
        const reorderedSourceItems = sortProblems(
          problems.filter(
            (problem) => problem.exam_id === sourceProblem.exam_id && problem.id !== draggedProblemId
          )
        );

        await Promise.all(
          reorderedSourceItems.map((problem, index) =>
            client.put(`/problems/${problem.id}`, { display_order: index })
          )
        );

        setProblems((prev) =>
          sortProblems(
            prev.map((problem, index) =>
              problem.exam_id === sourceProblem.exam_id && problem.id !== draggedProblemId
                ? { ...problem, display_order: reorderedSourceItems.findIndex((item) => item.id === problem.id) }
                : problem
            )
          )
        );
      }

      setSelectedProblemIds(new Set());
    } catch (err) {
      setError(getErrorMessage(err, "Failed to move problem"));
    } finally {
      setDraggedProblemId(null);
      setDropTargetProblemId(null);
      setUpdating(false);
    }
  }

  async function reorderProblem(targetProblemId) {
    if (!draggedProblemId || draggedProblemId === targetProblemId) return;

    const draggedProblem = problems.find((problem) => problem.id === draggedProblemId);
    const targetProblem = problems.find((problem) => problem.id === targetProblemId);

    if (!draggedProblem || !targetProblem || draggedProblem.exam_id !== targetProblem.exam_id) {
      return;
    }

    setUpdating(true);
    try {
      const currentItems = sortProblems(
        problems.filter((problem) => problem.exam_id === draggedProblem.exam_id)
      );
      const reordered = currentItems.filter((problem) => problem.id !== draggedProblemId);
      const targetIndex = reordered.findIndex((problem) => problem.id === targetProblemId);
      reordered.splice(targetIndex, 0, draggedProblem);

      await Promise.all(
        reordered.map((problem, index) =>
          client.put(`/problems/${problem.id}`, { display_order: index })
        )
      );

      setProblems((prev) =>
        sortProblems(
          prev.map((problem) => {
            const nextIndex = reordered.findIndex((item) => item.id === problem.id);
            if (nextIndex === -1) {
              return problem;
            }
            return { ...problem, display_order: nextIndex };
          })
        )
      );
      setSelectedProblemIds(new Set());
    } catch (err) {
      setError(getErrorMessage(err, "Failed to reorder problems"));
    } finally {
      setDraggedProblemId(null);
      setDropTargetProblemId(null);
      setUpdating(false);
    }
  }

  // 선택된 문제들을 시험으로 이동
  async function moveProblemsToExam(targetExamId) {
    if (selectedProblemIds.size === 0) {
      alert("선택된 문제가 없습니다.");
      return;
    }

    const confirmed = window.confirm(
      `${selectedProblemIds.size}개의 문제를 이동하시겠습니까?`
    );
    if (!confirmed) return;

    setUpdating(true);
    try {
      const selectedItems = sortProblems(
        problems.filter((problem) => selectedProblemIds.has(problem.id))
      );
      const currentTargetItems = sortProblems(
        problems.filter((problem) => problem.exam_id === targetExamId && !selectedProblemIds.has(problem.id))
      );

      await Promise.all(
        selectedItems.map((problem, index) =>
          client.put(`/problems/${problem.id}`, {
            exam_id: targetExamId,
            display_order: currentTargetItems.length + index,
          })
        )
      );

      // 문제 목록 업데이트
      setProblems((prev) =>
        sortProblems(
          prev.map((p) =>
            selectedProblemIds.has(p.id)
              ? {
                  ...p,
                  exam_id: targetExamId,
                  display_order:
                    currentTargetItems.length + selectedItems.findIndex((item) => item.id === p.id),
                }
              : p
          )
        )
      );
      setSelectedProblemIds(new Set());
    } catch (err) {
      setError(getErrorMessage(err, "Failed to move problems"));
    } finally {
      setUpdating(false);
    }
  }

  // 선택된 문제들 삭제
  async function deleteSelectedProblems() {
    if (selectedProblemIds.size === 0) {
      alert("선택된 문제가 없습니다.");
      return;
    }

    const confirmed = window.confirm(
      `${selectedProblemIds.size}개의 문제를 삭제하시겠습니까? 제출 기록도 함께 삭제됩니다.`
    );
    if (!confirmed) return;

    setUpdating(true);
    try {
      // 각 문제 삭제
      await Promise.all(
        Array.from(selectedProblemIds).map((problemId) =>
          client.delete(`/problems/${problemId}`)
        )
      );

      // 문제 목록 업데이트
      setProblems((prev) =>
        prev.filter((p) => !selectedProblemIds.has(p.id))
      );
      setSelectedProblemIds(new Set());
    } catch (err) {
      setError(getErrorMessage(err, "Failed to delete problems"));
    } finally {
      setUpdating(false);
    }
  }

  // 선택된 문제들을 지정되지 않은 것으로 변경
  async function unassignProblems() {
    if (selectedProblemIds.size === 0) {
      alert("선택된 문제가 없습니다.");
      return;
    }

    setUpdating(true);
    try {
      const selectedItems = sortProblems(
        problems.filter((problem) => selectedProblemIds.has(problem.id))
      );
      const unassignedCount = problems.filter(
        (problem) =>
          !selectedProblemIds.has(problem.id) &&
          (problem.exam_id === null || problem.exam_id === undefined)
      ).length;

      await Promise.all(
        selectedItems.map((problem, index) =>
          client.put(`/problems/${problem.id}`, {
            exam_id: null,
            display_order: unassignedCount + index,
          })
        )
      );

      setProblems((prev) =>
        sortProblems(
          prev.map((p) =>
            selectedProblemIds.has(p.id)
              ? {
                  ...p,
                  exam_id: null,
                  display_order:
                    unassignedCount + selectedItems.findIndex((item) => item.id === p.id),
                }
              : p
          )
        )
      );
      setSelectedProblemIds(new Set());
    } catch (err) {
      setError(getErrorMessage(err, "Failed to unassign problems"));
    } finally {
      setUpdating(false);
    }
  }

  if (loading) {
    return <div className="page">Loading...</div>;
  }

  return (
    <div className="page">
      <div className="exam-manager-header">
        <h1>시험 & 문제 관리</h1>
        <div className="button-row">
          <Link to="/admin/exams" className="btn">
            시험 목록·수정
          </Link>
          <Link to="/admin/exams/create" className="btn primary">
            시험 생성
          </Link>
        </div>
      </div>

      {error && <p className="error-text">{error}</p>}

      <div className="exam-manager-container">
        {/* 왼쪽 패널: 시험 목록 */}
        <div className="exam-panel">
          <h2>시험</h2>
          <div className="exam-list">
            {/* 지정되지 않은 문제 */}
            <div
              className={`exam-item ${selectedExamId === null ? "active" : ""}`}
              onClick={() => setSelectedExamId(null)}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(null)}
            >
              <span className="exam-icon">📄</span>
              <span className="exam-name">지정되지 않은 문제</span>
              <span className="exam-count">
                {problems.filter(p => p.exam_id === null || p.exam_id === undefined).length}
              </span>
            </div>

            {/* 시험 목록 */}
            {exams.map((exam) => (
              <div
                key={exam.id}
                className={`exam-item ${selectedExamId === exam.id ? "active" : ""}`}
                onClick={() => setSelectedExamId(exam.id)}
                onDragOver={handleDragOver}
                onDrop={() => handleDrop(exam.id)}
              >
                <span className="exam-icon">📁</span>
                <span className="exam-name">{exam.name}</span>
                <span className={`exam-visibility-status ${exam.is_public ? "public" : "private"}`}>
                  {exam.is_public ? "전체 공개" : "비공개"}
                </span>
                <span className="exam-count">
                  {problems.filter(p => p.exam_id === exam.id).length}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 오른쪽 패널: 문제 목록 */}
        <div className="problems-panel">
          <div className="problems-header">
            <h2>
              {selectedExamId === null
                ? "지정되지 않은 문제"
                : exams.find(e => e.id === selectedExamId)?.name}
            </h2>
            <div className="problems-actions">
              {filteredProblems.length > 0 && (
                <button
                  className="btn small"
                  onClick={selectedProblemIds.size === filteredProblems.length ? deselectAllProblems : selectAllProblems}
                >
                  {selectedProblemIds.size === filteredProblems.length ? "모두 해제" : "모두 선택"}
                </button>
              )}
            </div>
          </div>

          {/* 문제 목록 */}
          <div className="problems-list">
            {filteredProblems.length === 0 ? (
              <div className="empty-state">
                <p>문제가 없습니다.</p>
              </div>
            ) : (
              <div className="problems-scroll">
                {filteredProblems.map((problem) => (
                  <div
                    key={problem.id}
                    className={`problem-item ${
                      selectedProblemIds.has(problem.id) ? "selected" : ""
                    } ${draggedProblemId === problem.id ? "dragging" : ""} ${
                      dropTargetProblemId === problem.id ? "drop-target" : ""
                    }`}
                    draggable
                    onClick={() => toggleProblemSelection(problem.id)}
                    onDragStart={() => handleDragStart(problem.id)}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDropTargetProblemId(problem.id);
                    }}
                    onDragLeave={() => {
                      setDropTargetProblemId((current) => (current === problem.id ? null : current));
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      reorderProblem(problem.id);
                    }}
                    onDragEnd={() => {
                      setDraggedProblemId(null);
                      setDropTargetProblemId(null);
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedProblemIds.has(problem.id)}
                      onChange={() => toggleProblemSelection(problem.id)}
                      onClick={(e) => e.stopPropagation()}
                    />
                    <span className="drag-handle" aria-hidden="true">
                      ⠿
                    </span>
                    <span className="problem-id">{problem.id}</span>
                    <span className="problem-title">{problem.title}</span>
                    <span className="problem-meta">
                      {problem.time_limit_ms}ms / {problem.memory_limit_mb}MB
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 선택된 문제 관리 도구 */}
          {selectedProblemIds.size > 0 && (
            <div className="selection-toolbar">
              <div className="selection-info">
                {selectedProblemIds.size}개 선택
              </div>
              <div className="selection-actions">
                {selectedExamId !== null && (
                  <button
                    className="btn small"
                    onClick={unassignProblems}
                    disabled={updating}
                  >
                    지정 해제
                  </button>
                )}
                {exams.length > 0 && (
                  <div className={`move-dropdown ${moveDropdownOpen ? "open" : ""}`}>
                    <button
                      className="btn small"
                      type="button"
                      disabled={updating || exams.length === 0}
                      onClick={() => setMoveDropdownOpen((current) => !current)}
                    >
                      시험으로 이동 ▼
                    </button>
                    {moveDropdownOpen && (
                      <div className="dropdown-menu">
                        <button
                          className="dropdown-item"
                          type="button"
                          onClick={() => {
                            setMoveDropdownOpen(false);
                            moveProblemsToExam(null);
                          }}
                          disabled={updating}
                        >
                          지정 해제
                        </button>
                        {exams.map((exam) => (
                          <button
                            key={exam.id}
                            className="dropdown-item"
                            type="button"
                            onClick={() => {
                              setMoveDropdownOpen(false);
                              moveProblemsToExam(exam.id);
                            }}
                            disabled={updating}
                          >
                            {exam.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <button
                  className="btn small danger"
                  onClick={deleteSelectedProblems}
                  disabled={updating}
                >
                  삭제
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
