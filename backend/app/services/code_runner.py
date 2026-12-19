import ast
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from app.core.config import settings
from app.core.metrics import CODE_EXECUTIONS_TOTAL

# Guardrail against obviously dangerous imports in local subprocess execution.
# Production deployments should run this service inside Docker/gVisor/Firecracker isolation.
BLOCKED_IMPORTS = {
    "os",
    "subprocess",
    "shutil",
    "socket",
    "urllib",
    "requests",
    "httpx",
    "pathlib",
    "ctypes",
    "multiprocessing",
    "signal",
    "pty",
}

BLOCKED_CALLS = {"eval", "exec", "open", "__import__", "compile", "input"}


def _check_python_safety(code: str) -> str | None:
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        return f"SyntaxError on line {exc.lineno}: {exc.msg}"

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = alias.name.split(".")[0]
                if root in BLOCKED_IMPORTS:
                    return f"Security policy: import '{root}' is disabled in the interview sandbox."
        elif isinstance(node, ast.ImportFrom) and node.module:
            root = node.module.split(".")[0]
            if root in BLOCKED_IMPORTS:
                return f"Security policy: import from '{root}' is disabled in the interview sandbox."
        elif isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            if node.func.id in BLOCKED_CALLS:
                return f"Security policy: call to '{node.func.id}()' is disabled in the interview sandbox."
    return None


def _snake_to_camel(name: str) -> str:
    parts = name.split("_")
    return parts[0] + "".join(p.capitalize() for p in parts[1:])


def run_python_tests(
    code: str,
    entry_function: str,
    test_cases: list[dict[str, Any]],
) -> dict[str, Any]:
    safety_error = _check_python_safety(code)
    if safety_error:
        CODE_EXECUTIONS_TOTAL.labels(language="python", status="blocked").inc()
        return {
            "status": "error",
            "language": "python",
            "passed_count": 0,
            "total_count": len(test_cases),
            "runtime_ms": 0.0,
            "stdout": "",
            "stderr": safety_error,
            "results": [],
        }

    harness = """
import io
import json
import sys
import time
import contextlib
import traceback

MARKER = "__CODEPULSE_RESULT__"

def _run():
    user_code = sys.argv[1]
    entry_name = sys.argv[2]
    cases = json.loads(sys.argv[3])

    ns = {}
    captured_out = io.StringIO()
    start_all = time.perf_counter()
    results = []
    passed = 0

    try:
        with contextlib.redirect_stdout(captured_out):
            exec(compile(user_code, "<solution>", "exec"), ns)
    except Exception:
        print(MARKER + json.dumps({
            "status": "error",
            "passed_count": 0,
            "total_count": len(cases),
            "runtime_ms": round((time.perf_counter() - start_all) * 1000, 2),
            "stdout": captured_out.getvalue()[:4000],
            "stderr": traceback.format_exc()[-3000:],
            "results": [],
        }))
        return

    fn = ns.get(entry_name)
    if not callable(fn):
        print(MARKER + json.dumps({
            "status": "error",
            "passed_count": 0,
            "total_count": len(cases),
            "runtime_ms": round((time.perf_counter() - start_all) * 1000, 2),
            "stdout": captured_out.getvalue()[:4000],
            "stderr": f"Function '{entry_name}' was not found. Keep the starter function signature.",
            "results": [],
        }))
        return

    if not cases:
        print(MARKER + json.dumps({
            "status": "passed",
            "passed_count": 0,
            "total_count": 0,
            "runtime_ms": round((time.perf_counter() - start_all) * 1000, 2),
            "stdout": captured_out.getvalue()[:4000],
            "stderr": "",
            "results": [],
        }))
        return

    for idx, case in enumerate(cases, start=1):
        args = case.get("args", [])
        expected = case.get("expected")
        t0 = time.perf_counter()
        err = None
        actual = None
        ok = False
        try:
            with contextlib.redirect_stdout(captured_out):
                actual = fn(*json.loads(json.dumps(args)))
            ok = actual == expected
            if ok:
                passed += 1
        except Exception as exc:
            err = f"{type(exc).__name__}: {exc}"
        rt = round((time.perf_counter() - t0) * 1000, 3)
        results.append({
            "index": idx,
            "input_preview": json.dumps(args)[:120],
            "expected": json.dumps(expected)[:120],
            "actual": json.dumps(actual, default=str)[:120] if err is None else "Error",
            "passed": ok,
            "runtime_ms": rt,
            "error": err,
        })

    total_rt = round((time.perf_counter() - start_all) * 1000, 2)
    status = "passed" if passed == len(cases) else ("partial" if passed > 0 else "failed")
    print(MARKER + json.dumps({
        "status": status,
        "passed_count": passed,
        "total_count": len(cases),
        "runtime_ms": total_rt,
        "stdout": captured_out.getvalue()[:4000],
        "stderr": "",
        "results": results,
    }))

if __name__ == "__main__":
    _run()
"""

    t_start = time.perf_counter()
    with tempfile.TemporaryDirectory() as tmpdir:
        runner_path = Path(tmpdir) / "runner.py"
        runner_path.write_text(harness, encoding="utf-8")
        try:
            proc = subprocess.run(
                [sys.executable, "-I", str(runner_path), code, entry_function, json.dumps(test_cases)],
                capture_output=True,
                text=True,
                timeout=settings.CODE_EXECUTION_TIMEOUT_SECONDS,
                cwd=tmpdir,
            )
        except subprocess.TimeoutExpired:
            CODE_EXECUTIONS_TOTAL.labels(language="python", status="timeout").inc()
            return {
                "status": "timeout",
                "language": "python",
                "passed_count": 0,
                "total_count": len(test_cases),
                "runtime_ms": settings.CODE_EXECUTION_TIMEOUT_SECONDS * 1000.0,
                "stdout": "",
                "stderr": f"Execution timed out after {settings.CODE_EXECUTION_TIMEOUT_SECONDS}s (check for infinite loops).",
                "results": [],
            }

    marker = "__CODEPULSE_RESULT__"
    if marker in proc.stdout:
        payload_str = proc.stdout.split(marker, 1)[1].strip()
        try:
            data = json.loads(payload_str)
            data["language"] = "python"
            CODE_EXECUTIONS_TOTAL.labels(language="python", status=data["status"]).inc()
            return data
        except json.JSONDecodeError:
            pass

    CODE_EXECUTIONS_TOTAL.labels(language="python", status="error").inc()
    return {
        "status": "error",
        "language": "python",
        "passed_count": 0,
        "total_count": len(test_cases),
        "runtime_ms": round((time.perf_counter() - t_start) * 1000, 2),
        "stdout": proc.stdout[: settings.CODE_EXECUTION_MAX_OUTPUT_CHARS],
        "stderr": proc.stderr[: settings.CODE_EXECUTION_MAX_OUTPUT_CHARS] or "Unknown execution error",
        "results": [],
    }


def run_js_tests(
    code: str,
    entry_function: str,
    test_cases: list[dict[str, Any]],
) -> dict[str, Any]:
    camel_name = _snake_to_camel(entry_function)
    cleaned_code = code.replace("export function", "function").replace("export const", "const")
    harness = f"""
const cases = {json.dumps(test_cases)};
const startAll = performance.now();
const logs = [];
const origLog = console.log;
console.log = (...a) => logs.push(a.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' '));
let fn;
try {{
  {cleaned_code}
  fn = (typeof {camel_name} === 'function') ? {camel_name} : (typeof {entry_function} === 'function' ? {entry_function} : null);
}} catch (err) {{
  origLog("__CODEPULSE_RESULT__" + JSON.stringify({{
    status: "error", passed_count: 0, total_count: cases.length,
    runtime_ms: +(performance.now() - startAll).toFixed(2),
    stdout: logs.join("\\n"), stderr: String(err.stack || err), results: []
  }}));
  process.exit(0);
}}
if (!fn) {{
  origLog("__CODEPULSE_RESULT__" + JSON.stringify({{
    status: "error", passed_count: 0, total_count: cases.length,
    runtime_ms: +(performance.now() - startAll).toFixed(2),
    stdout: logs.join("\\n"), stderr: "Expected function '{camel_name}' or '{entry_function}'.", results: []
  }}));
  process.exit(0);
}}
const results = [];
let passed = 0;
for (let i = 0; i < cases.length; i++) {{
  const c = cases[i];
  const t0 = performance.now();
  let actual, err = null, ok = false;
  try {{
    actual = fn(...JSON.parse(JSON.stringify(c.args)));
    ok = JSON.stringify(actual) === JSON.stringify(c.expected);
    if (ok) passed++;
  }} catch (e) {{
    err = String(e);
  }}
  results.push({{
    index: i + 1,
    input_preview: JSON.stringify(c.args).slice(0, 120),
    expected: JSON.stringify(c.expected).slice(0, 120),
    actual: err ? "Error" : JSON.stringify(actual).slice(0, 120),
    passed: ok,
    runtime_ms: +(performance.now() - t0).toFixed(3),
    error: err
  }});
}}
const status = passed === cases.length ? "passed" : (passed > 0 ? "partial" : "failed");
origLog("__CODEPULSE_RESULT__" + JSON.stringify({{
  status, passed_count: passed, total_count: cases.length,
  runtime_ms: +(performance.now() - startAll).toFixed(2),
  stdout: logs.join("\\n").slice(0, 4000), stderr: "", results
}}));
"""
    with tempfile.TemporaryDirectory() as tmpdir:
        runner = Path(tmpdir) / "runner.js"
        runner.write_text(harness, encoding="utf-8")
        try:
            proc = subprocess.run(
                ["node", str(runner)],
                capture_output=True,
                text=True,
                timeout=settings.CODE_EXECUTION_TIMEOUT_SECONDS,
                cwd=tmpdir,
            )
        except FileNotFoundError:
            return {
                "status": "error",
                "language": "javascript",
                "passed_count": 0,
                "total_count": len(test_cases),
                "runtime_ms": 0.0,
                "stdout": "",
                "stderr": "Node.js runtime not available on server; switch to Python to run tests.",
                "results": [],
            }
        except subprocess.TimeoutExpired:
            CODE_EXECUTIONS_TOTAL.labels(language="javascript", status="timeout").inc()
            return {
                "status": "timeout",
                "language": "javascript",
                "passed_count": 0,
                "total_count": len(test_cases),
                "runtime_ms": settings.CODE_EXECUTION_TIMEOUT_SECONDS * 1000.0,
                "stdout": "",
                "stderr": f"Execution timed out after {settings.CODE_EXECUTION_TIMEOUT_SECONDS}s.",
                "results": [],
            }

    marker = "__CODEPULSE_RESULT__"
    if marker in proc.stdout:
        try:
            data = json.loads(proc.stdout.split(marker, 1)[1].strip())
            data["language"] = "javascript"
            CODE_EXECUTIONS_TOTAL.labels(language="javascript", status=data["status"]).inc()
            return data
        except json.JSONDecodeError:
            pass

    CODE_EXECUTIONS_TOTAL.labels(language="javascript", status="error").inc()
    return {
        "status": "error",
        "language": "javascript",
        "passed_count": 0,
        "total_count": len(test_cases),
        "runtime_ms": 0.0,
        "stdout": proc.stdout[:4000],
        "stderr": proc.stderr[:4000] or "JavaScript execution failed",
        "results": [],
    }


def execute_code(
    code: str,
    language: str,
    entry_function: str = "solution",
    test_cases: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    cases = test_cases or []
    lang = language.lower()
    if lang == "python":
        return run_python_tests(code, entry_function, cases)
    if lang == "javascript":
        return run_js_tests(code, entry_function, cases)
    if lang == "typescript":
        # Note: TypeScript annotations aren't executed directly in plain node without stripping.
        return {
            "status": "error",
            "language": "typescript",
            "passed_count": 0,
            "total_count": len(cases),
            "runtime_ms": 0.0,
            "stdout": "",
            "stderr": (
                "Direct TypeScript execution is available via Docker/ts-node worker. "
                "Switch editor language to Python or JavaScript to run live test cases now, "
                "or submit to the AI Coach / Code Review Lab for full TypeScript analysis."
            ),
            "results": [],
        }
    return {
        "status": "error",
        "language": language,
        "passed_count": 0,
        "total_count": len(cases),
        "runtime_ms": 0.0,
        "stdout": "",
        "stderr": f"Sandbox runner supports Python & JavaScript. Unsupported language: {language}",
        "results": [],
    }
