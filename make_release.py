"""Create a Windows sharing bundle from a strict allowlist, never from the whole checkout."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
PAGE = "心动曲线.html"
RUNTIME = (
    "start.bat", "launch.py", "pyproject.toml", "uv.lock", PAGE,
    "app/main.py", "app/api/analyze.py", "app/api/export.py", "app/api/kline.py",
    "app/api/upload.py", "app/schemas/analyze.py", "app/services/deepseek.py",
    "app/services/exporter.py", "app/services/kline_generator.py", "app/services/parser.py",
    "app/services/relation.py", "app/services/task_manager.py",
)
LAUNCHER = "开启AI精读.cmd"


def package():
    dest = ROOT / "心动曲线-分享版.zip"
    i = 1
    while dest.exists():
        i += 1
        dest = ROOT / f"心动曲线-分享版-{i}.zip"
    for name in (*RUNTIME, LAUNCHER):
        if not (ROOT / name).is_file():
            raise FileNotFoundError(name)
    with ZipFile(dest, "x", ZIP_DEFLATED, compresslevel=9) as out:
        out.write(ROOT / PAGE, PAGE)
        script = (ROOT / LAUNCHER).read_text("utf-8")
        script = script.replace(r"%~dp0start.bat", r"%~dp0runtime\start.bat")
        assert r"runtime\start.bat" in script
        out.writestr(LAUNCHER, script.replace("\n", "\r\n").encode())
        for name in RUNTIME:
            out.write(ROOT / name, "runtime/" + name)
    with ZipFile(dest) as check:
        assert check.testzip() is None
        assert check.read(PAGE) == check.read("runtime/" + PAGE)
    print(dest)


if __name__ == "__main__":
    package()
