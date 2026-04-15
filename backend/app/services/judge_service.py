import json
import shutil
import tempfile
import tarfile
from io import BytesIO
from pathlib import Path

import docker
from docker.errors import ContainerError, DockerException, ImageNotFound
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.problem import Problem
from app.models.submission import Submission, SubmissionLanguage, SubmissionStatus
from app.models.testcase import TestCase

settings = get_settings()
docker_client = docker.from_env()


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
        output = docker_client.containers.run(
            image=settings.judge_c_image,
            command=["/bin/sh", "/runner/run_c.sh", "compile"],
            remove=True,
            network_disabled=True,
            working_dir="/workspace",
            volumes={str(work_dir): {"bind": "/workspace", "mode": "rw"}},
            mem_limit=f"{problem.memory_limit_mb}m",
            cpu_period=100000,
            cpu_quota=int(float(settings.judge_cpu_limit) * 100000),
            pids_limit=settings.judge_pids_limit,
            tmpfs={"/tmp": f"size={settings.judge_tmpfs_size}"},
            environment={"TIME_LIMIT_MS": str(problem.time_limit_ms)},
            stderr=True,
            stdout=True,
        )
        _ = output
        return True, None
    except ContainerError as exc:
        detail = exc.stderr.decode("utf-8", errors="ignore").strip() or str(exc)
        return False, detail
    except (ImageNotFound, DockerException) as exc:
        return False, str(exc)


def _run_container(
    image_name: str,
    work_dir: Path,
    command: list[str],
    stdin_data: str,
    time_limit_ms: int,
    memory_limit_mb: int,
) -> tuple[int, str, str]:
    container = None
    try:
        container = docker_client.containers.create(
            image=image_name,
            command=command,
            network_disabled=True,
            working_dir="/workspace",
            mem_limit=f"{memory_limit_mb}m",
            cpu_period=100000,
            cpu_quota=int(float(settings.judge_cpu_limit) * 100000),
            pids_limit=settings.judge_pids_limit,
            tmpfs={"/tmp": f"size={settings.judge_tmpfs_size}"},
            environment={"TIME_LIMIT_MS": str(time_limit_ms)},
            stdin_open=True,
            tty=False,
        )
        archive_stream = BytesIO()
        with tarfile.open(fileobj=archive_stream, mode="w") as tar:
            for file_path in work_dir.iterdir():
                if file_path.is_file():
                    data = file_path.read_bytes()
                    tar_info = tarfile.TarInfo(name=file_path.name)
                    tar_info.size = len(data)
                    tar_info.mode = 0o644
                    tar.addfile(tar_info, BytesIO(data))
        archive_stream.seek(0)
        container.put_archive("/workspace", archive_stream.read())
        container.start()
        socket = container.attach_socket(params={"stdin": 1, "stream": 1, "stdout": 1, "stderr": 1})
        raw_socket = socket._sock
        raw_socket.sendall(stdin_data.encode("utf-8"))
        raw_socket.close()
        result = container.wait(timeout=max((time_limit_ms / 1000) + 2, 5))
        logs = container.logs(stdout=True, stderr=True)
        exit_code = int(result["StatusCode"])
        stdout = logs.decode("utf-8", errors="ignore")
        stderr = ""
        return exit_code, stdout, stderr
    finally:
        if container is not None:
            try:
                container.remove(force=True)
            except DockerException:
                pass


def _execute_testcase(
    work_dir: Path,
    language: SubmissionLanguage,
    testcase: TestCase,
    problem: Problem,
) -> dict:
    image_name = settings.judge_python_image if language == SubmissionLanguage.python else settings.judge_c_image
    runner_script = "/runner/run_python.sh" if language == SubmissionLanguage.python else "/runner/run_c.sh"

    try:
        exit_code, stdout_blob, stderr = _run_container(
            image_name=image_name,
            work_dir=work_dir,
            command=["/bin/sh", runner_script, "run"],
            stdin_data=testcase.input_data,
            time_limit_ms=problem.time_limit_ms,
            memory_limit_mb=problem.memory_limit_mb,
        )
    except DockerException as exc:
        return {
            "status": SubmissionStatus.system_error,
            "stdout": "",
            "stderr": str(exc),
            "time_ms": None,
            "memory_kb": None,
        }

    stderr = stderr.strip()
    stdout_lines = stdout_blob.splitlines()
    meta = {}
    if stdout_lines:
        last_line = stdout_lines[-1]
        try:
            meta = json.loads(last_line)
            stdout = "\n".join(stdout_lines[:-1]).strip()
        except json.JSONDecodeError:
            stdout = stdout_blob.strip()
    else:
        stdout = ""

    if exit_code == 124:
        return {
            "status": SubmissionStatus.time_limit_exceeded,
            "stdout": stdout,
            "stderr": stderr or "Execution timed out",
            "time_ms": meta.get("time_ms", problem.time_limit_ms),
            "memory_kb": meta.get("memory_kb"),
        }

    if exit_code != 0:
        status = SubmissionStatus.memory_limit_exceeded if "memory" in stderr.lower() else SubmissionStatus.runtime_error
        return {
            "status": status,
            "stdout": stdout,
            "stderr": stderr or "Runtime failed",
            "time_ms": meta.get("time_ms"),
            "memory_kb": meta.get("memory_kb"),
        }

    expected = testcase.output_data.strip()
    actual = stdout.strip()
    if actual != expected:
        return {
            "status": SubmissionStatus.wrong_answer,
            "stdout": actual,
            "stderr": stderr,
            "time_ms": meta.get("time_ms"),
            "memory_kb": meta.get("memory_kb"),
        }

    return {
        "status": SubmissionStatus.accepted,
        "stdout": actual,
        "stderr": stderr,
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
    except (DockerException, Exception) as exc:
        return update_submission_status(db, submission, SubmissionStatus.system_error, str(exc))
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
