import json
import shutil
import tempfile
import unicodedata
import re
import urllib.error
import urllib.request
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.problem import Problem
from app.models.submission import Submission, SubmissionLanguage, SubmissionStatus
from app.models.testcase import TestCase

settings = get_settings()


class JudgeBrokerError(Exception):
    """Raised when the judge broker cannot run a job."""


def _broker_run(language: SubmissionLanguage, mode: str, work_dir: Path, stdin_data: str,
                time_limit_ms: int, memory_limit_mb: int) -> tuple[int, str, str]:
    """Ask the judge broker to run one sandboxed container.

    The worker has no Docker socket; only the broker can start containers, and it
    applies fixed security options regardless of what is sent here.
    """
    source_name = "main.py" if language == SubmissionLanguage.python else "main.c"
    payload = json.dumps({
        "language": language.value,
        "mode": mode,
        "source": (work_dir / source_name).read_text(encoding="utf-8"),
        "stdin": stdin_data,
        "time_limit_ms": int(time_limit_ms),
        "memory_limit_mb": int(memory_limit_mb),
    }).encode("utf-8")
    request = urllib.request.Request(
        f"{settings.judge_broker_url.rstrip('/')}/run",
        data=payload,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {settings.judge_broker_token}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=max(time_limit_ms / 1000 + 30, 40)) as response:
            body = json.loads(response.read())
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="ignore")
        raise JudgeBrokerError(f"judge broker returned {exc.code}: {detail}") from exc
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        raise JudgeBrokerError(f"judge broker unavailable: {exc}") from exc
    return int(body["exit_code"]), body.get("stdout", ""), body.get("stderr", "")


def _normalize_output(text: str) -> str:
    normalized = unicodedata.normalize("NFKC", text)
    normalized = normalized.replace("\r\n", "\n").replace("\r", "\n")
    # remove all kinds of trailing unicode whitespace per-line
    lines = [re.sub(r"\s+$", "", line) for line in normalized.split("\n")]

    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()

    return "\n".join(lines)


def _extract_runtime_meta(stdout_blob: str, stderr_blob: str) -> tuple[str, str, dict]:
    stdout = stdout_blob.strip()
    stderr_lines = stderr_blob.splitlines()
    meta: dict = {}

    if stderr_lines:
        last_line = stderr_lines[-1].strip()
        try:
            parsed_meta = json.loads(last_line)
            if isinstance(parsed_meta, dict):
                meta = parsed_meta
                stderr_lines = stderr_lines[:-1]
        except json.JSONDecodeError:
            pass

    stderr = "\n".join(stderr_lines).strip()
    return stdout, stderr, meta


def update_submission_status(
    db: Session,
    submission: Submission,
    status: SubmissionStatus,
    detail: str | None = None,
    execution_time_ms: int | None = None,
    memory_used_kb: int | None = None,
    passed_testcases: int | None = None,
    total_testcases: int | None = None,
    score: int | None = None,
) -> Submission:
    submission.status = status
    submission.result_detail = detail
    submission.execution_time_ms = execution_time_ms
    submission.memory_used_kb = memory_used_kb
    if passed_testcases is not None:
        submission.passed_testcases = passed_testcases
    if total_testcases is not None:
        submission.total_testcases = total_testcases
    if score is not None:
        submission.score = score
    db.add(submission)
    db.commit()
    db.refresh(submission)
    return submission


def _write_submission_file(work_dir: Path, language: SubmissionLanguage, source_code: str) -> None:
    if language == SubmissionLanguage.python:
        (work_dir / "main.py").write_text(source_code, encoding="utf-8")
    elif language == SubmissionLanguage.c:
        (work_dir / "main.c").write_text(source_code, encoding="utf-8")
    else:
        raise ValueError(f"Unsupported language: {language}")


def _compile_if_needed(work_dir: Path, language: SubmissionLanguage, problem: Problem) -> tuple[bool, str | None]:
    if language != SubmissionLanguage.c:
        return True, None

    try:
        exit_code, stdout, stderr = _broker_run(
            language, "compile", work_dir, "", problem.time_limit_ms, problem.memory_limit_mb
        )
    except JudgeBrokerError as exc:
        return False, str(exc)
    if exit_code != 0:
        logs = (stdout + stderr).strip()
        return False, logs or "Compilation failed"
    return True, None


def _execute_testcase(
    work_dir: Path,
    language: SubmissionLanguage,
    testcase: TestCase,
    problem: Problem,
) -> dict:
    try:
        exit_code, stdout_blob, stderr = _broker_run(
            language,
            "run",
            work_dir,
            testcase.input_data,
            problem.time_limit_ms,
            problem.memory_limit_mb,
        )
    except JudgeBrokerError as exc:
        return {
            "status": SubmissionStatus.system_error,
            "stdout": "",
            "stderr": str(exc),
            "time_ms": None,
            "memory_kb": None,
        }

    stdout, stderr, meta = _extract_runtime_meta(stdout_blob, stderr)

    if exit_code == 124:
        return {
            "status": SubmissionStatus.time_limit_exceeded,
            "stdout": stdout,
            "stderr": stderr or "Execution timed out",
            "input_data": testcase.input_data,
            "expected_output": _normalize_output(testcase.output_data),
            "actual_output": _normalize_output(stdout),
            "time_ms": meta.get("time_ms", problem.time_limit_ms),
            "memory_kb": meta.get("memory_kb"),
        }

    if exit_code != 0:
        status = SubmissionStatus.memory_limit_exceeded if "memory" in stderr.lower() else SubmissionStatus.runtime_error
        return {
            "status": status,
            "stdout": stdout,
            "stderr": stderr or "Runtime failed",
            "input_data": testcase.input_data,
            "expected_output": _normalize_output(testcase.output_data),
            "actual_output": _normalize_output(stdout),
            "time_ms": meta.get("time_ms"),
            "memory_kb": meta.get("memory_kb"),
        }

    expected = _normalize_output(testcase.output_data)
    actual = _normalize_output(stdout)
    if actual != expected:
        return {
            "status": SubmissionStatus.wrong_answer,
            "stdout": actual,
            "stderr": stderr,
            "input_data": testcase.input_data,
            "expected_output": expected,
            "actual_output": actual,
            "time_ms": meta.get("time_ms"),
            "memory_kb": meta.get("memory_kb"),
        }

    return {
        "status": SubmissionStatus.accepted,
        "stdout": actual,
        "stderr": stderr,
        "input_data": testcase.input_data,
        "expected_output": expected,
        "actual_output": actual,
        "time_ms": meta.get("time_ms"),
        "memory_kb": meta.get("memory_kb"),
    }


def judge_submission(db: Session, submission_id: int) -> Submission:
    submission = db.query(Submission).filter(Submission.id == submission_id).first()
    if not submission:
        raise ValueError("Submission not found")

    problem = db.query(Problem).filter(Problem.id == submission.problem_id).first()
    if not problem:
        return update_submission_status(db, submission, SubmissionStatus.system_error, "Problem not found")

    testcases = (
        db.query(TestCase)
        .filter(TestCase.problem_id == submission.problem_id)
        .order_by(TestCase.id.asc())
        .all()
    )
    if not testcases:
        return update_submission_status(db, submission, SubmissionStatus.system_error, "No testcases registered")

    total_testcases = len(testcases)
    update_submission_status(
        db,
        submission,
        SubmissionStatus.judging,
        "Judging started",
        passed_testcases=0,
        total_testcases=total_testcases,
        score=0,
    )

    base_dir = Path(settings.judge_base_dir)
    base_dir.mkdir(parents=True, exist_ok=True)
    temp_dir = Path(tempfile.mkdtemp(prefix=f"submission_{submission.id}_", dir=base_dir))

    try:
        _write_submission_file(temp_dir, submission.language, submission.source_code)

        compiled, compile_error = _compile_if_needed(temp_dir, submission.language, problem)
        if not compiled:
            return update_submission_status(
                db,
                submission,
                SubmissionStatus.compile_error,
                compile_error,
                passed_testcases=0,
                total_testcases=total_testcases,
                score=0,
            )

        max_time_ms = 0
        max_memory_kb = 0
        passed_count = 0
        case_results: list[dict] = []
        first_failure_status: SubmissionStatus | None = None

        for testcase in testcases:
            case_result = _execute_testcase(temp_dir, submission.language, testcase, problem)
            case_results.append(
                {
                    "testcase_id": testcase.id,
                    "status": case_result["status"].value,
                    "input_data": case_result.get("input_data"),
                    "expected_output": case_result.get("expected_output"),
                    "actual_output": case_result.get("actual_output"),
                    "stderr": case_result.get("stderr"),
                    "stdout": case_result.get("stdout"),
                }
            )

            if case_result.get("time_ms"):
                max_time_ms = max(max_time_ms, int(case_result["time_ms"]))
            if case_result.get("memory_kb"):
                max_memory_kb = max(max_memory_kb, int(case_result["memory_kb"]))

            if case_result["status"] == SubmissionStatus.accepted:
                passed_count += 1
            elif first_failure_status is None:
                first_failure_status = case_result["status"]

        final_status = SubmissionStatus.accepted if passed_count == total_testcases else first_failure_status or SubmissionStatus.wrong_answer
        score = int((passed_count / total_testcases) * 100) if total_testcases else 0

        return update_submission_status(
            db,
            submission,
            final_status,
            json.dumps(case_results, ensure_ascii=False),
            max_time_ms or None,
            max_memory_kb or None,
            passed_testcases=passed_count,
            total_testcases=total_testcases,
            score=score,
        )
    except Exception as exc:
        return update_submission_status(db, submission, SubmissionStatus.system_error, str(exc))
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
