# Python verification

| Check | Status | Evidence |
|---|---|---|
| Python interpreter | BLOCKED | `python`, `py`, and `pip` were not found. |
| Python project compatibility | PASS | `pyproject.toml` allows Python `>=3.12,<3.15`; Python 3.13 is the Docker image version. Interpreter runtime is separately BLOCKED. |
| Dependency installation / `pip check` | BLOCKED | No interpreter/pip available. |
| Pytest | BLOCKED | Six tests exist in `apps/ai-service/tests/test_rag.py`; none were executed in this environment. |
| FastAPI/DB integration and ML training | NOT VERIFIED | No service startup, database, provider call, benchmark, or training experiment was run. |

Install Python 3.13 x64 using [the official Windows installer](https://www.python.org/downloads/windows/), enable PATH, and verify `py -3.13 --version`. Then from `apps/ai-service`:

```powershell
py -3.13 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -e ".[test]"
python -m pip check
python -m pytest -v
```

No dependency versions were changed in this pass. Optional deep-learning dependencies are a separate extra.
