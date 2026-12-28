"""Сборка ZIP помощника с явным списком файлов, без данных и SSH-ключей."""

import argparse
import re
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = {
    "LICENSE": "LICENSE",
    "README.txt": "tools/portable_login/README.txt",
    "start-windows.cmd": "tools/portable_login/start-windows.cmd",
    "start-macos.command": "tools/portable_login/start-macos.command",
    "start-linux.sh": "tools/portable_login/start-linux.sh",
    "tools/login_portable.py": "tools/login_portable.py",
    "tools/login_computer.py": "tools/login_computer.py",
    "fetcher.py": "fetcher.py",
    "core.py": "core.py",
}


def build(output, ref=None):
    if ref and not re.fullmatch(r"v\d{1,4}\.\d{1,4}\.\d{1,4}", ref):
        raise ValueError("Укажите тег вида v0.30.3.")
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, source in FILES.items():
            body = (subprocess.check_output(["git", "show", f"{ref}:{source}"], cwd=ROOT)
                    if ref else (ROOT / source).read_bytes())
            if name.endswith(".cmd"):
                body = body.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            info = zipfile.ZipInfo(name)
            info.create_system = 3
            mode = 0o755 if name.endswith((".command", ".sh")) else 0o644
            info.external_attr = (0o100000 | mode) << 16
            archive.writestr(info, body, compress_type=zipfile.ZIP_DEFLATED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", help="собрать из тега выпуска")
    parser.add_argument("--output", type=Path, default=ROOT / "data/releases/dnevnik-login-helper.zip")
    args = parser.parse_args()
    build(args.output, args.ref)
