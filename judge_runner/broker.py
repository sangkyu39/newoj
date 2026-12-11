"""Judge broker: the only OJ component that can talk to the Docker daemon.

The celery worker sends {language, mode, source, stdin, limits} over an internal
network. This service validates the request and starts a sandbox container
with fixed security options. The worker never touches the Docker socket, so a
compromised worker or backend cannot create arbitrary (e.g. privileged or
host-mounted) containers.
"""

import hmac
import io
import json
import os
import tarfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import docker
from docker.errors import DockerException

TOKEN = os.environ["JUDGE_BROKER_TOKEN"].encode()
IMAGES = {
    "python": os.environ.get("JUDGE_PYTHON_IMAGE", "oj-judge-python:latest"),
    "c": os.environ.get("JUDGE_C_IMAGE", "oj-judge-c:latest"),
}
RUNNERS = {"python": "/runner/run_python.sh", "c": "/runner/run_c.sh"}
SOURCE_NAMES = {"python": "main.py", "c": "main.c"}
MODES = {"python": {"run"}, "c": {"compile", "run"}}

CPU_LIMIT = float(os.environ.get("JUDGE_CPU_LIMIT", "1.0"))
PIDS_LIMIT = int(os.environ.get("JUDGE_PIDS_LIMIT", "64"))
TMPFS_SIZE = os.environ.get("JUDGE_TMPFS_SIZE", "64m")
MAX_BODY = 4 * 1024 * 1024
MAX_OUTPUT = 1024 * 1024
MAX_PARALLEL = int(os.environ.get("JUDGE_MAX_PARALLEL", "4"))

client = docker.from_env()
slots = threading.BoundedSemaphore(MAX_PARALLEL)


class BadRequest(Exception):
    pass


def _clamp_int(value, low, high, name):
    if not isinstance(value, int) or isinstance(value, bool):
        raise BadRequest(f"{name} must be an integer")
    return max(low, min(high, value))


def _tar(files: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as tar:
        for name, text in files.items():
            data = text.encode("utf-8")
            info = tarfile.TarInfo(name=name)
            info.size = len(data)
            info.mode = 0o644
            info.uid = info.gid = 10001
            tar.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def run_job(job: dict) -> dict:
    language = job.get("language")
    if language not in IMAGES:
        raise BadRequest("unsupported language")
    mode = job.get("mode")
    if mode not in MODES[language]:
        raise BadRequest("unsupported mode")
    source = job.get("source")
    stdin = job.get("stdin", "")
    if not isinstance(source, str) or not isinstance(stdin, str):
        raise BadRequest("source and stdin must be strings")
    time_limit_ms = _clamp_int(job.get("time_limit_ms"), 100, 10_000, "time_limit_ms")
    memory_limit_mb = _clamp_int(job.get("memory_limit_mb"), 32, 1024, "memory_limit_mb")

    if mode == "compile":
        wait_s = max(time_limit_ms / 1000 + 5, 10)
    else:
        wait_s = max(time_limit_ms / 1000 + 2, 5)

    files = {SOURCE_NAMES[language]: source, "stdin.txt": stdin}

    with slots:
        container = None
        try:
            # Security options are fixed here; nothing in the request can change them.
            container = client.containers.create(
                image=IMAGES[language],
                command=["/bin/sh", RUNNERS[language], mode],
                network_disabled=True,
                security_opt=["no-new-privileges"],
                cap_drop=["ALL"],
                privileged=False,
                working_dir="/workspace",
                mem_limit=f"{memory_limit_mb}m",
                memswap_limit=f"{memory_limit_mb}m",
                cpu_period=100000,
                cpu_quota=int(CPU_LIMIT * 100000),
                pids_limit=PIDS_LIMIT,
                tmpfs={"/tmp": f"size={TMPFS_SIZE}"},
                ulimits=[
                    docker.types.Ulimit(name="fsize", soft=64 * 1024 * 1024, hard=64 * 1024 * 1024),
                    docker.types.Ulimit(name="nofile", soft=256, hard=256),
                ],
                log_config=docker.types.LogConfig(type="json-file", config={"max-size": "4m", "max-file": "1"}),
                environment={"TIME_LIMIT_MS": str(time_limit_ms)},
                user="sandbox",
                tty=False,
                labels={"oj.judge": "1"},
            )
            container.put_archive("/workspace", _tar(files))
            container.start()
            try:
                result = container.wait(timeout=wait_s)
                exit_code = int(result["StatusCode"])
            except Exception:
                # Hard wall-clock limit even if the in-container timeout fails.
                exit_code = 124
            stdout = container.logs(stdout=True, stderr=False)[:MAX_OUTPUT].decode("utf-8", errors="ignore")
            stderr = container.logs(stdout=False, stderr=True)[:MAX_OUTPUT].decode("utf-8", errors="ignore")
            return {"exit_code": exit_code, "stdout": stdout, "stderr": stderr}
        finally:
            if container is not None:
                try:
                    container.remove(force=True)
                except DockerException:
                    pass


class Handler(BaseHTTPRequestHandler):
    server_version = "judge-broker"

    def _send(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._send(200, {"status": "ok"})
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/run":
            return self._send(404, {"error": "not found"})
        auth = self.headers.get("Authorization", "").encode()
        if not hmac.compare_digest(auth, b"Bearer " + TOKEN):
            return self._send(401, {"error": "unauthorized"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self._send(400, {"error": "bad length"})
        if length <= 0 or length > MAX_BODY:
            return self._send(413, {"error": "body too large"})
        try:
            job = json.loads(self.rfile.read(length))
            if not isinstance(job, dict):
                raise BadRequest("body must be an object")
            return self._send(200, run_job(job))
        except (BadRequest, json.JSONDecodeError) as exc:
            return self._send(400, {"error": str(exc)})
        except DockerException as exc:
            return self._send(502, {"error": f"docker error: {exc}"})

    def log_message(self, fmt, *args):
        print(f"{self.address_string()} {fmt % args}", flush=True)


if __name__ == "__main__":
    ThreadingHTTPServer.daemon_threads = True
    ThreadingHTTPServer(("0.0.0.0", 9000), Handler).serve_forever()
