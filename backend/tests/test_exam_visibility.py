import asyncio
import json
import unittest

from fastapi import FastAPI, Request
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.deps import get_current_user, get_optional_current_user
from app.api.exam import router as exam_router
from app.api.problem import router as problem_router
from app.core.database import Base, get_db
from app.models import Exam, Problem, User


class ExamVisibilityTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.admin = User(username="admin", email="admin@example.com", is_admin=True)
        self.student = User(username="student", email="student@example.com")
        self.first = Exam(name="First")
        self.second = Exam(name="Second")
        self.db.add_all([self.admin, self.student, self.first, self.second])
        self.db.flush()
        # A former individual grant must no longer allow private exam access.
        self.first.visible_users.append(self.student)
        self.problem = Problem(exam_id=self.first.id, title="Problem", description="",
                               input_description="", output_description="", sample_input="", sample_output="")
        self.db.add(self.problem)
        self.db.commit()
        self.app = FastAPI()
        self.app.include_router(exam_router)
        self.app.include_router(problem_router)

        def current_user(request: Request):
            return {"admin": self.admin, "student": self.student}.get(request.headers.get("x-test-user"))

        self.app.dependency_overrides[get_db] = lambda: self.db
        self.app.dependency_overrides[get_current_user] = current_user
        self.app.dependency_overrides[get_optional_current_user] = current_user

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def request(self, method, path, user="admin", payload=None):
        async def run():
            messages = []
            body = json.dumps(payload).encode() if payload is not None else b""
            async def receive():
                return {"type": "http.request", "body": body, "more_body": False}
            async def send(message):
                messages.append(message)
            await self.app({"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
                            "method": method, "scheme": "http", "path": path, "raw_path": path.encode(),
                            "query_string": b"", "root_path": "",
                            "headers": [(b"content-type", b"application/json"), (b"x-test-user", user.encode())],
                            "client": ("test", 1), "server": ("test", 80)}, receive, send)
            status = next(m["status"] for m in messages if m["type"] == "http.response.start")
            response = b"".join(m.get("body", b"") for m in messages if m["type"] == "http.response.body")
            return status, json.loads(response) if response else None
        return asyncio.run(run())

    def save(self, items, user="admin"):
        return self.request("PUT", "/exams/visibility", user, {"items": items})

    def test_bulk_publish_and_unpublish(self):
        items = [{"exam_id": exam.id, "is_public": True} for exam in [self.first, self.second]]
        status, response = self.save(items)
        self.assertEqual(status, 200)
        self.assertTrue(all(exam["is_public"] for exam in response))
        self.assertEqual(self.request("GET", "/exams", "student")[1]["total"], 2)
        self.assertEqual(self.request("GET", f"/problems/{self.problem.id}", "student")[0], 200)
        self.assertEqual(self.request("GET", f"/exams/{self.first.id}", "anonymous")[0], 403)
        status, _ = self.save([{"exam_id": self.first.id, "is_public": False}])
        self.assertEqual(status, 200)
        self.assertEqual(self.request("GET", "/exams", "student")[1]["total"], 1)
        self.assertEqual(self.request("GET", f"/problems/{self.problem.id}", "student")[0], 403)
        self.assertEqual(self.request("GET", f"/exams/{self.first.id}", "student")[0], 403)
        self.assertEqual(self.request("GET", f"/exams/{self.first.id}")[0], 200)

    def test_default_private_ignores_individual_grants(self):
        self.assertFalse(self.first.is_public)
        self.assertEqual(self.request("GET", "/exams", "student")[1]["items"], [])
        self.assertEqual(self.request("GET", f"/problems/{self.problem.id}", "student")[0], 403)
        self.assertEqual(self.request("GET", "/exams", "anonymous")[1]["total"], 0)
        self.assertEqual(self.request("GET", "/exams")[1]["total"], 2)

    def test_missing_exam_does_not_partially_save(self):
        status, _ = self.save([{"exam_id": self.first.id, "is_public": True},
                               {"exam_id": 999999, "is_public": True}])
        self.assertEqual(status, 404)
        self.db.refresh(self.first)
        self.assertFalse(self.first.is_public)

    def test_duplicate_and_empty_batch_rejected(self):
        item = {"exam_id": self.first.id, "is_public": True}
        self.assertEqual(self.save([item, item])[0], 400)
        self.assertEqual(self.save([])[0], 422)

    def test_student_cannot_save(self):
        self.assertEqual(self.save([{"exam_id": self.first.id, "is_public": True}], "student")[0], 403)
        self.db.refresh(self.first)
        self.assertFalse(self.first.is_public)

    def test_editing_exam_preserves_visibility(self):
        self.save([{"exam_id": self.first.id, "is_public": True}])
        status, response = self.request("PUT", f"/exams/{self.first.id}", payload={"name": "Renamed"})
        self.assertEqual(status, 200)
        self.assertTrue(response["is_public"])

    def test_individual_access_api_removed(self):
        path = f"/exams/{self.first.id}/access"
        self.assertEqual(self.request("GET", path)[0], 404)
        self.assertEqual(self.request("PUT", path, payload={"user_ids": [self.student.id]})[0], 404)


if __name__ == "__main__":
    unittest.main()
