import csv
from io import BytesIO, StringIO

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from openpyxl import Workbook, load_workbook
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user
from app.core.config import get_settings
from app.core.database import get_db
from app.models.problem import Problem
from app.models.testcase import TestCase
from app.models.user import User
from app.schemas.testcase import TestCaseBulkCreateItem, TestCaseBulkCreateResult, TestCaseCreate, TestCaseRead, TestCaseUpdate

router = APIRouter(prefix="/problems/{problem_id}/testcases", tags=["testcases"])
template_router = APIRouter(prefix="/testcase-templates", tags=["testcases"])
settings = get_settings()

TEMPLATE_HEADERS = ["case_name", "input_data", "output_data", "is_public"]
TEMPLATE_ROWS = [
    ["sample_case_1", "1 2", "3", "true"],
    ["hidden_case_1", "10 20", "30", "false"],
]


def _validate_problem(db: Session, problem_id: int) -> None:
    problem = db.query(Problem).filter(Problem.id == problem_id).first()
    if not problem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")


def _normalize_bool(value: str | bool | None) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return False
    return str(value).strip().lower() in {"1", "true", "yes", "y", "public"}


def _bulk_insert_testcases(db: Session, problem_id: int, rows: list[TestCaseBulkCreateItem]) -> list[TestCase]:
    if not rows:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No testcase rows found in file")

    created_items: list[TestCase] = []
    for row in rows:
        testcase = TestCase(
            problem_id=problem_id,
            input_data=row.input_data,
            output_data=row.output_data,
            is_public=row.is_public,
        )
        db.add(testcase)
        created_items.append(testcase)

    db.commit()
    for testcase in created_items:
        db.refresh(testcase)
    return created_items


def _parse_csv_rows(content: bytes) -> list[TestCaseBulkCreateItem]:
    decoded = content.decode("utf-8-sig")
    reader = csv.DictReader(StringIO(decoded))
    required_columns = {"input_data", "output_data"}
    if not reader.fieldnames or not required_columns.issubset(set(reader.fieldnames)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV must include input_data and output_data columns",
        )

    rows: list[TestCaseBulkCreateItem] = []
    for raw_row in reader:
        input_data = (raw_row.get("input_data") or "").strip()
        output_data = (raw_row.get("output_data") or "").strip()
        if not input_data and not output_data:
            continue
        rows.append(
            TestCaseBulkCreateItem(
                case_name=(raw_row.get("case_name") or "").strip() or None,
                input_data=input_data,
                output_data=output_data,
                is_public=_normalize_bool(raw_row.get("is_public")),
            )
        )
    return rows


def _parse_xlsx_rows(content: bytes) -> list[TestCaseBulkCreateItem]:
    workbook = load_workbook(filename=BytesIO(content), data_only=True)
    sheet = workbook.active
    header_cells = [cell.value for cell in next(sheet.iter_rows(min_row=1, max_row=1))]
    headers = [str(value).strip() if value is not None else "" for value in header_cells]
    header_index = {header: idx for idx, header in enumerate(headers)}

    if "input_data" not in header_index or "output_data" not in header_index:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="XLSX must include input_data and output_data columns",
        )

    rows: list[TestCaseBulkCreateItem] = []
    for row in sheet.iter_rows(min_row=2, values_only=True):
        input_data = row[header_index["input_data"]] if header_index["input_data"] < len(row) else None
        output_data = row[header_index["output_data"]] if header_index["output_data"] < len(row) else None
        case_name = row[header_index["case_name"]] if "case_name" in header_index and header_index["case_name"] < len(row) else None
        is_public = row[header_index["is_public"]] if "is_public" in header_index and header_index["is_public"] < len(row) else None

        input_text = "" if input_data is None else str(input_data)
        output_text = "" if output_data is None else str(output_data)
        if not input_text.strip() and not output_text.strip():
            continue

        rows.append(
            TestCaseBulkCreateItem(
                case_name=None if case_name is None else str(case_name),
                input_data=input_text,
                output_data=output_text,
                is_public=_normalize_bool(is_public),
            )
        )
    return rows


@router.post("", response_model=TestCaseRead, status_code=status.HTTP_201_CREATED)
def create_testcase(
    problem_id: int,
    payload: TestCaseCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> TestCase:
    _validate_problem(db, problem_id)

    testcase = TestCase(problem_id=problem_id, **payload.model_dump())
    db.add(testcase)
    db.commit()
    db.refresh(testcase)
    return testcase


@router.get("", response_model=list[TestCaseRead])
def list_testcases(
    problem_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> list[TestCase]:
    _validate_problem(db, problem_id)
    return db.query(TestCase).filter(TestCase.problem_id == problem_id).order_by(TestCase.id.asc()).all()


@router.put("/{testcase_id}", response_model=TestCaseRead)
def update_testcase(
    problem_id: int,
    testcase_id: int,
    payload: TestCaseUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> TestCase:
    _validate_problem(db, problem_id)
    testcase = db.query(TestCase).filter(TestCase.id == testcase_id, TestCase.problem_id == problem_id).first()
    if not testcase:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Testcase not found")

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(testcase, field, value)

    db.add(testcase)
    db.commit()
    db.refresh(testcase)
    return testcase


@router.delete("/{testcase_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_testcase(
    problem_id: int,
    testcase_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> None:
    _validate_problem(db, problem_id)
    testcase = db.query(TestCase).filter(TestCase.id == testcase_id, TestCase.problem_id == problem_id).first()
    if not testcase:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Testcase not found")

    db.delete(testcase)
    db.commit()


@router.post("/bulk-upload", response_model=TestCaseBulkCreateResult, status_code=status.HTTP_201_CREATED)
async def bulk_upload_testcases(
    problem_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
) -> TestCaseBulkCreateResult:
    _validate_problem(db, problem_id)

    filename = (file.filename or "").lower()
    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty")
    if len(content) > settings.max_bulk_upload_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is too large")

    if filename.endswith(".csv"):
        rows = _parse_csv_rows(content)
    elif filename.endswith(".xlsx"):
        rows = _parse_xlsx_rows(content)
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only .csv and .xlsx files are supported")

    created_items = _bulk_insert_testcases(db, problem_id, rows)
    return TestCaseBulkCreateResult(created_count=len(created_items), items=created_items)


@template_router.get("/template.csv")
def download_testcase_csv_template() -> Response:
    buffer = StringIO()
    writer = csv.writer(buffer)
    writer.writerow(TEMPLATE_HEADERS)
    writer.writerows(TEMPLATE_ROWS)
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="testcases_template.csv"'},
    )


@template_router.get("/template.xlsx")
def download_testcase_xlsx_template() -> Response:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "testcases"
    sheet.append(TEMPLATE_HEADERS)
    for row in TEMPLATE_ROWS:
        sheet.append(row)

    stream = BytesIO()
    workbook.save(stream)
    stream.seek(0)
    return Response(
        content=stream.read(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="testcases_template.xlsx"'},
    )
